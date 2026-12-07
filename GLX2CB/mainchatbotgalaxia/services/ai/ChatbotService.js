const fs = require("fs");
const path = require("path");
const configManager = require("./ConfigManager");
const aiProviderService = require("./AIProviderService");
const conversationService = require("./ConversationService");
const knowledgeService = require("./KnowledgeService");
const dynamicDataService = require("./DynamicDataService");
const promptBuilder = require("./PromptBuilder");

// Property-specific Instagram bot configuration
const PROPERTY_BOT_CONFIG = {
  ambrose: { name: "Ambrose Villas", slug: "ambrose", phone: "+91 81695 19564", phoneTel: "tel:+918169519564", greeting: "Hi! \u{1F44B} Welcome to *Ambrose Villas* Karjat \u2014 private pool villas with meals included! To check availability and pricing, please share:\n1. Check-in Date\n2. Check-out Date\n3. Total Number of Guests (Adults & Children)" },
  heavenly_villa: { name: "Heavenly Villa", slug: "heavenly-villa", phone: "+91 81695 19564", phoneTel: "tel:+918169519564", greeting: "Hi! \u{1F44B} Welcome to *Heavenly Villa* Karjat \u2014 a romantic studio villa with private indoor pool! To check availability and pricing, please share:\n1. Check-in Date\n2. Check-out Date\n3. Total Number of Guests (Adults & Children)" },
  hill_view: { name: "Hill View", slug: "hill-view", phone: "+91 81695 19564", phoneTel: "tel:+918169519564", greeting: "Hi! \u{1F44B} Welcome to *Hill View* Karjat \u2014 a mountain-view apartment with common pool access! To check availability and pricing, please share:\n1. Check-in Date\n2. Check-out Date\n3. Total Number of Guests (Adults & Children)" },
  mount_view: { name: "Mount View", slug: "mount-view", phone: "+91 81695 19564", phoneTel: "tel:+918169519564", greeting: "Hi! \u{1F44B} Welcome to *Mount View* Karjat \u2014 featuring a private balcony bathtub with mountain views! To check availability and pricing, please share:\n1. Check-in Date\n2. Check-out Date\n3. Total Number of Guests (Adults & Children)" },
  la_paraiso: { name: "La Paraiso", slug: "la-paraiso", phone: "+91 81695 19564", phoneTel: "tel:+918169519564", greeting: "Hi! \u{1F44B} Welcome to *La Paraiso* Karjat \u2014 a private villa with 25x10ft outdoor pool & gazebo! To check availability and pricing, please share:\n1. Check-in Date\n2. Check-out Date\n3. Total Number of Guests (Adults & Children)" },
};

const PROPERTY_SLUG_TO_NAME = {
  "amstel-nest": "Amstel Nest",
  "ambrose": "Ambrose Villas",
  "amara-farms": "Amara Farms",
  "la-paraiso": "La Paraiso",
  "heavenly-villa": "Heavenly Villa",
  "hill-view": "Hill View",
  "mount-view": "Mount View",
};

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function isPropertyBot(type) { return !!PROPERTY_BOT_CONFIG[type]; }
function isDigitalDiariesBot(type) {
  return type === "digital_diaries" || type === "diaries" || type === "bot1" || type === "celebration";
}
function isStaycationBot(type) {
  return type === "amstel_nest" || type === "amstel" || type === "bot2" || type === "staycation" || type === "bot3" || isPropertyBot(type);
}

function addDaysUTC(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().split("T")[0];
}

function detectDayStayIntent(text, sessionState = null) {
  const t = String(text || "").toLowerCase().trim();

  const hasNightNegation =
    /\b(?:no|not|without|don'?t\s*want(?:\s*to)?|dont\s*want(?:\s*to)?|skip|nahi|bina|chhod)\s+(?:stay(?:ing)?\s+)?(?:the\s+|over\s*)?nights?\b|\b(?:not\s*staying\s*overnight|not\s*sleeping\s*(?:over|overnight)|raat\s*(?:ko\s*)?nahi\s*(?:rukna|rehna|stay)|night\s*nahi\s*(?:rukna|rehna)|overnight\s*nahi)\b/i.test(t);

  const hasExplicitNightWord =
    !hasNightNegation &&
    /\b(?:night\s*stay|overnight(?:\s*stay)?|full\s*night|stay\s*(?:the\s*)?night|2\s*days?\b|\d+\s*nights?)\b/i.test(t);

  const isStrongOneDay =
    /\b(?:1[\s-]*day[\s-]*stays?|one[\s-]*day[\s-]*stays?|day[\s-]*stays?|daycations?|day[\s-]*picnics?|day[\s-]*trips?|day[\s-]*visits?|day[\s-]*out(?:ings?)?|day[\s-]*use|day[\s-]*pass(?:es)?|day[\s-]*packages?|half[\s-]*days?|same[\s-]*day(?:\s*(?:return|check[\s-]?out|leave|trip|stay))?|11\s*(?:am)?\s*(?:to|-|–)\s*8\s*(?:pm)?|11\s*am\s*check[\s-]?in|8\s*pm\s*check[\s-]?out|check[\s-]?out\s*(?:by|in|at)\s*(?:the\s*)?(?:evening|8\s*pm)|morning\s*(?:to|till|se)\s*(?:evening|shaam|sham)|subah\s*(?:se|ko|aake)?\s*(?:shaam|sham|raat)|only\s*(?:for\s*)?(?:a|the)?\s*daytime|daytime\s*(?:only|stay|access)|sirf\s*din|din\s*(?:bhar|ka\s*stay|ke\s*liye)|spend\s*less\s*time|less\s*time|shorter\s*stay|short\s*stay|quick\s*stay|few\s*hours?|some\s*hours?|couple\s*(?:of\s*)?hours?|\d\s*(?:to|-)\s*\d\s*hours?|kam\s*(?:time|samay)|thoda\s*time|thodi\s*der|kuch\s*ghante|lunch\s*(?:and|&|with)?\s*pool(?:\s*only)?|only\s*lunch\s*stay|without\s*food\s*day|with\s*lunch\s*only)\b/i.test(t) ||
    hasNightNegation;

  const isSoftOneDay =
    !isStrongOneDay &&
    !hasExplicitNightWord &&
    /\b(?:just|only)\s*(?:for\s*)?(?:a|1|one)\s*day\b|\b1\s*day\s*only\b|\bonly\s*day\b|\bpicnic\b|\bshort\s*visit\b/i.test(t);

  const isExplicitNightStay = hasExplicitNightWord && !isStrongOneDay;
  const activeStateOneDay = sessionState?.stayMode === "one_day" && !isExplicitNightStay;
  const isAnyDayStay = isStrongOneDay || isSoftOneDay;

  return {
    isStrongOneDay,
    isSoftOneDay,
    isAnyDayStay,
    isExplicitNightStay,
    effectiveOneDayMode: isStrongOneDay || activeStateOneDay,
  };
}

function evaluateStayNights(checkInDate, checkOutDate, dbOverrideDates) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkInDate || "")) return [];
  const safeCheckOut = (/^\d{4}-\d{2}-\d{2}$/.test(checkOutDate || "") && checkOutDate > checkInDate)
    ? checkOutDate
    : addDaysUTC(checkInDate, 1);

  const nights = [];
  let cur = checkInDate;
  let guard = 0;
  while (cur < safeCheckOut && guard < 30) {
    const [y, m, d] = cur.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = dt.getUTCDay();
    const dayName = WEEKDAY_NAMES[dow];
    const isMonToThu = dow >= 1 && dow <= 4;
    const isPrime = dynamicDataService.isPrimeOrFestiveDate(cur, dbOverrideDates);
    nights.push({
      date: cur,
      dayName,
      isMonToThu,
      isPrime,
      isEligible: isMonToThu && !isPrime,
    });
    cur = addDaysUTC(cur, 1);
    guard++;
  }
  return nights;
}

function detectDiscountIntent(text, sessionState = null) {
  const isCouponCodeAsk = /\b(coupon(\s*code)?|promo(\s*code)?|discount\s*code|voucher(\s*code)?|referral\s*code)\b/i.test(text);
  const textWithoutCoupon = text
    .replace(/\b(?:coupon|promo|discount|voucher|referral)\s*codes?\b|\b(?:coupons?|vouchers?)\b/gi, " ")
    .trim();
  const isDiscountAsk =
    /\b(discounts?|bargain(?:ing)?|negotiat(?:e|ing|ion)|best\s+price|final\s+price|best\s+rate|final\s+rate|last\s+price|better\s+price|lower\s+price|less\s+price|best\s+deal|reduce\s+(?:the\s+)?price|price\s+reduction|cheaper|concession|kam\s+kar(?:o|do|oge|na)?|thoda\s+(?:sa\s+)?kam|kuch\s+kam|kam\s+me(?:in)?|thoda\s+less|kuch\s+less|less\s+kar(?:o|do)?|kam\s+ho(?:ga|\s+jayega|\s+sakta)?|discount\s+milega|off\s+milega|price\s+kam|rate\s+kam)\b/i.test(textWithoutCoupon) ||
    /\b(?:\d+\s*%?\s*off|(?:any|some)\s+off)\b/i.test(textWithoutCoupon) ||
    /\b(?:any|some|special|best|good|current|active|running|koi|kuch)\s+offers?\b/i.test(textWithoutCoupon) ||
    /\boffers?\s+(?:available|hai|milega|chahiye|please|pls|on\s+(?:stay|booking|price|rate|rooms?|villas?|cottages?)|for\s+(?:stay|booking|us|group))\b/i.test(textWithoutCoupon) ||
    /\b(?:give|have|got|get|is\s+there)\s+(?:any\s+|an\s+|some\s+)?offers?\b/i.test(textWithoutCoupon) ||
    /^(?:any\s+)?offers?\??$/i.test(textWithoutCoupon);
  const dayIntent = detectDayStayIntent(text, sessionState);
  const isHalfDayInquiry = /\bhalf[\s-]*days?\b/i.test(text) || dayIntent.isAnyDayStay || (sessionState?.stayMode === "one_day" && !dayIntent.isExplicitNightStay);
  return { isCouponCodeAsk, isDiscountAsk, isHalfDayInquiry };
}

