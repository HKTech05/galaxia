require("dotenv").config();
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const rateLimit = require("express-rate-limit");
const cors = require("cors");
const path = require("path");
const chatRoute = require("./routes/chat");
const createInstagramRouter = require("./routes/instagram");
const adminRoute = require("./routes/admin");
const { getResponse, getMainMenu } = require("./services/menuEngine");
const { sendChatResponse } = require("./utils/whatsapp");
const { createMessageDeduplicator } = require("./utils/messageDedup");
const db = require("./services/db");
const chatbotService = require("./services/ai/ChatbotService");
const axios = require("axios");
const fs = require("fs");
const admin = require("firebase-admin");

// Synchronous pre-await deduplicator for WhatsApp message IDs (blocks Meta/Vercel retry duplicates)
const isDuplicateWaMessage = createMessageDeduplicator({ ttlMs: 10 * 60 * 1000, maxEntries: 10000 });

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 4000;

/* =========================
   FEATURE FLAGS
========================= */
// Set to true when you have a real Meta access token and phone number ID
const WHATSAPP_LIVE = true;

/* =========================
   SOCKET.IO
========================= */
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

io.on("connection", (socket) => {
  console.log(`[Socket.IO] Client connected: ${socket.id}`);
  socket.on("disconnect", () => {
    console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
  });
});

