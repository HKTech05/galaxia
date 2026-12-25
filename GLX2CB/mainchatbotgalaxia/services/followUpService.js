const db = require("./db");
const promptBuilder = require("./ai/PromptBuilder");
const conversationService = require("./ai/ConversationService");
const { sendChatResponse } = require("../utils/whatsapp");
const { sendInstagramReply, getTokenForBot } = require("../utils/instagram");
const { COLLAB_REGEX } = require("../utils/helpers");

const FOUR_HOURS_MS = Number(process.env.FOLLOWUP_DELAY_MS) || 4 * 60 * 60 * 1000;
const NEW_CONVERSATION_GAP_MS = Number(process.env.FOLLOWUP_NEW_CONVO_GAP_MS) || 24 * 60 * 60 * 1000;
const META_WINDOW_CUTOFF_MS = Number(process.env.FOLLOWUP_META_WINDOW_MS) || (23 * 60 + 30) * 60 * 1000;
const POLL_INTERVAL_MS = Number(process.env.FOLLOWUP_POLL_INTERVAL_MS) || 60 * 1000;
const RETRY_BACKOFF_MS = 15 * 60 * 1000;
const MAX_RETRIES = 2;
const ORPHAN_SENDING_MS = 5 * 60 * 1000;
const INTER_SEND_DELAY_MS = 100;

// Collab detection shared from ../utils/helpers

function isCollabSession(session, userText = "") {
  const tags = Array.isArray(session?.tags) ? session.tags : [];
  if (tags.includes("collab")) return true;
  if (userText && COLLAB_REGEX.test(String(userText))) return true;
  return false;
}

/**
 * Pure state machine computing the updated `state.followUp` object on each incoming user message.
 */
function computeNextFollowUpState(prev, { nowMs = Date.now(), isCollab = false, botKey = null, delayMs = FOUR_HOURS_MS, newConvoGapMs = NEW_CONVERSATION_GAP_MS, metaWindowMs = META_WINDOW_CUTOFF_MS } = {}) {
  if (!botKey) return null;

  if (isCollab) {
    return {
      ...(prev || {}),
      botKey,
      status: "skipped_collab",
      lastUserMessageAtMs: nowMs,
      nextReminderAtMs: null,
      nextReminderAtIso: null,
      sendingStartedAtMs: null,
      updatedAtMs: nowMs,
      updatedAtIso: new Date(nowMs).toISOString(),
    };
  }

  const prevStatus = prev?.status;

  // Before the 1 reminder is sent, each user reply pushes +4h forward
  if (prevStatus === "pending") {
    return {
      ...prev,
      botKey,
      status: "pending",
      lastUserMessageAtMs: nowMs,
      nextReminderAtMs: nowMs + delayMs,
      nextReminderAtIso: new Date(nowMs + delayMs).toISOString(),
      windowExpiresAtMs: nowMs + metaWindowMs,
      retryCount: 0,
      lastError: null,
      updatedAtMs: nowMs,
      updatedAtIso: new Date(nowMs).toISOString(),
    };
  }

  // In-flight send right now: preserve sending state, record user timestamp
  if (prevStatus === "sending" && prev?.sendingStartedAtMs && nowMs - prev.sendingStartedAtMs < 60 * 1000) {
    return {
      ...prev,
      botKey,
      lastUserMessageAtMs: nowMs,
      updatedAtMs: nowMs,
      updatedAtIso: new Date(nowMs).toISOString(),
    };
  }

  // Already sent in this conversation: only start a fresh cycle after >= 24h idle gap
  if (prevStatus === "sent") {
    const lastActivityMs = Math.max(Number(prev.sentAtMs) || 0, Number(prev.lastUserMessageAtMs) || 0);
    if (nowMs - lastActivityMs < newConvoGapMs) {
      return {
        ...prev,
        botKey,
        lastUserMessageAtMs: nowMs,
        updatedAtMs: nowMs,
        updatedAtIso: new Date(nowMs).toISOString(),
      };
    }
  }

  // Prior cycle expired or failed permanently: wait >= 24h from last user message before starting another cycle
  if (prevStatus === "expired" || prevStatus === "failed_permanent") {
    const lastUserMs = Number(prev.lastUserMessageAtMs) || 0;
    if (nowMs - lastUserMs < newConvoGapMs) {
      return {
        ...prev,
        botKey,
        lastUserMessageAtMs: nowMs,
        updatedAtMs: nowMs,
        updatedAtIso: new Date(nowMs).toISOString(),
      };
    }
  }

  // First post-deploy inquiry OR >= 24h returning customer (or previously untagged collab)
  return {
    botKey,
    status: "pending",
    cycleCount: (Number(prev?.cycleCount) || 0) + 1,
    conversationStartedAtMs: nowMs,
    lastUserMessageAtMs: nowMs,
    nextReminderAtMs: nowMs + delayMs,
    nextReminderAtIso: new Date(nowMs + delayMs).toISOString(),
    windowExpiresAtMs: nowMs + metaWindowMs,
    sentAtMs: prev?.sentAtMs || null,
    sentAtIso: prev?.sentAtIso || null,
    sendingStartedAtMs: null,
    retryCount: 0,
    lastError: null,
    updatedAtMs: nowMs,
    updatedAtIso: new Date(nowMs).toISOString(),
  };
}

