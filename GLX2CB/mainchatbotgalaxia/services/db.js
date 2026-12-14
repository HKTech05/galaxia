/**
 * Database Service — chat_sessions & chat_messages CRUD
 *
 * Uses a pg Pool connected via DATABASE_URL.
 */
const { Pool } = require("pg");

if (!process.env.DATABASE_URL) {
  console.error("[DB] FATAL: DATABASE_URL environment variable is not set!");
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  statement_timeout: 10000,
  query_timeout: 10000,
});

/* ── Sessions ──────────────────────────────────────────── */

/**
 * Get or create a chat session.
 * Returns the session row.
 */
async function getOrCreateSession(sessionId, customerPhone, phoneNumberId, botType = "celebration", platform = "whatsapp") {
  const safeSessionId = String(sessionId || "").slice(0, 100);
  const rawPhone = String(customerPhone || safeSessionId);
  const safeCustomerPhone = rawPhone.slice(0, 30);
  const safePhoneNumberId = String(phoneNumberId || "").slice(0, 50);
  const safeBotType = String(botType || "celebration").slice(0, 30);
  const safePlatform = String(platform || "whatsapp").slice(0, 20);

  // Try to find existing
  const existing = await pool.query(
    `SELECT * FROM chat_sessions WHERE session_id = $1`,
    [safeSessionId]
  );

  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    if (row.phone_number_id === "1015208551685641" && safePhoneNumberId && safePhoneNumberId !== "1015208551685641") {
      await pool.query(
        `UPDATE chat_sessions SET phone_number_id = $2, bot_type = $3 WHERE session_id = $1`,
        [safeSessionId, safePhoneNumberId, safeBotType]
      );
      row.phone_number_id = safePhoneNumberId;
      row.bot_type = safeBotType;
    }
    return row;
  }

  // Create new (concurrency-safe against dual webhooks / simultaneous first messages)
  const displayName = formatPhone(rawPhone).slice(0, 200);
  const result = await pool.query(
    `INSERT INTO chat_sessions
       (session_id, customer_phone, display_name, phone_number_id, bot_type, platform)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (session_id) DO NOTHING
     RETURNING *`,
    [safeSessionId, safeCustomerPhone, displayName, safePhoneNumberId, safeBotType, safePlatform]
  );

  if (result.rows.length > 0) {
    return result.rows[0];
  }

  const refetched = await pool.query(
    `SELECT * FROM chat_sessions WHERE session_id = $1`,
    [safeSessionId]
  );
  return refetched.rows[0];
}

/**
 * Save a message and update session metadata.
 */
