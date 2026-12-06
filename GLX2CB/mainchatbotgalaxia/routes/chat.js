const express = require("express");
const router = express.Router();
const chatbotService = require("../services/ai/ChatbotService");
const conversationService = require("../services/ai/ConversationService");
const db = require("../services/db");

/**
 * POST /chat
 *
 * Website chat widget endpoint.
 * Accepts: { user: string, choice?: string, message?: string, botType?: string, action?: string, phone?: string }
 * Returns: { message, options: [], sessionId, humanModeSkipped?, humanMode? }
 */
router.post("/", async (req, res) => {
  try {
    const { user, choice, message, botType = "staycation", action, phone } = req.body;

    if (!user) {
      return res.status(400).json({ error: "Missing 'user' field." });
    }

    // Map legacy botTypes
    let mappedBotType = botType || "staycation";
    if (mappedBotType === "celebration") mappedBotType = "digital_diaries";

    const cleanSessionId = conversationService.getIsolatedSessionId(user, mappedBotType);

    if (action === "human_escalate") {
      const rawPhone = String(phone || message || choice || "").trim();
      if (!rawPhone) {
        return res.status(400).json({ error: "Phone number is required for human escalation." });
      }

      const userMsgText = message && String(message).trim() ? String(message).trim() : rawPhone;
      console.log(`[ChatRoute] Human escalation for session=${cleanSessionId}, botType=${mappedBotType}`);

      await db.getOrCreateSession(cleanSessionId, user, "widget_id", mappedBotType, "widget");
      await db.saveMessage(cleanSessionId, "user", userMsgText, false);
      await db.escalateWidgetSession(cleanSessionId, rawPhone);

      const confirmMsg = "✅ Thank you! Our team will connect with you shortly.";
      await db.saveMessage(cleanSessionId, "assistant", confirmMsg, false);

      return res.json({
        message: confirmMsg,
        options: [],
        sessionId: cleanSessionId,
        humanMode: true
      });
    }

    const userInput = message || choice || "";
    if (!userInput.trim()) {
      return res.json({
        message: "Hello! How can I assist you with Galaxia Resorts or Digital Diaries bookings today?",
        options: [],
        sessionId: cleanSessionId,
        humanModeSkipped: false
      });
    }

    console.log(`[ChatRoute] Processing message for user=${user}, botType=${mappedBotType}: "${userInput}"`);

    // Call ChatbotService
    const result = await chatbotService.processMessage(
      user,               // sessionId
      userInput,          // text
      user,               // customerPhone
      "widget_id",        // phoneNumberId
      mappedBotType,      // botType
      "widget"            // platform
    );

    const humanModeSkipped = !!result.humanModeSkipped;

    return res.json({
      message: humanModeSkipped ? null : result.reply,
      options: [],
      sessionId: result.sessionId || cleanSessionId,
      humanModeSkipped,
      latency: result.latency,
      cost: result.cost,
      cached: result.cached,
      tokenUsage: result.tokenUsage,
      promptTokens: result.tokenUsage?.prompt_tokens ?? 0,
      completionTokens: result.tokenUsage?.completion_tokens ?? 0,
      totalTokens: result.tokenUsage?.total_tokens ?? 0
    });

  } catch (err) {
    console.error("Chat route error:", err.message);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

module.exports = router;