/**
 * Classify Meta Cloud / Instagram Graph API failures cleanly.
 */
function classifyMetaSendError(err) {
  const status = err?.response?.status;
  const apiError = err?.response?.data?.error || {};
  const code = Number(apiError.code || err?.code);
  const subcode = Number(apiError.error_subcode);
  const msg = String(apiError.message || err?.message || "");

  // Auth / missing credential failures
  if (
    code === 190 ||
    status === 401 ||
    /Missing access token|Missing credentials/i.test(msg)
  ) {
    return { kind: "auth", message: `${code || status || "AUTH"}: ${msg}` };
  }

  // Permanent per-recipient / outside-24h-window failures (never retry in same cycle)
  if (
    code === 131047 ||
    code === 131026 ||
    code === 131049 ||
    code === 131051 ||
    code === 131021 ||
    code === 131030 ||
    code === 10 ||
    code === 551 ||
    (code === 100 && subcode === 2018278) ||
    subcode === 2534022 ||
    /outside.*window/i.test(msg)
  ) {
    return { kind: "permanent", message: `${code || status || "PERM"}${subcode ? `/${subcode}` : ""}: ${msg}` };
  }

  return { kind: "transient", message: `${code || status || "ERR"}: ${msg}` };
}

class FollowUpService {
  constructor() {
    this.timer = null;
    this.isProcessing = false;
    this.io = null;
    this.isWhatsappLive = true;
  }

  async writeFollowUpState(sessionId, followUp, dbClient = db) {
    await dbClient.pool.query(
      `UPDATE chat_sessions
       SET state = jsonb_set(COALESCE(state, '{}'::jsonb), '{followUp}', $2::jsonb, true),
           updated_at = NOW()
       WHERE session_id = $1`,
      [sessionId, JSON.stringify(followUp)]
    );
    conversationService.syncFollowUpCache(sessionId, followUp);
  }

  /**
   * Called after every inbound WhatsApp or Instagram customer message (Bot mode & Human mode).
   * Preserves `is_human_active` and never schedules on collab, OTP, or widget sessions.
   */
  async onUserMessage(sessionId, userText = "", options = {}) {
    if (process.env.FOLLOWUP_REMINDERS_ENABLED === "false") return null;

    const dbClient = options.dbClient || db;
    const nowMs = options.nowMs || Date.now();

    try {
      const session = await dbClient.getSession(sessionId);
      if (!session) return null;

      const botKey = promptBuilder.resolveFollowUpBotKey(session);
      if (!botKey) return null;

      const prevFollowUp = session.state?.followUp || null;
      const isCollab = isCollabSession(session, userText);
      const nextFollowUp = computeNextFollowUpState(prevFollowUp, {
        nowMs,
        isCollab,
        botKey,
        delayMs: options.delayMs || FOUR_HOURS_MS,
        newConvoGapMs: options.newConvoGapMs || NEW_CONVERSATION_GAP_MS,
        metaWindowMs: options.metaWindowMs || META_WINDOW_CUTOFF_MS,
      });

      if (!nextFollowUp) return null;
      await this.writeFollowUpState(sessionId, nextFollowUp, dbClient);
      return nextFollowUp;
    } catch (err) {
      console.error(`[FollowUp] Failed to schedule user message for ${sessionId}:`, err.message);
      return null;
    }
  }