async function saveMessage(sessionId, role, message, isHuman = false) {
  // Guard against null/undefined/empty messages
  const safeMessage = (typeof message === "string" && message.trim()) ? message : "(No content)";
  const result = await pool.query(
    `INSERT INTO chat_messages (session_id, role, message, is_human)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [sessionId, role, safeMessage, isHuman]
  );

  // Update session last message info
  const unreadInc = role === "user" ? 1 : 0;
  await pool.query(
    `UPDATE chat_sessions
     SET last_message = $2,
         last_message_at = NOW(),
         updated_at = NOW(),
         unread_count = unread_count + $3
     WHERE session_id = $1`,
    [sessionId, safeMessage.substring(0, 500), unreadInc]
  );

  return result.rows[0];
}

/* ── Chat List ─────────────────────────────────────────── */

const CHAT_LIST_BASE_WHERE = `
  COALESCE(phone_number_id, '') NOT IN ('1015208551685641', 'test_phone_id')
  AND customer_phone NOT IN ('917355630009', '919867677811', '7355630009', '9867677811')
  AND (
    platform IN ('widget', 'website')
    OR phone_number_id = 'widget_id'
    OR (
      session_id NOT LIKE '%_diaries'
      AND session_id NOT LIKE '%_amstel'
      AND session_id NOT LIKE '%_staycation'
    )
  )
`;

/**
 * Get all chat sessions, sorted by last message time.
 * Optionally filter by phone_number_id.
 */
async function getChats(phoneNumberId = null) {
  let query = "";
  let params = [];

  if (phoneNumberId) {
    query = `
      SELECT id, session_id, customer_phone, display_name, phone_number_id, bot_type, platform, is_human_active, tags, unread_count, last_message, last_message_at, created_at, updated_at
      FROM chat_sessions
      WHERE phone_number_id = $1
        AND ${CHAT_LIST_BASE_WHERE}
      ORDER BY last_message_at DESC NULLS LAST
      LIMIT 200`;
    params = [phoneNumberId];
  } else {
    query = `
      WITH ranked_sessions AS (
        SELECT id, session_id, customer_phone, display_name, phone_number_id, bot_type, platform, is_human_active, tags, unread_count, last_message, last_message_at, created_at, updated_at,
               ROW_NUMBER() OVER (
                 PARTITION BY phone_number_id
                 ORDER BY last_message_at DESC NULLS LAST
               ) as rn
        FROM chat_sessions
        WHERE ${CHAT_LIST_BASE_WHERE}
      )
      SELECT id, session_id, customer_phone, display_name, phone_number_id, bot_type, platform, is_human_active, tags, unread_count, last_message, last_message_at, created_at, updated_at
      FROM ranked_sessions
      WHERE rn <= 100
      ORDER BY last_message_at DESC NULLS LAST`;
  }

  const result = await pool.query(query, params);
  return result.rows;
}

/**
 * Get all messages for a session.
 */
async function getChatMessages(sessionId) {
  const result = await pool.query(
    `SELECT * FROM chat_messages WHERE session_id = $1 ORDER BY created_at ASC`,
    [sessionId]
  );
  return result.rows;
}

/* ── Session Updates ───────────────────────────────────── */

/**
 * Toggle human mode on/off.
 */
async function setHumanMode(sessionId, isHuman) {
  const result = await pool.query(
    `UPDATE chat_sessions SET is_human_active = $2, updated_at = NOW() WHERE session_id = $1 RETURNING *`,
    [sessionId, isHuman]
  );
  return result.rows[0];
}

/**
 * Update tags for a session.
 */
async function updateTags(sessionId, tags) {
  const result = await pool.query(
    `UPDATE chat_sessions SET tags = $2::jsonb, updated_at = NOW() WHERE session_id = $1 RETURNING *`,
    [sessionId, JSON.stringify(tags)]
  );
  return result.rows[0];
}

/**
 * Mark a session as read (reset unread count).
 */
async function markRead(sessionId) {
  await pool.query(
    `UPDATE chat_sessions SET unread_count = 0, updated_at = NOW() WHERE session_id = $1`,
    [sessionId]
  );
}

/**
 * Get a single session by session_id.
 */
async function getSession(sessionId) {
  const result = await pool.query(
    `SELECT * FROM chat_sessions WHERE session_id = $1`,
    [sessionId]
  );
  return result.rows[0] || null;
}

/**
 * Escalate a website widget session to human mode with a formatted phone display name.
 */
async function escalateWidgetSession(sessionId, phone, extraTags = []) {
  const rawPhone = String(phone || "").trim();
  const digits = rawPhone.replace(/\D/g, "");
  const formattedDisplay =
    digits.length === 10
      ? formatPhone(`91${digits}`)
      : digits.length === 12 && digits.startsWith("91")
      ? formatPhone(digits)
      : formatPhone(rawPhone);

  const existing = await getSession(sessionId);
  if (!existing) return null;

  const existingTags = Array.isArray(existing.tags) ? existing.tags : [];
  const scopeTag = (existing.bot_type === "digital_diaries" || existing.bot_type === "celebration") ? "dd" : "staycation";
  const mergedTags = Array.from(new Set([...existingTags, "website", scopeTag, ...extraTags].filter(Boolean)));

  const result = await pool.query(
    `UPDATE chat_sessions
     SET display_name = $2,
         is_human_active = true,
         tags = $3::jsonb,
         updated_at = NOW()
     WHERE session_id = $1
     RETURNING *`,
    [sessionId, formattedDisplay || existing.display_name, JSON.stringify(mergedTags)]
  );
  return result.rows[0] || null;
}

/* ── Helpers ───────────────────────────────────────────── */

function formatPhone(phone) {
  // Format like "+91 98765 43210"
  if (phone.length === 12 && phone.startsWith("91")) {
    return `+${phone.substring(0, 2)} ${phone.substring(2, 7)} ${phone.substring(7)}`;
  }
  return phone;
}

module.exports = {
  pool,
  getOrCreateSession,
  saveMessage,
  getChats,
  getChatMessages,
  setHumanMode,
  updateTags,
  markRead,
  getSession,
  escalateWidgetSession,
};