function toPropertySlug(str) {
  if (!str) return null;
  const s = str.toLowerCase();
  if (s.includes("amstel")) return "amstel-nest";
  if (s.includes("amara")) return "amara-farms";
  if (s.includes("ambrose")) return "ambrose";
  if (s.includes("paraiso")) return "la-paraiso";
  if (s.includes("heavenly")) return "heavenly-villa";
  if (s.includes("hill")) return "hill-view";
  if (s.includes("mount")) return "mount-view";
  return s.replace(/\s+/g, "-");
}

function resolveEffectiveProperty(textLower, cleanType, state, intent = null) {
  const statePropSlug = toPropertySlug(state?.activeProperty);
  let propSlug = intent?.propertySlug || statePropSlug || null;
  let subPropSlug = intent?.subPropertySlug || state?.subProperty || null;

  // Guard: if session is already on Amara Farms and intent extractor mapped "family/couple room" to Amstel Nest without Amstel/Cottage mentioned
  if (
    statePropSlug === "amara-farms" &&
    propSlug === "amstel-nest" &&
    !textLower.includes("amstel") &&
    !textLower.includes("cottage")
  ) {
    propSlug = "amara-farms";
    if (subPropSlug === "family-cottage") subPropSlug = "amarafamily";
    else if (subPropSlug === "standard-cottage") subPropSlug = "amaracouple";
  }

  if (textLower.includes("santorini")) { propSlug = "ambrose"; subPropSlug = "santorini"; }
  else if (/\balta\b/.test(textLower)) { propSlug = "ambrose"; subPropSlug = "alta"; }
  else if (/\btake[-\s]?1\b/.test(textLower) || textLower.includes("bollywood")) { propSlug = "ambrose"; subPropSlug = "take-1"; }
  else if (textLower.includes("bamboosa")) { propSlug = "ambrose"; subPropSlug = "bamboosa"; }
  else if (textLower.includes("cypress") || textLower.includes("machan")) { propSlug = "ambrose"; subPropSlug = "cypress"; }
  else if (textLower.includes("ambrose")) { propSlug = "ambrose"; }
  else if (textLower.includes("amaracouple")) { propSlug = "amara-farms"; subPropSlug = "amaracouple"; }
  else if (textLower.includes("amarafamily")) { propSlug = "amara-farms"; subPropSlug = "amarafamily"; }
  else if (textLower.includes("amara")) {
    if (propSlug !== "amara-farms") subPropSlug = null;
    propSlug = "amara-farms";
  }
  else if (textLower.includes("la paraiso") || textLower.includes("paraiso")) { propSlug = "la-paraiso"; subPropSlug = null; }
  else if (textLower.includes("heavenly")) { propSlug = "heavenly-villa"; subPropSlug = null; }
  else if (textLower.includes("mount view")) { propSlug = "mount-view"; subPropSlug = null; }
  else if (textLower.includes("hill view")) { propSlug = "hill-view"; subPropSlug = null; }
  else if (textLower.includes("amstel")) {
    if (propSlug !== "amstel-nest") subPropSlug = null;
    propSlug = "amstel-nest";
  }
  else if (textLower.includes("family cottage") || (propSlug !== "amara-farms" && /\bfamily\b/.test(textLower))) { propSlug = "amstel-nest"; subPropSlug = "family-cottage"; }
  else if (textLower.includes("standard cottage") || (propSlug !== "amara-farms" && /\bstandard\b/.test(textLower))) { propSlug = "amstel-nest"; subPropSlug = "standard-cottage"; }

  if (propSlug === "amara-farms") {
    const wantsCouple = textLower.includes("amaracouple") || textLower.includes("couple room") || /\bcouple\b/.test(textLower);
    const wantsFamily = textLower.includes("amarafamily") || textLower.includes("family room") || /\bfamily\b/.test(textLower);
    if (wantsCouple && wantsFamily) {
      subPropSlug = null;
    } else if (wantsCouple) {
      subPropSlug = "amaracouple";
    } else if (wantsFamily) {
      subPropSlug = "amarafamily";
    } else if (subPropSlug !== "amaracouple" && subPropSlug !== "amarafamily") {
      subPropSlug = null;
    }
  } else if (propSlug === "amstel-nest") {
    if (textLower.includes("family cottage") || /\bfamily\b/.test(textLower)) subPropSlug = "family-cottage";
    else if (textLower.includes("standard cottage") || /\bstandard\b/.test(textLower)) subPropSlug = "standard-cottage";
    else if (subPropSlug !== "family-cottage" && subPropSlug !== "standard-cottage") subPropSlug = null;
  }

  if (!propSlug && (cleanType === "amstel_nest" || cleanType === "amstel" || cleanType === "bot2")) {
    propSlug = "amstel-nest";
  }
  if (!propSlug && isPropertyBot(cleanType)) {
    propSlug = PROPERTY_BOT_CONFIG[cleanType].slug;
  }

  return { effectivePropSlug: propSlug, effectiveSubPropSlug: subPropSlug };
}

const CACHE_FILE = path.resolve(__dirname, "../../data/faq_cache.json");

class ChatbotService {
  constructor() {
    this.cache = {};
    this.loadCache();
  }

  loadCache() {
    try {
      if (fs.existsSync(CACHE_FILE)) {
        this.cache = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
      } else {
        this.cache = {};
      }
    } catch (err) {
      console.error("[ChatbotService] Error loading cache:", err.message);
      this.cache = {};
    }
  }

