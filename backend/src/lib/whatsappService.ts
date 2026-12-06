// ───────────────────────────────────────────────────────────────
//  WhatsApp Service — Send booking confirmations via chatbot
//
//  Each module has its own chatbot number:
//  - Digital Diaries → DD_WHATSAPP_PHONE_NUMBER_ID / DD_WHATSAPP_TOKEN
//  - Staycation 1 (All properties except Amstel Nest) → STAY1_WHATSAPP_PHONE_NUMBER_ID / STAY1_WHATSAPP_TOKEN
//  - Staycation 2 (Amstel Nest) → STAY2_WHATSAPP_PHONE_NUMBER_ID / STAY2_WHATSAPP_TOKEN
//
//  Booking confirmations use approved Meta templates (dd_booking_confirmation,
//  staycation_booking_confirmation, amstelnest_booking_confirmation) to ensure delivery outside the 24h window.
// ───────────────────────────────────────────────────────────────

export type ChatbotId = "dd" | "stay1" | "stay2" | "otp";

interface ChatbotConfig {
    token: string;
    phoneNumberId: string;
}

/**
 * Get the chatbot config for a given module.
 * Staycation bots require dedicated credentials (never silently fall back to OTP number).
 */
function getChatbotConfig(chatbot: ChatbotId): ChatbotConfig | null {
    const envMap: Record<ChatbotId, { tokenKey: string; phoneKey: string }> = {
        dd:    { tokenKey: "DD_WHATSAPP_TOKEN",    phoneKey: "DD_WHATSAPP_PHONE_NUMBER_ID" },
        stay1: { tokenKey: "STAY1_WHATSAPP_TOKEN", phoneKey: "STAY1_WHATSAPP_PHONE_NUMBER_ID" },
        stay2: { tokenKey: "STAY2_WHATSAPP_TOKEN", phoneKey: "STAY2_WHATSAPP_PHONE_NUMBER_ID" },
        otp:   { tokenKey: "WHATSAPP_TOKEN",       phoneKey: "WHATSAPP_PHONE_NUMBER_ID" },
    };

    const keys = envMap[chatbot];
    const allowOtpFallback = chatbot === "dd" || chatbot === "otp";
    const token = process.env[keys.tokenKey] || (allowOtpFallback ? process.env.WHATSAPP_TOKEN : undefined);
    const phoneNumberId = process.env[keys.phoneKey] || (allowOtpFallback ? process.env.WHATSAPP_PHONE_NUMBER_ID : undefined);

    if (!token || !phoneNumberId) {
        console.warn(`[WhatsApp:${chatbot}] Missing credentials — skipping`);
        return null;
    }

    return { token, phoneNumberId };
}

/**
 * Reject empty, short (<10 digits), or dummy zero-filled phone numbers (e.g. "0000000000" from manual bookings).
 */
export function isValidWhatsAppPhone(phone?: string | null): boolean {
    if (!phone) return false;
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || /^0+$/.test(digits)) return false;
    if (digits.length === 12 && digits.startsWith("91") && /^0+$/.test(digits.slice(2))) return false;
    return true;
}

function normalizePhone(phone: string): string {
    let cleaned = phone.replace(/[\s\-\(\)]/g, "");
    if (cleaned.startsWith("0")) cleaned = cleaned.substring(1);
    if (!cleaned.startsWith("+")) {
        if (cleaned.startsWith("91") && cleaned.length === 12) {
            cleaned = "+" + cleaned;
        } else {
            cleaned = "+91" + cleaned;
        }
    }
    return cleaned;
}

/**
 * Send a text message via a specific chatbot's WhatsApp number.
 * After sending, logs the message to the chatbot DB (chat_sessions / chat_messages)
 * so it appears in the chatbot dashboard.
 */
export async function sendWhatsAppMessage(chatbot: ChatbotId, phone: string, message: string, addBookedTag: boolean = false): Promise<boolean> {
    if (!isValidWhatsAppPhone(phone)) return false;
    const config = getChatbotConfig(chatbot);
    if (!config) return false;

    const waPhone = normalizePhone(phone);
    const bare = waPhone.startsWith("+") ? waPhone.substring(1) : waPhone;

    try {
        const res = await fetch(`https://graph.facebook.com/v21.0/${config.phoneNumberId}/messages`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${config.token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                messaging_product: "whatsapp",
                to: bare,
                type: "text",
                text: { body: message },
            }),
        });

        if (!res.ok) {
            const errBody = await res.text();
            console.error(`[WhatsApp:${chatbot}] Send failed:`, res.status, errBody);
            return false;
        }

        const data: any = await res.json();
        console.log(`[WhatsApp:${chatbot}] Message sent to ${bare}:`, data.messages?.[0]?.id);

        // ── Log confirmation to chatbot DB ──
        try {
            await logConfirmationToChat(config.phoneNumberId, bare, message, addBookedTag, chatbot);
        } catch (dbErr: any) {
            console.warn(`[WhatsApp:${chatbot}] Failed to log to chat DB:`, dbErr.message);
        }

        return true;
    } catch (err: any) {
        console.error(`[WhatsApp:${chatbot}] Error:`, err.message);
        return false;
    }
}