  async markCollabSkipped(sessionId, options = {}) {
    const dbClient = options.dbClient || db;
    const nowMs = options.nowMs || Date.now();
    try {
      const session = await dbClient.getSession(sessionId);
      if (!session) return null;
      const botKey = promptBuilder.resolveFollowUpBotKey(session);
      if (!botKey) return null;
      const nextFollowUp = computeNextFollowUpState(session.state?.followUp || null, {
        nowMs,
        isCollab: true,
        botKey,
      });
      await this.writeFollowUpState(sessionId, nextFollowUp, dbClient);
      return nextFollowUp;
    } catch (err) {
      console.error(`[FollowUp] Failed to mark collab skipped for ${sessionId}:`, err.message);
      return null;
    }
  }

  async deliverFollowUp(session, templateText, deps = {}) {
    if (session.platform === "instagram") {
      const tokenFn = deps.getTokenForBot || getTokenForBot;
      const sendIg = deps.sendInstagramReply || sendInstagramReply;
      const igToken = tokenFn(session.bot_type);
      await sendIg(session.customer_phone, { message: templateText, options: [] }, session.bot_type || "custom", igToken);
      return;
    }

    if (session.platform === "whatsapp") {
      const waLive = deps.isWhatsappLive !== undefined ? deps.isWhatsappLive : this.isWhatsappLive;
      if (!waLive) {
        throw new Error("WHATSAPP_LIVE=false — skipping follow-up dispatch");
      }
      const sendWa = deps.sendChatResponse || sendChatResponse;
      await sendWa(
        session.customer_phone,
        { message: templateText, options: [] },
        session.bot_type || "celebration",
        session.phone_number_id
      );
      return;
    }

    throw new Error(`Unsupported platform for follow-up: ${session.platform}`);
  }

