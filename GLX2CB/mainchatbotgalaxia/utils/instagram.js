const axios = require("axios");

const IG_BOT_CONFIG = {
  ambrose_ig: { pageIdEnv: "IG_ACCOUNT_ID_AMBROSE", tokenEnv: "IG_TOKEN_AMBROSE", phoneNumberId: "ig_ambrose" },
  amstelnest_ig: { pageIdEnv: "IG_ACCOUNT_ID_AMSTELNEST", tokenEnv: "IG_TOKEN_AMSTELNEST", phoneNumberId: "ig_amstelnest" },
  laparaiso_ig: { pageIdEnv: "IG_ACCOUNT_ID_LAPARAISO", tokenEnv: "IG_TOKEN_LAPARAISO", phoneNumberId: "ig_laparaiso" },
  mountview_ig: { pageIdEnv: "IG_ACCOUNT_ID_MOUNTVIEW", tokenEnv: "IG_TOKEN_MOUNTVIEW", phoneNumberId: "ig_mountview" },
  heavenlyvilla_ig: { pageIdEnv: "IG_ACCOUNT_ID_HEAVENLYVILLA", tokenEnv: "IG_TOKEN_HEAVENLYVILLA", phoneNumberId: "ig_heavenlyvilla" },
  hillview_ig: { pageIdEnv: "IG_ACCOUNT_ID_HILLVIEW", tokenEnv: "IG_TOKEN_HILLVIEW", phoneNumberId: "ig_hillview" },
};

function getBotTypeForPage(recipientPageId) {
  const pageId = recipientPageId?.toString();
  if (pageId) {
    for (const [botType, cfg] of Object.entries(IG_BOT_CONFIG)) {
      const configuredId = process.env[cfg.pageIdEnv];
      if (configuredId && configuredId === pageId) {
        return botType;
      }
    }
  }
  return "celebration";
}

function getPhoneNumberIdForBot(botType) {
  return IG_BOT_CONFIG[botType]?.phoneNumberId || "instagram";
}

function getTokenForBot(botType) {
  const tokenEnv = IG_BOT_CONFIG[botType]?.tokenEnv;
  return (tokenEnv && process.env[tokenEnv]) || process.env.INSTAGRAM_TOKEN;
}

// Instagram Graph API enforces a 1,000-byte/char limit on message.text.
// 900 leaves safe headroom for multi-byte UTF-8 characters (₹, emojis, Hindi).
const MAX_IG_BYTES = 900;
const CHUNK_SEND_DELAY_MS = 200;

const graphemeSegmenter =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function segmentGraphemes(str) {
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(str), (s) => s.segment);
  }
  return Array.from(str);
}

function fitsLimit(str, maxBytes) {
  return str.length <= maxBytes && Buffer.byteLength(str, "utf8") <= maxBytes;
}

function truncateSafeChars(str, maxCodeUnits) {
  let out = "";
  for (const unit of segmentGraphemes(str)) {
    if (out.length + unit.length > maxCodeUnits) break;
    out += unit;
  }
  return out || str.slice(0, maxCodeUnits);
}

