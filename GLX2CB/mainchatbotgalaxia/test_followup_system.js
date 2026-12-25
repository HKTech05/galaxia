const assert = require("assert");
const fs = require("fs");
const path = require("path");

// Set deterministic test env vars BEFORE requiring app modules
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://test:test@localhost:5432/test";
process.env.WHATSAPP_TOKEN = "wa_fallback_token";
process.env.WHATSAPP_CELEBRATION_PHONE_ID = "1117204771469353";
process.env.WHATSAPP_CELEBRATION_TOKEN = "wa_dd_token";
process.env.WHATSAPP_AMSTELNEST_PHONE_ID = "1265812873275552";
process.env.WHATSAPP_AMSTELNEST_TOKEN = "wa_amstel_token";
process.env.WHATSAPP_AMBROSE_PHONE_ID = "1413924248459417";
process.env.WHATSAPP_AMBROSE_TOKEN = "wa_ambrose_token";
process.env.INSTAGRAM_TOKEN = "IGAA_dd_token";
process.env.IG_ACCOUNT_ID_AMBROSE = "17841459767080062";
process.env.IG_TOKEN_AMBROSE = "IGAA_ambrose_token";
process.env.IG_ACCOUNT_ID_AMSTELNEST = "17841478111535297";
process.env.IG_TOKEN_AMSTELNEST = "IGAA_amstel_token";
process.env.IG_ACCOUNT_ID_LAPARAISO = "17841450044732424";
process.env.IG_TOKEN_LAPARAISO = "IGAA_laparaiso_token";
process.env.IG_ACCOUNT_ID_MOUNTVIEW = "17841463465331105";
process.env.IG_TOKEN_MOUNTVIEW = "IGAA_mountview_token";
process.env.IG_ACCOUNT_ID_HEAVENLYVILLA = "17841462308474348";
process.env.IG_TOKEN_HEAVENLYVILLA = "IGAA_heavenly_token";
process.env.IG_ACCOUNT_ID_HILLVIEW = "17841475657593806";
process.env.IG_TOKEN_HILLVIEW = "IGAA_hillview_token";

const promptBuilder = require("./services/ai/PromptBuilder");
const { FOLLOW_UP_TEMPLATES, resolveFollowUpBotKey } = promptBuilder.constructor
  ? require("./services/ai/PromptBuilder")
  : { FOLLOW_UP_TEMPLATES: {}, resolveFollowUpBotKey: () => null };
const conversationService = require("./services/ai/ConversationService");
const db = require("./services/db");
const waUtils = require("./utils/whatsapp");
const igUtils = require("./utils/instagram");
const followUpService = require("./services/followUpService");

const {
  computeNextFollowUpState,
  classifyMetaSendError,
  FollowUpService,
  FOUR_HOURS_MS,
  NEW_CONVERSATION_GAP_MS,
  META_WINDOW_CUTOFF_MS,
} = followUpService;