/* =========================
   PUSH NOTIFICATIONS (Firebase Admin SDK + Expo Push API)
   Android: FCM with 'tag' field for notification grouping
   iOS: Expo Push API with 'collapseId' for notification grouping
========================= */
const PUSH_TOKENS_FILE = path.join(__dirname, "push_tokens.json");
// Initialize Firebase Admin with service account
const SERVICE_ACCOUNT_FILE = path.join(__dirname, "firebase-service-account.json");
try {
  if (fs.existsSync(SERVICE_ACCOUNT_FILE)) {
    admin.initializeApp({
      credential: admin.credential.cert(require(SERVICE_ACCOUNT_FILE)),
    });
    console.log("[Firebase] Admin SDK initialized successfully");
  } else {
    console.warn("[Firebase] No service account file found at", SERVICE_ACCOUNT_FILE);
    console.warn("[Firebase] Push notifications will NOT work. Copy your Firebase service account JSON to:", SERVICE_ACCOUNT_FILE);
  }
} catch (e) {
  console.error("[Firebase] Failed to initialize:", e.message);
}
// Load tokens from file (survives PM2 restarts)
// Structure: { username: { tokens: [{token, platform}...], role: "...", assignedNumbers: [...] } }
let pushTokens = new Map();
try {
  if (fs.existsSync(PUSH_TOKENS_FILE)) {
    const saved = JSON.parse(fs.readFileSync(PUSH_TOKENS_FILE, "utf8"));
    for (const [user, data] of Object.entries(saved)) {
      if (Array.isArray(data)) {
        pushTokens.set(user, { tokens: data.map(t => ({ token: t, platform: "android" })), role: "", assignedNumbers: [] });
      } else if (data.tokens && Array.isArray(data.tokens) && data.tokens.length > 0 && typeof data.tokens[0] === "string") {
        pushTokens.set(user, { tokens: data.tokens.map(t => ({ token: t, platform: "android" })), role: data.role || "", assignedNumbers: data.assignedNumbers || [] });
      } else {
        pushTokens.set(user, { tokens: data.tokens || [], role: data.role || "", assignedNumbers: data.assignedNumbers || [] });
      }
    }
    console.log(`[Push] Loaded ${pushTokens.size} user(s) from push_tokens.json`);
  }
} catch (e) {
  console.log("[Push] No saved tokens found, starting fresh");
}
function savePushTokens() {
  try {
    const obj = {};
    for (const [user, data] of pushTokens) {
      obj[user] = { tokens: data.tokens || [], role: data.role || "", assignedNumbers: data.assignedNumbers || [] };
    }
    fs.writeFileSync(PUSH_TOKENS_FILE, JSON.stringify(obj, null, 2));
  } catch (e) {
    console.error("[Push] Failed to save tokens:", e.message);
  }
}
// Phone number ID → assignedNumbers key mapping
const PHONE_ID_TO_KEY = {
  "1117204771469353": "digital_diaries",
  "1265812873275552": "wa_amstelnest",
  "1413924248459417": "wa_staycation",
  "instagram": "dd_instagram",
  "website": "website",
  "ig_ambrose": "ig_ambrose",
  "ig_amstelnest": "ig_amstelnest",
  "ig_laparaiso": "ig_laparaiso",
  "ig_mountview": "ig_mountview",
  "ig_heavenlyvilla": "ig_heavenlyvilla",
  "ig_hillview": "ig_hillview",
};
// In-memory unread message tracker for notification stacking
const unreadMsgTracker = new Map();
function trackUnreadMessage(sessionId, messageText) {
  if (!unreadMsgTracker.has(sessionId)) unreadMsgTracker.set(sessionId, []);
  unreadMsgTracker.get(sessionId).push(messageText);
}
function clearUnreadTracker(sessionId) {
  unreadMsgTracker.delete(sessionId);
}
// Send push notification — routes per platform
async function sendPushNotifications(title, body, sessionId, phoneNumberId) {
  const botKey = PHONE_ID_TO_KEY[phoneNumberId] || phoneNumberId || null;
  // Collect eligible tokens filtered by role/assignedNumbers
  const androidTokens = [];
  const iosTokens = [];
  for (const [username, userData] of pushTokens) {
    const role = userData.role || "";
    const assigned = userData.assignedNumbers || [];
    const isGlobal = role === "owner" || role === "developer" || role === "test_viewer";
    if (isGlobal || !botKey || assigned.includes(botKey)) {
      for (const entry of (userData.tokens || [])) {
        if (entry.platform === "ios") {
          iosTokens.push({ token: entry.token, username });
        } else {
          androidTokens.push({ token: entry.token, username });
        }
      }
    }
  }
  if (androidTokens.length === 0 && iosTokens.length === 0) {
    console.log(`[Push] No eligible tokens for bot ${botKey} — skipping`);
    return;
  }
  // Build stacked notification body from in-memory tracker
  const msgs = unreadMsgTracker.get(sessionId) || [body];
  let notifTitle = title;
  let notifBody = body;
  if (msgs.length > 1) {
    notifBody = msgs.join("\n");
    notifTitle = `${title} (${msgs.length})`;
  } else if (msgs.length === 1) {
    notifBody = msgs[0];
  }
  let successCount = 0;
  let cleaned = false;
  // ── Android: Firebase Admin SDK (with tag for notification grouping) ──
  if (androidTokens.length > 0 && admin.apps.length) {
    for (const { token, username } of androidTokens) {
      try {
        await admin.messaging().send({
          token: token,
          notification: { title: notifTitle, body: notifBody },
          android: {
            priority: "high",
            notification: {
              tag: sessionId,
              channelId: "chat-messages",
              sound: "default",
            },
          },
          data: { sessionId, type: "chat_message" },
        });
        successCount++;
      } catch (err) {
        if (err.code === "messaging/registration-token-not-registered" ||
            err.code === "messaging/invalid-registration-token") {
          console.log(`[Push] Removing invalid Android token for ${username}`);
          if (pushTokens.has(username)) {
            const ud = pushTokens.get(username);
            ud.tokens = (ud.tokens || []).filter(t => t.token !== token);
          }
          cleaned = true;
        } else {
          console.error(`[Push] FCM error:`, err.code || err.message);
        }
      }
    }
  }
  // ── iOS: Expo Push API (with collapseId for notification grouping) ──
  if (iosTokens.length > 0) {
    const expoMessages = iosTokens.map(({ token }) => ({
      to: token,
      sound: "default",
      title: notifTitle,
      body: notifBody,
      data: { sessionId, type: "chat_message" },
      priority: "high",
      collapseId: sessionId,
    }));
    try {
      const chunks = [];
      for (let i = 0; i < expoMessages.length; i += 100) {
        chunks.push(expoMessages.slice(i, i + 100));
      }
      for (const chunk of chunks) {
        const response = await axios.post("https://exp.host/--/api/v2/push/send", chunk, {
          headers: { "Accept": "application/json", "Content-Type": "application/json" },
        });
        const result = response.data;
        if (result.data) {
          result.data.forEach((receipt, idx) => {
            if (receipt.status === "ok") {
              successCount++;
            } else if (receipt.status === "error" && receipt.details?.error === "DeviceNotRegistered") {
              const badToken = chunk[idx].to;
              for (const [, ud] of pushTokens) {
                ud.tokens = (ud.tokens || []).filter(t => t.token !== badToken);
              }
              cleaned = true;
            }
          });
        }
      }
    } catch (err) {
      console.error("[Push] Expo API error:", err.message);
    }
  }
  if (cleaned) savePushTokens();
  const total = androidTokens.length + iosTokens.length;
  console.log(`[Push] Sent ${successCount}/${total} (${androidTokens.length} android, ${iosTokens.length} ios) for bot=${botKey} — ${msgs.length} msg(s) stacked`);
}
app.set("trust proxy", 1);
app.use(express.json());
app.use(cors());
// Push token registration endpoint
app.post(["/api/push-tokens", "/bot/api/push-tokens"], (req, res) => {
  const { token, username, platform, role, assignedNumbers } = req.body;
  if (!token) return res.status(400).json({ error: "Token required" });
  const user = username || "anonymous";
  if (!pushTokens.has(user)) {
    pushTokens.set(user, { tokens: [], role: role || "", assignedNumbers: assignedNumbers || [] });
  }
  const userData = pushTokens.get(user);
  userData.tokens = (userData.tokens || []).filter(t => t.token !== token);
  userData.tokens.push({ token, platform: platform || "android" });
  userData.role = role || userData.role || "";
  userData.assignedNumbers = assignedNumbers || userData.assignedNumbers || [];
  savePushTokens();
  console.log(`[Push] Token registered for ${user} (role=${userData.role}, bots=${userData.assignedNumbers.length}, platform=${platform || "unknown"})`);
  res.json({ success: true });
});
// Push token unregister endpoint — called on logout
app.delete(["/api/push-tokens", "/bot/api/push-tokens"], (req, res) => {
  const { token, username } = req.body;
  if (token) {
    for (const [, userData] of pushTokens) {
      userData.tokens = (userData.tokens || []).filter(t => t.token !== token);
    }
  } else if (username) {
    pushTokens.delete(username);
  }
  savePushTokens();
  console.log(`[Push] Token unregistered: user=${username || "any"}, token=${token ? token.substring(0, 20) + "..." : "all"}`);
  res.json({ success: true });
});
// Push notification test endpoint
app.get(["/api/push-test", "/bot/api/push-test"], async (req, res) => {
  const tokenCount = [...pushTokens.values()].reduce((sum, ud) => sum + (ud.tokens ? ud.tokens.length : 0), 0);
  const tokenList = {};
  for (const [user, ud] of pushTokens) {
    tokenList[user] = { tokens: ud.tokens || [], role: ud.role, assignedNumbers: ud.assignedNumbers };
  }
  try {
    await sendPushNotifications("🔔 Push Test", "If you see this, push notifications work!", "test", null);
    res.json({ success: true, tokenCount, tokens: tokenList, message: "Test push sent" });
  } catch (err) {
    res.json({ success: false, tokenCount, tokens: tokenList, error: err.message });
  }
});

