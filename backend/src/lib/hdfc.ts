import crypto from "crypto";

export interface HdfcConfig {
    baseUrl: string;
    apiKey: string;
    merchantId: string;
    clientId: string;
    responseKey: string;
    webhookUsername: string;
    webhookPassword: string;
    testReturnUrl: string;
    stayReturnUrl: string;
    resellerId: string;
}

export interface HdfcSessionInput {
    orderId: string;
    amountInrStr: string;
    customerId: string;
    customerName: string;
    customerEmail?: string | null;
    customerPhone: string;
    returnUrl: string;
    description: string;
    udf1?: string;
    udf2?: string;
}

export interface HdfcOrderStatus {
    id?: string;
    order_id?: string;
    status: string;
    status_id?: number;
    amount?: string | number;
    currency?: string;
    txn_id?: string;
    txn_uuid?: string;
    payment_method?: string;
    payment_method_type?: string;
    bank_error_message?: string;
    error_message?: string;
    [key: string]: any;
}

const HDFC_NON_RETRY_FAILURE_STATUSES = new Set([
    "AUTHENTICATION_FAILED",
    "AUTHORIZATION_FAILED",
    "JUSPAY_DECLINED",
    "DECLINED",
    "FAILED",
    "VOIDED",
    "AUTHORIZATION_REVOKED",
    "AUTO_REFUNDED",
]);

/** Load HDFC SmartGateway configuration strictly from environment variables (no sandbox defaults for production keys). */
export function getHdfcConfig(): HdfcConfig {
    const baseUrl = (process.env.HDFC_BASE_URL || "").trim().replace(/\/+$/, "");
    const apiKey = (process.env.HDFC_API_KEY || "").trim();
    const merchantId = (process.env.HDFC_MERCHANT_ID || "").trim();
    const clientId = (process.env.HDFC_CLIENT_ID || "").trim();
    const responseKey = (process.env.HDFC_RESPONSE_KEY || "").trim();
    const webhookUsername = (process.env.HDFC_WEBHOOK_USERNAME || "").trim();
    const webhookPassword = (process.env.HDFC_WEBHOOK_PASSWORD || "").trim();

    const rawFrontend = (process.env.FRONTEND_URL || "https://www.galaxiaresorts.com")
        .trim()
        .replace(/\/+$/, "");
    const frontendBase = rawFrontend === "https://galaxiaresorts.com"
        ? "https://www.galaxiaresorts.com"
        : rawFrontend;

    const testReturnUrl = (
        process.env.HDFC_TEST_RETURN_URL ||
        process.env.HDFC_RETURN_URL ||
        `${frontendBase}/testpayment/hdfc-return`
    ).trim();

    const stayReturnUrl = (
        process.env.HDFC_STAY_RETURN_URL ||
        `${frontendBase}/staycation/hdfc-return`
    ).trim();

    return {
        baseUrl,
        apiKey,
        merchantId,
        clientId,
        responseKey,
        webhookUsername,
        webhookPassword,
        testReturnUrl,
        stayReturnUrl,
        resellerId: (process.env.HDFC_RESELLER_ID || "").trim(),
    };
}

function assertGatewayConfigured(cfg: HdfcConfig): void {
    if (!cfg.baseUrl || !cfg.apiKey || !cfg.merchantId || !cfg.clientId || !cfg.responseKey) {
        throw new Error("HDFC SmartGateway configuration is incomplete on the server");
    }
}

function buildHdfcHeaders(cfg: HdfcConfig, customerId: string): Record<string, string> {
    const headers: Record<string, string> = {
        "Authorization": `Basic ${Buffer.from(cfg.apiKey).toString("base64")}`,
        "Content-Type": "application/json",
        "x-merchantid": cfg.merchantId,
        "x-customerid": customerId,
    };
    if (cfg.resellerId) {
        headers["x-resellerid"] = cfg.resellerId;
    }
    return headers;
}

/** Generate an alphanumeric order_id strictly <= 20 chars as required by HDFC SmartGateway. */
export function generateHdfcOrderId(prefix: "GX" | "ST" = "GX"): string {
    const ts = Date.now().toString(36).toUpperCase();
    const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
    return `${prefix}${ts}${rand}`.slice(0, 20);
}