/**
 * Send a template message via a specific chatbot's WhatsApp number.
 * After sending, logs the message to the chatbot DB (chat_sessions / chat_messages)
 * so it appears in the chatbot dashboard.
 */
export async function sendWhatsAppTemplateMessage(
    chatbot: ChatbotId,
    phone: string,
    templateName: string,
    parameters: string[],
    languageCode: string = "en",
    addBookedTag: boolean = false
): Promise<boolean> {
    if (!isValidWhatsAppPhone(phone)) return false;
    const config = getChatbotConfig(chatbot);
    if (!config) return false;

    const waPhone = normalizePhone(phone);
    const bare = waPhone.startsWith("+") ? waPhone.substring(1) : waPhone;

    try {
        const bodyParameters = parameters.map(p => ({
            type: "text",
            text: p
        }));

        const payload = {
            messaging_product: "whatsapp",
            to: bare,
            type: "template",
            template: {
                name: templateName,
                language: {
                    code: languageCode
                },
                components: [
                    {
                        type: "body",
                        parameters: bodyParameters
                    }
                ]
            }
        };

        const res = await fetch(`https://graph.facebook.com/v21.0/${config.phoneNumberId}/messages`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${config.token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
        });

        if (!res.ok) {
            const errBody = await res.text();
            console.error(`[WhatsApp:${chatbot}] Template send failed:`, res.status, errBody);
            return false;
        }

        const data: any = await res.json();
        console.log(`[WhatsApp:${chatbot}] Template '${templateName}' sent to ${bare}:`, data.messages?.[0]?.id);

        // Reconstruct human-readable message for chat logs (so dashboard shows what customer actually received)
        let logMessage: string;
        if (templateName === "dd_booking_confirmation") {
            logMessage = `*Booking Confirmed* ✅\n\nYour booking has been confirmed!\n\n*Booking Ref:* ${parameters[0]}\n\nYou can view or download your booking voucher here:\n${parameters[1]}\n\nWe look forward to hosting you!\n\n-- Galaxia Resorts\nwww.galaxiaresorts.com`;
        } else if (templateName === "staycation_booking_confirmation") {
            logMessage = `*Booking Confirmed* ✅\n\nThank you for booking with Galaxia.\n\n*Booking Ref:* ${parameters[0]}\n\nYou can view or download your booking voucher here:\n${parameters[1]}\n\nWe look forward to welcoming you!\n\n-- Galaxia Resorts\nwww.galaxiaresorts.com`;
        } else if (templateName === "amstelnest_booking_confirmation") {
            logMessage = `*Booking Confirmed* ✅\n\nThank you for booking with Amstel Nest by Galaxia.\n\n*Booking Ref:* ${parameters[0]}\n\nYou can view or download your booking voucher here:\n${parameters[1]}\n\nWe look forward to welcoming you!\n\n-- Galaxia Resorts\nwww.galaxiaresorts.com`;
        } else {
            logMessage = `[Template: ${templateName}]\n` + parameters.map((p, idx) => `{{${idx + 1}}}: ${p}`).join("\n");
        }
        try {
            await logConfirmationToChat(config.phoneNumberId, bare, logMessage, addBookedTag, chatbot);
        } catch (dbErr: any) {
            console.warn(`[WhatsApp:${chatbot}] Failed to log template to chat DB:`, dbErr.message);
        }

        return true;
    } catch (err: any) {
        console.error(`[WhatsApp:${chatbot}] Template error:`, err.message);
        return false;
    }
}

/**
 * Send a document (e.g. PDF) via a specific chatbot's WhatsApp number.
 * The document must be publicly accessible via URL.
 */
