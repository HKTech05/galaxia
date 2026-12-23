import { getToken } from "./api";

export type InventoryScope = "ambrose" | "amara";

export type CategoryIconName =
    | "flame"
    | "sandwich"
    | "soup"
    | "utensils"
    | "bowl"
    | "wheat"
    | "noodles"
    | "glass"
    | "coffee"
    | "icecream"
    | "clock"
    | "sparkles";

export interface MenuCategoryConfig {
    id: string;
    name: string;
    shortLabel: string;
    description: string;
    timingNote: string;
    iconName: CategoryIconName;
    isTimeLocked?: boolean;
    isAddonSection?: boolean;
    badgeClass: string;
    chevronClass: string;
}

export const MENU_CATEGORIES: MenuCategoryConfig[] = [
    {
        id: "starters",
        name: "Starters & Bar Bites",
        shortLabel: "Starters",
        description: "Crispy small plates, papads, kebabs & savoury bites",
        timingNote: "8:30 AM – 11:00 PM",
        iconName: "flame",
        badgeClass: "bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100/80",
        chevronClass: "text-orange-700",
    },
    {
        id: "quick-bites",
        name: "Quick Bites, Fries & Maggie",
        shortLabel: "Quick Bites",
        description: "Toasts, sandwiches, fries, Maggie & hot masala pav",
        timingNote: "8:30 AM – 11:00 PM",
        iconName: "sandwich",
        badgeClass: "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100/80",
        chevronClass: "text-amber-700",
    },
    {
        id: "soups-salads",
        name: "Soups, Salads & Raita",
        shortLabel: "Soups & Salads",
        description: "Warm bowls, fresh greens & chilled raita",
        timingNote: "8:30 AM – 11:00 PM",
        iconName: "soup",
        badgeClass: "bg-lime-50 text-lime-700 border-lime-200 hover:bg-lime-100/80",
        chevronClass: "text-lime-700",
    },
    {
        id: "main-course",
        name: "Indian Main Course",
        shortLabel: "Main Course",
        description: "Classic curries, dals, paneer gravies & homestyle sabzis",
        timingNote: "8:30 AM – 11:00 PM",
        iconName: "utensils",
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100/80",
        chevronClass: "text-rose-700",
    },
    {
        id: "rice-biryani",
        name: "Rice, Biryani & Khichdi",
        shortLabel: "Rice & Biryani",
        description: "Comforting steamed rice, khichdi, masala bhat & biryani",
        timingNote: "8:30 AM – 11:00 PM",
        iconName: "bowl",
        badgeClass: "bg-yellow-50 text-yellow-800 border-yellow-200 hover:bg-yellow-100/80",
        chevronClass: "text-yellow-800",
    },
    {
        id: "breads",
        name: "Breads & Parathas",
        shortLabel: "Breads",
        description: "Fresh chapatis, roti & puri baskets and stuffed parathas",
        timingNote: "8:30 AM – 11:00 PM",
        iconName: "wheat",
        badgeClass: "bg-stone-100 text-stone-700 border-stone-300 hover:bg-stone-200/80",
        chevronClass: "text-stone-700",
    },
    {
        id: "pasta-chinese",
        name: "Pasta & Indo-Chinese",
        shortLabel: "Pasta & Chinese",
        description: "Creamy pastas, hakka noodles & schezwan fried rice",
        timingNote: "8:30 AM – 11:00 PM",
        iconName: "noodles",
        badgeClass: "bg-red-50 text-red-700 border-red-200 hover:bg-red-100/80",
        chevronClass: "text-red-700",
    },
    {
        id: "cold-beverages",
        name: "Cold Beverages & Mocktails",
        shortLabel: "Cold Drinks",
        description: "Refreshing coolers, mocktails, lassi, cold coffee & tins",
        timingNote: "8:30 AM – 11:00 PM",
        iconName: "glass",
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100/80",
        chevronClass: "text-sky-700",
    },
    {
        id: "hot-beverages",
        name: "Hot Beverages",
        shortLabel: "Hot Drinks",
        description: "Freshly brewed tea, coffee & warm milk",
        timingNote: "8:30 AM – 11:00 PM",
        iconName: "coffee",
        badgeClass: "bg-amber-100/70 text-amber-900 border-amber-300 hover:bg-amber-100",
        chevronClass: "text-amber-900",
    },
    {
        id: "desserts",
        name: "Desserts & Ice Cream",
        shortLabel: "Desserts",
        description: "Sweet Indian classics & chilled ice cream scoops",
        timingNote: "8:30 AM – 11:00 PM",
        iconName: "icecream",
        badgeClass: "bg-pink-50 text-pink-700 border-pink-200 hover:bg-pink-100/80",
        chevronClass: "text-pink-700",
    },
    {
        id: "high-tea",
        name: "High Tea Specials",
        shortLabel: "High Tea",
        description: "Evening bhajis, curd rice & hot masala pav specials",
        timingNote: "Available daily 4:30 PM – 6:30 PM",
        iconName: "clock",
        isTimeLocked: true,
        badgeClass: "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100/80",
        chevronClass: "text-purple-700",
    },
    {
        id: "addons",
        name: "Experiences & Add-ons",
        shortLabel: "Add-ons",
        description: "Curated wellness & celebration enhancements for your stay",
        timingNote: "8:30 AM – 11:00 PM",
        iconName: "sparkles",
        isAddonSection: true,
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/80",
        chevronClass: "text-emerald-700",
    },
];