  saveCache() {
    try {
      const dir = path.dirname(CACHE_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(CACHE_FILE, JSON.stringify(this.cache, null, 2), "utf8");
    } catch (err) {
      // Ignore read-only filesystem errors on cloud serverless (Vercel)
    }
  }

  clearCache() {
    this.cache = {};
    this.saveCache();
    console.log("[ChatbotService] In-memory and disk cache cleared.");
  }

  getCacheKey(botType, text) {
    return `${botType.toLowerCase()}:${text.toLowerCase().trim()}`;
  }

  /**
   * Check if a query is a coding request or general bogus question.
   * Pure JS pre-filtering for speed and cost savings.
   */
  isBogusQuery(text) {
    const textLower = text.toLowerCase().trim();
    
    // Regular greeting, booking questions, numbers, and dates are not bogus
    if (["hi", "hello", "hey", "start", "menu", "help"].includes(textLower)) {
      return false;
    }

    // Standalone numbers or dates (e.g. "23", "23rd", "2", "4", "23 july") are NOT bogus
    if (/^\d{1,2}(st|nd|rd|th)?$/i.test(textLower) || /^\d{1,2}\s+[a-z]+$/i.test(textLower)) {
      return false;
    }

    // Coding keywords check
    const codingKeywords = [
      "javascript", "python", "html", "css", "write a function", "write a class",
      "coding", "programming", "sql query", "array", "binary tree", "bug", "compile",
      "sorting algorithm", "recursion", "c++", "c#", "java code"
    ];
    for (const kw of codingKeywords) {
      if (textLower.includes(kw)) return true;
    }

    // General knowledge off-topic check
    const offTopicKeywords = [
      "who is the president", "capital of", "weather in", "distance from earth",
      "how to cook", "solve equation", "world cup winner", "tell me a joke about",
      "write an essay", "translate this"
    ];
    for (const kw of offTopicKeywords) {
      if (textLower.includes(kw)) return true;
    }

    return false;
  }

  async extractIntent(text, summary = "", botType = null) {
    const textLower = text.toLowerCase().trim();
    
    // Fast exit for simple greetings or non-date messages (0ms latency optimization)
    const isSimpleMsg = ["hi", "hii", "hello", "hey", "namaste", "start", "menu", "human", "collab", "price", "pricing", "rates"].includes(textLower);
    const containsDateNumber = /\b(\d{1,2}(st|nd|rd|th)?|today|aaj|ajj|tomorrow|kal|kall|parso|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|weekend|weekday|week|check[\s-]?in|check[\s-]?out|slot|slots|booking|available|free|khali|night|nights|raat|din|days?)\b/i.test(textLower);

    if (isSimpleMsg || (!containsDateNumber && textLower.length < 20)) {
      return null;
    }

    const calendarTable = promptBuilder.getCalendarTable();
    const systemPrompt = `You are a structured intent extractor for a vacation/screening resort booking platform.
Analyze the user message (and the recent context summary if provided) and determine if the user is asking about booking availability, dates, or calendar schedule.

${calendarTable}

- IMPORTANT: Hinglish slang/typos like "vol", "bol", "bta", "btao", "batana", "vol re", "bol re" mean "TELL ME / EXPLAIN / PROVIDE DETAILS" (e.g. "amstel ka vol re" means "tell me about Amstel Nest prices/details!"). DO NOT set checkInDate to TODAY unless the user explicitly wrote "today", "aaj", or "ajj"!
- IMPORTANT: In Hinglish, "free hai kya", "khali hai kya", "available hai kya" means AVAILABILITY/VACANCY QUERY for dates. It does NOT mean zero cost / complimentary!
- "friday pe free hai kya alta" -> Querying if Alta (Ambrose Villa) is available/vacant on the coming Friday.
- "couple room" at Amara Farms -> propertySlug: "amara-farms", subPropertySlug: "amaracouple"; "family room" at Amara Farms -> propertySlug: "amara-farms", subPropertySlug: "amarafamily".
- "uske baad wala friday" -> Querying availability for the Friday of the following week.
- If the user enters a standalone number like "25" or "25th" after being asked for a date, parse checkInDate using the CURRENT month and year from the calendar table above. For example, if today is 13 August 2026, "25" means 2026-08-25.
- "Agle month" or "next month" means the month AFTER the current month shown in the calendar table above.
- Translate days like "this Friday", "next Friday", "this weekend", "tomorrow" into accurate YYYY-MM-DD check-in and check-out dates.
- If the guest asks for a 1-Day Stay / Daycation / Day Picnic / Day Trip / Half-Day / few hours / spending less time / morning-to-evening / same-day return / not staying overnight: set "stayMode": "one_day" and set "checkOutDate" equal to "checkInDate" (when a date is mentioned). If they explicitly ask for Night Stay / overnight / multiple nights: set "stayMode": "night".

- If the user provides a name (e.g. "Raj Shah", "Raj Shah 96531 76436") or a phone number (e.g. "96531 76436", "+919653176436"), extract them into "customerName" and "customerPhone" respectively.

Allowed Property Slugs: "amstel-nest", "ambrose", "amara-farms", "la-paraiso", "heavenly-villa", "hill-view", "mount-view".
Sub-properties: "take-1", "alta", "santorini", "cypress", "bamboosa", "standard-cottage", "family-cottage", "amaracouple", "amarafamily".
Allowed Screen Slugs: "park-n-watch", "cine-love", "sandy-screen", "baywatch".

Output ONLY a raw valid JSON object (no markdown, no backticks, no other text) with the following structure:
{
  "isStaycationQuery": boolean,
  "isDiariesQuery": boolean,
  "stayMode": "one_day" | "night" | null,
  "propertySlug": string or null,
  "subPropertySlug": string or null,
  "checkInDate": "YYYY-MM-DD" or null,
  "checkOutDate": "YYYY-MM-DD" or null,
  "ddScreenSlug": string or null,
  "ddBookingDate": "YYYY-MM-DD" or null,
  "ddStartHour": number or null,
  "ddDuration": number or null,
  "customerName": string or null,
  "customerPhone": string or null
}`;

    try {
      const messages = [
        { role: "system", content: systemPrompt + (summary ? `\n\nRecent context:\n${summary}` : "") },
        { role: "user", content: text }
      ];
      const aiResult = await aiProviderService.generateCompletion(messages, 0.2, botType);
      let cleanText = aiResult.text.trim();
      if (cleanText.startsWith("```")) {
        cleanText = cleanText.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
      }
      return JSON.parse(cleanText);
    } catch (err) {
      console.warn("[ChatbotService] Intent extraction failed:", err.message);
      return null;
    }
  }

  async processMessage(sessionId, text, customerPhone, phoneNumberId, botType, platform = "whatsapp") {
    const startTime = Date.now();
    const cleanSessionId = conversationService.getIsolatedSessionId(sessionId, botType);
    const textTrimmed = text.trim();

    // ── Defense-in-depth: Re-check human mode from DB before generating AI reply ──
    // The route handler already checks, but this catches race conditions where
    // human mode was toggled between the route's check and reaching this point.
    try {
      const db = require("../db");
      const currentSession = await db.getSession(cleanSessionId);
      if (currentSession && currentSession.is_human_active) {
        console.log(`[ChatbotService] Human mode active for ${cleanSessionId} — saving user message but skipping AI reply.`);
        // Still save the user message so admin can see it on the dashboard
        await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
        return {
          reply: null,
          latency: Date.now() - startTime,
          tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
          cost: 0,
          retrievedChunksCount: 0,
          cached: false,
          sessionId: cleanSessionId,
          humanModeSkipped: true
        };
      }
    } catch (err) {
      console.warn(`[ChatbotService] Human mode re-check failed: ${err.message}`);
    }

    // Check Collaboration / Partnership / Promotion Intent (Across All Bots)
    const collabRegex = /\b(collab|collaborate|collaboration|promotions?|advertising|advertisement|ads?|partnership|sponsor|sponsorship|influencer|tie\s*up|brand\s*collab|pr\s*package)\b/i;
    if (collabRegex.test(textTrimmed)) {
      const collabMsg = "Thank you for your interest in collaborating with us! For further discussions, please contact us at 9821884042.";
      await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
      const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, collabMsg);
      // Auto-switch to human mode so staff can follow up
      const db = require("../db");
      await db.setHumanMode(cleanSessionId, true);
      return {
        reply: collabMsg,
        latency: Date.now() - startTime,
        tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        cost: 0,
        retrievedChunksCount: 0,
        cached: false,
        messageId: savedMsg.id,
        sessionId: cleanSessionId,
        humanModeSkipped: false
      };
    }

    // Check Human Escalation Mode Intent (Across All Bots)
    const humanRegex = /\b(human|human\s*mode|staff|admin|agent|support\s*person|talk\s*to\s*(a\s*)?(human|staff|admin|person)|speak\s*to\s*(a\s*)?(human|staff|admin|person)|connect\s*(me\s*)?to\s*(human|staff|admin|person)|call\s*me\s*back)\b/i;
    if (humanRegex.test(textTrimmed)) {
      const humanMsg = "This conversation has now been shifted to Human mode. A support staff will contact you via message or call as soon as they are available.";
      await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
      const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, humanMsg);
      // Auto-switch to human mode in DB
      const db = require("../db");
      await db.setHumanMode(cleanSessionId, true);
      return {
        reply: humanMsg,
        latency: Date.now() - startTime,
        tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        cost: 0,
        retrievedChunksCount: 0,
        cached: false,
        messageId: savedMsg.id,
        sessionId: cleanSessionId,
        humanModeSkipped: false
      };
    }

    const cleanType = (botType || "").toLowerCase();
    const textLower = textTrimmed.toLowerCase();
    const isStaycation = isStaycationBot(cleanType);
    const preState = isStaycation ? await conversationService.getSessionState(cleanSessionId) : null;
    const dayIntent = isStaycation
      ? detectDayStayIntent(textTrimmed, preState)
      : { isStrongOneDay: false, isSoftOneDay: false, isAnyDayStay: false, isExplicitNightStay: false, effectiveOneDayMode: false };
    const { isCouponCodeAsk, isDiscountAsk, isHalfDayInquiry } = detectDiscountIntent(textTrimmed, preState);
    const isDiscountOrCoupon = isDiscountAsk || isCouponCodeAsk;