function hardSplitToken(token, maxBytes) {
  const pieces = [];
  let current = "";
  for (const grapheme of segmentGraphemes(token)) {
    if (fitsLimit(current + grapheme, maxBytes)) {
      current += grapheme;
    } else {
      if (current) pieces.push(current);
      if (fitsLimit(grapheme, maxBytes)) {
        current = grapheme;
      } else {
        // Fallback to individual code points if a single grapheme exceeds maxBytes
        let cpBuf = "";
        for (const cp of Array.from(grapheme)) {
          if (fitsLimit(cpBuf + cp, maxBytes)) {
            cpBuf += cp;
          } else {
            if (cpBuf) pieces.push(cpBuf);
            cpBuf = cp;
          }
        }
        current = cpBuf;
      }
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

function packSegments(segments, separator, maxBytes, fallbackSplitFn) {
  const chunks = [];
  let current = "";

  for (const rawSeg of segments) {
    const seg = rawSeg.trim();
    if (!seg) continue;

    if (!fitsLimit(seg, maxBytes)) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      const subChunks = fallbackSplitFn(seg);
      for (const sub of subChunks) {
        if (!sub) continue;
        if (!current) {
          current = sub;
        } else {
          const candidate = `${current}${separator}${sub}`;
          if (fitsLimit(candidate, maxBytes)) {
            current = candidate;
          } else {
            chunks.push(current);
            current = sub;
          }
        }
      }
      continue;
    }

    if (!current) {
      current = seg;
    } else {
      const candidate = `${current}${separator}${seg}`;
      if (fitsLimit(candidate, maxBytes)) {
        current = candidate;
      } else {
        chunks.push(current);
        current = seg;
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

/**
 * Splits an Instagram DM reply into chunks that each fit within Meta's
 * 1,000-byte/char limit, preserving paragraphs, lines, and URLs cleanly.
 */
function splitInstagramMessage(text, maxBytes = MAX_IG_BYTES) {
  const normalized = String(text || "").trim() || "Thank you for contacting Galaxia!";
  if (fitsLimit(normalized, maxBytes)) {
    return [normalized];
  }

  const splitByWords = (line) =>
    packSegments(line.split(/\s+/), " ", maxBytes, (token) => hardSplitToken(token, maxBytes));

  const splitByLines = (para) =>
    packSegments(para.split(/\n/), "\n", maxBytes, splitByWords);

  const chunks = packSegments(normalized.split(/\n{2,}/), "\n\n", maxBytes, splitByLines);
  return chunks.length > 0 ? chunks : [truncateSafeChars(normalized, maxBytes)];
}

async function sendInstagramReply(recipientId, response, botType, accessToken) {
  if (!accessToken) {
    const err = new Error(`[Instagram] Missing access token for botType: ${botType}`);
    console.warn(err.message);
    throw err;
  }

  const rawText = typeof response === "string" ? response : response?.message;
  const messageText = (typeof rawText === "string" && rawText.trim()) ? rawText.trim() : "Thank you for contacting Galaxia!";
  const options = (typeof response === "object" && response !== null && Array.isArray(response.options)) ? response.options : [];
  const host = accessToken.startsWith("IGAA") ? "https://graph.instagram.com" : "https://graph.facebook.com";
  const chunks = splitInstagramMessage(messageText, MAX_IG_BYTES);

  for (let i = 0; i < chunks.length; i++) {
    const isLast = i === chunks.length - 1;
    const messagePayload = { text: chunks[i] };

    if (isLast && options.length > 0 && options.length <= 13) {
      // Instagram supports up to 13 quick replies, each title max 20 chars
      messagePayload.quick_replies = options.map(opt => ({
        content_type: "text",
        title: truncateSafeChars(String(opt.label || opt.value || "Option"), 20),
        payload: opt.value || opt.label || "unknown",
      }));
    }

    try {
      await axios.post(
        `${host}/v21.0/me/messages?access_token=${accessToken}`,
        {
          recipient: { id: recipientId },
          message: messagePayload,
        }
      );
    } catch (err) {
      console.error(
        `[Instagram] Error sending reply (chunk ${i + 1}/${chunks.length}, ${chunks[i].length} chars, ${Buffer.byteLength(chunks[i], "utf8")} bytes):`,
        err.response?.data || err.message
      );
      throw err;
    }

    if (!isLast) {
      await new Promise((resolve) => setTimeout(resolve, CHUNK_SEND_DELAY_MS));
    }
  }

  console.log(`[Instagram] Reply sent to ${recipientId} via ${host} (${chunks.length} part(s), ${options.length} quick replies)`);
}

async function sendInstagramText(recipientId, text, accessToken) {
  return sendInstagramReply(recipientId, { message: text, options: [] }, "custom", accessToken);
}

module.exports = {
  sendInstagramReply,
  sendInstagramText,
  splitInstagramMessage,
  getBotTypeForPage,
  getPhoneNumberIdForBot,
  getTokenForBot,
};