export type MenuCategory =
    | "Starters & Bar Bites"
    | "Quick Bites, Fries & Maggie"
    | "Soups, Salads & Raita"
    | "Indian Main Course"
    | "Rice, Biryani & Khichdi"
    | "Breads & Parathas"
    | "Pasta & Indo-Chinese"
    | "Cold Beverages & Mocktails"
    | "Hot Beverages"
    | "Desserts & Ice Cream"
    | "High Tea Specials"
    | "Experiences & Add-ons"
    | (string & {});

export const MENU_CATEGORY_NAMES: string[] = MENU_CATEGORIES.map((c) => c.name);

export const CHEF_MENU_CATEGORIES: string[] = [
    "Starters & Bar Bites",
    "Quick Bites, Fries & Maggie",
    "Soups, Salads & Raita",
    "Indian Main Course",
    "Rice, Biryani & Khichdi",
    "Breads & Parathas",
    "Pasta & Indo-Chinese",
    "Hot Beverages",
    "Desserts & Ice Cream",
    "High Tea Specials",
];

export const HOUSEKEEPING_MENU_CATEGORIES: string[] = [
    "Cold Beverages & Mocktails",
    "Experiences & Add-ons",
];

export function getCategoryConfig(category: string): MenuCategoryConfig | undefined {
    return MENU_CATEGORIES.find((c) => c.name === category || c.id === category);
}

export function getCategoryBadgeStyle(category: string): { badgeClass: string; chevronClass: string } {
    const found = getCategoryConfig(category);
    if (found) {
        return { badgeClass: found.badgeClass, chevronClass: found.chevronClass };
    }
    if (category === "Normal") {
        return {
            badgeClass: "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100/80",
            chevronClass: "text-amber-700",
        };
    }
    if (category === "High Tea") {
        return {
            badgeClass: "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100/80",
            chevronClass: "text-purple-700",
        };
    }
    if (category === "Add-ons") {
        return {
            badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/80",
            chevronClass: "text-emerald-700",
        };
    }
    return {
        badgeClass: "bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100/80",
        chevronClass: "text-teal-700",
    };
}

export function isLimeItem(item: { id?: string; name?: string }): boolean {
    const name = (item?.name || "").toLowerCase();
    return name.includes("lime") || item?.id === "fresh_lime_soda" || item?.id === "fresh_lime_water";
}

export function isJainItem(item: { name?: string }): boolean {
    return (item?.name || "").toLowerCase().includes("jain");
}

export function formatINR(amount: number): string {
    return `₹${amount.toLocaleString("en-IN")}`;
}

export interface ServiceWindowStatus {
    isRegularOpen: boolean;
    regularCountdown: string;
    isHighTeaOpen: boolean;
    highTeaCountdown: string;
}

const IST_OFFSET_MINUTES = 330; // UTC+05:30

function getIstSecondsSinceMidnight(date: Date): number {
    const utcMinutes =
        date.getUTCHours() * 60 + date.getUTCMinutes() + IST_OFFSET_MINUTES;
    const normalizedMinutes = ((utcMinutes % 1440) + 1440) % 1440;
    return normalizedMinutes * 60 + date.getUTCSeconds();
}