    // Check Auto / Rickshaw Transport Contact Query Across Bot 2 & Bot 3
    const rickshawRegex = /\b(auto|rickshaw|auto\s*number|rickshaw\s*number|auto\s*contact|rickshaw\s*contact|auto\s*mil\s*jayega|station\s*se\s*auto|cab\s*number|driver\s*number)\b/i;
    if (isStaycation && rickshawRegex.test(textTrimmed)) {
      const { effectivePropSlug: rickPropSlug } = resolveEffectiveProperty(textLower, cleanType, preState);
      let isAmaraRickshaw = rickPropSlug === "amara-farms" || /\b(amara|amaracouple|amarafamily|kothimbe|anand\s*wadi)\b/i.test(textLower);
      if (!isAmaraRickshaw && !rickPropSlug) {
        try {
          const histObj = await conversationService.getMessagesForPrompt(cleanSessionId);
          const recentText = (histObj?.history || []).slice(-4).map(h => h.content || "").join(" ").toLowerCase();
          if (/\b(amara|amaracouple|amarafamily|kothimbe|anand\s*wadi)\b/i.test(recentText)) {
            isAmaraRickshaw = true;
          }
        } catch (e) {}
      }
      const rickshawMsg = isAmaraRickshaw
        ? "Yes, autos and rickshaws are readily available at Karjat station (approx 30-40 minutes distance to *Amara Farms*, Anand Wadi, next to Kothimbe Village). You can contact local auto driver Ashok: +91 89837 36999 (tel:+918983736999), approx fare ₹450 – ₹500."
        : "Yes, autos and rickshaws are readily available at Karjat station (approx 30-40 minutes distance to the property). You can contact local rickshaw driver Mahesh: +91 92847 96472 (tel:+919284796472).";
      await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
      const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, rickshawMsg);
      return { reply: rickshawMsg, latency: Date.now() - startTime, tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, cost: 0, retrievedChunksCount: 0, cached: false, messageId: savedMsg.id, sessionId: cleanSessionId, humanModeSkipped: false };
    }

    // Check Phone Call Request for Amstel Nest (Bot 2) & Staycation (Bot 3)
    if (cleanType === "amstel_nest" || cleanType === "amstel" || cleanType === "bot2") {
      const callRegex = /\b(call|phone|calling|contact\s*number|phone\s*number|call\s*number|call\s*kare|call\s*karu|call\s*par|talk\s*on\s*call|speak\s*on\s*call)\b/i;
      if (!isDiscountOrCoupon && callRegex.test(textTrimmed)) {
        const callMsg = "For verbal inquiries or booking assistance for Amstel Nest Karjat, you can call us directly on: +91 99877 34458 (tel:+919987734458).";
        await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
        const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, callMsg);
        return { reply: callMsg, latency: Date.now() - startTime, tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, cost: 0, retrievedChunksCount: 0, cached: false, messageId: savedMsg.id, sessionId: cleanSessionId, humanModeSkipped: false };
      }

      // Check Bot 2 Generalized Price Inquiry (price, rates, no just say price)
      const isGeneralPriceQuery = /^(price|prices|rate|rates|cost|tariff|no\s*just\s*say\s*price|tell\s*me\s*price|give\s*me\s*price|price\s*list|rate\s*list|price\s*kya\s*hai|kitna\s*hai|price\s*tell|just\s*price)$/i.test(textTrimmed);
      if (isGeneralPriceQuery) {
        const generalPriceMsg = "Amstel Nest Standard Cottage (per night, 2 adults + meals):\n- Mon-Thu: *₹4,950*\n- Fri/Sun: *₹5,950*\n- Saturday: *₹6,950*\n- 2 Oct (Prime Date): *₹6,950*\n- 3 Oct (Prime Date): *₹7,950*\n\nFamily Cottage (4 adults + meals):\n- Mon-Thu: *₹9,000*\n- Fri/Sun: *₹10,000*\n- Saturday: *₹12,000*\n- 2 Oct (Prime Date): *₹11,000*\n- 3 Oct (Prime Date): *₹13,000*\n\nExtra adult: *₹2,000*, Kids 5–12 yrs: *₹1,000*, under 5 free. All prices excl. 5% GST.\n\nSecurity deposit is *₹2,000* (refundable), payable at check-in via Cash or UPI. It is not included in the stay price.";
        await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
        const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, generalPriceMsg);
        return { reply: generalPriceMsg, latency: Date.now() - startTime, tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, cost: 0, retrievedChunksCount: 0, cached: false, messageId: savedMsg.id, sessionId: cleanSessionId, humanModeSkipped: false };
      }

      // Check Bot 2 Greeting / Dot / Booking Intent Flow (hi, ., hello, booking, book, etc.)
      const isSimpleGreeting = /^(hi+|hello|hey+|\.|namaste|good\s*(morning|evening|afternoon)|book(ing)?|i\s*want\s*to\s*book|please\s*share\s*booking\s*details|booking\s*details|new\s*booking|i\s*need\s*a?\s*room|availability|check\s*availability)$/i.test(textTrimmed);
      if (isSimpleGreeting) {
        const greetingMsg = "Hi! 👋 Welcome to Amstel Nest! To check cottage availability and rates for your stay, please let me know:\n1. Check-in Date\n2. Check-out Date\n3. Total Number of Guests (Adults & Children)";
        await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
        const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, greetingMsg);
        return { reply: greetingMsg, latency: Date.now() - startTime, tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, cost: 0, retrievedChunksCount: 0, cached: false, messageId: savedMsg.id, sessionId: cleanSessionId, humanModeSkipped: false };
      }
    } else if (cleanType === "staycation" || cleanType === "bot3") {
      const callRegex = /\b(call|phone|calling|contact\s*number|phone\s*number|call\s*number|call\s*kare|call\s*karu|call\s*par|talk\s*on\s*call|speak\s*on\s*call)\b/i;
      if (!isDiscountOrCoupon && callRegex.test(textTrimmed)) {
        const callMsg = "For verbal inquiries or booking assistance for Galaxia Karjat Staycation Villas, you can call us directly on: +91 81695 19564 (tel:+918169519564).";
        await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
        const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, callMsg);
        return { reply: callMsg, latency: Date.now() - startTime, tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, cost: 0, retrievedChunksCount: 0, cached: false, messageId: savedMsg.id, sessionId: cleanSessionId, humanModeSkipped: false };
      }
    } else if (isPropertyBot(cleanType)) {
      const propConfig = PROPERTY_BOT_CONFIG[cleanType];
      // Call handler for property bots
      const callRegex = /\b(call|phone|calling|contact\s*number|phone\s*number|call\s*number|call\s*kare|call\s*karu|call\s*par|talk\s*on\s*call|speak\s*on\s*call)\b/i;
      if (!isDiscountOrCoupon && callRegex.test(textTrimmed)) {
        const callMsg = `For verbal inquiries or booking assistance for ${propConfig.name}, you can call us directly on: ${propConfig.phone} (${propConfig.phoneTel}).`;
        await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
        const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, callMsg);
        return { reply: callMsg, latency: Date.now() - startTime, tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, cost: 0, retrievedChunksCount: 0, cached: false, messageId: savedMsg.id, sessionId: cleanSessionId, humanModeSkipped: false };
      }

      // Greeting handler for property bots
      const isSimpleGreeting = /^(hi+|hello|hey+|\.|namaste|good\s*(morning|evening|afternoon)|book(ing)?|i\s*want\s*to\s*book|please\s*share\s*booking\s*details|booking\s*details|new\s*booking|i\s*need\s*a?\s*room|availability|check\s*availability)$/i.test(textTrimmed);
      if (isSimpleGreeting) {
        const greetingMsg = propConfig.greeting;
        await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
        const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, greetingMsg);
        return { reply: greetingMsg, latency: Date.now() - startTime, tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, cost: 0, retrievedChunksCount: 0, cached: false, messageId: savedMsg.id, sessionId: cleanSessionId, humanModeSkipped: false };
      }
    }

    // Check Existing Booking Inquiry Intent Across All Bots
    const bookingQueryRegex = /\b(my\s*booking|existing\s*booking|booking\s*done|booking\s*details|booking\s*screenshot|booking\s*confirmed|booking\s*query|booking\s*doubt)\b/i;
    if (bookingQueryRegex.test(textTrimmed)) {
      const bookingPhoneNum = cleanType === "amstel_nest" || cleanType === "amstel" || cleanType === "bot2" ? "+91 99877 34458 (tel:+919987734458)" : "+91 81695 19564 (tel:+918169519564)";
      const queryMsg = `If you have an existing booking and have questions about it, please reply with your:\n1. *Booking Name*\n2. *Booking ID*\n3. *Phone Number*\n\nI will verify your reservation details for you. Please note that for any booking modifications or date changes, you will need to call our booking team at ${bookingPhoneNum}.`;
      await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
      const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, queryMsg);
      return { reply: queryMsg, latency: Date.now() - startTime, tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, cost: 0, retrievedChunksCount: 0, cached: false, messageId: savedMsg.id, sessionId: cleanSessionId, humanModeSkipped: false };
    }

    // Strict Regex Scoping with Word Boundaries
    const staycationRegex = /\b(stay|vacation|staycations?|daycations?|day[\s-]*stays?|1[\s-]*day[\s-]*stays?|one[\s-]*day[\s-]*stays?|day[\s-]*picnics?|day[\s-]*trips?|half[\s-]*days?|resorts?|hotels?|cottages?|villas?|karjat|amstel|ambrose|amara|amara\s*farms|amaracouple|amarafamily|paraiso|la\s*paraiso|heavenly|mount\s*view|hill\s*view|santorini|alta|take-?1|bamboosa|cypress)\b/i;
    const diariesRegex = /\b(sandy|cine\s*love|park\s*n\s*watch|baywatch|love\s*nest|wadala|movie\s*time|celebration|screen|screens|digital\s*diaries)\b/i;

    if (isDigitalDiariesBot(cleanType)) {
      if (staycationRegex.test(textTrimmed) && !diariesRegex.test(textTrimmed)) {
        const refusalMsg = "I am the Digital Diaries Assistant and only handle Wadala movie screening bookings. For staycation/resort bookings, please visit our staycation contact page for all details and contact numbers: https://www.galaxiaresorts.com/staycation/contact";
        await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
        const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, refusalMsg);
        return {
          reply: refusalMsg,
          latency: Date.now() - startTime,
          tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
          cost: 0,
          retrievedChunksCount: 0,
          cached: false,
          messageId: savedMsg.id,
          sessionId: cleanSessionId,
          humanModeSkipped: false
        };
      }
    } else if (isStaycation) {
      if (diariesRegex.test(textTrimmed) && !staycationRegex.test(textTrimmed)) {
        const refusalMsg = "I am the Staycation Assistant and only handle Karjat staycation villa bookings. For Wadala movie screening bookings, please contact our Digital Diaries department.";
        await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
        const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, refusalMsg);
        return {
          reply: refusalMsg,
          latency: Date.now() - startTime,
          tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
          cost: 0,
          retrievedChunksCount: 0,
          cached: false,
          messageId: savedMsg.id,
          sessionId: cleanSessionId,
          humanModeSkipped: false
        };
      }
    }

    // 1. Exact Match Cache Check (Bypass for date, discount, coupon, or 1-Day Stay queries)
    const dateIndicators = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec", "month", "date", "calendar", "check", "avail", "free", "from", "to", "tomorrow", "today", "weekend", "weekday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "parso", "stay", "night", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
    const dateWordRegex = /\b(kal|kall|aaj|ajj|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b/i;
    const isDateQuery = dateIndicators.some(ind => textLower.includes(ind)) || dateWordRegex.test(textLower);
    const bypassCache = isDateQuery || isDiscountOrCoupon || dayIntent.isAnyDayStay || Boolean(preState?.stayMode === "one_day") || Boolean(preState?.awaitingDateForDiscount) || Boolean(preState?.activeProperty);

    const cacheKey = this.getCacheKey(botType, textTrimmed);
    if (!bypassCache && configManager.get("CACHE_ENABLED") && this.cache[cacheKey]) {
      console.log(`[ChatbotService] Cache hit for query: "${textTrimmed}"`);
      const cachedReply = this.cache[cacheKey];
      
      // Save messages in DB
      await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
      const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, cachedReply);

      return {
        reply: cachedReply,
        latency: Date.now() - startTime,
        tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        cost: 0,
        retrievedChunksCount: 0,
        cached: true,
        messageId: savedMsg.id,
        sessionId: cleanSessionId,
        humanModeSkipped: false
      };
    }

    // 2. Anti-Bogus Filter
    if (configManager.get("BOGUS_FILTER_ENABLED") && this.isBogusQuery(textTrimmed)) {
      let refusalMsg = "";
      if (isDigitalDiariesBot(cleanType)) {
        refusalMsg = "I am the Digital Diaries Assistant for Wadala movie screening bookings. How can I help you with your booking today?";
      } else if (cleanType === "amstel_nest" || cleanType === "amstel" || cleanType === "bot2") {
        refusalMsg = "I am the Staycation Assistant for Amstel Nest and Karjat villa bookings. How can I help you with your booking today?";
      } else {
        refusalMsg = "I am the Staycation Assistant for Karjat staycation villa bookings. How can I help you with your booking today?";
      }
      
      await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
      const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, refusalMsg);

      return {
        reply: refusalMsg,
        latency: Date.now() - startTime,
        tokenUsage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        cost: 0,
        retrievedChunksCount: 0,
        cached: false,
        messageId: savedMsg.id,
        sessionId: cleanSessionId,
        humanModeSkipped: false
      };
    }

    // 3. Resolve bot configuration & RAG allowed categories
    // Bot 1: Diaries. Bot 2: Amstel/Staycation. Bot 3: Staycation.
    let allowedCategories = [];
    if (isDigitalDiariesBot(cleanType)) {
      allowedCategories = ["Digital Diaries", "General"];
    } else if (cleanType === "amstel_nest" || cleanType === "amstel" || cleanType === "bot2") {
      allowedCategories = [
        "Staycation/1-Day Stay",
        "Staycation/Amstel Nest",
        "Staycation/Amara Farms",
        "Staycation/Hill View",
        "Staycation/Mount View",
        "Staycation/Heavenly Villa",
        "Staycation/La Paraiso",
        "Staycation/Ambrose",
        "Staycation/General",
        "General"
      ];
    } else if (cleanType === "staycation" || cleanType === "bot3" || isPropertyBot(cleanType)) {
      allowedCategories = [
        "Staycation/1-Day Stay",
        "Staycation/Amstel Nest",
        "Staycation/Amara Farms",
        "Staycation/Hill View",
        "Staycation/Mount View",
        "Staycation/Heavenly Villa",
        "Staycation/La Paraiso",
        "Staycation/Ambrose",
        "Staycation/General",
        "General"
      ];
    }

    // Fetch recent conversation history for prompt context & RAG enrichment
    const historyObj = await conversationService.getMessagesForPrompt(cleanSessionId);
    const historySummary = historyObj.summary || (historyObj.history || []).slice(-4).map(h => `${h.role}: ${h.content}`).join("\n");

    // 4. Perform Semantic RAG Search
    let ragQuery = textTrimmed;
    if (isStaycation && (dayIntent.isAnyDayStay || dayIntent.effectiveOneDayMode)) {
      ragQuery = `${textTrimmed} 1-Day Stay Daycation 11 AM 8 PM`;
    } else if (textTrimmed.length <= 6 && historySummary) {
      ragQuery = `${textTrimmed} ${historySummary}`;
    }
    const searchRes = await knowledgeService.searchContext(ragQuery, 4, allowedCategories);
    let ragContext = searchRes.context;

    // Prioritize Amstel Nest inside Bot 2 (boosting score)
    if (cleanType === "amstel_nest" || cleanType === "amstel" || cleanType === "bot2") {
      // Sort matches to ensure Amstel Nest chunks are presented first in context
      const matches = [...searchRes.matches];
      matches.sort((a, b) => {
        const aIsAmstel = a.filePath.includes("Amstel Nest");
        const bIsAmstel = b.filePath.includes("Amstel Nest");
        if (aIsAmstel && !bIsAmstel) return -1;
        if (!aIsAmstel && bIsAmstel) return 1;
        return 0;
      });
      ragContext = matches.map(match => `[Source: ${match.filePath} - ${match.topic}]\n${match.content}`).join("\n\n");
    }

    // Prioritize property-specific knowledge for Instagram property bots
    if (isPropertyBot(cleanType)) {
      const propConfig = PROPERTY_BOT_CONFIG[cleanType];
      const propName = propConfig.name;
      const matches = [...searchRes.matches];
      matches.sort((a, b) => {
        const aIsProp = a.filePath.includes(propName) || a.filePath.includes(propName.replace(/ /g, ''));
        const bIsProp = b.filePath.includes(propName) || b.filePath.includes(propName.replace(/ /g, ''));
        if (aIsProp && !bIsProp) return -1;
        if (!aIsProp && bIsProp) return 1;
        return 0;
      });
      ragContext = matches.map(match => `[Source: ${match.filePath} - ${match.topic}]\n${match.content}`).join("\n\n");
    }

    // Always load and prepend Bot Operational Rules from vault if available
    try {
      const vaultRoot = knowledgeService.vaultPath;
      const rulesSubPath = isDigitalDiariesBot(cleanType)
        ? "Digital Diaries/Bot Operational Rules.md"
        : "Staycation/General/Bot Operational Rules.md";
      const rulesPath = path.resolve(vaultRoot, rulesSubPath);
      if (fs.existsSync(rulesPath)) {
        const rulesContent = fs.readFileSync(rulesPath, "utf8");
        ragContext = `[Source: Bot Operational Rules]\n${rulesContent}\n\n${ragContext}`;
      }
      if (isStaycation && (dayIntent.isAnyDayStay || dayIntent.effectiveOneDayMode)) {
        const hasOneDayChunk = searchRes.matches.some(m => (m.filePath || "").includes("1-Day Stay"));
        if (!hasOneDayChunk) {
          const dayRulesPath = path.resolve(vaultRoot, "Staycation/1-Day Stay/Pricing & Meal Rules.md");
          if (fs.existsSync(dayRulesPath)) {
            const dayRulesContent = fs.readFileSync(dayRulesPath, "utf8");
            ragContext = `${ragContext}\n\n[Source: Staycation/1-Day Stay/Pricing & Meal Rules.md]\n${dayRulesContent}`;
          }
        }
      }
    } catch (rulesErr) {
      console.warn("[ChatbotService] Failed to load Bot Operational Rules:", rulesErr.message);
    }

    // 5. Query Dynamic Context (Availability, Coupons, Bookings)
    let dynamicContext = "";
    
    // Check if user is asking about booking reference (supports GLX-xxx, ST-xxx, and bare date-ref formats)
    // Flexible: allows spaces, mixed case, missing prefix, various separators
    const refRegex = /\b(GLX[\s-]*[A-Z0-9][\s-]*[A-Z0-9-]+|ST[\s]*[0-9]{8}[\s-]*[A-Z0-9]+[a-z]*|[0-9]{8}[\s-][A-Z0-9]+[a-z]*)\b/gi;
    const allRefs = [...(textTrimmed.matchAll(refRegex))].map(m => m[1].replace(/\s+/g, '').toUpperCase());
    if (allRefs.length > 0) {
      for (const rawRef of allRefs) {
        const bookingRef = rawRef.trim();
        console.log(`[ChatbotService] Querying booking ref: ${bookingRef}`);
        const booking = await dynamicDataService.getBookingStatus(bookingRef);
        if (booking) {
          dynamicContext += `### LIVE BOOKING STATUS DETECTED:\n${JSON.stringify(booking, null, 2)}\n\n`;
        } else {
          dynamicContext += `### LIVE BOOKING STATUS DETECTED:\nBooking reference "${bookingRef}" was NOT found in the database. Inform the user and direct them to call the booking team.\n\n`;
        }
      }
    }

    // Name-based booking lookup: if user provides a name in context of booking inquiry
    const nameBookingRegex = /\b(?:booking\s+(?:name|for|under)|name\s+is|booked\s+(?:by|under|for))\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/i;
    const nameMatch = textTrimmed.match(nameBookingRegex);
    if (nameMatch && !allRefs.length) {
      const customerName = nameMatch[1].trim();
      console.log(`[ChatbotService] Querying booking by name: ${customerName}`);
      const bookings = await dynamicDataService.searchBookingsByName(customerName);
      if (bookings && bookings.length > 0) {
        dynamicContext += `### LIVE BOOKING SEARCH BY NAME "${customerName}":\n${JSON.stringify(bookings, null, 2)}\n\n`;
      } else {
        dynamicContext += `### LIVE BOOKING SEARCH BY NAME "${customerName}":\nNo bookings found for name "${customerName}". Ask the user to also provide their Booking ID or Phone Number, or call the booking team.\n\n`;
      }
    }

    // NOTE: Coupon/discount code validation intentionally REMOVED. The bot must NEVER invent or validate coupon codes.

    // Perform Date Intent Extraction & Calendar Check
    const textLowerCheck = textTrimmed.toLowerCase();
    let extractedIntent = null;
    let oneDayPropSlug = null;
    let oneDaySubPropSlug = null;
    let oneDayTargetDate = null;
    let resolvedStayMode = dayIntent.isExplicitNightStay
      ? "night"
      : (dayIntent.effectiveOneDayMode ? "one_day" : null);

    if (isDateQuery) {
      let summary = "";
      try {
        const histObj = await conversationService.getMessagesForPrompt(cleanSessionId);
        const hist = histObj ? histObj.history : [];
        if (hist && hist.length > 0) {
          summary = hist.slice(-4).map(h => `${h.role}: ${h.content}`).join("\n");
        }
      } catch (histErr) {
        console.warn("[ChatbotService] Failed to load history for intent context:", histErr.message);
      }

      console.log(`[ChatbotService] Extracting date intent from query: "${textTrimmed}"`);
      const intent = await this.extractIntent(textTrimmed, summary, cleanType);
      extractedIntent = intent;
      if (intent) {
        console.log(`[ChatbotService] Extracted intent:`, JSON.stringify(intent));

        // Update entity state dynamically
        const stateUpdates = {};
        if (intent.propertySlug) {
          stateUpdates.activeProperty = PROPERTY_SLUG_TO_NAME[intent.propertySlug] || intent.propertySlug;
        }
        if (intent.subPropertySlug) stateUpdates.subProperty = intent.subPropertySlug;
        if (dayIntent.isExplicitNightStay || intent.stayMode === "night") {
          stateUpdates.stayMode = "night";
          resolvedStayMode = "night";
        } else if (dayIntent.isStrongOneDay || intent.stayMode === "one_day") {
          stateUpdates.stayMode = "one_day";
          resolvedStayMode = "one_day";
        }
        if (intent.checkInDate || intent.ddBookingDate) {
          stateUpdates.checkInDate = intent.checkInDate || intent.ddBookingDate;
          if (!intent.checkOutDate && intent.checkInDate && /^\d{4}-\d{2}-\d{2}$/.test(intent.checkInDate)) {
            stateUpdates.checkOutDate = stateUpdates.stayMode === "one_day" ? intent.checkInDate : addDaysUTC(intent.checkInDate, 1);
          }
        }
        if (intent.checkOutDate) stateUpdates.checkOutDate = intent.checkOutDate;
        if (intent.customerName) stateUpdates.customerName = intent.customerName;
        if (intent.customerPhone) stateUpdates.customerPhone = intent.customerPhone;
        if (intent.customerName || intent.customerPhone) {
          stateUpdates.funnelStage = "CONTACT_PROVIDED";
        }
        
        await conversationService.updateSessionState(cleanSessionId, stateUpdates);

        // Fetch refreshed session entity state
        const updatedState = await conversationService.getSessionState(cleanSessionId);

        // Determine effective property & sub-property from intent, user query, or entity state
        const { effectivePropSlug, effectiveSubPropSlug } = resolveEffectiveProperty(textLowerCheck, cleanType, updatedState, intent);
        oneDayPropSlug = effectivePropSlug;
        oneDaySubPropSlug = effectiveSubPropSlug;

        if (effectivePropSlug) {
          const resolvedPropName = PROPERTY_SLUG_TO_NAME[effectivePropSlug] || effectivePropSlug;
          const resolvedSub = effectiveSubPropSlug || "";
          if (resolvedPropName !== updatedState.activeProperty || resolvedSub !== (updatedState.subProperty || "")) {
            await conversationService.updateSessionState(cleanSessionId, {
              activeProperty: resolvedPropName,
              subProperty: resolvedSub
            });
          }
        }

        const effectiveCheckIn = intent.checkInDate || updatedState.checkInDate;
        oneDayTargetDate = effectiveCheckIn;
        let effectiveCheckOut = intent.checkOutDate || (intent.checkInDate ? null : updatedState.checkOutDate);

        if (effectiveCheckIn && (!effectiveCheckOut || effectiveCheckOut <= effectiveCheckIn)) {
          effectiveCheckOut = addDaysUTC(effectiveCheckIn, 1);
        }

        // Perform Staycation Availability check across ALL properties if checkIn date is identified
        if (effectiveCheckIn) {
          console.log(`[ChatbotService] Performing Staycation availability check across ALL properties for ${effectiveCheckIn} to ${effectiveCheckOut}`);
          const { pool } = require("../db");
          const propsRes = await pool.query("SELECT id, name, slug FROM properties WHERE slug != 'digital-diaries' AND is_active = true ORDER BY id ASC");
          const allPropsAvail = [];
          for (const p of propsRes.rows) {
            const subSlug = (p.slug === effectivePropSlug ? effectiveSubPropSlug : null);
            const avail = await dynamicDataService.checkStaycationAvailability(
              p.slug,
              effectiveCheckIn,
              effectiveCheckOut,
              subSlug
            );
            allPropsAvail.push(avail);
          }
          dynamicContext += `### REAL-TIME LIVE DATABASE CALENDAR AVAILABILITY FOR ALL PROPERTIES (AUTHORITATIVE):\n${JSON.stringify(allPropsAvail, null, 2)}\n*CRITICAL INSTRUCTION FOR AI*: You MUST use the above live database availability for ${effectiveCheckIn} to answer availability accurately for the requested property AND any alternative properties. If a property or villa is marked isAvailable: false or "SOLD OUT / BOOKED", it is strictly FULLY SOLD OUT for that date. NEVER suggest or list any property/villa as an available alternative if it is marked as SOLD OUT / FULLY BOOKED in the live database output above! If ALL properties are sold out for that date, state clearly that all Galaxia Karjat properties are completely sold out for that date.\n\n`;
        }

        // Determine Digital Diaries screen slug
        let effectiveScreenSlug = intent.ddScreenSlug;
        if (textLowerCheck.includes("sandy")) effectiveScreenSlug = "sandy-screen";
        else if (textLowerCheck.includes("cine love") || textLowerCheck.includes("cinelove")) effectiveScreenSlug = "cine-love";
        else if (textLowerCheck.includes("park n watch") || textLowerCheck.includes("park")) effectiveScreenSlug = "park-n-watch";
        else if (textLowerCheck.includes("baywatch") || textLowerCheck.includes("love nest") || textLowerCheck.includes("lovenest")) effectiveScreenSlug = "baywatch";

        const effectiveDDDate = intent.ddBookingDate || intent.checkInDate || updatedState.checkInDate;
        const isDDBot = isDigitalDiariesBot(cleanType) || intent.isDiariesQuery;

        if (effectiveDDDate && (effectiveScreenSlug || isDDBot)) {
          if (effectiveScreenSlug) {
            console.log(`[ChatbotService] Performing Digital Diaries availability check: ${effectiveScreenSlug} on ${effectiveDDDate} (hour: ${intent.ddStartHour})`);
            const avail = await dynamicDataService.checkDigitalDiariesAvailability(
              effectiveScreenSlug,
              effectiveDDDate,
              intent.ddStartHour,
              intent.ddDuration || 2
            );
            dynamicContext += `### REAL-TIME LIVE DATABASE CALENDAR AVAILABILITY (DIGITAL DIARIES SCREEN):\n${JSON.stringify(avail, null, 2)}\n*CRITICAL INSTRUCTION FOR AI*: You MUST use the above live database availability check to answer screen slot availability. Never state a slot is available if isAvailable is false!\n\n`;
          } else {
            console.log(`[ChatbotService] Performing Digital Diaries availability check for ALL screens on ${effectiveDDDate}`);
            const screens = ["sandy-screen", "cine-love", "park-n-watch", "baywatch"];
            const allAvail = [];
            for (const scr of screens) {
              const res = await dynamicDataService.checkDigitalDiariesAvailability(scr, effectiveDDDate, intent.ddStartHour, intent.ddDuration || 2);
              allAvail.push(res);
            }
            dynamicContext += `### REAL-TIME LIVE DATABASE CALENDAR AVAILABILITY (ALL DIGITAL DIARIES SCREENS FOR ${effectiveDDDate}):\n${JSON.stringify(allAvail, null, 2)}\n*CRITICAL INSTRUCTION FOR AI*: Use the above live database availability check to answer slot availability for today/date. List exact available slots for the screens!\n\n`;
          }
        }
      } else if (isStaycation) {
        const synced = await this.syncStaycationSessionContext({
          cleanSessionId, textLowerCheck, cleanType, dayIntent, resolvedStayMode
        });
        oneDayPropSlug = synced.oneDayPropSlug;
        oneDaySubPropSlug = synced.oneDaySubPropSlug;
        oneDayTargetDate = synced.oneDayTargetDate;
        resolvedStayMode = synced.resolvedStayMode;
      }

    } else {
      // Intent extraction skipped — still track Staycation property/stayMode state & try DD availability from saved entity state
      const updatedState = await conversationService.getSessionState(cleanSessionId);
      if (isStaycation) {
        const synced = await this.syncStaycationSessionContext({
          cleanSessionId, textLowerCheck, cleanType, dayIntent, resolvedStayMode, updatedState
        });
        oneDayPropSlug = synced.oneDayPropSlug;
        oneDaySubPropSlug = synced.oneDaySubPropSlug;
        oneDayTargetDate = synced.oneDayTargetDate;
        resolvedStayMode = synced.resolvedStayMode;
      }
      const isDDBot = isDigitalDiariesBot(cleanType);
      const savedDDDate = updatedState.checkInDate;

      if (savedDDDate && isDDBot) {
        // Try to extract hour from the raw message (e.g. "6pm", "3pm")
        const hourMatch = textTrimmed.match(/(\d{1,2})\s*(?:pm|am)/i);
        let ddHour = null;
        if (hourMatch) {
          ddHour = parseInt(hourMatch[1]);
          if (textTrimmed.toLowerCase().includes('pm') && ddHour < 12) ddHour += 12;
          if (textTrimmed.toLowerCase().includes('am') && ddHour === 12) ddHour = 0;
        }

        console.log(`[ChatbotService] Intent null — fallback DD availability check from saved state: date=${savedDDDate}, hour=${ddHour}`);
        const screens = ["sandy-screen", "cine-love", "park-n-watch", "baywatch"];
        const allAvail = [];
        for (const scr of screens) {
          const res = await dynamicDataService.checkDigitalDiariesAvailability(scr, savedDDDate, ddHour, 2);
          allAvail.push(res);
        }
        dynamicContext += `### REAL-TIME LIVE DATABASE CALENDAR AVAILABILITY (ALL DIGITAL DIARIES SCREENS FOR ${savedDDDate}${ddHour ? ` at ${ddHour}:00` : ''}):\n${JSON.stringify(allAvail, null, 2)}\n*CRITICAL INSTRUCTION FOR AI*: Use the above live database availability check to answer slot availability. List exact available slots for the screens!\n\n`;
      }
    }

    // Inject Authoritative 1-Day Stay (Daycation) Eligibility & Pricing Helper Context
    if (isStaycation && (resolvedStayMode === "one_day" || dayIntent.isAnyDayStay)) {
      const oneDayCtx = await dynamicDataService.getOneDayStayContext(
        oneDayTargetDate,
        oneDayPropSlug,
        oneDaySubPropSlug
      );
      const softNote = dayIntent.isSoftOneDay && resolvedStayMode !== "one_day"
        ? `\n*HELPER NOTE*: Customer asked for "only 1 day / short visit". Offer BOTH *1-Day Stay (11:00 AM - 8:00 PM)* and *Night Stay (1:00 PM - 10:00 AM next day)* clearly with their respective rates (unless date is Saturday/Prime, where ONLY Night Stay applies)!`
        : "";
      dynamicContext += `### LIVE 1-DAY STAY (DAYCATION) ELIGIBILITY & AUTHORITATIVE PRICING:${softNote}\n${JSON.stringify(oneDayCtx, null, 2)}\n*CRITICAL INSTRUCTION FOR AI*: For 1-Day Stay / Daycation / short-stay queries, strictly use the timings (11:00 AM - 8:00 PM), eligibility, meal rules, and exact base/extra charges above. NEVER quote 1-Day Stay on Saturdays or Prime/Override dates; NEVER promise dinner/breakfast on 1-Day Stay; NEVER offer Without Food on Bamboosa or With Food on La Paraiso/Heavenly Villa/Mount View/Hill View/Amara Farms; NEVER say pets are allowed at Amstel Nest or Heavenly Villa.\n\n`;
    }

    // Deterministic Staycation Weekday ₹500 Discount Tracking & Evaluation (Staycation bots ONLY)
    if (isStaycation) {
      dynamicContext += await this.evaluateStaycationDiscount({
        cleanSessionId,
        cleanType,
        textLower,
        preState,
        extractedIntent,
        isDiscountAsk,
        isHalfDayInquiry,
      });
    }

    // Fetch active general offers to inject if user asks for discounts/offers
    if (textTrimmed.toLowerCase().includes("offer") || textTrimmed.toLowerCase().includes("coupon") || textTrimmed.toLowerCase().includes("discount")) {
      const offers = await dynamicDataService.getActiveOffers();
      dynamicContext += `### LIVE ACTIVE PROMOTIONS:\n${JSON.stringify(offers, null, 2)}\n\n`;
    }

    // 6. Fetch conversation history with summarization
    const { history, summary } = await conversationService.getMessagesForPrompt(cleanSessionId);

    // 7. Build LLM prompt with Active Entity State
    const entityState = await conversationService.getSessionState(cleanSessionId);
    const finalMessages = promptBuilder.buildMessages(botType, summary, history, textTrimmed, ragContext, dynamicContext, entityState);

    // 8. Generate response via LLM
    const aiResult = await aiProviderService.generateCompletion(finalMessages, 0.2, cleanType);

    // Enforce single-asterisk WhatsApp bold formatting across all bots (NO double asterisks)
    let cleanReplyText = (aiResult.text || "").replace(/\*\*(.*?)\*\*/g, '*$1*').trim();
    // Fallback: if AI returned empty/null/too-short reply, use a safe default instead of saving blank message
    const isEmptyOrUseless = !cleanReplyText || cleanReplyText.length < 5 || /^[\s\n\r.*_\-]+$/.test(cleanReplyText);
    if (isEmptyOrUseless) {
      console.warn("[ChatbotService] AI returned empty/useless reply — using fallback message. Raw:", JSON.stringify(aiResult.text));
      const fallbackPhone = (cleanType === "amstel_nest" || cleanType === "amstel" || cleanType === "bot2") ? "+91 99877 34458 (tel:+919987734458)" : "+91 81695 19564 (tel:+918169519564)";
      cleanReplyText = `Sorry, I couldn't process your request right now. Please try again or call our booking team at ${fallbackPhone} for immediate assistance.`;
    }

    // 9. Save Messages in Database
    await conversationService.saveUserMessage(sessionId, textTrimmed, customerPhone, phoneNumberId, botType, platform);
    if (entityState) {
      await conversationService.updateSessionState(cleanSessionId, entityState);
    }
    const savedMsg = await conversationService.saveAssistantMessage(cleanSessionId, cleanReplyText);

    // 9b. Write last request debug telemetry
    try {
      const debugData = {
        timestamp: new Date().toISOString(),
        userMessage: textTrimmed,
        botType,
        retrievedKnowledge: ragContext,
        dynamicContext: dynamicContext,
        finalPrompt: finalMessages,
        reply: cleanReplyText,
        latency: aiResult.latency,
        tokenUsage: aiResult.usage,
        cost: aiResult.cost,
        cached: false
      };
      fs.writeFileSync(path.resolve(__dirname, "../../data/last_request_debug.json"), JSON.stringify(debugData, null, 2), "utf8");
    } catch (debugErr) {
      console.warn("[ChatbotService] Failed to save debug logs:", debugErr.message);
    }

    // 10. Cache Response if it was a high-scoring semantic question (and NOT a date, discount, or coupon query)
    if (!bypassCache && configManager.get("CACHE_ENABLED") && textTrimmed.length > 5 && textTrimmed.length < 50) {
      this.cache[cacheKey] = cleanReplyText;
      this.saveCache();
    }

    return {
      reply: cleanReplyText,
      latency: aiResult.latency,
      tokenUsage: aiResult.usage,
      cost: aiResult.cost,
      retrievedChunksCount: searchRes.matches.length,
      cached: false,
      messageId: savedMsg.id,
      sessionId: cleanSessionId,
      humanModeSkipped: false
    };
  }

  async syncStaycationSessionContext({
    cleanSessionId,
    textLowerCheck,
    cleanType,
    dayIntent,
    resolvedStayMode,
    updatedState = null,
  }) {
    const state = updatedState || await conversationService.getSessionState(cleanSessionId);
    const { effectivePropSlug, effectiveSubPropSlug } = resolveEffectiveProperty(textLowerCheck, cleanType, state);
    const nextUpdates = {};
    if (effectivePropSlug) {
      const resolvedPropName = PROPERTY_SLUG_TO_NAME[effectivePropSlug] || effectivePropSlug;
      const resolvedSub = effectiveSubPropSlug || "";
      if (resolvedPropName !== state.activeProperty || resolvedSub !== (state.subProperty || "")) {
        nextUpdates.activeProperty = resolvedPropName;
        nextUpdates.subProperty = resolvedSub;
      }
    }
    let nextStayMode = resolvedStayMode;
    if (dayIntent.isExplicitNightStay && state.stayMode !== "night") {
      nextUpdates.stayMode = "night";
      nextStayMode = "night";
    } else if (dayIntent.isStrongOneDay && state.stayMode !== "one_day") {
      nextUpdates.stayMode = "one_day";
      nextStayMode = "one_day";
    }
    if (Object.keys(nextUpdates).length > 0) {
      await conversationService.updateSessionState(cleanSessionId, nextUpdates);
    }
    return {
      oneDayPropSlug: effectivePropSlug,
      oneDaySubPropSlug: effectiveSubPropSlug,
      oneDayTargetDate: state.checkInDate || null,
      resolvedStayMode: nextStayMode,
    };
  }

  async evaluateStaycationDiscount({
    cleanSessionId,
    cleanType,
    textLower,
    preState,
    extractedIntent,
    isDiscountAsk,
    isHalfDayInquiry,
  }) {
    if (!isStaycationBot(cleanType)) return "";

    const newlyExtractedCheckInDate = extractedIntent?.checkInDate || null;
    const shouldEvaluate = isDiscountAsk || (Boolean(preState?.awaitingDateForDiscount) && Boolean(newlyExtractedCheckInDate));
    if (!shouldEvaluate) return "";

    const prevCount = Number(preState?.discountAskCount || 0);
    const nextDiscountAskCount = isDiscountAsk ? prevCount + 1 : prevCount;
    if (nextDiscountAskCount <= 0) return "";

    const latestState = await conversationService.getSessionState(cleanSessionId);
    const { effectivePropSlug } = resolveEffectiveProperty(textLower, cleanType, latestState, extractedIntent);
    const effectivePropDisplay = PROPERTY_SLUG_TO_NAME[effectivePropSlug] || latestState?.activeProperty || "Not specified";

    const effectiveCheckIn = extractedIntent?.checkInDate || latestState?.checkInDate || null;
    const effectiveCheckOut = extractedIntent?.checkOutDate || (extractedIntent?.checkInDate ? null : latestState?.checkOutDate) || null;

    const isAmstelBot = cleanType === "amstel_nest" || cleanType === "amstel" || cleanType === "bot2";
    const isAmstelProp = effectivePropSlug === "amstel-nest" || (latestState?.activeProperty || "").toLowerCase().includes("amstel");
    const discountPhone = (isAmstelBot || isAmstelProp) ? "+91 99877 34458" : "+91 81695 19564";
    const discountPhoneTel = (isAmstelBot || isAmstelProp) ? "tel:+919987734458" : "tel:+918169519564";

    const stateUpdates = { discountAskCount: nextDiscountAskCount };
    if (effectivePropSlug && PROPERTY_SLUG_TO_NAME[effectivePropSlug] && PROPERTY_SLUG_TO_NAME[effectivePropSlug] !== latestState?.activeProperty) {
      stateUpdates.activeProperty = PROPERTY_SLUG_TO_NAME[effectivePropSlug];
    }

    let status = "";
    let detailsBlock = "";

    if (nextDiscountAskCount === 1) {
      status = "REJECT_FIRST_ASK";
      stateUpdates.awaitingDateForDiscount = false;
      detailsBlock =
        `- Instruction: Answer any date/rate/availability question if asked, and politely decline the discount request WITHOUT mentioning any ₹500 offer, future discount, or asking them to ask again (e.g., "Our listed rates are already the best available value.").`;
    } else if (isHalfDayInquiry) {
      status = "INELIGIBLE_HALF_DAY";
      stateUpdates.awaitingDateForDiscount = false;
      detailsBlock =
        `- Check-in Date: ${effectiveCheckIn || "Not specified"}\n` +
        `- Property: ${effectivePropDisplay}\n` +
        `- Instruction: Explain clearly that the ₹500 weekday discount applies to *Night Stays (full overnight Mon–Thu stays) ONLY*, NOT 1-Day Stay (Daycation) or half-day stays.`;
    } else if (!effectiveCheckIn) {
      status = "PRESSURIZE_FOR_DATES_FIRST";
      stateUpdates.awaitingDateForDiscount = true;
      detailsBlock =
        `- Check-in Date: Not provided yet\n` +
        `- Property: ${effectivePropDisplay}\n` +
        `- Instruction: Ask the customer to share their exact check-in and check-out dates first, since rates and any applicable offers depend strictly on the dates. Do NOT mention or promise any ₹500 discount before checking their dates.`;
    } else {
      const dbOverrideDates = await dynamicDataService.getActiveOverrideDates();

      const nights = evaluateStayNights(effectiveCheckIn, effectiveCheckOut, dbOverrideDates);
      if (nights.length === 0) {
        status = "PRESSURIZE_FOR_DATES_FIRST";
        stateUpdates.awaitingDateForDiscount = true;
        detailsBlock =
          `- Check-in Date: Not valid / not confirmed yet\n` +
          `- Property: ${effectivePropDisplay}\n` +
          `- Instruction: Ask the customer to share their exact check-in and check-out dates first, since rates and any applicable offers depend strictly on the dates. Do NOT mention or promise any ₹500 discount yet.`;
      } else {
        stateUpdates.awaitingDateForDiscount = false;
        const eligibleNights = nights.filter(n => n.isEligible);
        const ineligibleNights = nights.filter(n => !n.isEligible);
        const safeOut = (/^\d{4}-\d{2}-\d{2}$/.test(effectiveCheckOut || "") && effectiveCheckOut > effectiveCheckIn)
          ? effectiveCheckOut
          : addDaysUTC(effectiveCheckIn, 1);
        const nightSummary = nights
          .map(n => `${n.date} (${n.dayName}${n.isPrime ? ", PRIME/FESTIVE" : n.isMonToThu ? ", Mon-Thu" : ", Weekend"})`)
          .join("; ");

        if (eligibleNights.length === 0) {
          status = "INELIGIBLE_WEEKEND_OR_PRIME";
          detailsBlock =
            `- Check-in Date: ${effectiveCheckIn} (${nights[0].dayName})\n` +
            `- Check-out Date: ${safeOut}\n` +
            `- Property: ${effectivePropDisplay}\n` +
            `- Stay Nights Evaluated: ${nightSummary}\n` +
            `- Instruction: Explain politely that no discount is available on weekend (Fri/Sat/Sun) or prime/festive dates. The ₹500 weekday discount applies only to non-prime Mon–Thu full-day stays.`;
        } else {
          status = "ELIGIBLE_FLAT_500_FULLDAY";
          const mixedNote = ineligibleNights.length > 0
            ? `\n- Mixed Stay Note: Only non-prime Mon–Thu night(s) (${eligibleNights.map(n => `${n.date} ${n.dayName}`).join(", ")}) qualify for the flat ₹500 weekday discount; weekend/prime night(s) (${ineligibleNights.map(n => `${n.date} ${n.dayName}`).join(", ")}) have no discount.`
            : "";
          detailsBlock =
            `- Check-in Date: ${effectiveCheckIn} (${nights[0].dayName})\n` +
            `- Check-out Date: ${safeOut}\n` +
            `- Property: ${effectivePropDisplay}\n` +
            `- Stay Nights Evaluated: ${nightSummary}\n` +
            `- Booking Phone: ${discountPhone} (${discountPhoneTel})${mixedNote}\n` +
            `- Instruction: Grant the flat *₹500* weekday discount (applicable on *full-day stay only*) and inform the customer clearly that it is applied manually over a call by calling our booking team at ${discountPhone} (${discountPhoneTel}) during office hours (10 AM to 8 PM). Do NOT invent any coupon or promo code.`;
        }
      }
    }

    await conversationService.updateSessionState(cleanSessionId, stateUpdates);

    return `### STAYCATION WEEKDAY DISCOUNT EVALUATION (AUTHORITATIVE):\n- Status: ${status}\n- Discount Ask Count: ${nextDiscountAskCount}\n${detailsBlock}\n\n`;
  }
}

module.exports = new ChatbotService();
