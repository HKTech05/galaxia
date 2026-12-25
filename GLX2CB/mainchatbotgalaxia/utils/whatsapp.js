/**
 * WhatsApp message sender helpers
 * Uses WhatsApp Cloud API to send text, interactive buttons, and list messages.
 */

const axios = require("axios");

const OTP_PHONE_ID = "1015208551685641";

function getCreds(botType, fallbackPhoneId) {
  const amstelPhoneId = process.env.WHATSAPP_AMSTELNEST_PHONE_ID || "1265812873275552";
  const ambrosePhoneId = process.env.WHATSAPP_AMBROSE_PHONE_ID || "1413924248459417";
  const ddPhoneId = process.env.WHATSAPP_CELEBRATION_PHONE_ID || process.env.WHATSAPP_PHONE_ID || "1117204771469353";

  let phoneId = fallbackPhoneId ? String(fallbackPhoneId) : "";
  if (phoneId === OTP_PHONE_ID) {
    throw new Error("[WhatsApp] Refusing to send chatbot message from OTP phone number ID.");
  }

  let token = process.env.WHATSAPP_TOKEN;
  const cleanType = String(botType || "").toLowerCase();

  if (phoneId === amstelPhoneId || cleanType === "amstel_nest" || cleanType === "amstel" || cleanType === "bot2") {
    phoneId = phoneId || amstelPhoneId;
    token = process.env.WHATSAPP_AMSTELNEST_TOKEN || token;
  } else if (
    phoneId === ambrosePhoneId ||
    cleanType === "staycation" ||
    cleanType === "bot3" ||
    cleanType === "ambrose"
  ) {
    phoneId = phoneId || ambrosePhoneId;
    token = process.env.WHATSAPP_AMBROSE_TOKEN || process.env.WHATSAPP_STAYCATION_TOKEN || token;
  } else if (
    phoneId === ddPhoneId ||
    cleanType === "celebration" ||
    cleanType === "digital_diaries" ||
    cleanType === "bot1"
  ) {
    phoneId = phoneId || ddPhoneId;
    token = process.env.WHATSAPP_CELEBRATION_TOKEN || token;
  } else {
    phoneId = phoneId || process.env.WHATSAPP_STAYCATION_PHONE_ID || process.env.WHATSAPP_PHONE_ID;
    token = process.env.WHATSAPP_STAYCATION_TOKEN || token;
  }

  if (!phoneId || !token) {
    throw new Error(`[WhatsApp] Missing credentials for botType=${botType}, phoneId=${phoneId}`);
  }

  return {
    phoneId,
    url: `https://graph.facebook.com/v21.0/${phoneId}/messages`,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    }
  };
}

/**
 * Send a plain text message.
 */
async function sendText(to, text, creds) {
  console.log(`[WA-API] sendText to=${to}, url=${creds.url}, textLen=${text.length}`);
  const resp = await axios.post(creds.url, {
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: { body: text }
  }, { headers: creds.headers });
  console.log(`[WA-API] sendText response:`, JSON.stringify(resp.data));
}

/**
 * Send interactive button message (max 3 buttons).
 * Falls back to text-only if image header fails.
 */
async function sendButtons(to, bodyText, buttons, creds, imageUrl = null) {
  const rows = buttons.slice(0, 3).map((btn, i) => ({
    type: "reply",
    reply: { id: btn.value, title: btn.label.substring(0, 20) }
  }));

  const payload = {
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: bodyText },
      action: { buttons: rows }
    }
  };

  if (imageUrl) {
    payload.interactive.header = {
      type: "image",
      image: { link: imageUrl }
    };
  }

  try {
    await axios.post(creds.url, payload, { headers: creds.headers });
  } catch (err) {
    if (imageUrl) {
      console.error("[WhatsApp] Image header failed, falling back to text-only:", err.response?.data || err.message);
      delete payload.interactive.header;
      await axios.post(creds.url, payload, { headers: creds.headers });
    } else {
      throw err;
    }
  }
}

/**
 * Send interactive list message (for 4+ options, max 10).
 */
async function sendList(to, bodyText, buttonLabel, options, creds) {
  const rows = options.slice(0, 10).map(opt => ({
    id: opt.value,
    title: opt.label.substring(0, 24),
    description: opt.description ? opt.description.substring(0, 72) : ""
  }));

  console.log(`[WA-API] sendList to=${to}, rows=${rows.length}`);
  const resp = await axios.post(creds.url, {
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: bodyText },
      action: {
        button: buttonLabel.substring(0, 20),
        sections: [{ title: "Options", rows }]
      }
    }
  }, { headers: creds.headers });
  console.log(`[WA-API] sendList response:`, JSON.stringify(resp.data));
}

/**
 * Send an image message.
 * Falls back to text if sending image fails.
 */
async function sendImage(to, imageUrl, caption, creds) {
  try {
    await axios.post(creds.url, {
      messaging_product: "whatsapp",
      to,
      type: "image",
      image: { link: imageUrl, caption: caption || "" }
    }, { headers: creds.headers });
  } catch (err) {
    console.error("[WhatsApp] sendImage failed, falling back to text:", err.response?.data || err.message);
    if (caption) {
      await sendText(to, caption, creds);
    }
  }
}

/**
 * Send the full chatbot response via WhatsApp.
 */
async function sendChatResponse(to, response, botType = "staycation", phoneId = "") {
  const creds = getCreds(botType, phoneId);
  const opts = response.options || [];
  const imageUrl = response.image;
  let msgText = response.message || "";

  if (response.link) {
    msgText += `\n\n🔗 ${response.link}`;
  }

  if (opts.length === 0) {
    // No options: Just image (if any) and text
    if (imageUrl) {
      await sendImage(to, imageUrl, msgText, creds);
    } else {
      await sendText(to, msgText, creds);
    }
  } else if (opts.length <= 3) {
    // 1-3 options: Buttons. Use image in header if present.
    await sendButtons(to, msgText, opts, creds, imageUrl);
  } else {
    // 4+ options: List. Image must be separate (Headers don't support image in List messages)
    if (imageUrl) {
      await sendImage(to, imageUrl, "", creds);
    }
    await sendList(to, msgText, "Choose an option", opts, creds);
  }
}

module.exports = { getCreds, sendChatResponse, sendText };