/* =========================
   RATE LIMITER
========================= */
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { error: "Too many requests, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/chat", limiter);
app.use("/chat", chatRoute);
app.use("/instagram", createInstagramRouter(io, sendPushNotifications, trackUnreadMessage));
app.use("/api/admin/ai", adminRoute);

app.use("/widget", express.static(path.join(__dirname, "widget")));
app.use("/public", express.static(path.join(__dirname, "public")));

app.get("/api/menu", (req, res) => {
  const menuPath = path.join(__dirname, "public", "menu_items.json");
  if (require("fs").existsSync(menuPath)) {
    return res.sendFile(menuPath);
  }
  return res.status(404).json({ error: "Menu file not found." });
});

/* =========================
   ROOT & TEST INTERFACE
========================= */
app.get("/", (req, res) => {
  const testHtml = path.join(__dirname, "widget", "test.html");
  if (require("fs").existsSync(testHtml)) {
    return res.sendFile(testHtml);
  }
  res.send("<h1>Galaxia Chatbot V2 Running</h1>");
});

/* =========================
   WHATSAPP VERIFICATION
========================= */
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === process.env.VERIFY_TOKEN) {
    console.log("WhatsApp webhook verified.");
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

/* =========================
   INCOMING WHATSAPP MESSAGE
========================= */
async function processWhatsAppMessage(message, phoneId, userText) {
  const from = message.from; // e.g. "919876543210"

  // Route by phone_number_id: Amstel Nest WA, Ambrose WA, or Digital Diaries WA
  const AMSTEL_NEST_PHONE_ID = process.env.WHATSAPP_AMSTELNEST_PHONE_ID || "1265812873275552";
  const AMBROSE_PHONE_ID = process.env.WHATSAPP_AMBROSE_PHONE_ID || "1413924248459417";
  const isAmstelNest = phoneId === AMSTEL_NEST_PHONE_ID;
  const isStaycationWA = phoneId === AMBROSE_PHONE_ID;
  const botType = isAmstelNest ? "amstel_nest" : isStaycationWA ? "staycation" : "celebration";
  const sessionId = isAmstelNest ? `wa_an_${from}` : isStaycationWA ? `wa_stc_${from}` : `wa_${from}`;

  console.log(`[WhatsApp] Message from ${from}: "${userText}"`);

  // 1. Get or create session
  let session = await db.getOrCreateSession(sessionId, from, phoneId, botType, "whatsapp");

  const isAiBot = botType === "celebration" || botType === "digital_diaries" || botType === "amstel_nest" || botType === "staycation";

  // 2. Save user message to DB (only for non-AI menu bots, since ChatbotService handles AI bot saves)
  let savedUserMsg = null;
  if (!isAiBot) {
    savedUserMsg = await db.saveMessage(sessionId, "user", userText, false);
  }

  // Emit user message to ALL connected clients (mobile app + web dashboard)
  // This fires for ALL bot types so the mobile app can cache the customer's text for notifications
  io.emit("new_message", {
    sessionId,
    message: savedUserMsg || { role: "user", message: userText, session_id: sessionId, created_at: new Date().toISOString() },
    session: await db.getSession(sessionId),
  });

  // Push notification to mobile app (works even when app is completely closed)
  const pushSession = await db.getSession(sessionId);
  const pushName = pushSession?.display_name || pushSession?.customer_phone || from;
  trackUnreadMessage(sessionId, userText);
  sendPushNotifications(pushName, userText, sessionId, phoneId);

  // 4. Check if human mode is active — re-read from DB to avoid stale state
  session = await db.getSession(sessionId) || session;
  if (session.is_human_active) {
    console.log(`[WhatsApp] Human mode active for ${sessionId} — skipping bot reply.`);
    // For AI bots, save user message so admin sees it (ChatbotService won't run)
    if (isAiBot) {
      savedUserMsg = await db.saveMessage(sessionId, "user", userText, false);
    }
    return;
  }

  // 5. Generate bot reply
  let replyText = "";
  let responseObj = null;

  if (isAiBot) {
    // AI Chatbot V2 — route to correct bot type
    const WA_TO_AI_BOT_TYPE = {
      "amstel_nest": "amstel_nest",
      "staycation": "staycation",
      "celebration": "digital_diaries",
      "digital_diaries": "digital_diaries",
    };
    const aiBotType = WA_TO_AI_BOT_TYPE[botType] || "digital_diaries";
    console.log(`[WhatsApp] Routing to AI Chatbot V2 (${aiBotType}) for ${from}`);

    const aiResult = await chatbotService.processMessage(
      sessionId,
      userText,
      from,
      phoneId,
      aiBotType,
      "whatsapp"
    );
    // If human mode was caught inside ChatbotService, don't send a reply
    if (aiResult.humanModeSkipped) {
      console.log(`[WhatsApp] Human mode caught by ChatbotService for ${sessionId} — no reply sent.`);
      io.emit("session_updated", await db.getSession(sessionId));
      return;
    }
    replyText = aiResult.reply || "";
    responseObj = { message: replyText, options: [] };
  } else {
    // Staycation Menu Bot (Unswitched)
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
    }
  }

  // Check for Human mode template trigger
  if (userText.toLowerCase() === "human" || replyText.includes("shifted to Human mode")) {
    console.log(`[WhatsApp] User ${from} requested/triggered human support — enabling human mode.`);
    await db.setHumanMode(sessionId, true);
    const updatedSession = await db.getSession(sessionId);
    io.emit("session_updated", updatedSession);
  }

  // Check for Collaboration template trigger (Enables Human Mode & adds 'collab' tag)
  if (userText.toLowerCase() === "collab" || replyText.includes("interest in collaborating with us")) {
    console.log(`[WhatsApp] User ${from} requested/triggered collab — enabling human mode & tagging session.`);
    await db.setHumanMode(sessionId, true);
    const currentSession = await db.getSession(sessionId);
    const currentTags = currentSession?.tags || [];
    if (!currentTags.includes("collab")) {
      const newTags = [...currentTags, "collab"];
      await db.updateTags(sessionId, newTags);
    }
    const updatedSession = await db.getSession(sessionId);
    io.emit("session_updated", updatedSession);
  }

  // 6. Save bot reply to DB (only for non-AI menu bots)
  if (!isAiBot) {
    const savedBotMsg = await db.saveMessage(sessionId, "assistant", replyText, false);
    io.emit("new_message", {
      sessionId,
      message: savedBotMsg,
      session: await db.getSession(sessionId),
    });
  } else {
    // Emit update so dashboard refreshes for AI bot reply
    io.emit("session_updated", await db.getSession(sessionId));
  }

  // 8. Send via WhatsApp API (only if live)
  if (WHATSAPP_LIVE) {
    console.log(`[WhatsApp] Sending reply to ${from} via Meta API...`);
    try {
      await sendChatResponse(from, responseObj || { message: replyText, options: [] }, botType, phoneId);
      console.log(`[WhatsApp] ✅ Reply sent successfully to ${from}`);
    } catch (sendErr) {
      console.error(`[WhatsApp] ❌ Failed to send reply to ${from}:`, sendErr.response?.status, sendErr.response?.data || sendErr.message);
    }
  } else {
    console.log(`[WhatsApp] WHATSAPP_LIVE=false — skipping Meta API send.`);
  }
}

