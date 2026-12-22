import { getToken } from "./api";

export type InventoryScope = "ambrose" | "amara";

export type MenuCategory = "Normal" | "High Tea" | "Timepass" | "Add-ons";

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
