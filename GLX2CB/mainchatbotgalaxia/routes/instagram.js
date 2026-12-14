/**
 * Instagram DM Webhook Route
 *
 * Handles incoming Instagram DMs for BOTH Digital Diaries and 6 Staycation IG bots.
 * Routes each message to the correct bot type based on the recipient (page) ID.
 * Integrates with the dashboard via Socket.IO and persists chats to the database.
 *
 * NOTE: WhatsApp code is NOT touched. This is a completely separate route.
 */

const express = require("express");
const router = express.Router();
const { getResponse, getMainMenu, IG_BOT_TYPES } = require("../services/menuEngine");
const { sendInstagramReply } = require("../utils/instagram");
const { createMessageDeduplicator } = require("../utils/messageDedup");
const db = require("../services/db");
const chatbotService = require("../services/ai/ChatbotService");

const VERIFY_TOKEN = process.env.VERIFY_TOKEN;
const axios = require("axios");

// Synchronous pre-await deduplicator for IG message IDs (blocks dual-webhook & retry duplicates)
const isDuplicateIgMid = createMessageDeduplicator({ ttlMs: 10 * 60 * 1000, maxEntries: 10000 });

// Socket.IO instance — injected by server.js via module.exports function
let io = null;
// Push notification sender — injected by server.js
let pushNotify = null;
let trackUnreadFn = null;

// Rate limiting & sliding window map for IG bot loop protection
const messageTimestampsMap = new Map();
const MAX_MSG_IN_WINDOW = 4;
const WINDOW_MS = 10000;

function isRateLimited(sessionId) {
  const now = Date.now();
  let timestamps = messageTimestampsMap.get(sessionId) || [];
  timestamps = timestamps.filter(t => now - t < WINDOW_MS);
  timestamps.push(now);
  messageTimestampsMap.set(sessionId, timestamps);

  if (messageTimestampsMap.size > 5000) {
    for (const [key, times] of messageTimestampsMap.entries()) {
      if (times.every(t => now - t >= WINDOW_MS)) {
        messageTimestampsMap.delete(key);
      }
    }
  }

  return timestamps.length > MAX_MSG_IN_WINDOW;
}

/* ── IG Page → Bot Type Mapping ──────────────────────────
   Each Instagram page has a unique Page ID. The webhook payload
   contains the recipient page ID so we can route to the right bot.
   
   Env vars: IG_ACCOUNT_ID_AMBROSE, IG_ACCOUNT_ID_AMSTELNEST, etc.
   Until these are configured, we fall back to "celebration" (DD).
   ────────────────────────────────────────────────────────── */
function getBotTypeForPage(recipientPageId) {
  const mapping = {
    [process.env.IG_ACCOUNT_ID_AMBROSE]: "ambrose_ig",
    [process.env.IG_ACCOUNT_ID_AMSTELNEST]: "amstelnest_ig",
    [process.env.IG_ACCOUNT_ID_LAPARAISO]: "laparaiso_ig",
    [process.env.IG_ACCOUNT_ID_MOUNTVIEW]: "mountview_ig",
    [process.env.IG_ACCOUNT_ID_HEAVENLYVILLA]: "heavenlyvilla_ig",
    [process.env.IG_ACCOUNT_ID_HILLVIEW]: "hillview_ig",
  };

  // Remove undefined keys
  const pageId = recipientPageId?.toString();
  if (pageId && mapping[pageId]) {
    return mapping[pageId];
  }

  // Default: Digital Diaries
  return "celebration";
}

/* ── IG Page → phone_number_id for dashboard routing ───── */
function getPhoneNumberIdForBot(botType) {
  const map = {
    ambrose_ig: "ig_ambrose",
    amstelnest_ig: "ig_amstelnest",
    laparaiso_ig: "ig_laparaiso",
    mountview_ig: "ig_mountview",
    heavenlyvilla_ig: "ig_heavenlyvilla",
    hillview_ig: "ig_hillview",
    celebration: "instagram",
  };
  return map[botType] || "instagram";
}

/* ── Get the correct Instagram token for each bot ──────── */
function getTokenForBot(botType) {
  const tokenMap = {
    ambrose_ig: process.env.IG_TOKEN_AMBROSE,
    amstelnest_ig: process.env.IG_TOKEN_AMSTELNEST,
    laparaiso_ig: process.env.IG_TOKEN_LAPARAISO,
    mountview_ig: process.env.IG_TOKEN_MOUNTVIEW,
    heavenlyvilla_ig: process.env.IG_TOKEN_HEAVENLYVILLA,
    hillview_ig: process.env.IG_TOKEN_HILLVIEW,
  };
  return tokenMap[botType] || process.env.INSTAGRAM_TOKEN;
}

