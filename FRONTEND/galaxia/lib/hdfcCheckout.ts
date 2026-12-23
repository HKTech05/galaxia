export interface HdfcStayCheckoutOptions {
    amount: number;
    bookingPayload: Record<string, any>;
    idFile?: File | null;
    returnPath?: string;
    clearCartOnSuccess?: boolean;
    onBeforeRedirect?: () => void;
    onStageChange?: (stage: "uploading_id" | "creating_order" | "redirecting") => void;
}

const PENDING_HDFC_STAY_KEY = "galaxia_hdfc_pending_stay";

export interface StoredPendingStayContext {
    orderId: string;
    receiptToken: string;
    returnPath?: string;
    clearCartOnSuccess?: boolean;
    createdAt: string;
}

export function savePendingStayContext(ctx: StoredPendingStayContext): void {
    if (typeof window === "undefined") return;
    try {
        sessionStorage.setItem(PENDING_HDFC_STAY_KEY, JSON.stringify(ctx));
    } catch {
        // Non-fatal
    }
}

export function loadPendingStayContext(): StoredPendingStayContext | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = sessionStorage.getItem(PENDING_HDFC_STAY_KEY);
        return raw ? (JSON.parse(raw) as StoredPendingStayContext) : null;
    } catch {
        return null;
    }
}

export function clearPendingStayContext(): void {
    if (typeof window === "undefined") return;
    try {
        sessionStorage.removeItem(PENDING_HDFC_STAY_KEY);
    } catch {
        // Non-fatal
    }
}

/**
 * Shared client flow for all Staycation production online payments via HDFC SmartGateway:
 * 1. Pre-uploads Guest ID (if supplied) to /api/uploads/guest-id-public?pendingCheckout=true
 * 2. Calls POST /api/payments/hdfc-stay/create-order with optional customer JWT
 * 3. Persists recovery context and disables beforeunload hold release before redirecting to HDFC
 */
export async function initiateHdfcStayCheckout(options: HdfcStayCheckoutOptions): Promise<never> {
    const payload: Record<string, any> = { ...options.bookingPayload };

    if (options.idFile) {
        options.onStageChange?.("uploading_id");
        const fd = new FormData();
        fd.append("file", options.idFile);
        fd.append("pendingCheckout", "true");

        const uploadRes = await fetch("/api/uploads/guest-id-public", {
            method: "POST",
            body: fd,
        });
        if (!uploadRes.ok) {
            const errData = await uploadRes.json().catch(() => ({}));
            throw new Error(errData?.error || "Failed to upload ID proof. Please try a smaller JPG/PNG/PDF (max 2MB).");
        }
        const uploadData = await uploadRes.json();
        if (uploadData?.id) {
            payload.guestIdRecordId = uploadData.id;
        }
    }

    options.onStageChange?.("creating_order");

    const token = typeof window !== "undefined" ? localStorage.getItem("galaxia_token") : null;
    const orderRes = await fetch("/api/payments/hdfc-stay/create-order", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
            amount: options.amount,
            bookingPayload: payload,
        }),
    });

    const data = await orderRes.json().catch(() => ({}));
    if (!orderRes.ok || !data?.paymentUrl || !data?.orderId) {
        throw new Error(data?.error || "Unable to start HDFC payment session. Please try again.");
    }

    savePendingStayContext({
        orderId: data.orderId,
        receiptToken: data.receiptToken || "",
        returnPath: options.returnPath || (typeof window !== "undefined" ? window.location.pathname + window.location.search : undefined),
        clearCartOnSuccess: Boolean(options.clearCartOnSuccess),
        createdAt: new Date().toISOString(),
    });

    options.onStageChange?.("redirecting");
    options.onBeforeRedirect?.();

    window.location.href = data.paymentUrl;

    // Prevent caller UI from resetting loading state while browser navigates away
    return new Promise<never>(() => {});
}