  async processDueFollowUps(deps = {}) {
    if (process.env.FOLLOWUP_REMINDERS_ENABLED === "false") {
      return { sent: 0, expired: 0, failed: 0, retried: 0, skipped: "disabled" };
    }
    if (this.isProcessing) {
      return { sent: 0, expired: 0, failed: 0, retried: 0, skipped: "already_running" };
    }

    const dbClient = deps.dbClient || db;
    const convService = deps.conversationService || conversationService;
    const ioInstance = deps.io !== undefined ? deps.io : this.io;
    const nowMs = deps.nowMs || Date.now();
    const delayMs = deps.delayMs || INTER_SEND_DELAY_MS;

    const stats = { sent: 0, expired: 0, failed: 0, retried: 0 };
    const brokenBots = new Set();
    this.isProcessing = true;

    try {
      const dueRes = await dbClient.pool.query(
        `SELECT id, session_id, customer_phone, phone_number_id, bot_type, platform, is_human_active, tags, state
         FROM chat_sessions
         WHERE platform IN ('whatsapp', 'instagram')
           AND COALESCE(phone_number_id, '') NOT IN ('1015208551685641', 'widget_id', 'test_phone_id', '1012378455295754')
           AND last_message_at >= NOW() - INTERVAL '36 hours'
           AND NOT (COALESCE(tags, '[]'::jsonb) @> '["collab"]'::jsonb)
           AND state ? 'followUp'
           AND (
             (
               state->'followUp'->>'status' = 'pending'
               AND (state->'followUp'->>'nextReminderAtMs') ~ '^[0-9]+$'
               AND (state->'followUp'->>'nextReminderAtMs')::bigint <= $1
             )
             OR (
               state->'followUp'->>'status' = 'sending'
               AND (state->'followUp'->>'sendingStartedAtMs') ~ '^[0-9]+$'
               AND (state->'followUp'->>'sendingStartedAtMs')::bigint <= $2
             )
           )
         ORDER BY COALESCE(NULLIF(state->'followUp'->>'nextReminderAtMs', '')::bigint, 0) ASC
         LIMIT 100`,
        [nowMs, nowMs - ORPHAN_SENDING_MS]
      );

      for (const row of dueRes.rows || []) {
        const followUp = row.state?.followUp;
        if (!followUp) continue;

        const botKey = promptBuilder.resolveFollowUpBotKey(row);
        const templateText = botKey ? promptBuilder.getFollowUpTemplate(botKey) : null;
        if (!botKey || !templateText) {
          await this.writeFollowUpState(row.session_id, {
            ...followUp,
            status: "failed_permanent",
            nextReminderAtMs: null,
            sendingStartedAtMs: null,
            failedAtMs: nowMs,
            lastError: "unsupported_bot",
            updatedAtMs: nowMs,
            updatedAtIso: new Date(nowMs).toISOString(),
          }, dbClient);
          stats.failed++;
          continue;
        }

        if (brokenBots.has(botKey)) continue;

        const windowExpiresAtMs =
          Number(followUp.windowExpiresAtMs) ||
          (Number(followUp.lastUserMessageAtMs) + META_WINDOW_CUTOFF_MS);
        if (nowMs >= windowExpiresAtMs) {
          await this.writeFollowUpState(row.session_id, {
            ...followUp,
            botKey,
            status: "expired",
            nextReminderAtMs: null,
            nextReminderAtIso: null,
            sendingStartedAtMs: null,
            expiredAtMs: nowMs,
            updatedAtMs: nowMs,
            updatedAtIso: new Date(nowMs).toISOString(),
          }, dbClient);
          stats.expired++;
          continue;
        }

        // Atomic lease claim so concurrent inbound messages never lose the race
        const leasePatch = {
          status: "sending",
          sendingStartedAtMs: nowMs,
          updatedAtMs: nowMs,
          updatedAtIso: new Date(nowMs).toISOString(),
        };

        const claimRes = await dbClient.pool.query(
          `UPDATE chat_sessions
           SET state = jsonb_set(
             COALESCE(state, '{}'::jsonb),
             '{followUp}',
             (COALESCE(state->'followUp', '{}'::jsonb) || $2::jsonb),
             true
           ),
           updated_at = NOW()
           WHERE session_id = $1
             AND NOT (COALESCE(tags, '[]'::jsonb) @> '["collab"]'::jsonb)
             AND (
               (
                 state->'followUp'->>'status' = 'pending'
                 AND (state->'followUp'->>'nextReminderAtMs') ~ '^[0-9]+$'
                 AND (state->'followUp'->>'nextReminderAtMs')::bigint <= $3
               )
               OR (
                 state->'followUp'->>'status' = 'sending'
                 AND (state->'followUp'->>'sendingStartedAtMs') ~ '^[0-9]+$'
                 AND (state->'followUp'->>'sendingStartedAtMs')::bigint <= $4
               )
             )
           RETURNING *`,
          [row.session_id, JSON.stringify(leasePatch), nowMs, nowMs - ORPHAN_SENDING_MS]
        );

        if (claimRes.rows.length === 0) continue;
        const claimedSession = claimRes.rows[0];
        const claimedFollowUp = claimedSession.state?.followUp || followUp;

        try {
          await this.deliverFollowUp(claimedSession, templateText, deps);
          const sentAtMs = deps.nowMs || Date.now();

          // Persist message only after Meta API delivery succeeds (never modifies is_human_active or unread_count)
          await convService.saveAssistantMessage(claimedSession.session_id, templateText);
          const sentState = {
            ...claimedFollowUp,
            botKey,
            status: "sent",
            sentAtMs,
            sentAtIso: new Date(sentAtMs).toISOString(),
            nextReminderAtMs: null,
            nextReminderAtIso: null,
            sendingStartedAtMs: null,
            lastError: null,
            updatedAtMs: sentAtMs,
            updatedAtIso: new Date(sentAtMs).toISOString(),
          };
          await this.writeFollowUpState(claimedSession.session_id, sentState, dbClient);

          if (ioInstance) {
            const refreshed = await dbClient.getSession(claimedSession.session_id);
            if (refreshed) ioInstance.emit("session_updated", refreshed);
          }

          console.log(`[FollowUp] Sent 4h reminder to ${claimedSession.session_id} (bot=${botKey}, human=${claimedSession.is_human_active})`);
          stats.sent++;
        } catch (sendErr) {
          const classified = classifyMetaSendError(sendErr);
          const failNowMs = deps.nowMs || Date.now();
          const retryCount = Number(claimedFollowUp.retryCount) || 0;

          if (classified.kind === "auth") {
            brokenBots.add(botKey);
            console.error(`[FollowUp] Auth error for bot=${botKey} (${claimedSession.session_id}): ${classified.message}`);
          } else {
            console.error(`[FollowUp] Send failed (${classified.kind}) for ${claimedSession.session_id}: ${classified.message}`);
          }

          if (
            classified.kind !== "permanent" &&
            retryCount < MAX_RETRIES &&
            failNowMs + RETRY_BACKOFF_MS < windowExpiresAtMs
          ) {
            const nextRetryMs = failNowMs + RETRY_BACKOFF_MS;
            await this.writeFollowUpState(claimedSession.session_id, {
              ...claimedFollowUp,
              botKey,
              status: "pending",
              retryCount: retryCount + 1,
              nextReminderAtMs: nextRetryMs,
              nextReminderAtIso: new Date(nextRetryMs).toISOString(),
              sendingStartedAtMs: null,
              lastError: classified.message.slice(0, 300),
              updatedAtMs: failNowMs,
              updatedAtIso: new Date(failNowMs).toISOString(),
            }, dbClient);
            stats.retried++;
          } else {
            await this.writeFollowUpState(claimedSession.session_id, {
              ...claimedFollowUp,
              botKey,
              status: "failed_permanent",
              nextReminderAtMs: null,
              nextReminderAtIso: null,
              sendingStartedAtMs: null,
              failedAtMs: failNowMs,
              lastError: classified.message.slice(0, 300),
              updatedAtMs: failNowMs,
              updatedAtIso: new Date(failNowMs).toISOString(),
            }, dbClient);
            stats.failed++;
          }
        }

        if (delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    } catch (err) {
      console.error("[FollowUp] Scheduler tick error:", err.message);
    } finally {
      this.isProcessing = false;
    }

    return stats;
  }

  startScheduler({ io = null, isWhatsappLive = true, intervalMs = POLL_INTERVAL_MS } = {}) {
    this.io = io;
    this.isWhatsappLive = isWhatsappLive;
    if (this.timer) clearInterval(this.timer);
    if (process.env.FOLLOWUP_REMINDERS_ENABLED === "false") {
      console.log("[FollowUp] Scheduler disabled via FOLLOWUP_REMINDERS_ENABLED=false");
      return null;
    }
    this.timer = setInterval(() => {
      this.processDueFollowUps().catch((err) => console.error("[FollowUp] Uncaught tick error:", err.message));
    }, intervalMs);
    if (typeof this.timer.unref === "function") {
      this.timer.unref();
    }
    console.log(`[FollowUp] 4-hour follow-up scheduler started (poll every ${Math.round(intervalMs / 1000)}s).`);
    return this.timer;
  }

  stopScheduler() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

module.exports = new FollowUpService();
module.exports.FollowUpService = FollowUpService;
module.exports.COLLAB_REGEX = COLLAB_REGEX;
module.exports.FOUR_HOURS_MS = FOUR_HOURS_MS;
module.exports.NEW_CONVERSATION_GAP_MS = NEW_CONVERSATION_GAP_MS;
module.exports.META_WINDOW_CUTOFF_MS = META_WINDOW_CUTOFF_MS;
module.exports.computeNextFollowUpState = computeNextFollowUpState;
module.exports.classifyMetaSendError = classifyMetaSendError;
module.exports.isCollabSession = isCollabSession;