export async function sendWhatsAppDocument(
    chatbot: ChatbotId,
    phone: string,
    documentUrl: string,
    filename: string,
    caption?: string
): Promise<boolean> {
    if (!isValidWhatsAppPhone(phone)) return false;
    const config = getChatbotConfig(chatbot);
    if (!config) return false;

    const waPhone = normalizePhone(phone);
    const bare = waPhone.startsWith("+") ? waPhone.substring(1) : waPhone;

    try {
        const body: any = {
            messaging_product: "whatsapp",
            to: bare,
            type: "document",
            document: {
                link: documentUrl,
                filename,
            },
        };
        if (caption) body.document.caption = caption;

        const res = await fetch(`https://graph.facebook.com/v21.0/${config.phoneNumberId}/messages`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${config.token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });

        if (!res.ok) {
            const errBody = await res.text();
            console.error(`[WhatsApp:${chatbot}] Document send failed:`, res.status, errBody);
            return false;
        }

        const data: any = await res.json();
        console.log(`[WhatsApp:${chatbot}] Document sent to ${bare}:`, data.messages?.[0]?.id);

        try {
            await logConfirmationToChat(config.phoneNumberId, bare, `[PDF] ${filename}${caption ? ': ' + caption : ''}`, false, chatbot);
        } catch (dbErr: any) {
            console.warn(`[WhatsApp:${chatbot}] Failed to log doc to chat DB:`, dbErr.message);
        }

        return true;
    } catch (err: any) {
        console.error(`[WhatsApp:${chatbot}] Document error:`, err.message);
        return false;
    }
}

function resolveBotMetadata(phoneNumberId: string, chatbot?: ChatbotId): {
    isStaycation: boolean;
    botType: string;
    canonicalPrefix: string;
} {
    const stay1PhoneId = process.env.STAY1_WHATSAPP_PHONE_NUMBER_ID || "1413924248459417";
    const stay2PhoneId = process.env.STAY2_WHATSAPP_PHONE_NUMBER_ID || "1265812873275552";

    if (chatbot === "stay2" || phoneNumberId === stay2PhoneId) {
        return { isStaycation: true, botType: "amstel_nest", canonicalPrefix: "wa_an_" };
    }
    if (chatbot === "stay1" || phoneNumberId === stay1PhoneId) {
        return { isStaycation: true, botType: "staycation", canonicalPrefix: "wa_stc_" };
    }
    return { isStaycation: false, botType: "celebration", canonicalPrefix: `${phoneNumberId}_` };
}

/**
 * Log a sent confirmation message to the chatbot's chat_sessions/chat_messages tables.
 * This ensures the confirmation shows up in the chatbot dashboard.
 */
async function logConfirmationToChat(
    phoneNumberId: string,
    customerPhone: string,
    message: string,
    addBookedTag: boolean,
    chatbot?: ChatbotId
) {
    if (phoneNumberId === "1015208551685641") {
        return;
    }
    const prisma = (await import("../lib/prisma")).default;
    const meta = resolveBotMetadata(phoneNumberId, chatbot);
    const safePhone = customerPhone.slice(0, 30);
    const safePhoneNumberId = phoneNumberId.slice(0, 50);
    const safeBotType = meta.botType.slice(0, 30);
    const canonicalSessionId = `${meta.canonicalPrefix}${safePhone}`.slice(0, 100);
    const displayName = (customerPhone.length === 12 && customerPhone.startsWith("91")
        ? `+${customerPhone.substring(0, 2)} ${customerPhone.substring(2, 7)} ${customerPhone.substring(7)}`
        : customerPhone).slice(0, 200);

    if (!meta.isStaycation) {
        // Digital Diaries — keep existing behavior untouched for now
        const existingSessions: any[] = await prisma.$queryRawUnsafe(
            `SELECT * FROM chat_sessions WHERE session_id = $1`, canonicalSessionId
        );

        if (existingSessions.length > 0) {
            await prisma.$queryRawUnsafe(
                `INSERT INTO chat_messages (session_id, role, message, is_human) VALUES ($1, 'assistant', $2, false)`,
                canonicalSessionId, message
            );
            await prisma.$queryRawUnsafe(
                `UPDATE chat_sessions SET last_message = $2, last_message_at = NOW(), updated_at = NOW() WHERE session_id = $1`,
                canonicalSessionId, message.substring(0, 500)
            );
            if (addBookedTag) {
                await prisma.$queryRawUnsafe(
                    `UPDATE chat_sessions SET tags = COALESCE(tags, '[]'::jsonb) || '["booked"]'::jsonb, updated_at = NOW() WHERE session_id = $1 AND NOT (COALESCE(tags, '[]'::jsonb) @> '["booked"]'::jsonb)`,
                    canonicalSessionId
                );
            }
        } else {
            const tags = addBookedTag ? '["booked"]' : '[]';
            await prisma.$queryRawUnsafe(
                `INSERT INTO chat_sessions (session_id, customer_phone, display_name, phone_number_id, bot_type, platform, tags, last_message, last_message_at)
                 VALUES ($1, $2, $3, $4, 'celebration', 'whatsapp', $5::jsonb, $6, NOW())`,
                canonicalSessionId, safePhone, displayName, safePhoneNumberId, tags, message.substring(0, 500)
            );
            await prisma.$queryRawUnsafe(
                `INSERT INTO chat_messages (session_id, role, message, is_human) VALUES ($1, 'assistant', $2, false)`,
                canonicalSessionId, message
            );
        }
        return;
    }

    // Staycation (stay1 / stay2): single-thread per customer phone per WA number.
    // Match canonical bot session (wa_an_* / wa_stc_*) or any existing WhatsApp thread for this number.
    const existingSessions: any[] = await prisma.$queryRawUnsafe(
        `SELECT session_id
         FROM chat_sessions
         WHERE (session_id = $3 OR (phone_number_id = $1 AND customer_phone = $2 AND platform = 'whatsapp'))
         ORDER BY
           CASE WHEN session_id = $3 THEN 0
                WHEN session_id LIKE 'wa_%' THEN 1
                ELSE 2
           END,
           last_message_at DESC NULLS LAST
         LIMIT 1`,
        safePhoneNumberId, safePhone, canonicalSessionId
    );

    const targetSessionId = existingSessions.length > 0 ? existingSessions[0].session_id : canonicalSessionId;

    if (existingSessions.length === 0) {
        await prisma.$queryRawUnsafe(
            `INSERT INTO chat_sessions (session_id, customer_phone, display_name, phone_number_id, bot_type, platform, tags, last_message, last_message_at)
             VALUES ($1, $2, $3, $4, $5, 'whatsapp', '[]'::jsonb, $6, NOW())
             ON CONFLICT (session_id) DO NOTHING`,
            targetSessionId, safePhone, displayName, safePhoneNumberId, safeBotType, message.substring(0, 500)
        );
    }

    await prisma.$queryRawUnsafe(
        `INSERT INTO chat_messages (session_id, role, message, is_human) VALUES ($1, 'assistant', $2, false)`,
        targetSessionId, message
    );

    await prisma.$queryRawUnsafe(
        `UPDATE chat_sessions
         SET last_message = $2,
             last_message_at = NOW(),
             updated_at = NOW(),
             phone_number_id = $3,
             bot_type = $4,
             tags = CASE
                 WHEN $5::boolean AND NOT (COALESCE(tags, '[]'::jsonb) @> '["booked"]'::jsonb)
                 THEN COALESCE(tags, '[]'::jsonb) || '["booked"]'::jsonb
                 ELSE COALESCE(tags, '[]'::jsonb)
             END
         WHERE session_id = $1`,
        targetSessionId, message.substring(0, 500), safePhoneNumberId, safeBotType, addBookedTag
    );
}

