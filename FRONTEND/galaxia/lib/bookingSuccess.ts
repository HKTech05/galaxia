export interface StaycationSuccessItem {
    propertyName: string;
    subPropertyName?: string;
    unitCount: number;
    numAdults: number;
    numKids: number;
    numPets: number;
    bookingRef?: string;
    stayType?: "night" | "one_day";
    mealPlanLabel?: string;
    totalAmount?: number;
}

export interface StaycationBookingSuccessData {
    bookingRefs: string[];
    propertyName: string;
    subPropertyName?: string;
    checkInDate: string;
    checkOutDate: string;
    nights: number;
    stayType: "night" | "one_day";
    mealPlanLabel?: string;
    guestsSummary: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    items?: StaycationSuccessItem[];
    baseAmount?: number;
    extraCharges?: number;
    petCharges?: number;
    addonsTotal?: number;
    gstAmount?: number;
    discountAmount?: number;
    couponCode?: string;
    totalAmount: number;
    paidNow: number;
    payAtVenue: number;
    securityDeposit: number;
    paymentId?: string;
    addons?: string[];
    quoteId?: string;
    createdAt: string;
}

export interface DdBookingSuccessData {
    bookingRef: string;
    screenName: string;
    packageName: string;
    bookingDate: string;
    timeSlot: string;
    durationHours: number;
    numGuests: number;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    occasion?: string;
    cakeMessage?: string;
    addons: string[];
    basePrice: number;
    extraPersonCharge: number;
    addonsTotal: number;
    discountAmount?: number;
    couponCode?: string;
    totalAmount: number;
    paidNow: number;
    payAtVenue: number;
    paymentId?: string;
    createdAt: string;
}

const STORAGE_KEYS = {
    staycation: "galaxia_stay_booking_success",
    dd: "galaxia_dd_booking_success",
} as const;

export function saveBookingSuccessData(kind: "staycation", data: StaycationBookingSuccessData): void;
export function saveBookingSuccessData(kind: "dd", data: DdBookingSuccessData): void;
export function saveBookingSuccessData(
    kind: "staycation" | "dd",
    data: StaycationBookingSuccessData | DdBookingSuccessData
): void {
    if (typeof window === "undefined") return;
    try {
        sessionStorage.setItem(STORAGE_KEYS[kind], JSON.stringify(data));
    } catch {
        // Non-blocking: booking already succeeded even if storage quota is restricted
    }
}

export function loadBookingSuccessData(kind: "staycation"): StaycationBookingSuccessData | null;
export function loadBookingSuccessData(kind: "dd"): DdBookingSuccessData | null;
export function loadBookingSuccessData(
    kind: "staycation" | "dd"
): StaycationBookingSuccessData | DdBookingSuccessData | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = sessionStorage.getItem(STORAGE_KEYS[kind]);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

export function formatBookingInr(amount?: number): string {
    return `₹${Math.round(amount || 0).toLocaleString("en-IN")}`;
}

export function formatBookingDisplayDate(ymd?: string): string {
    if (!ymd) return "—";
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
    if (match) {
        const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
        return d.toLocaleDateString("en-IN", {
            weekday: "short",
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    }
    const parsed = new Date(ymd);
    if (Number.isNaN(parsed.getTime())) return ymd;
    return parsed.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

export function formatLoveNestDisplay(name?: string | null): string {
    return (name || "Private Screen")
        .replace(/\s*\([^)]*\)/g, "")
        .replace(/Baywatch/gi, "Love Nest")
        .trim();
}