app.post("/webhook", async (req, res) => {
  try {
    console.log("[WEBHOOK DEBUG] body:", JSON.stringify(req.body).substring(0, 500));
    const entry = req.body.entry?.[0];

    /* ── Instagram DMs arrive here too (same Meta App) ──
       Instagram payloads have entry.messaging[], WhatsApp has entry.changes[].
       Detect and forward to the Instagram handler. */
    if (entry?.messaging && !entry?.changes) {
      // Forward to Instagram webhook handler by re-dispatching internally
      req.url = "/instagram/webhook";
      return app.handle(req, res);
    }

    // Always acknowledge receipt to Meta
    res.sendStatus(200);

    // Collect and deduplicate all actionable WhatsApp messages synchronously before any await
    const pendingMessages = [];
    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
    for (const waEntry of entries) {
      const changesList = Array.isArray(waEntry?.changes) ? waEntry.changes : [];
      for (const changes of changesList) {
        const messages = Array.isArray(changes?.value?.messages) ? changes.value.messages : [];
        const phoneId = changes?.value?.metadata?.phone_number_id || "1117204771469353";

        if (phoneId === "1015208551685641") {
          if (messages.length > 0) {
            console.log(`[WhatsApp] Message received on Galaxia OTP bot (${phoneId}) — skipping logging and auto-reply.`);
          }
          continue;
        }

        for (const message of messages) {
          if (!message) continue;

          let userText = "";
          if (message.type === "text") {
            userText = message.text?.body?.trim() || "";
          } else if (message.type === "interactive") {
            if (message.interactive.type === "button_reply") {
              userText = message.interactive.button_reply.id;
            } else if (message.interactive.type === "list_reply") {
              userText = message.interactive.list_reply.id;
            }
          } else {
            continue; // Unhandled message type
          }

          if (!userText) continue;

          // Synchronous pre-await deduplication on wamid (prevents Meta/Vercel retry duplicates)
          if (isDuplicateWaMessage(message.id)) {
            console.log(`[WhatsApp Dedup] Skipping duplicate wamid ${message.id} from ${message.from}`);
            continue;
          }

          pendingMessages.push({ message, phoneId, userText });
        }
      }
    }

    for (const item of pendingMessages) {
      try {
        await processWhatsAppMessage(item.message, item.phoneId, item.userText);
      } catch (msgErr) {
        console.error("WhatsApp message processing error:", msgErr.message, msgErr.stack);
      }
    }
  } catch (err) {
    console.error("WhatsApp webhook error:", err.message, err.stack);
  }
});

