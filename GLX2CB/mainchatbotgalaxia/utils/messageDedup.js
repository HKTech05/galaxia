/**
 * Creates a synchronous in-memory TTL deduplicator for webhook message IDs
 * (Instagram `mid` / WhatsApp `wamid`) to prevent concurrent duplicate processing
 * and webhook retry double-replies.
 */
function createMessageDeduplicator({ ttlMs = 10 * 60 * 1000, maxEntries = 10000 } = {}) {
  const seen = new Map();

  function prune(now) {
    for (const [key, expiresAt] of seen.entries()) {
      if (expiresAt <= now) {
        seen.delete(key);
      }
    }
    while (seen.size > maxEntries) {
      const oldestKey = seen.keys().next().value;
      if (oldestKey === undefined) break;
      seen.delete(oldestKey);
    }
  }

  return function isDuplicate(id) {
    if (typeof id !== "string" || id.length === 0) return false;
    const now = Date.now();
    const expiresAt = seen.get(id);
    if (expiresAt !== undefined && expiresAt > now) {
      return true;
    }
    seen.set(id, now + ttlMs);
    if (seen.size > maxEntries) {
      prune(now);
    }
    return false;
  };
}

module.exports = { createMessageDeduplicator };