/**
 * Fetch Instagram username for an IGSID.
 * Returns "@username" or null if unavailable.
 */
async function fetchIgUsername(igsid, token) {
  try {
    const accessToken = token || process.env.INSTAGRAM_TOKEN;
    if (!accessToken) return null;
    const host = accessToken.startsWith("EAA") ? "https://graph.facebook.com" : "https://graph.instagram.com";
    const res = await axios.get(
      `${host}/v21.0/${igsid}`,
      { params: { fields: "name,username", access_token: accessToken } }
    );
    if (res.data?.username) return `@${res.data.username}`;
    if (res.data?.name) return res.data.name;
    return null;
  } catch (err) {
    console.log(`[Instagram] Could not fetch username for ${igsid}:`, err.response?.data?.error?.message || err.message);
    return null;
  }
}

/**
 * Initialize the router with the Socket.IO instance.
 * Called once from server.js.
 */
function createInstagramRouter(socketIo, sendPush, trackUnread) {
  io = socketIo;
  pushNotify = sendPush || null;
  trackUnreadFn = trackUnread || null;
  return router;
}

/**
 * GET /instagram/webhook
 * Meta webhook verification (same verify token as WhatsApp).
 */
router.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("Instagram webhook verified.");
    return res.status(200).send(challenge);
  }

  return res.sendStatus(403);
});

/**
 * Process a single Instagram messaging event after synchronous pre-await guards.
 */