// ─── Convenience helpers (using approved Meta templates) ───

export async function sendDDBookingConfirmation(phone: string, bookingRef: string, voucherUrl: string): Promise<boolean> {
    return sendWhatsAppTemplateMessage(
        "dd",
        phone,
        "dd_booking_confirmation",
        [bookingRef, voucherUrl],
        "en",
        true
    );
}

export function resolveStaycationChatbot(property?: { slug?: string | null; name?: string | null } | null): "stay1" | "stay2" {
    const slug = (property?.slug || "").toLowerCase();
    const name = (property?.name || "").toLowerCase();
    if (slug === "amstel-nest" || slug.includes("amstel") || name.includes("amstel")) {
        return "stay2"; // +91 99877 34458 (Amstel Nest)
    }
    return "stay1"; // +91 81695 19564 (Hill View, Mount View, Heavenly Villa, La Paraiso, Ambrose)
}

export async function sendStaycationBookingConfirmation(
    chatbot: "stay1" | "stay2",
    phone: string,
    bookingRef: string,
    voucherUrl: string
): Promise<boolean> {
    const templateName = chatbot === "stay2"
        ? "amstelnest_booking_confirmation"
        : "staycation_booking_confirmation";

    return sendWhatsAppTemplateMessage(
        chatbot,
        phone,
        templateName,
        [bookingRef, voucherUrl],
        "en",
        true
    );
}

/**
 * Route Staycation WhatsApp booking confirmation to the property's WhatsApp number
 * (+91 99877 34458 for Amstel Nest, +91 81695 19564 for all other properties)
 * and dispatch the approved Meta template with the booking voucher PDF link.
 */
export async function sendStaycationWhatsAppForBooking(
    booking: { bookingRef: string; property?: { slug?: string | null; name?: string | null } | null },
    phone?: string | null
): Promise<boolean> {
    if (!isValidWhatsAppPhone(phone) || !booking?.bookingRef) {
        return false;
    }
    if (!booking.property) {
        console.warn(`[WhatsApp:stay] Booking ${booking.bookingRef} missing property relation — defaulting to stay1`);
    }
    const chatbot = resolveStaycationChatbot(booking.property);
    const baseUrl = process.env.FRONTEND_URL || "https://galaxiaresorts.com";
    const voucherUrl = `${baseUrl}/api/bookings/staycation/voucher/${booking.bookingRef}`;
    return sendStaycationBookingConfirmation(chatbot, phone!, booking.bookingRef, voucherUrl);
}