/** Clean customer phone into 10-digit Indian mobile number where possible. */
export function normalizeIndianPhone(phone?: string | null): string {
    const digits = String(phone || "").replace(/\D/g, "");
    return digits.length >= 10 ? digits.slice(-10) : digits;
}

/** Build HMAC secret for internal order amount & stateless receipt tokens (fails closed if gateway keys missing). */
function getInternalSigningSecret(cfg: HdfcConfig): string {
    const secret = (process.env.HDFC_AMOUNT_HMAC_SECRET || cfg.responseKey || cfg.apiKey).trim();
    if (!secret) {
        throw new Error("HDFC signing secret is not configured");
    }
    return secret;
}

/** Timing-safe string equality comparison. */
function timingSafeEqualStr(a: string, b: string): boolean {
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

/** Generate HMAC-SHA256 binding an HDFC order_id to its expected amount in paise. */
export function generateAmountHmac(orderId: string, amountPaise: number): string {
    const cfg = getHdfcConfig();
    const secret = getInternalSigningSecret(cfg);
    return crypto.createHmac("sha256", secret).update(`${orderId}|${amountPaise}`).digest("hex");
}

/** Verify stored _amountHmac in constant time. */
export function verifyAmountHmac(orderId: string, amountPaise: number, mac?: string | null): boolean {
    if (!mac || typeof mac !== "string") return false;
    try {
        const expected = generateAmountHmac(orderId, amountPaise);
        return timingSafeEqualStr(expected, mac);
    } catch {
        return false;
    }
}

/** Sign opaque receipt token so /staycation/booking-success fallback cannot be enumerated by orderId alone. */
export function generateReceiptToken(orderId: string): string {
    const cfg = getHdfcConfig();
    const secret = getInternalSigningSecret(cfg);
    return crypto.createHmac("sha256", secret).update(`receipt:${orderId}`).digest("hex").slice(0, 32);
}

/** Verify receipt token in constant time. */
export function verifyReceiptToken(orderId: string, token?: string | null): boolean {
    if (!token || typeof token !== "string") return false;
    try {
        const expected = generateReceiptToken(orderId);
        return timingSafeEqualStr(expected, token);
    } catch {
        return false;
    }
}

function safeDecodeURIComponent(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

/** Check whether HDFC_RESPONSE_KEY is absent or masked (e.g. "********70" from portal export). */
export function isHdfcResponseKeyMasked(): boolean {
    const key = getHdfcConfig().responseKey;
    return !key || key.includes("*");
}

/**
 * Verify HDFC SmartGateway return URL HMAC-SHA256 signature against RESPONSE_KEY.
 * Returns false if RESPONSE_KEY is missing, masked, or signature does not match.
 */
export function verifyHdfcReturnSignature(params: Record<string, any>): boolean {
    const cfg = getHdfcConfig();
    if (!cfg.responseKey || cfg.responseKey.includes("*")) return false;

    const rawSig = params?.signature;
    if (!rawSig || typeof rawSig !== "string") return false;

    const sigAlgo = params?.signature_algorithm ? String(params.signature_algorithm).toUpperCase() : "HMAC-SHA256";
    if (sigAlgo !== "HMAC-SHA256") return false;

    const filtered: Record<string, string> = {};
    for (const key of Object.keys(params)) {
        if (key !== "signature" && key !== "signature_algorithm" && params[key] !== undefined && params[key] !== null) {
            filtered[key] = String(params[key]);
        }
    }

    const receivedHmac = safeDecodeURIComponent(rawSig);

    // Variant 1: raw sorted keys (matches existing tested HDFC return behavior & Express handler)
    const rawParamString = Object.keys(filtered)
        .sort()
        .map((k) => `${k}=${filtered[k]}`)
        .join("&");
    const computedRaw = crypto
        .createHmac("sha256", cfg.responseKey)
        .update(encodeURIComponent(rawParamString))
        .digest("base64");
    if (timingSafeEqualStr(safeDecodeURIComponent(computedRaw), receivedHmac)) {
        return true;
    }

    // Variant 2: per docs specification where keys/values are percentage-encoded before ASCII sort
    const encodedEntries: [string, string][] = Object.keys(filtered).map((k) => [
        encodeURIComponent(k),
        encodeURIComponent(filtered[k]),
    ]);
    encodedEntries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const perEncodedString = encodedEntries.map(([k, v]) => `${k}=${v}`).join("&");
    const computedEncoded = crypto
        .createHmac("sha256", cfg.responseKey)
        .update(encodeURIComponent(perEncodedString))
        .digest("base64");

    return timingSafeEqualStr(safeDecodeURIComponent(computedEncoded), receivedHmac);
}

/** Verify incoming HDFC Webhook HTTP Basic Auth credentials (fails closed if env vars unset). */
export function verifyHdfcWebhookBasicAuth(authHeader?: string | string[]): boolean {
    const cfg = getHdfcConfig();
    if (!cfg.webhookUsername || !cfg.webhookPassword) {
        return false;
    }
    if (typeof authHeader !== "string" || !authHeader.startsWith("Basic ")) {
        return false;
    }
    const decoded = Buffer.from(authHeader.slice(6), "base64").toString("utf8");
    const colonIdx = decoded.indexOf(":");
    if (colonIdx === -1) return false;
    const username = decoded.slice(0, colonIdx);
    const password = decoded.slice(colonIdx + 1);
    return timingSafeEqualStr(username, cfg.webhookUsername) && timingSafeEqualStr(password, cfg.webhookPassword);
}

/** Create an HDFC SmartGateway payment page session (POST /session). */
export async function createHdfcSession(input: HdfcSessionInput): Promise<any> {
    const cfg = getHdfcConfig();
    assertGatewayConfigured(cfg);

    const nameParts = String(input.customerName || "Guest").trim().split(/\s+/);
    const firstName = (nameParts[0] || "Guest").replace(/[^a-zA-Z0-9().\-_\s]/g, "") || "Guest";
    const lastName = (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "").replace(/[^a-zA-Z0-9().\-_\s]/g, "");
    const cleanPhone = normalizeIndianPhone(input.customerPhone);

    const payload: Record<string, any> = {
        order_id: input.orderId,
        amount: input.amountInrStr,
        currency: "INR",
        customer_id: input.customerId,
        customer_email: input.customerEmail || "",
        customer_phone: cleanPhone,
        payment_page_client_id: cfg.clientId,
        action: "paymentPage",
        return_url: input.returnUrl,
        description: input.description,
        first_name: firstName,
        last_name: lastName,
    };
    if (input.udf1) payload.udf1 = input.udf1;
    if (input.udf2) payload.udf2 = input.udf2;

    const response = await fetch(`${cfg.baseUrl}/session`, {
        method: "POST",
        headers: buildHdfcHeaders(cfg, input.customerId),
        body: JSON.stringify(payload),
    });

    const data: any = await response.json().catch(() => ({}));
    if (!response.ok || !data?.payment_links?.web) {
        const msg = data?.error_message || data?.message || `HDFC session failed (${response.status})`;
        throw new Error(msg);
    }

    return data;
}

/** Fetch authoritative order status from HDFC SmartGateway (GET /orders/:orderId). Fails closed on error. */
export async function getHdfcOrderStatus(orderId: string, customerIdTag = "status_check"): Promise<HdfcOrderStatus> {
    const cfg = getHdfcConfig();
    assertGatewayConfigured(cfg);

    const response = await fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}`, {
        method: "GET",
        headers: buildHdfcHeaders(cfg, customerIdTag),
    });

    if (!response.ok) {
        const errText = await response.text().catch(() => "");
        throw new Error(`HDFC status check failed (${response.status}): ${errText || "no body"}`);
    }

    const data = (await response.json()) as HdfcOrderStatus;
    if (data?.order_id && String(data.order_id) !== orderId) {
        throw new Error(`HDFC order_id mismatch: requested ${orderId}, received ${data.order_id}`);
    }
    return data;
}

/** Convert HDFC INR decimal string/number into exact integer paise (or null if absent/invalid). */
export function parseHdfcAmountPaise(orderData: HdfcOrderStatus): number | null {
    if (orderData?.amount === undefined || orderData?.amount === null || orderData.amount === "") {
        return null;
    }
    const num = Number(orderData.amount);
    if (!Number.isFinite(num)) return null;
    return Math.round(num * 100);
}

/** Determine whether an HDFC order status represents a terminal failure vs still pending. */
export function mapHdfcNonChargedStatus(hdfcStatus?: string): "failed" | "pending" {
    const normalized = String(hdfcStatus || "").toUpperCase();
    return HDFC_NON_RETRY_FAILURE_STATUSES.has(normalized) ? "failed" : "pending";
}