/* ===========================================================
   DASHBOARD REST APIs
   =========================================================== */

/**
 * GET /api/chats
 * List all chat sessions. Optional ?phone_number_id=xxx filter.
 */
app.get("/api/chats", async (req, res) => {
  try {
    const { phone_number_id } = req.query;
    const chats = await db.getChats(phone_number_id || null);
    res.json(chats);
  } catch (err) {
    console.error("GET /api/chats error:", err.message);
    res.status(500).json({ error: "Failed to fetch chats" });
  }
});

/**
 * GET /api/chats/:sessionId
 * Get all messages for a session + session metadata.
 */
app.get("/api/chats/:sessionId", async (req, res) => {
  try {
    const { sessionId } = req.params;
    const [session, messages] = await Promise.all([
      db.getSession(sessionId),
      db.getChatMessages(sessionId),
    ]);

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    res.json({ session, messages });
  } catch (err) {
    console.error("GET /api/chats/:sessionId error:", err.message);
    res.status(500).json({ error: "Failed to fetch chat" });
  }
});

/**
 * POST /api/chats/:sessionId/send
 * Admin sends a human message from the dashboard.
 */
app.post("/api/chats/:sessionId/send", async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ error: "Message is required" });
    }

    const session = await db.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    // Save admin message
    const savedMsg = await db.saveMessage(sessionId, "assistant", message.trim(), true);

    // Emit to dashboard
    io.emit("new_message", {
      sessionId,
      message: savedMsg,
      session: await db.getSession(sessionId),
    });

    // Send via the appropriate platform API
    if (session.platform === "instagram") {
      // Instagram session — send via Instagram Graph API
      const { sendInstagramText } = require("./utils/instagram");
      // Determine the correct token for this bot type
      const igTokenMap = {
        ambrose_ig: process.env.IG_TOKEN_AMBROSE,
        amstelnest_ig: process.env.IG_TOKEN_AMSTELNEST,
        laparaiso_ig: process.env.IG_TOKEN_LAPARAISO,
        mountview_ig: process.env.IG_TOKEN_MOUNTVIEW,
        heavenlyvilla_ig: process.env.IG_TOKEN_HEAVENLYVILLA,
        hillview_ig: process.env.IG_TOKEN_HILLVIEW,
      };
      const igToken = igTokenMap[session.bot_type] || process.env.INSTAGRAM_TOKEN;
      console.log(`[Admin Send] Sending to Instagram user ${session.customer_phone} (bot: ${session.bot_type})`);
      await sendInstagramText(session.customer_phone, message.trim(), igToken);
    } else if (session.platform === "widget" || session.platform === "website" || session.phone_number_id === "widget_id") {
      // Website widget session — already saved to chat_messages & emitted via io.emit("new_message")
      console.log(`[Admin Send] Website widget reply saved for ${sessionId}`);
    } else if (WHATSAPP_LIVE) {
      // WhatsApp session — send via WhatsApp Cloud API (unchanged)
      const { sendChatResponse } = require("./utils/whatsapp");
      // Use the correct phone ID based on bot_type
      const botPhoneIds = {
        "amstel_nest": process.env.WHATSAPP_AMSTELNEST_PHONE_ID || "1265812873275552",
        "staycation": process.env.WHATSAPP_AMBROSE_PHONE_ID || "1413924248459417",
      };
      const phoneId = botPhoneIds[session.bot_type] || process.env.WHATSAPP_PHONE_ID || session.phone_number_id;
      console.log(`[Admin Send] Sending to ${session.customer_phone} via phone_id=${phoneId}`);
      await sendChatResponse(
        session.customer_phone,
        { message: message.trim(), options: [] },
        session.bot_type || "celebration",
        phoneId
      );
    }

    res.json(savedMsg);
  } catch (err) {
    console.error("POST /api/chats/:sessionId/send error:", err.message);
    res.status(500).json({ error: "Failed to send message" });
  }
});