async function processInstagramMessagingEvent(messaging, userText, senderId, recipientId) {
  // Determine which bot to use based on recipient page ID
  const botType = getBotTypeForPage(recipientId);
  const phoneNumberId = getPhoneNumberIdForBot(botType);
  const igToken = getTokenForBot(botType);

  console.log(`[Instagram] Message from ${senderId} to page ${recipientId} → bot: ${botType}`);

  const sessionId = `ig_${botType}_${senderId}`;

  // 1. Get or create session (platform = "instagram")
  let session = await db.getOrCreateSession(sessionId, senderId, phoneNumberId, botType, "instagram");

  // 1b. If new session, try to fetch and store the Instagram username
  if (session.display_name === senderId || !session.display_name) {
    const igName = await fetchIgUsername(senderId, igToken);
    if (igName) {
      await db.pool.query(
        `UPDATE chat_sessions SET display_name = $2 WHERE session_id = $1`,
        [sessionId, igName]
      );
      session.display_name = igName;
      console.log(`[Instagram] Updated display name for ${senderId} → ${igName}`);
    }
  }

  const isAiBot = true; // All IG bots now use AI V2

  // 2. Save user message to DB (only for non-AI menu bots)
  let savedUserMsg = null;
  if (!isAiBot) {
    savedUserMsg = await db.saveMessage(sessionId, "user", userText, false);
  }

  // 4. Check if sender is an official internal account or self
  const officialHandles = [
    "@digitaldiaries_wadala",
    "@amstelnest",
    "@ambrose_villas",
    "@la_paraiso001",
    "@mount_viewkarjat",
    "@heavenly_villa01",
    "@hill_view101"
  ];
  const knownPageIds = new Set([
    process.env.IG_ACCOUNT_ID_DD || "17841464753412119",
    process.env.IG_ACCOUNT_ID_AMBROSE,
    process.env.IG_ACCOUNT_ID_AMSTELNEST,
    process.env.IG_ACCOUNT_ID_LAPARAISO,
    process.env.IG_ACCOUNT_ID_MOUNTVIEW,
    process.env.IG_ACCOUNT_ID_HEAVENLYVILLA,
    process.env.IG_ACCOUNT_ID_HILLVIEW,
    "1807245377112389",
    "1944954476164358"
  ].filter(Boolean));

  const isInternalSender = knownPageIds.has(senderId?.toString()) || officialHandles.includes(session.display_name?.toLowerCase().trim());
  const isSelfMessaging = senderId === recipientId;

  if (isSelfMessaging || isInternalSender) {
    console.log(`[Instagram Loop Guard] Internal/Self message detected (sender: ${senderId}, display: ${session.display_name}) — enabling human mode & skipping bot reply.`);
    if (!session.is_human_active) {
      await db.setHumanMode(sessionId, true);
      if (io) io.emit("session_updated", await db.getSession(sessionId));
    }
    return;
  }

  // 4b. Check for exact automated bot response text signatures (sent by bot to user)
  const isAutomatedBotText = 
    userText.includes("Please select one of the options below to proceed:") ||
    userText.startsWith("🎬 *Welcome to Digital Diaries*") ||
    userText.startsWith("👋 *Welcome to");

  if (isAutomatedBotText) {
    console.log(`[Instagram Loop Guard] Detected automated bot payload from ${senderId} — enabling human mode & skipping reply.`);
    if (!session.is_human_active) {
      await db.setHumanMode(sessionId, true);
      if (io) io.emit("session_updated", await db.getSession(sessionId));
    }
    return;
  }

  // 4c. Sliding window rate limit check (max 4 incoming messages in 10 seconds, after mid dedup)
  if (isRateLimited(sessionId)) {
    console.warn(`[Instagram Loop Guard] High message frequency for ${sessionId}. Suppressing auto-reply (NOT activating human mode).`);
    return;
  }

  // Emit user message to ALL connected clients for ALL bot types
  if (io) {
    io.emit("new_message", {
      sessionId,
      message: savedUserMsg || { role: "user", message: userText, session_id: sessionId, created_at: new Date().toISOString() },
      session: await db.getSession(sessionId),
    });
  }
  // Push notification for closed-app delivery
  if (pushNotify) {
    const ps = await db.getSession(sessionId);
    if (trackUnreadFn) trackUnreadFn(sessionId, userText);
    pushNotify(ps?.display_name || senderId, userText, sessionId, phoneNumberId);
  }

  // 4d. Check if human mode is active — re-read from DB to avoid stale state
  session = await db.getSession(sessionId) || session;
  if (session.is_human_active) {
    console.log(`[Instagram] Human mode active for ${sessionId} — skipping bot reply.`);
    // Save user message so admin sees it on dashboard (ChatbotService won't run)
    await db.saveMessage(sessionId, "user", userText, false);
    return;
  }

  // 5. Generate bot reply
  let replyText = "";
  let responseObj = null;

  if (isAiBot) {
    // AI Chatbot V2 — route to correct bot type
    const IG_TO_AI_BOT_TYPE = {
      "celebration": "digital_diaries",
      "digital_diaries": "digital_diaries",
      "amstelnest_ig": "amstel_nest",
      "ambrose_ig": "ambrose",
      "laparaiso_ig": "la_paraiso",
      "mountview_ig": "mount_view",
      "heavenlyvilla_ig": "heavenly_villa",
      "hillview_ig": "hill_view",
    };
    const aiBotType = IG_TO_AI_BOT_TYPE[botType] || "staycation";
    console.log(`[Instagram] Routing to AI Chatbot V2 (${aiBotType}) for user ${senderId}`);
    const aiResult = await chatbotService.processMessage(
      sessionId,
      userText,
      senderId,
      phoneNumberId,
      aiBotType,
      "instagram"
    );
    replyText = aiResult.reply || "";
    // If human mode was caught inside ChatbotService, don't send a reply
    if (aiResult.humanModeSkipped) {
      console.log(`[Instagram] Human mode caught by ChatbotService for ${sessionId} — no reply sent.`);
      if (io) io.emit("session_updated", await db.getSession(sessionId));
      return;
    }
    // Guard: if AI returned empty, use fallback instead of sending "Thank you for contacting Galaxia!"
    if (!replyText.trim()) {
      replyText = "Sorry, I couldn't process your request right now. Please try again or type 'human' to speak with our team.";
    }
    responseObj = { message: replyText, options: [] };
  } else {
    // Staycation Instagram Menu Bot (Unswitched)
    const choice = userText.toLowerCase();
    const isGreeting = ["hi", "hello", "hey", "start", "menu"].includes(choice);
    responseObj = isGreeting
      ? getMainMenu(botType)
      : getResponse(choice, sessionId, botType);

    replyText = responseObj.message || "";
    if (responseObj.link) {
      replyText += `\n\n🔗 ${responseObj.link}`;
    }
    if (responseObj.options && responseObj.options.length > 0) {
      replyText +=
        "\n\n" +
        responseObj.options
          .map((opt, i) => `${i + 1}. ${opt.label}`)
          .join("\n");
      replyText += "\n\n👇 Please select one of the options below to proceed:";
    }
  }

  // Check for Human mode template trigger
  if (userText.toLowerCase() === "human" || replyText.includes("shifted to Human mode")) {
    console.log(`[Instagram] User ${senderId} requested/triggered human support — enabling human mode.`);
    await db.setHumanMode(sessionId, true);
    if (io) {
      const updatedSession = await db.getSession(sessionId);
      io.emit("session_updated", updatedSession);
    }
  }

  // Check for Collaboration template trigger (Enables Human Mode & adds 'collab' tag)
  if (userText.toLowerCase() === "collab" || replyText.includes("interest in collaborating with us")) {
    console.log(`[Instagram] User ${senderId} requested/triggered collab — enabling human mode & tagging session.`);
    await db.setHumanMode(sessionId, true);
    const currentSession = await db.getSession(sessionId);
    const currentTags = currentSession?.tags || [];
    if (!currentTags.includes("collab")) {
      const newTags = [...currentTags, "collab"];
      await db.updateTags(sessionId, newTags);
    }
    if (io) {
      const updatedSession = await db.getSession(sessionId);
      io.emit("session_updated", updatedSession);
    }
  }

  // 6. Save bot reply to DB (only for non-AI menu bots)
  if (!isAiBot) {
    const savedBotMsg = await db.saveMessage(sessionId, "assistant", replyText, false);
    if (io) {
      io.emit("new_message", {
        sessionId,
        message: savedBotMsg,
        session: await db.getSession(sessionId),
      });
    }
  } else {
    if (io) io.emit("session_updated", await db.getSession(sessionId));
  }

  // 8. Send via Instagram Graph API (use the correct token for this bot)
  console.log(`[Instagram] Sending reply to ${senderId} via Instagram API (bot: ${botType})...`);
  // For menu bots, pass responseObj (has options for quick replies). For AI bots, send plain text.
  const igPayload = isAiBot
    ? { message: replyText, options: [] }
    : { message: replyText, options: responseObj?.options || [] };
  await sendInstagramReply(senderId, igPayload, botType, igToken);
}