async function runTests() {
  console.log("=== Running 4-Hour Follow-Up System Tests ===");

  // 1. Validate all 10 unique templates in PromptBuilder + KB
  const keys = Object.keys(FOLLOW_UP_TEMPLATES);
  assert.strictEqual(keys.length, 10, "Must define exactly 10 chatbot follow-up templates (3 WA + 7 IG)");

  const uniqueTexts = new Set(Object.values(FOLLOW_UP_TEMPLATES));
  assert.strictEqual(uniqueTexts.size, 10, "All 10 chatbot follow-up templates must be unique");

  for (const [k, text] of Object.entries(FOLLOW_UP_TEMPLATES)) {
    assert.ok(!/\*\*/.test(text), `Template ${k} must NOT use double asterisks`);
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text), `Template ${k} must NOT contain emojis`);
    assert.ok(Buffer.byteLength(text, "utf8") <= 900, `Template ${k} must fit cleanly within 900 UTF-8 bytes`);
    assert.ok(text.includes("https://www.galaxiaresorts.com/"), `Template ${k} must include official booking link`);
    assert.ok(/already booked.*ignore this message/i.test(text), `Template ${k} must tell booked customers to ignore`);
    if (k.startsWith("ig_")) {
      assert.ok(!/[*_]/.test(text), `IG template ${k} must stay plain text without raw * or _ markdown`);
    }
  }

  // Verify templates exist verbatim in KB markdown files
  const stayKb = fs.readFileSync(path.join(__dirname, "GALAXIA1/Staycation/General/Bot Operational Rules.md"), "utf8");
  const ddRulesKb = fs.readFileSync(path.join(__dirname, "GALAXIA1/Digital Diaries/Bot Operational Rules.md"), "utf8");
  const ddContactKb = fs.readFileSync(path.join(__dirname, "GALAXIA1/Digital Diaries/Contact & Support.md"), "utf8");

  for (const [k, text] of Object.entries(FOLLOW_UP_TEMPLATES)) {
    const firstLine = text.split("\n")[0];
    if (k === "wa_dd" || k === "ig_dd") {
      assert.ok(ddRulesKb.includes(firstLine), `${k} missing in Digital Diaries/Bot Operational Rules.md`);
      assert.ok(ddContactKb.includes(firstLine), `${k} missing in Digital Diaries/Contact & Support.md`);
    } else {
      assert.ok(stayKb.includes(firstLine), `${k} missing in Staycation/General/Bot Operational Rules.md`);
    }
  }

  // 2. Verify bot routing across all 10 bots + exclusions
  assert.strictEqual(resolveFollowUpBotKey({ platform: "whatsapp", bot_type: "celebration", phone_number_id: "1117204771469353" }), "wa_dd");
  assert.strictEqual(resolveFollowUpBotKey({ platform: "whatsapp", bot_type: "amstel_nest", phone_number_id: "1265812873275552" }), "wa_amstel_nest");
  assert.strictEqual(resolveFollowUpBotKey({ platform: "whatsapp", bot_type: "staycation", phone_number_id: "1413924248459417" }), "wa_staycation");
  // Legacy anomalous WA rows in RDS resolve by phone_number_id safely:
  assert.strictEqual(resolveFollowUpBotKey({ platform: "whatsapp", bot_type: "ambrose", phone_number_id: "1413924248459417" }), "wa_staycation");
  assert.strictEqual(resolveFollowUpBotKey({ platform: "whatsapp", bot_type: "celebration", phone_number_id: "1413924248459417" }), "wa_staycation");

  assert.strictEqual(resolveFollowUpBotKey({ platform: "instagram", bot_type: "celebration", phone_number_id: "instagram" }), "ig_dd");
  assert.strictEqual(resolveFollowUpBotKey({ platform: "instagram", bot_type: "amstelnest_ig", phone_number_id: "ig_amstelnest" }), "ig_amstel_nest");
  assert.strictEqual(resolveFollowUpBotKey({ platform: "instagram", bot_type: "ambrose_ig", phone_number_id: "ig_ambrose" }), "ig_ambrose");
  assert.strictEqual(resolveFollowUpBotKey({ platform: "instagram", bot_type: "laparaiso_ig", phone_number_id: "ig_laparaiso" }), "ig_la_paraiso");
  assert.strictEqual(resolveFollowUpBotKey({ platform: "instagram", bot_type: "mountview_ig", phone_number_id: "ig_mountview" }), "ig_mount_view");
  assert.strictEqual(resolveFollowUpBotKey({ platform: "instagram", bot_type: "heavenlyvilla_ig", phone_number_id: "ig_heavenlyvilla" }), "ig_heavenly_villa");
  assert.strictEqual(resolveFollowUpBotKey({ platform: "instagram", bot_type: "hillview_ig", phone_number_id: "ig_hillview" }), "ig_hill_view");

  // Exclusions
  assert.strictEqual(resolveFollowUpBotKey({ platform: "whatsapp", bot_type: "celebration", phone_number_id: "1015208551685641" }), null);
  assert.strictEqual(resolveFollowUpBotKey({ platform: "widget", bot_type: "staycation", phone_number_id: "widget_id" }), null);
  assert.strictEqual(resolveFollowUpBotKey({ platform: "whatsapp", bot_type: "digital_diaries", phone_number_id: "test_phone_id" }), null);
  assert.strictEqual(resolveFollowUpBotKey({ platform: "whatsapp", bot_type: "celebration", phone_number_id: "1012378455295754" }), null);

  // 3. Verify WA & IG credential helpers
  assert.throws(() => waUtils.getCreds("celebration", "1015208551685641"), /OTP/);
  assert.strictEqual(waUtils.getCreds("amstel_nest", "1265812873275552").headers.Authorization, "Bearer wa_amstel_token");
  assert.strictEqual(waUtils.getCreds("celebration", "1413924248459417").headers.Authorization, "Bearer wa_ambrose_token");
  assert.strictEqual(igUtils.getBotTypeForPage("17841459767080062"), "ambrose_ig");
  assert.strictEqual(igUtils.getBotTypeForPage("unknown_page"), "celebration");
  assert.strictEqual(igUtils.getTokenForBot("hillview_ig"), "IGAA_hillview_token");
  assert.strictEqual(igUtils.getPhoneNumberIdForBot("laparaiso_ig"), "ig_laparaiso");

  // 4. Verify state transitions (4h reset, no resend, >=24h return, collab)
  const T0 = 1798200000000;
  const s1 = computeNextFollowUpState(null, { nowMs: T0, isCollab: false, botKey: "wa_dd" });
  assert.strictEqual(s1.status, "pending");
  assert.strictEqual(s1.cycleCount, 1);
  assert.strictEqual(s1.nextReminderAtMs, T0 + FOUR_HOURS_MS);
  assert.strictEqual(s1.windowExpiresAtMs, T0 + META_WINDOW_CUTOFF_MS);

  // User replies 1h later while still pending -> timer slides forward to T0 + 5h
  const T1 = T0 + 60 * 60 * 1000;
  const s2 = computeNextFollowUpState(s1, { nowMs: T1, isCollab: false, botKey: "wa_dd" });
  assert.strictEqual(s2.status, "pending");
  assert.strictEqual(s2.cycleCount, 1);
  assert.strictEqual(s2.nextReminderAtMs, T1 + FOUR_HOURS_MS);

  // Simulate sent at T1 + 4h
  const SENT_T = T1 + FOUR_HOURS_MS;
  const sentState = { ...s2, status: "sent", sentAtMs: SENT_T, nextReminderAtMs: null };

  // User replies 30 mins after reminder -> MUST NOT schedule another reminder
  const s3 = computeNextFollowUpState(sentState, { nowMs: SENT_T + 30 * 60 * 1000, isCollab: false, botKey: "wa_dd" });
  assert.strictEqual(s3.status, "sent");
  assert.strictEqual(s3.cycleCount, 1);
  assert.strictEqual(s3.nextReminderAtMs, null);

  // User comes back 23h 59m later -> STILL no new cycle (<24h)
  const s4 = computeNextFollowUpState(s3, { nowMs: SENT_T + NEW_CONVERSATION_GAP_MS - 60000, isCollab: false, botKey: "wa_dd" });
  assert.strictEqual(s4.status, "sent");

  // User comes back 24h 01m after previous reply (>24h idle gap) -> NEW cycle!
  const T_RETURN = s4.lastUserMessageAtMs + NEW_CONVERSATION_GAP_MS + 60000;
  const s5 = computeNextFollowUpState(s4, { nowMs: T_RETURN, isCollab: false, botKey: "wa_dd" });
  assert.strictEqual(s5.status, "pending");
  assert.strictEqual(s5.cycleCount, 2);
  assert.strictEqual(s5.nextReminderAtMs, T_RETURN + FOUR_HOURS_MS);

  // Collab exclusion always wins
  const collabState = computeNextFollowUpState(s5, { nowMs: T_RETURN + 1000, isCollab: true, botKey: "wa_dd" });
  assert.strictEqual(collabState.status, "skipped_collab");
  assert.strictEqual(collabState.nextReminderAtMs, null);

  // 5. Verify ConversationService never clobbers followUp
  const origQuery = db.pool.query.bind(db.pool);
  let dbStateShadow = { activeProperty: "Amstel Nest", followUp: { status: "sent", sentAtMs: SENT_T } };
  conversationService.sessionStates["wa_an_test"] = {
    activeProperty: "Amstel Nest",
    followUp: { status: "pending", nextReminderAtMs: 999 } // stale in-memory snapshot!
  };
  db.pool.query = async (sql, params) => {
    if (sql.includes("COALESCE(state, '{}'::jsonb) ||")) {
      assert.ok(!JSON.parse(params[1]).followUp, "updateSessionState must strip followUp key");
      dbStateShadow = { ...dbStateShadow, ...JSON.parse(params[1]) };
      return { rows: [{ state: dbStateShadow }] };
    }
    return { rows: [] };
  };
  const updated = await conversationService.updateSessionState("wa_an_test", {
    checkInDate: "2026-12-30",
    followUp: { status: "pending" },
  });
  assert.strictEqual(updated.checkInDate, "2026-12-30");
  assert.strictEqual(updated.followUp.status, "sent", "Postgres authoritative followUp.status='sent' must be preserved");
  db.pool.query = origQuery;

  // 6. Verify error classifier
  assert.strictEqual(classifyMetaSendError({ response: { data: { error: { code: 131047, message: "Re-engagement" } } } }).kind, "permanent");
  assert.strictEqual(classifyMetaSendError({ response: { data: { error: { code: 10, error_subcode: 2534022, message: "Outside window" } } } }).kind, "permanent");
  assert.strictEqual(classifyMetaSendError({ response: { status: 401, data: { error: { code: 190, message: "Expired token" } } } }).kind, "auth");
  assert.strictEqual(classifyMetaSendError({ response: { status: 500, data: { error: { code: 131000, message: "Something went wrong" } } } }).kind, "transient");

  // 7. End-to-end mocked scheduler execution (Human mode preserved, Bot mode, Permanent failure, Transient retry, Auth skip)
  const svc = new FollowUpService();
  const fakeSessions = {
    "wa_an_human": {
      id: 1,
      session_id: "wa_an_human",
      customer_phone: "919999999991",
      phone_number_id: "1265812873275552",
      bot_type: "amstel_nest",
      platform: "whatsapp",
      is_human_active: true,
      tags: [],
      state: {
        followUp: {
          status: "pending",
          botKey: "wa_amstel_nest",
          lastUserMessageAtMs: T0,
          nextReminderAtMs: T0 + FOUR_HOURS_MS,
          windowExpiresAtMs: T0 + META_WINDOW_CUTOFF_MS,
          retryCount: 0,
        },
      },
    },
    "ig_ambrose_bot": {
      id: 2,
      session_id: "ig_ambrose_ig_12345",
      customer_phone: "12345",
      phone_number_id: "ig_ambrose",
      bot_type: "ambrose_ig",
      platform: "instagram",
      is_human_active: false,
      tags: [],
      state: {
        followUp: {
          status: "pending",
          botKey: "ig_ambrose",
          lastUserMessageAtMs: T0,
          nextReminderAtMs: T0 + FOUR_HOURS_MS,
          windowExpiresAtMs: T0 + META_WINDOW_CUTOFF_MS,
          retryCount: 0,
        },
      },
    },
    "ig_hillview_expired": {
      id: 3,
      session_id: "ig_hillview_ig_999",
      customer_phone: "999",
      phone_number_id: "ig_hillview",
      bot_type: "hillview_ig",
      platform: "instagram",
      is_human_active: false,
      tags: [],
      state: {
        followUp: {
          status: "pending",
          botKey: "ig_hill_view",
          lastUserMessageAtMs: T0 - 24 * 60 * 60 * 1000,
          nextReminderAtMs: T0 - 20 * 60 * 60 * 1000,
          windowExpiresAtMs: T0 - 30 * 60 * 1000, // already expired!
          retryCount: 0,
        },
      },
    },
  };

  const savedMsgs = [];
  const emittedEvents = [];
  const sentPayloads = [];

  const mockDbClient = {
    async getSession(sid) {
      return Object.values(fakeSessions).find((s) => s.session_id === sid) || null;
    },
    pool: {
      async query(sql, params) {
        if (sql.includes("FROM chat_sessions")) {
          return {
            rows: Object.values(fakeSessions).filter(
              (s) => s.state?.followUp?.status === "pending" && s.state.followUp.nextReminderAtMs <= params[0]
            ),
          };
        }
        if (sql.includes("RETURNING *")) {
          const row = Object.values(fakeSessions).find((s) => s.session_id === params[0]);
          if (!row) return { rows: [] };
          row.state.followUp = { ...row.state.followUp, ...JSON.parse(params[1]) };
          return { rows: [row] };
        }
        if (sql.includes("jsonb_set")) {
          const row = Object.values(fakeSessions).find((s) => s.session_id === params[0]);
          if (row) row.state.followUp = JSON.parse(params[1]);
          return { rows: [] };
        }
        return { rows: [] };
      },
    },
  };

  const result = await svc.processDueFollowUps({
    dbClient: mockDbClient,
    nowMs: T0 + FOUR_HOURS_MS + 1000,
    delayMs: 1,
    isWhatsappLive: true,
    conversationService: {
      syncFollowUpCache() {},
      async saveAssistantMessage(sid, text) {
        savedMsgs.push({ sid, text });
        return { id: savedMsgs.length };
      },
    },
    io: {
      emit(evt, payload) {
        emittedEvents.push({ evt, payload });
      },
    },
    sendChatResponse: async (to, res, botType, phoneId) => {
      sentPayloads.push({ channel: "wa", to, text: res.message, botType, phoneId });
    },
    sendInstagramReply: async (to, res, botType) => {
      sentPayloads.push({ channel: "ig", to, text: res.message, botType });
    },
    getTokenForBot: igUtils.getTokenForBot,
  });

  assert.strictEqual(result.sent, 2, "Must send both Human-mode WA and Bot-mode IG");
  assert.strictEqual(result.expired, 1, "Must mark outside-24h session expired without calling Meta");
  assert.strictEqual(fakeSessions["wa_an_human"].is_human_active, true, "Human mode must stay true");
  assert.strictEqual(fakeSessions["ig_ambrose_bot"].is_human_active, false, "Bot mode must stay false");
  assert.strictEqual(fakeSessions["wa_an_human"].state.followUp.status, "sent");
  assert.strictEqual(fakeSessions["ig_ambrose_bot"].state.followUp.status, "sent");
  assert.strictEqual(fakeSessions["ig_hillview_expired"].state.followUp.status, "expired");
  assert.strictEqual(sentPayloads[0].text, FOLLOW_UP_TEMPLATES.wa_amstel_nest);
  assert.strictEqual(sentPayloads[1].text, FOLLOW_UP_TEMPLATES.ig_ambrose);
  assert.strictEqual(savedMsgs.length, 2);
  assert.ok(emittedEvents.every((e) => e.evt === "session_updated"), "Only emit session_updated, never new_message");

  // 8. Verify permanent (#131047), transient (#131000 -> retry), auth (#190 -> brokenBots skip), and onUserMessage collab guard
  const failSessions = {
    "s_perm": {
      id: 10, session_id: "wa_perm", customer_phone: "910000000001", phone_number_id: "1117204771469353",
      bot_type: "celebration", platform: "whatsapp", is_human_active: false, tags: [],
      state: { followUp: { status: "pending", botKey: "wa_dd", lastUserMessageAtMs: T0, nextReminderAtMs: T0 + FOUR_HOURS_MS, windowExpiresAtMs: T0 + META_WINDOW_CUTOFF_MS, retryCount: 0 } },
    },
    "s_trans": {
      id: 11, session_id: "ig_trans", customer_phone: "222", phone_number_id: "ig_mountview",
      bot_type: "mountview_ig", platform: "instagram", is_human_active: false, tags: [],
      state: { followUp: { status: "pending", botKey: "ig_mount_view", lastUserMessageAtMs: T0, nextReminderAtMs: T0 + FOUR_HOURS_MS, windowExpiresAtMs: T0 + META_WINDOW_CUTOFF_MS, retryCount: 0 } },
    },
    "s_auth1": {
      id: 12, session_id: "ig_auth1", customer_phone: "333", phone_number_id: "ig_hillview",
      bot_type: "hillview_ig", platform: "instagram", is_human_active: false, tags: [],
      state: { followUp: { status: "pending", botKey: "ig_hill_view", lastUserMessageAtMs: T0, nextReminderAtMs: T0 + FOUR_HOURS_MS, windowExpiresAtMs: T0 + META_WINDOW_CUTOFF_MS, retryCount: 0 } },
    },
    "s_auth2": {
      id: 13, session_id: "ig_auth2", customer_phone: "444", phone_number_id: "ig_hillview",
      bot_type: "hillview_ig", platform: "instagram", is_human_active: false, tags: [],
      state: { followUp: { status: "pending", botKey: "ig_hill_view", lastUserMessageAtMs: T0, nextReminderAtMs: T0 + FOUR_HOURS_MS, windowExpiresAtMs: T0 + META_WINDOW_CUTOFF_MS + 1, retryCount: 0 } },
    },
    "s_collab": {
      id: 14, session_id: "wa_collab_1", customer_phone: "910000000009", phone_number_id: "1413924248459417",
      bot_type: "staycation", platform: "whatsapp", is_human_active: true, tags: ["collab"], state: {},
    },
  };

  let authCalls = 0;
  let permSaved = 0;
  const mockDbFail = {
    async getSession(sid) {
      return Object.values(failSessions).find((s) => s.session_id === sid) || null;
    },
    pool: {
      async query(sql, params) {
        if (sql.includes("FROM chat_sessions")) {
          return { rows: Object.values(failSessions).filter((s) => s.state?.followUp?.status === "pending" && !s.tags.includes("collab")) };
        }
        if (sql.includes("RETURNING *")) {
          const row = Object.values(failSessions).find((s) => s.session_id === params[0]);
          row.state.followUp = { ...row.state.followUp, ...JSON.parse(params[1]) };
          return { rows: [row] };
        }
        if (sql.includes("jsonb_set")) {
          const row = Object.values(failSessions).find((s) => s.session_id === params[0]);
          if (row) row.state.followUp = JSON.parse(params[1]);
          return { rows: [] };
        }
        return { rows: [] };
      },
    },
  };

  const failRes = await svc.processDueFollowUps({
    dbClient: mockDbFail,
    nowMs: T0 + FOUR_HOURS_MS + 1000,
    delayMs: 1,
    isWhatsappLive: true,
    conversationService: {
      syncFollowUpCache() {},
      async saveAssistantMessage() { permSaved++; return { id: permSaved }; },
    },
    sendChatResponse: async () => {
      throw { response: { data: { error: { code: 131047, message: "Outside 24h" } } } };
    },
    sendInstagramReply: async (to) => {
      if (to === "222") throw { response: { status: 500, data: { error: { code: 131000, message: "Temp err" } } } };
      authCalls++;
      throw { response: { status: 401, data: { error: { code: 190, message: "Invalid OAuth token" } } } };
    },
    getTokenForBot: igUtils.getTokenForBot,
  });

  assert.strictEqual(permSaved, 0, "Failed sends must NOT save assistant messages");
  assert.strictEqual(failSessions.s_perm.state.followUp.status, "failed_permanent");
  assert.strictEqual(failSessions.s_trans.state.followUp.status, "pending");
  assert.strictEqual(failSessions.s_trans.state.followUp.retryCount, 1);
  assert.strictEqual(authCalls, 1, "Auth failure on s_auth1 must skip s_auth2 in the same tick");
  assert.strictEqual(failRes.failed, 1);
  assert.strictEqual(failRes.retried, 2);

  // Collab session stays skipped on inbound message (both via tag and via keyword regex)
  const collabRes = await svc.onUserMessage("wa_collab_1", "Hi", { dbClient: mockDbFail, nowMs: T0 });
  assert.strictEqual(collabRes.status, "skipped_collab");

  // System prompt contains active follow-up policy
  const ddPrompt = promptBuilder.getSystemPrompt("digital_diaries", "", "");
  assert.ok(ddPrompt.includes("AUTOMATED 4-HOUR FOLLOW-UP REMINDER POLICY"));
  assert.ok(ddPrompt.includes(FOLLOW_UP_TEMPLATES.wa_dd));

  console.log("ALL TESTS PASSED!");
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
