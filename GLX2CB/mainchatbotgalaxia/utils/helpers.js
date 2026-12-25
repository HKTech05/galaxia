const COLLAB_REGEX = /\b(collab|collaborate|collaboration|promotions?|advertising|advertisement|ads?|partnership|sponsor|sponsorship|influencer|tie\s*up|brand\s*collab|pr\s*package)\b/i;

function includesAny(text, keywords) {
  return keywords.some(k => text.includes(k));
}

function formatCurrency(amount) {
  return `₹${amount}`;
}

module.exports = { includesAny, formatCurrency, COLLAB_REGEX };