/**
 * PATCH /api/chats/:sessionId/mode
 * Toggle bot/human mode.
 */
app.patch("/api/chats/:sessionId/mode", async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { is_human_active } = req.body;

    const updated = await db.setHumanMode(sessionId, !!is_human_active);
    if (!updated) {
      return res.status(404).json({ error: "Session not found" });
    }

    io.emit("session_updated", updated);
    res.json(updated);
  } catch (err) {
    console.error("PATCH /api/chats/:sessionId/mode error:", err.message);
    res.status(500).json({ error: "Failed to update mode" });
  }
});

/**
 * PATCH /api/chats/:sessionId/tags
 * Update tags for a session.
 */
app.patch("/api/chats/:sessionId/tags", async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { tags } = req.body;

    if (!Array.isArray(tags)) {
      return res.status(400).json({ error: "Tags must be an array" });
    }

    const updated = await db.updateTags(sessionId, tags);
    if (!updated) {
      return res.status(404).json({ error: "Session not found" });
    }

    io.emit("session_updated", updated);
    res.json(updated);
  } catch (err) {
    console.error("PATCH /api/chats/:sessionId/tags error:", err.message);
    res.status(500).json({ error: "Failed to update tags" });
  }
});

/**
 * PATCH /api/chats/:sessionId/read
 * Mark session as read.
 */
app.patch("/api/chats/:sessionId/read", async (req, res) => {
  try {
    const { sessionId } = req.params;
    await db.markRead(sessionId);
    clearUnreadTracker(sessionId);

    const updated = await db.getSession(sessionId);
    io.emit("session_updated", updated);
    res.json({ success: true });
  } catch (err) {
    console.error("PATCH /api/chats/:sessionId/read error:", err.message);
    res.status(500).json({ error: "Failed to mark read" });
  }
});

/* =========================
   START SERVER
========================= */
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Socket.IO enabled.`);
  console.log(`Dashboard APIs: http://localhost:${PORT}/api/chats`);
  console.log(`WhatsApp Live: ${WHATSAPP_LIVE}`);
  console.log(`Test widget: http://localhost:${PORT}/widget/index.html`);
});