/**
 * POST /instagram/webhook
 * Handle incoming Instagram DMs and send quick-reply responses.
 * Routes to the correct property bot based on recipient page ID.
 */
router.post("/webhook", async (req, res) => {
  try {
    // Always acknowledge receipt to Meta immediately
    res.sendStatus(200);
    console.log("[IG WEBHOOK] body:", JSON.stringify(req.body).substring(0, 500));

    // Collect and deduplicate all actionable events synchronously before any await
    const pendingEvents = [];
    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
    for (const entry of entries) {
      const messagingList = Array.isArray(entry?.messaging) ? entry.messaging : [];
      for (const messaging of messagingList) {
        if (!messaging) continue;

        const senderId = messaging.sender?.id;
        const recipientId = messaging.recipient?.id;
        if (!senderId) continue;

        // Ignore echo messages (messages sent BY the page, not TO the page)
        if (messaging.message?.is_echo) continue;

        // Get the user's choice from message text or quick_reply payload
        let userText = null;
        if (messaging.message?.quick_reply?.payload) {
          userText = messaging.message.quick_reply.payload;
        } else if (messaging.message?.text) {
          userText = messaging.message.text.trim();
        }

        if (!userText) continue;

        // Synchronous pre-await deduplication on mid (prevents concurrent dual-webhook & retry duplicates)
        const mid = messaging.message?.mid || messaging.postback?.mid;
        if (isDuplicateIgMid(mid)) {
          console.log(`[Instagram Dedup] Skipping duplicate mid ${mid} from ${senderId}`);
          continue;
        }

        pendingEvents.push({ messaging, userText, senderId, recipientId });
      }
    }

    for (const ev of pendingEvents) {
      try {
        await processInstagramMessagingEvent(ev.messaging, ev.userText, ev.senderId, ev.recipientId);
      } catch (eventErr) {
        console.error("Instagram messaging event error:", eventErr.response?.data || eventErr.message, eventErr.stack);
      }
    }
  } catch (err) {
    console.error("Instagram webhook error:", err.response?.data || err.message, err.stack);
  }
});

module.exports = createInstagramRouter;