export function formatCountdown(totalSeconds: number): string {
    const clamped = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(clamped / 3600);
    const mins = Math.floor((clamped % 3600) / 60);
    const secs = clamped % 60;
    return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

export function getServiceWindowStatus(now: Date): ServiceWindowStatus {
    const secs = getIstSecondsSinceMidnight(now);

    // Regular kitchen / hospitality window: 8:30 AM (30600s) to 11:00 PM (82800s) IST
    const regularStart = 8 * 3600 + 30 * 60;
    const regularEnd = 23 * 3600;
    const isRegularOpen = secs >= regularStart && secs < regularEnd;
    const secondsUntilRegularOpen =
        secs < regularStart ? regularStart - secs : 86400 - secs + regularStart;

    // High Tea Specials window: 4:30 PM (59400s) to 6:30 PM (66600s) IST
    const highTeaStart = 16 * 3600 + 30 * 60;
    const highTeaEnd = 18 * 3600 + 30 * 60;
    const isHighTeaOpen = secs >= highTeaStart && secs < highTeaEnd;
    const secondsUntilHighTeaOpen =
        secs < highTeaStart ? highTeaStart - secs : 86400 - secs + highTeaStart;

    return {
        isRegularOpen,
        regularCountdown: isRegularOpen ? "" : formatCountdown(secondsUntilRegularOpen),
        isHighTeaOpen,
        highTeaCountdown: isHighTeaOpen ? "" : formatCountdown(secondsUntilHighTeaOpen),
    };
}

export interface MenuItem {
    id: string;
    name: string;
    price: number;
    category: MenuCategory;
    stock?: number;
    tracked?: boolean;
    costPrice?: number;
    hidden?: boolean;
    visible?: boolean;
}

export interface InsightItem {
    id: string;
    name: string;
    price: number;
    category: string;
    totalOrdered: number;
    totalRevenue: number;
    estimatedCost: number;
    orderDates: string[];
}

export interface InsightsData {
    totalOrders: number;
    totalRevenue: number;
    totalEstimatedCost: number;
    totalProfit: number;
    categoryStats: Record<string, { orders: number; revenue: number; cost: number }>;
    items: InsightItem[];
    mostOrdered: InsightItem[];
    leastOrdered: InsightItem[];
}

export interface VillaOption {
    name: string;
    value: string;
}

export const AMBROSE_AMSTEL_VILLAS: VillaOption[] = [
    // Ambrose
    { name: "Ambrose — TAKE-1", value: "TAKE-1" },
    { name: "Ambrose — ALTA", value: "ALTA" },
    { name: "Ambrose — SANTORINI", value: "SANTORINI" },
    { name: "Ambrose — BAMBOOSA", value: "BAMBOOSA" },
    { name: "Ambrose — CYPRESS", value: "CYPRESS" },
    // Amstel Nest
    { name: "Amstel Nest — Cottage 1", value: "Cottage 1" },
    { name: "Amstel Nest — Cottage 2", value: "Cottage 2" },
    { name: "Amstel Nest — Cottage 3", value: "Cottage 3" },
    { name: "Amstel Nest — Cottage 4", value: "Cottage 4" },
    { name: "Amstel Nest — Cottage 5", value: "Cottage 5" },
    { name: "Amstel Nest — Cottage 6", value: "Cottage 6" },
    { name: "Amstel Nest — Cottage 7", value: "Cottage 7" },
    { name: "Amstel Nest — Cottage 8", value: "Cottage 8" },
    { name: "Amstel Nest — Cottage 9", value: "Cottage 9" },
    { name: "Amstel Nest — Cottage 11", value: "Cottage 11" },
    { name: "Amstel Nest — Cottage 12", value: "Cottage 12" },
    { name: "Amstel Nest — Cottage 13", value: "Cottage 13" },
    { name: "Amstel Nest — Cottage 14", value: "Cottage 14" },
    { name: "Amstel Nest — Cottage 15", value: "Cottage 15" },
    { name: "Amstel Nest — Family Cottage", value: "Family Cottage" },
];

export const AMARA_ROOMS: VillaOption[] = [
    { name: "Amara Farms — Couple Room 1", value: "Couple Room 1" },
    { name: "Amara Farms — Couple Room 2", value: "Couple Room 2" },
    { name: "Amara Farms — Family Room 1", value: "Family Room 1" },
    { name: "Amara Farms — Family Room 2", value: "Family Room 2" },
];

export function getVillasForScope(scope: InventoryScope = "ambrose"): VillaOption[] {
    return scope === "amara" ? AMARA_ROOMS : AMBROSE_AMSTEL_VILLAS;
}

export function inferScopeFromVilla(villa?: string | null): InventoryScope {
    if (!villa) return "ambrose";
    const normalized = villa.toLowerCase().replace(/-/g, " ").trim();
    if (normalized === "amara" || normalized === "amara farms") return "amara";
    if (AMARA_ROOMS.some((r) => r.value.toLowerCase() === normalized)) return "amara";
    return "ambrose";
}

export function getPropertyQuery(scope: InventoryScope = "ambrose"): string {
    return scope === "amara" ? "?property=amara" : "";
}

export async function downloadHospitalityPdf(url: string, filename: string, withAuth = false): Promise<void> {
    const headers: Record<string, string> = {};
    if (withAuth) {
        const token = getToken() || "";
        if (token) {
            headers["Authorization"] = `Bearer ${token}`;
        }
    }

    const res = await fetch(url, { headers });
    if (!res.ok) {
        let message = "Failed to download PDF";
        try {
            const body = await res.json();
            if (body?.error) message = body.error;
        } catch {
            // Non-JSON error response
        }
        throw new Error(message);
    }

    const blob = await res.blob();
    const objectUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(objectUrl);
}
