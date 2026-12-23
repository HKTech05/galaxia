"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { api } from "../../../lib/api";
import {
    StayMode, DayMealPlan,
    ONE_DAY_BANNER_TITLE, ONE_DAY_WRITEUP,
    addDaysToYmd, isSaturdayYmd, getOneDayRates, isBamboosaIdentifier, formatYmdLocal,
} from "../../../lib/stayPricing";
import CustomDatePicker from "../../components/CustomDatePicker";
import AvailabilityCalendar from "../../components/AvailabilityCalendar";
import {
    ScrollText, Download, Send, CalendarDays, Users, User, Phone, Mail,
    Home, UtensilsCrossed, PartyPopper, PawPrint, IndianRupee, Loader2, Check, ChevronDown, Building2,
    Droplets, Tag, Sun, Moon, AlertTriangle, X, Copy, Link2
} from "lucide-react";

function parseBaseGuests(label?: string | null, fallback = 2): number {
    if (!label) return fallback;
    const m = String(label).match(/\d+/);
    if (!m) return fallback;
    const n = parseInt(m[0], 10);
    return !isNaN(n) && n > 0 ? n : fallback;
}

interface ResolvedUnitSpec {
    propertyName: string;
    villaName?: string;
    liveKey: string;
    isAmara: boolean;
    amaraRoomType?: "couple" | "family";
}

function resolveUnitSpec(itemName: string, parentPropertyName: string): ResolvedUnitSpec {
    const trimmed = (itemName || parentPropertyName || "").trim();
    const upper = trimmed.toUpperCase();
    const lower = trimmed.toLowerCase();
    const parentLower = (parentPropertyName || "").toLowerCase();

    if (lower.includes("couple room") || lower === "amaracouple" || (parentLower.includes("amara") && !lower.includes("family") && !["hill view", "mount view", "heavenly villa", "la paraiso", "standard cottage", "family cottage", "take-1", "alta", "santorini", "bamboosa", "cypress"].some(x => lower.includes(x)))) {
        return { propertyName: "Amara Farms", villaName: "Couple Room", liveKey: "Amara Farms/COUPLE ROOM", isAmara: true, amaraRoomType: "couple" };
    }
    if (lower.includes("family room") || lower === "amarafamily") {
        return { propertyName: "Amara Farms", villaName: "Family Room", liveKey: "Amara Farms/FAMILY ROOM", isAmara: true, amaraRoomType: "family" };
    }
    // Explicit Amstel Nest sub-properties first (prevents hijacking other units in Multiple Properties mode)
    if (lower.includes("family cottage")) {
        return { propertyName: "Amstel Nest", villaName: "Family Cottage", liveKey: "Amstel Nest/FAMILY COTTAGE", isAmara: false };
    }
    if (lower.includes("standard cottage")) {
        return { propertyName: "Amstel Nest", villaName: "Standard Cottage", liveKey: "Amstel Nest/STANDARD COTTAGE", isAmara: false };
    }
    const ambroseMatch = ["TAKE-1", "ALTA", "SANTORINI", "BAMBOOSA", "CYPRESS"].find(v => upper === v || upper.includes(v));
    if (ambroseMatch) {
        return { propertyName: "Ambrose", villaName: ambroseMatch, liveKey: `Ambrose/${ambroseMatch}`, isAmara: false };
    }
    if (lower.includes("hill view") || lower.includes("hill-view")) return { propertyName: "Hill View", liveKey: "Hill View", isAmara: false };
    if (lower.includes("mount view") || lower.includes("mount-view")) return { propertyName: "Mount View", liveKey: "Mount View", isAmara: false };
    if (lower.includes("heavenly")) return { propertyName: "Heavenly Villa", liveKey: "Heavenly Villa", isAmara: false };
    if (lower.includes("la paraiso") || lower.includes("paraiso")) return { propertyName: "La Paraiso", liveKey: "La Paraiso", isAmara: false };
    if (parentLower.includes("amstel") && !parentLower.includes("+")) {
        if (lower.includes("family")) {
            return { propertyName: "Amstel Nest", villaName: "Family Cottage", liveKey: "Amstel Nest/FAMILY COTTAGE", isAmara: false };
        }
        return { propertyName: "Amstel Nest", villaName: "Standard Cottage", liveKey: "Amstel Nest/STANDARD COTTAGE", isAmara: false };
    }

    return { propertyName: parentPropertyName, villaName: itemName !== parentPropertyName ? itemName : undefined, liveKey: parentPropertyName, isAmara: false };
}

const PROPERTY_SLUG_MAP: Record<string, string> = {
    "Hill View": "hill-view",
    "Mount View": "mount-view",
    "Heavenly Villa": "heavenly-villa",
    "La Paraiso": "la-paraiso",
    "Amstel Nest": "amstel-nest",
    "Ambrose": "ambrose",
    "Amara Farms": "amara-farms",
};

// ── Correct property/villa mapping from database ──
const PROPERTIES = [
    { name: "Hill View", slug: "hill-view", type: "single" as const },
    { name: "Mount View", slug: "mount-view", type: "single" as const },
    { name: "Heavenly Villa", slug: "heavenly-villa", type: "single" as const },
    { name: "La Paraiso", slug: "la-paraiso", type: "single" as const },
    {
        name: "Amstel Nest", slug: "amstel-nest", type: "multi" as const,
        villas: [
            { name: "Standard Cottage", slug: "standard-cottage", unitCount: 14 },
            { name: "Family Cottage", slug: "family-cottage", unitCount: 1 },
        ],
    },
    {
        name: "Ambrose", slug: "ambrose", type: "multi" as const,
        villas: [
            { name: "TAKE-1", slug: "take-1", unitCount: 1 },
            { name: "ALTA", slug: "alta", unitCount: 1 },
            { name: "SANTORINI", slug: "santorini", unitCount: 1 },
            { name: "BAMBOOSA", slug: "bamboosa", unitCount: 1 },
            { name: "CYPRESS", slug: "cypress", unitCount: 1 },
        ],
    },
    {
        name: "Amara Farms", slug: "amara-farms", type: "multi" as const,
        villas: [
            { name: "Couple Room", slug: "amaracouple", unitCount: 2 },
            { name: "Family Room", slug: "amarafamily", unitCount: 2 },
        ],
    },
];

export default function QuotationPage() {
    // ── Form state ──
    const [customerName, setCustomerName] = useState("");
    const [customerPhone, setCustomerPhone] = useState("");
    const [customerEmail, setCustomerEmail] = useState("");
    const [selectedProperty, setSelectedProperty] = useState("");
    const [checkIn, setCheckIn] = useState("");
    const [checkOut, setCheckOut] = useState("");
    const [adults, setAdults] = useState(2);
    const [kids, setKids] = useState(0);
    const [pets, setPets] = useState(0);
    const [regularCount, setRegularCount] = useState(2);
    const [jainCount, setJainCount] = useState(0);
    const [decoration, setDecoration] = useState(false);
    const [stayType, setStayType] = useState<StayMode>("night");
    const [mealPlan, setMealPlan] = useState<DayMealPlan>("with_lunch");
    const [mudBath, setMudBath] = useState(false);
    const [mudBathPersons, setMudBathPersons] = useState<1 | 2>(1);
    const [manualDiscount, setManualDiscount] = useState(0);
    const [showDiscountInput, setShowDiscountInput] = useState(false);

    useEffect(() => {
        setRegularCount(adults + kids);
        setJainCount(0);
    }, [adults, kids]);

    // Multi-villa state
    // For Amstel Nest: { "Standard Cottage": 0, "Family Cottage": 0 }
    // For Ambrose: { "TAKE-1": 0, "ALTA": 0, ... }
    const [villaQuantities, setVillaQuantities] = useState<Record<string, number>>({});

    // ── UI state ──
    const [pdfLoading, setPdfLoading] = useState(false);
    const [sendLoading, setSendLoading] = useState(false);
    const [lastQuoteId, setLastQuoteId] = useState("");
    const [lastBookingUrl, setLastBookingUrl] = useState("");
    const [copiedLink, setCopiedLink] = useState(false);
    const [linkLoading, setLinkLoading] = useState(false);
    const [successMsg, setSuccessMsg] = useState("");
    const [msgType, setMsgType] = useState<"success" | "warning">("success");
    const msgTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [pricing, setPricing] = useState<any>(null);
    const [livePricing, setLivePricing] = useState<Record<string, any>>({});
    const [propertyMeta, setPropertyMeta] = useState<Record<string, any>>({});
    const [dbCatalog, setDbCatalog] = useState<Record<string, {
        id: number;
        name: string;
        slug: string;
        subProperties: { id: number; name: string; slug: string; unitCount: number }[];
    }>>({});
    const [focusedCalendarKey, setFocusedCalendarKey] = useState<string>("");
    const [bookedRefreshTick, setBookedRefreshTick] = useState(0);
    const [bookedByUnitKey, setBookedByUnitKey] = useState<Record<string, {
        dates: Set<string>;
        dateCounts: Record<string, number>;
        capacity: number;
    }>>({});
    const calcSeqRef = useRef(0);
    const [quotationType, setQuotationType] = useState<"regular" | "multiple">("regular");
    // Multi-property selections: key = "PropertyName" or "PropertyName/VillaName", value = quantity
    const [multiSelections, setMultiSelections] = useState<Record<string, number>>({});

    const selectedProp = PROPERTIES.find(p => p.name === selectedProperty);
    const isMultiVilla = selectedProp?.type === "multi";
    const hasIncludedMeals = quotationType === "regular"
        ? (selectedProperty === "Amstel Nest" || selectedProperty === "Ambrose")
        : Object.entries(multiSelections).some(([k, q]) => q > 0 && (k.includes("Amstel") || k.includes("Ambrose")));

    const isMudBathEligible = quotationType === "regular"
        ? (selectedProperty === "Amstel Nest" || selectedProperty === "Ambrose")
        : Object.entries(multiSelections).some(([k, q]) => q > 0 && (k.includes("Amstel") || k.includes("Ambrose")));

    useEffect(() => {
        if (!isMudBathEligible && mudBath) setMudBath(false);
    }, [isMudBathEligible, mudBath]);

    const supportsFoodChoice = useMemo(() => {
        if (stayType !== "one_day") return false;
        if (quotationType === "regular") {
            if (selectedProperty === "Amstel Nest") return true;
            if (selectedProperty === "Ambrose") {
                const picked = Object.entries(villaQuantities).filter(([, q]) => q > 0).map(([k]) => k);
                if (picked.length === 0) return true;
                return picked.some(v => !isBamboosaIdentifier(v));
            }
            return false;
        }
        return Object.entries(multiSelections).some(([k, q]) =>
            q > 0 && (k.includes("Amstel") || (k.includes("Ambrose") && !isBamboosaIdentifier(k)))
        );
    }, [stayType, quotationType, selectedProperty, villaQuantities, multiSelections]);

    const hasBamboosaSelected = useMemo(() => {
        if (quotationType === "regular") {
            return selectedProperty === "Ambrose" && Object.entries(villaQuantities).some(([k, q]) => q > 0 && isBamboosaIdentifier(k));
        }
        return Object.entries(multiSelections).some(([k, q]) => q > 0 && isBamboosaIdentifier(k));
    }, [quotationType, selectedProperty, villaQuantities, multiSelections]);

    const hasOneDayLunchIncluded = useMemo(() => {
        if (hasBamboosaSelected) return true;
        return supportsFoodChoice && mealPlan === "with_lunch";
    }, [hasBamboosaSelected, supportsFoodChoice, mealPlan]);

    const showMealsInputs = stayType === "night" ? hasIncludedMeals : hasOneDayLunchIncluded;

    // ── Reset villa quantities when property changes ──
    useEffect(() => {
        if (selectedProp?.type === "multi" && selectedProp.villas) {
            const init: Record<string, number> = {};
            for (const v of selectedProp.villas) init[v.name] = 0;
            setVillaQuantities(init);
        } else {
            setVillaQuantities({});
        }
    }, [selectedProperty]);

    // ── Fetch live pricing & DB property catalog (for calendars + booked dates + focus refresh) ──
    const loadLivePricing = useCallback(async () => {
        setBookedRefreshTick(t => t + 1);
        try {
            const props = await api.get("/properties");
            if (Array.isArray(props)) {
                const cat: Record<string, any> = {};
                for (const p of props) {
                    if (!p?.slug) continue;
                    cat[p.slug] = {
                        id: p.id,
                        name: p.name,
                        slug: p.slug,
                        subProperties: Array.isArray(p.subProperties)
                            ? p.subProperties.map((sp: any) => ({
                                id: sp.id,
                                name: sp.name,
                                slug: sp.slug || "",
                                unitCount: sp.unitCount || 1,
                            }))
                            : [],
                    };
                }
                setDbCatalog(cat);
            }
        } catch { }

        try {
            const res = await api.get("/quotations/live-pricing");
            if (res?.livePricing && Object.keys(res.livePricing).length > 0) {
                setLivePricing(res.livePricing);
                if (res.propertyMeta) setPropertyMeta(res.propertyMeta);
                return;
            }
        } catch { }

        const slugs = ["hill-view", "mount-view", "heavenly-villa", "la-paraiso", "amstel-nest", "ambrose", "amara-farms"];
        const result: Record<string, any> = {};
        await Promise.all(slugs.map(async (slug) => {
            try {
                const data = await api.get(`/properties/${slug}/availability`);
                if (!data?.pricing) return;
                const mapName: Record<string, string> = {
                    "hill-view": "Hill View", "mount-view": "Mount View",
                    "heavenly-villa": "Heavenly Villa", "la-paraiso": "La Paraiso",
                    "amstel-nest": "Amstel Nest", "ambrose": "Ambrose", "amara-farms": "Amara Farms",
                };
                const propName = mapName[slug] || slug;
                const buildEntry = (p: any) => {
                    if (!p?.weekday && !p?.weekend && !p?.saturday) return null;
                    const wd = p.weekday; const we = p.weekend; const sa = p.saturday;
                    const wdPrice = wd?.price !== undefined ? Number(wd.price) : (we?.price !== undefined ? Number(we.price) : 0);
                    const wePrice = we?.price !== undefined ? Number(we.price) : wdPrice;
                    const saPrice = sa?.price !== undefined ? Number(sa.price) : wePrice;
                    const wdExtra = wd?.extraAdult !== undefined ? Number(wd.extraAdult) : (we?.extraAdult !== undefined ? Number(we.extraAdult) : 1000);
                    const weExtra = we?.extraAdult !== undefined ? Number(we.extraAdult) : wdExtra;
                    const saExtra = sa?.extraAdult !== undefined ? Number(sa.extraAdult) : weExtra;
                    const kidsVal = wd?.kidsPrice ?? we?.kidsPrice ?? wd?.kidsCharge ?? we?.kidsCharge ?? 500;
                    const wdBg = parseBaseGuests(wd?.personsLabel, 2);
                    const weBg = parseBaseGuests(we?.personsLabel, wdBg);
                    const saBg = parseBaseGuests(sa?.personsLabel, weBg);
                    const entry: any = {
                        weekday: wdPrice,
                        weekend: wePrice,
                        saturday: saPrice,
                        extraAdult: wdExtra,
                        weekendExtraAdult: weExtra,
                        saturdayExtraAdult: saExtra,
                        kidsCharge: Number(kidsVal),
                        baseGuests: wdBg,
                        weekendBaseGuests: weBg,
                        saturdayBaseGuests: saBg,
                    };
                    if (p.dateOverrides && Object.keys(p.dateOverrides).length > 0) {
                        entry.dateOverrides = {} as Record<string, { price: number; extraAdult: number; kidsCharge: number; baseGuests: number }>;
                        for (const [dateStr, price] of Object.entries(p.dateOverrides)) {
                            const det = p.dateOverrideDetails?.[dateStr];
                            entry.dateOverrides[dateStr] = {
                                price: Number(price),
                                extraAdult: det?.extraAdult !== undefined && det?.extraAdult !== null ? Number(det.extraAdult) : wdExtra,
                                kidsCharge: det?.kidsPrice !== undefined && det?.kidsPrice !== null ? Number(det.kidsPrice) : Number(kidsVal),
                                baseGuests: parseBaseGuests(det?.personsLabel, wdBg),
                            };
                        }
                    }
                    return entry;
                };
                const parentEntry = buildEntry(data.pricing);
                if (parentEntry) result[propName] = parentEntry;
                if (data.subProperties && data.subPropertyPricing) {
                    for (const sp of data.subProperties) {
                        const spP = data.subPropertyPricing[sp.id];
                        if (spP) {
                            const spEntry = buildEntry(spP);
                            if (spEntry) result[`${propName}/${sp.name.toUpperCase()}`] = spEntry;
                        }
                    }
                }
            } catch { }
        }));
        setLivePricing(result);
    }, []);

    useEffect(() => {
        loadLivePricing();
        const onFocus = () => loadLivePricing();
        const onVis = () => {
            if (document.visibilityState === "visible") loadLivePricing();
        };
        window.addEventListener("focus", onFocus);
        document.addEventListener("visibilitychange", onVis);
        return () => {
            window.removeEventListener("focus", onFocus);
            document.removeEventListener("visibilitychange", onVis);
        };
    }, [loadLivePricing]);

    const buildSelectionPayload = useCallback(() => {
        if (quotationType === "multiple") {
            const parts: string[] = [];
            const vq: Record<string, number> = {};
            for (const [key, qty] of Object.entries(multiSelections)) {
                if (qty <= 0) continue;
                const sp = key.split("/");
                vq[sp.length > 1 ? sp[1] : sp[0]] = qty;
                parts.push(sp.length > 1 ? `${sp[0]} (${sp[1]})` : sp[0]);
            }
            if (parts.length === 0) return null;
            return { propertyName: parts.join(" + "), villaQuantities: vq };
        }
        if (!selectedProperty) return null;
        if (isMultiVilla) {
            const hasVillas = Object.values(villaQuantities).some(q => q > 0);
            if (!hasVillas) return null;
            return { propertyName: selectedProperty, villaQuantities };
        }
        return { propertyName: selectedProperty, villaQuantities: undefined };
    }, [quotationType, selectedProperty, villaQuantities, multiSelections, isMultiVilla]);

    const oneDayUnavailableDates = useMemo(() => {
        const set = new Set<string>();
        const sel = buildSelectionPayload();
        if (!sel) return set;
        const specs: ResolvedUnitSpec[] = [];
        if (sel.villaQuantities && Object.keys(sel.villaQuantities).length > 0) {
            for (const [itemName, q] of Object.entries(sel.villaQuantities)) {
                if ((Number(q) || 0) > 0) specs.push(resolveUnitSpec(itemName, sel.propertyName));
            }
        } else {
            specs.push(resolveUnitSpec(sel.propertyName, sel.propertyName));
        }
        for (const spec of specs) {
            let lp = livePricing[spec.liveKey];
            if (!lp) {
                const upper = spec.liveKey.toUpperCase();
                for (const [k, v] of Object.entries(livePricing)) {
                    if (k.toUpperCase() === upper) { lp = v; break; }
                }
            }
            if (!lp) lp = livePricing[spec.propertyName];
            if (lp?.dateOverrides) {
                for (const ds of Object.keys(lp.dateOverrides)) set.add(ds);
            }
        }
        return set;
    }, [buildSelectionPayload, livePricing]);

    const oneDayDateError = useMemo(() => {
        if (stayType !== "one_day" || !checkIn) return null;
        if (isSaturdayYmd(checkIn)) return "1-Day Stay is not available on Saturdays. Please switch to Night Stay or select another date.";
        if (oneDayUnavailableDates.has(checkIn)) return "1-Day Stay is not available on prime / price-overridden dates.";
        return null;
    }, [stayType, checkIn, oneDayUnavailableDates]);

    // ── Calendar Units (Single Quote Flow & Multi Quote Flow) ──
    const calendarUnits = useMemo(() => {
        const makeTarget = (key: string, spec: ResolvedUnitSpec, requestedUnits: number, isExplicitlySelected: boolean) => {
            const slug = PROPERTY_SLUG_MAP[spec.propertyName] || "";
            const dbProp = dbCatalog[slug];
            let matchedSp: { id: number; name: string; slug: string; unitCount: number } | undefined;
            if (spec.villaName && dbProp?.subProperties?.length) {
                const targetSlug = spec.villaName.toLowerCase().replace(/\s+/g, "-");
                const targetUpper = spec.villaName.toUpperCase();
                matchedSp = dbProp.subProperties.find(sp =>
                    sp.slug === targetSlug ||
                    sp.name.toUpperCase() === targetUpper ||
                    (spec.amaraRoomType === "couple" && sp.slug === "amaracouple") ||
                    (spec.amaraRoomType === "family" && sp.slug === "amarafamily")
                );
            }
            const label = spec.villaName
                ? (quotationType === "multiple" ? `${spec.propertyName} · ${spec.villaName}` : spec.villaName)
                : spec.propertyName;
            return {
                key,
                spec,
                label,
                propertyId: dbProp?.id ?? null,
                propertySlug: slug,
                subPropertyId: matchedSp?.id ?? null,
                totalUnits: matchedSp && matchedSp.unitCount > 1 ? matchedSp.unitCount : undefined,
                requestedUnits,
                isExplicitlySelected,
            };
        };

        if (quotationType === "multiple") {
            const list: ReturnType<typeof makeTarget>[] = [];
            for (const [k, rawQty] of Object.entries(multiSelections)) {
                const qty = Number(rawQty) || 0;
                if (qty <= 0) continue;
                const sp = k.split("/");
                const propPart = sp[0];
                const villaPart = sp.length > 1 ? sp[1] : propPart;
                list.push(makeTarget(k, resolveUnitSpec(villaPart, propPart), qty, true));
            }
            return list;
        }

        if (!selectedProperty) return [];
        if (isMultiVilla && selectedProp?.villas) {
            const selectedVillas = selectedProp.villas.filter(v => (villaQuantities[v.name] || 0) > 0);
            if (selectedVillas.length > 0) {
                return selectedVillas.map(v =>
                    makeTarget(v.name, resolveUnitSpec(v.name, selectedProperty), villaQuantities[v.name], true)
                );
            }
            // Before admin picks a specific villa, let them browse every villa's availability cleanly
            return selectedProp.villas.map(v =>
                makeTarget(v.name, resolveUnitSpec(v.name, selectedProperty), 1, false)
            );
        }
        return [makeTarget(selectedProperty, resolveUnitSpec(selectedProperty, selectedProperty), 1, true)];
    }, [quotationType, selectedProperty, selectedProp, isMultiVilla, villaQuantities, multiSelections, dbCatalog]);

    useEffect(() => {
        if (calendarUnits.length === 0) {
            if (focusedCalendarKey) setFocusedCalendarKey("");
            return;
        }
        if (!calendarUnits.some(u => u.key === focusedCalendarKey)) {
            setFocusedCalendarKey(calendarUnits[0].key);
        }
    }, [calendarUnits, focusedCalendarKey]);

    const calendarUnitsSignature = calendarUnits.map(u => `${u.key}:${u.propertyId ?? ""}:${u.subPropertyId ?? ""}`).join("|");

    useEffect(() => {
        if (calendarUnits.length === 0) {
            setBookedByUnitKey({});
            return;
        }
        let cancelled = false;
        const now = new Date();
        const startDate = formatYmdLocal(new Date(now.getFullYear(), now.getMonth(), 1));
        const endDate = formatYmdLocal(new Date(now.getFullYear(), now.getMonth() + 18, 0));

        Promise.all(calendarUnits.map(async (u) => {
            if (!u.propertyId || u.propertyId <= 0) return [u.key, null] as const;
            try {
                let url = `/bookings/staycation/booked-dates?propertyId=${u.propertyId}&startDate=${startDate}&endDate=${endDate}`;
                if (u.subPropertyId) url += `&subPropertyId=${u.subPropertyId}`;
                const data = await api.get(url);
                return [u.key, {
                    dates: new Set<string>(data?.dates || []),
                    dateCounts: (data?.dateCounts || {}) as Record<string, number>,
                    capacity: Number(data?.capacity || u.totalUnits || 1),
                }] as const;
            } catch {
                return [u.key, null] as const;
            }
        })).then((entries) => {
            if (cancelled) return;
            const next: Record<string, { dates: Set<string>; dateCounts: Record<string, number>; capacity: number }> = {};
            for (const [k, v] of entries) {
                if (v) next[k] = v;
            }
            setBookedByUnitKey(next);
        });
        return () => { cancelled = true; };
    }, [calendarUnitsSignature, calendarUnits.length, bookedRefreshTick]);

    const unitConflictMap = useMemo(() => {
        const res: Record<string, { status: "idle" | "available" | "conflict"; conflictDates: string[]; minAvail: number }> = {};
        const stayNights: string[] = [];
        if (checkIn) {
            if (stayType === "one_day") {
                stayNights.push(checkIn);
            } else if (checkOut && checkOut > checkIn) {
                const s = new Date(checkIn + "T12:00:00");
                const e = new Date(checkOut + "T12:00:00");
                for (let d = new Date(s); d < e; d.setDate(d.getDate() + 1)) {
                    stayNights.push(formatYmdLocal(d));
                }
            }
        }
        for (const u of calendarUnits) {
            if (stayNights.length === 0) {
                res[u.key] = { status: "idle", conflictDates: [], minAvail: u.totalUnits || 1 };
                continue;
            }
            const info = bookedByUnitKey[u.key];
            if (!info) {
                res[u.key] = { status: "idle", conflictDates: [], minAvail: u.totalUnits || 1 };
                continue;
            }
            const conflicts: string[] = [];
            let minAvail = info.capacity;
            for (const ds of stayNights) {
                const bookedCnt = info.dateCounts[ds] || 0;
                const avail = Math.max(0, info.capacity - bookedCnt);
                minAvail = Math.min(minAvail, avail);
                if (info.dates.has(ds) || avail < u.requestedUnits) {
                    conflicts.push(ds);
                }
            }
            res[u.key] = {
                status: conflicts.length > 0 ? "conflict" : "available",
                conflictDates: conflicts,
                minAvail,
            };
        }
        return res;
    }, [calendarUnits, bookedByUnitKey, checkIn, checkOut, stayType]);

    const activeCalUnit = calendarUnits.find(u => u.key === focusedCalendarKey) || calendarUnits[0] || null;

    const selectedConflicts = useMemo(() => {
        return calendarUnits
            .filter(u => u.isExplicitlySelected && unitConflictMap[u.key]?.status === "conflict")
            .map(u => ({ unit: u, info: unitConflictMap[u.key] }));
    }, [calendarUnits, unitConflictMap]);

    // ── Local synced preview calculation (mirrored 1:1 with backend quotations.ts) ──
    const calculatePrice = useCallback(() => {
        const isOneDay = stayType === "one_day";
        if (!checkIn) return null;
        if (isOneDay && oneDayDateError) return null;
        const effectiveCheckOut = isOneDay ? addDaysToYmd(checkIn, 1) : checkOut;
        if (!effectiveCheckOut) return null;

        const start = new Date(checkIn + "T00:00:00");
        const end = new Date(effectiveCheckOut + "T00:00:00");
        if (isNaN(start.getTime()) || isNaN(end.getTime()) || (!isOneDay && end <= start)) return null;
        const nights = isOneDay ? 1 : Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));

        const sel = buildSelectionPayload();
        if (!sel) return null;

        const unitSelections: { spec: ResolvedUnitSpec; qty: number }[] = [];
        if (sel.villaQuantities && Object.keys(sel.villaQuantities).length > 0) {
            for (const [itemName, rawQty] of Object.entries(sel.villaQuantities)) {
                const qty = Number(rawQty) || 0;
                if (qty <= 0) continue;
                unitSelections.push({ spec: resolveUnitSpec(itemName, sel.propertyName), qty });
            }
        } else {
            unitSelections.push({ spec: resolveUnitSpec(sel.propertyName, sel.propertyName), qty: 1 });
        }
        if (unitSelections.length === 0) return null;

        const lookupLp = (spec: ResolvedUnitSpec) => {
            if (livePricing[spec.liveKey]) return livePricing[spec.liveKey];
            const upper = spec.liveKey.toUpperCase();
            for (const [k, v] of Object.entries(livePricing)) {
                if (k.toUpperCase() === upper) return v;
            }
            return livePricing[spec.propertyName];
        };

        const getUnitNightRates = (spec: ResolvedUnitSpec, dateStr: string, day: number) => {
            const lp = lookupLp(spec);
            const isSat = day === 6;
            const isFriSun = day === 0 || day === 5;
            const isWe = isSat || isFriSun;
            if (lp) {
                const dayBaseGuests = isSat ? (lp.saturdayBaseGuests || lp.weekendBaseGuests || lp.baseGuests || 2)
                    : isFriSun ? (lp.weekendBaseGuests || lp.baseGuests || 2)
                    : (lp.baseGuests || 2);
                const ov = lp.dateOverrides?.[dateStr];
                if (ov) {
                    return {
                        basePrice: ov.price,
                        extraAdultPrice: ov.extraAdult ?? lp.extraAdult ?? 1000,
                        kidsPrice: ov.kidsCharge ?? lp.kidsCharge ?? 500,
                        baseGuests: ov.baseGuests ?? dayBaseGuests,
                    };
                }
                return {
                    basePrice: isSat ? lp.saturday : isFriSun ? lp.weekend : lp.weekday,
                    extraAdultPrice: lp.extraAdult ?? 1000,
                    kidsPrice: lp.kidsCharge ?? 500,
                    baseGuests: dayBaseGuests,
                };
            }
            let basePrice = 0, extraAdultPrice = 1000, kidsPrice = 500, baseGuests = 2;
            const isDec31 = dateStr === "2026-12-31";
            if (spec.propertyName === "Hill View") { basePrice = isWe ? 3000 : 2000; extraAdultPrice = 600; kidsPrice = 400; }
            else if (spec.propertyName === "Mount View") { basePrice = isDec31 ? 8000 : (isWe ? 4000 : 3000); extraAdultPrice = isDec31 ? 3000 : 800; kidsPrice = isDec31 ? 1500 : 500; }
            else if (spec.propertyName === "Heavenly Villa") { basePrice = isDec31 ? 9000 : (isWe ? 4950 : 3950); extraAdultPrice = isDec31 ? 3000 : 800; kidsPrice = isDec31 ? 1500 : 500; }
            else if (spec.propertyName === "La Paraiso") { basePrice = isDec31 ? 17000 : (isWe ? 7500 : 4950); extraAdultPrice = isDec31 ? 4000 : 1200; kidsPrice = isDec31 ? 2000 : 800; baseGuests = (isDec31 || isWe) ? 4 : 2; }
            else if (spec.propertyName === "Amstel Nest") {
                if ((spec.villaName || "").toLowerCase().includes("family")) { basePrice = isDec31 ? 20000 : (isSat ? 12000 : isFriSun ? 10000 : 9000); baseGuests = 4; }
                else { basePrice = isDec31 ? 10000 : (isSat ? 6950 : isFriSun ? 5950 : 4950); baseGuests = 2; }
                extraAdultPrice = isDec31 ? 5000 : 2000; kidsPrice = isDec31 ? 3000 : 1000;
            } else if (spec.propertyName === "Ambrose") {
                const vn = (spec.villaName || "").toUpperCase();
                if (vn.includes("BAMBOOSA")) { basePrice = isDec31 ? 26000 : (isSat ? 13000 : isFriSun ? 11500 : 10500); baseGuests = 4; }
                else if (vn.includes("CYPRESS")) { basePrice = isDec31 ? 13000 : (isWe ? 6500 : 5500); baseGuests = 2; }
                else { basePrice = isDec31 ? 20000 : (isSat ? 12500 : isFriSun ? 10500 : 5500); baseGuests = (isDec31 || isWe) ? 4 : 2; }
                extraAdultPrice = isDec31 ? 5000 : 2000; kidsPrice = isDec31 ? 3000 : 1000;
            }
            return { basePrice, extraAdultPrice, kidsPrice, baseGuests };
        };

        const amaraSelections = unitSelections.filter(u => u.spec.isAmara);
        const nonAmaraSelections = unitSelections.filter(u => !u.spec.isAmara);
        const amaraUnits = amaraSelections.reduce((s, u) => s + u.qty, 0);
        const nonAmaraUnits = nonAmaraSelections.reduce((s, u) => s + u.qty, 0);
        const totalUnits = Math.max(1, amaraUnits + nonAmaraUnits);

        let roomTotal = 0, extraAdultTotal = 0, extraKidsTotal = 0;
        const specialDiscount = 0;

        let coupleUnits = 0, familyUnits = 0;
        for (const { spec, qty } of amaraSelections) {
            if (spec.amaraRoomType === "family") familyUnits += qty;
            else coupleUnits += qty;
        }
        const amaraMinBase = coupleUnits * 2 + familyUnits * 4;

        if (nonAmaraSelections.length > 0) {
            const nonAmaraAdults = amaraSelections.length > 0 ? Math.max(0, adults - amaraMinBase) : adults;
            const amaraKidAbsorb = amaraSelections.length > 0 ? Math.max(0, amaraMinBase - adults) : 0;
            const nonAmaraKids = amaraSelections.length > 0 ? Math.max(0, kids - amaraKidAbsorb) : kids;

            if (isOneDay) {
                const d = new Date(checkIn + "T12:00:00");
                const day = d.getDay();
                const expanded: { basePrice: number; baseGuests: number; extraAdultPrice: number; kidsPrice: number; idx: number; adultsAssigned: number; extraAdults: number; extraKids: number }[] = [];
                let unitCounter = 0;
                for (const { spec, qty } of nonAmaraSelections) {
                    const propSlug = PROPERTY_SLUG_MAP[spec.propertyName] || "";
                    const subSlug = spec.villaName ? spec.villaName.toLowerCase().replace(/\s+/g, "-") : undefined;
                    const lp = lookupLp(spec);
                    const rates = getOneDayRates({
                        propertySlug: propSlug,
                        subSlug,
                        dayOfWeek: day,
                        mealPlan,
                        livePricing: lp ? {
                            weekday: lp.weekday,
                            weekend: lp.weekend,
                            extraAdult: lp.extraAdult,
                            kidsPrice: lp.kidsCharge,
                        } : undefined,
                    });
                    for (let q = 0; q < qty; q++) {
                        roomTotal += rates.basePrice;
                        expanded.push({
                            basePrice: rates.basePrice,
                            baseGuests: rates.baseGuests,
                            extraAdultPrice: rates.extraAdultPrice,
                            kidsPrice: rates.kidsPrice,
                            idx: unitCounter++,
                            adultsAssigned: 0,
                            extraAdults: 0,
                            extraKids: 0,
                        });
                    }
                }
                let remA = Math.max(0, nonAmaraAdults);
                while (remA > 0) {
                    let assigned = false;
                    for (const u of expanded) {
                        if (remA <= 0) break;
                        if (u.adultsAssigned < u.baseGuests) { u.adultsAssigned++; remA--; assigned = true; }
                    }
                    if (!assigned) break;
                }
                if (remA > 0 && expanded.length > 0) {
                    const sortedA = [...expanded].sort((a, b) => (a.extraAdultPrice - b.extraAdultPrice) || (a.idx - b.idx));
                    let p = 0;
                    while (remA > 0) { sortedA[p % sortedA.length].extraAdults++; remA--; p++; }
                }
                let remK = Math.max(0, nonAmaraKids);
                for (const u of expanded) {
                    if (remK <= 0) break;
                    const free = Math.max(0, u.baseGuests - u.adultsAssigned);
                    remK -= Math.min(remK, free);
                }
                if (remK > 0 && expanded.length > 0) {
                    const sortedK = [...expanded].sort((a, b) => (a.kidsPrice - b.kidsPrice) || (a.idx - b.idx));
                    let p = 0;
                    while (remK > 0) { sortedK[p % sortedK.length].extraKids++; remK--; p++; }
                }
                for (const u of expanded) {
                    extraAdultTotal += u.extraAdults * u.extraAdultPrice;
                    extraKidsTotal += u.extraKids * u.kidsPrice;
                }
            } else {
                for (let i = 0; i < nights; i++) {
                    const d = new Date(start); d.setDate(start.getDate() + i);
                    const day = d.getDay();
                    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    let nightBaseGuests = 0, nightExtraAdultRate = 0, nightKidsRate = 0;
                    for (const { spec, qty } of nonAmaraSelections) {
                        const r = getUnitNightRates(spec, dateStr, day);
                        roomTotal += r.basePrice * qty;
                        nightBaseGuests += r.baseGuests * qty;
                        nightExtraAdultRate = Math.max(nightExtraAdultRate, r.extraAdultPrice);
                        nightKidsRate = Math.max(nightKidsRate, r.kidsPrice);
                    }
                    const exA = Math.max(0, nonAmaraAdults - nightBaseGuests);
                    const freeKids = Math.max(0, nightBaseGuests - nonAmaraAdults);
                    const exK = Math.max(0, nonAmaraKids - freeKids);
                    extraAdultTotal += exA * nightExtraAdultRate;
                    extraKidsTotal += exK * nightKidsRate;
                }
            }
        }

        if (amaraSelections.length > 0) {
            const effectiveAdults = nonAmaraSelections.length > 0 ? amaraMinBase : adults;
            const billableAdults = Math.max(amaraMinBase, effectiveAdults);
            const freeKidSlots = Math.max(0, amaraMinBase - effectiveAdults);
            const billableKids = nonAmaraSelections.length > 0 ? 0 : Math.max(0, kids - freeKidSlots);
            const primaryAmara = amaraSelections[0].spec;
            const lp = lookupLp(primaryAmara) || livePricing["Amara Farms/COUPLE ROOM"] || livePricing["Amara Farms/FAMILY ROOM"] || livePricing["Amara Farms"];
            const minMult = primaryAmara.amaraRoomType === "family" ? 4 : 2;
            for (let i = 0; i < nights; i++) {
                const d = new Date(start); d.setDate(start.getDate() + i);
                const day = d.getDay();
                const isWe = day === 0 || day === 5 || day === 6;
                const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                let adultRate = dateStr === "2026-12-31" ? 2500 : (isWe ? 1800 : 1200);
                let kidRate = 800;
                const ov = isOneDay ? undefined : lp?.dateOverrides?.[dateStr];
                if (ov) {
                    adultRate = ov.extraAdult > 0 ? ov.extraAdult : Math.round((ov.price || adultRate * minMult) / minMult);
                    if (ov.kidsCharge >= 0) kidRate = ov.kidsCharge;
                } else if (dateStr === "2026-12-31") {
                    adultRate = 2500;
                    if (lp && lp.kidsCharge >= 0) kidRate = lp.kidsCharge;
                } else if (lp) {
                    adultRate = isWe ? (lp.weekendExtraAdult > 0 ? lp.weekendExtraAdult : (lp.weekend > 0 ? Math.round(lp.weekend / minMult) : 1800)) : (lp.extraAdult > 0 ? lp.extraAdult : 1200);
                    if (lp.kidsCharge >= 0) kidRate = lp.kidsCharge;
                }
                roomTotal += billableAdults * adultRate;
                extraKidsTotal += billableKids * kidRate;
            }
        }

        const isPureAmara = amaraUnits > 0 && nonAmaraUnits === 0;
        const hasMudBathUnit = unitSelections.some(u => u.spec.propertyName === "Amstel Nest" || u.spec.propertyName === "Ambrose");
        const mudBathCharge = (mudBath && hasMudBathUnit) ? (mudBathPersons === 2 ? 2000 : 1500) : 0;

        const primaryProp = unitSelections[0]?.spec.propertyName || sel.propertyName;
        const meta = propertyMeta[primaryProp];
        const celebrationPrice = meta?.celebrationPrice ?? 2000;
        const gstPercent = meta?.gstPercent ?? 5;

        const petCharge = pets * (isPureAmara ? 500 : 600);
        const subtotal = roomTotal + extraAdultTotal + extraKidsTotal + petCharge;
        const baseAmount = Math.round(subtotal - specialDiscount);
        const gstAmount = Math.round(baseAmount * (gstPercent / 100));
        const decorationCharge = decoration ? celebrationPrice : 0;
        const totalBeforeDiscount = baseAmount + gstAmount + decorationCharge + mudBathCharge;
        const effectiveManualDiscount = Math.min(Math.max(0, Math.round(manualDiscount || 0)), totalBeforeDiscount);
        let total = Math.max(0, totalBeforeDiscount - effectiveManualDiscount);
        total = Math.round(total / 10) * 10;
        return {
            nights, totalUnits, stayType, mealPlan, roomTotal: Math.round(roomTotal),
            extraAdultCharge: Math.round(extraAdultTotal), extraKidsCharge: Math.round(extraKidsTotal),
            decorationCharge, mudBathCharge, mudBathPersons: mudBathCharge > 0 ? mudBathPersons : 0,
            manualDiscount: effectiveManualDiscount,
            subtotal: baseAmount, gstAmount,
            petCharge, totalAmount: total, specialDiscount
        };
    }, [buildSelectionPayload, checkIn, checkOut, adults, kids, pets, decoration, mudBath, mudBathPersons, manualDiscount, stayType, mealPlan, oneDayDateError, livePricing, propertyMeta]);

    useEffect(() => {
        const local = calculatePrice();
        setPricing(local);
        if (!local) return;
        const sel = buildSelectionPayload();
        if (!sel) return;
        const effectiveCheckOut = stayType === "one_day" ? addDaysToYmd(checkIn, 1) : checkOut;
        const seq = ++calcSeqRef.current;
        const timer = setTimeout(async () => {
            try {
                const res = await api.post("/quotations/calculate", {
                    propertyName: sel.propertyName,
                    villaQuantities: sel.villaQuantities,
                    checkIn,
                    checkOut: effectiveCheckOut,
                    adults,
                    kids,
                    pets,
                    decoration,
                    stayType,
                    mealPlan,
                    mudBath: isMudBathEligible ? mudBath : false,
                    mudBathPersons: mudBath && isMudBathEligible ? mudBathPersons : 1,
                    manualDiscount: Math.max(0, Math.round(manualDiscount || 0)),
                });
                if (seq === calcSeqRef.current && res?.pricing) {
                    setPricing(res.pricing);
                }
            } catch { }
        }, 120);
        return () => clearTimeout(timer);
    }, [calculatePrice, buildSelectionPayload, checkIn, checkOut, adults, kids, pets, decoration, stayType, mealPlan, mudBath, mudBathPersons, isMudBathEligible, manualDiscount]);

    const normalizePhoneInput = (raw: string): string | null => {
        const trimmed = raw.trim();
        if (!trimmed) return null;
        const digits = trimmed.replace(/\D/g, "");
        if (digits.length < 10 || digits.length > 15 || /^0+$/.test(digits)) return null;
        if (trimmed.startsWith("+")) {
            if (digits.startsWith("91")) {
                let local = digits.slice(2);
                if (local.startsWith("0") && local.length === 11) local = local.slice(1);
                return (local.length === 10 && !/^0+$/.test(local)) ? local : null;
            }
            return `+${digits}`;
        }
        if (digits.startsWith("00") && digits.length >= 12) {
            const intl = digits.slice(2);
            if (intl.startsWith("91")) {
                let local = intl.slice(2);
                if (local.startsWith("0") && local.length === 11) local = local.slice(1);
                return (local.length === 10 && !/^0+$/.test(local)) ? local : null;
            }
            return (intl.length >= 10 && !/^0+$/.test(intl)) ? `+${intl}` : null;
        }
        if (digits.length === 11 && digits.startsWith("0")) {
            const local = digits.slice(1);
            return /^0+$/.test(local) ? null : local;
        }
        if (digits.length === 12 && digits.startsWith("91")) {
            const local = digits.slice(2);
            return /^0+$/.test(local) ? null : local;
        }
        return digits.length === 10 ? digits : null;
    };

    const parsedCustomerPhone = normalizePhoneInput(customerPhone);

    const showFeedback = (text: string, type: "success" | "warning" = "success", durationMs = 5000) => {
        if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
        setMsgType(type);
        setSuccessMsg(text);
        msgTimerRef.current = setTimeout(() => setSuccessMsg(""), durationMs);
    };

    // ── Generate quote ──
    const generateQuote = async () => {
        const cleanName = customerName.trim();
        const cleanPhone = normalizePhoneInput(customerPhone);
        if (!cleanName) { alert("Customer name is required"); return null; }
        if (!cleanPhone) { alert("Please enter a valid 10-digit customer phone number (or +country code)"); return null; }
        if (!checkIn || (stayType === "night" && !checkOut)) { alert("Please fill dates"); return null; }
        if (oneDayDateError) { alert(oneDayDateError); return null; }
        if (quotationType === "regular" && !selectedProperty) { alert("Please select a property"); return null; }
        if (quotationType === "regular" && isMultiVilla && !Object.values(villaQuantities).some(q => q > 0)) {
            alert("Please select at least one villa/cottage"); return null;
        }
        if (quotationType === "multiple" && !Object.values(multiSelections).some(q => q > 0)) {
            alert("Please select at least one property/villa"); return null;
        }

        const sel = buildSelectionPayload();
        if (!sel) return null;

        const effectiveCheckOut = stayType === "one_day" ? addDaysToYmd(checkIn, 1) : checkOut;
        const body: any = {
            customerName: cleanName,
            customerPhone: cleanPhone,
            customerEmail: customerEmail.trim() || undefined,
            propertyName: sel.propertyName,
            ...(sel.villaQuantities ? { villaQuantities: sel.villaQuantities } : {}),
            checkIn, checkOut: effectiveCheckOut, adults, kids, pets,
            regularCount: showMealsInputs ? regularCount : 0,
            jainCount: showMealsInputs ? jainCount : 0,
            decoration,
            stayType,
            mealPlan,
            mudBath: isMudBathEligible ? mudBath : false,
            mudBathPersons: (isMudBathEligible && mudBath) ? mudBathPersons : 1,
            manualDiscount: Math.max(0, Math.round(manualDiscount || 0)),
        };

        const res = await api.post("/quotations/generate", body);
        if (res?.pricing) setPricing(res.pricing);
        const rawUrl = res.bookingUrl || `https://www.galaxiaresorts.com/customerquote?quoteId=${res.quoteId}`;
        const canonicalUrl = rawUrl.includes("://galaxiaresorts.com/")
            ? rawUrl.replace("://galaxiaresorts.com/", "://www.galaxiaresorts.com/")
            : rawUrl;
        setLastQuoteId(res.quoteId);
        setLastBookingUrl(canonicalUrl);
        return { ...res, bookingUrl: canonicalUrl, cleanPhone: res.customerPhone || cleanPhone };
    };

    const handleDownloadPDF = async () => {
        setPdfLoading(true);
        try {
            const res = await generateQuote();
            if (!res) { setPdfLoading(false); return; }
            const pdfRes = await fetch(`/api/quotations/${res.quoteId}/download`);
            if (!pdfRes.ok) throw new Error("Failed to download PDF");
            const blob = await pdfRes.blob();
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = `Galaxia-Quote-${res.quoteId}.pdf`;
            link.click();
            URL.revokeObjectURL(link.href);
            showFeedback("PDF downloaded!", "success", 3000);
        } catch (err: any) { alert(err?.message || "Failed"); }
        finally { setPdfLoading(false); }
    };

    const handleSendWhatsApp = async () => {
        setSendLoading(true);
        try {
            const res = await generateQuote();
            if (!res) { setSendLoading(false); return; }
            const waRes = await api.post(`/quotations/${res.quoteId}/send-whatsapp`, {
                bookingUrl: res.bookingUrl,
                customerPhone: res.cleanPhone,
            });
            const partial = !waRes.pdfSent || !waRes.linkSent;
            showFeedback(
                `${partial ? "Partial delivery" : "Sent"} to ${waRes.sentTo}! PDF: ${waRes.pdfSent ? '✅' : '❌'} | Link: ${waRes.linkSent ? '✅' : '❌'}`,
                partial ? "warning" : "success",
                partial ? 7000 : 5000,
            );
        } catch (err: any) { alert(err?.message || "Failed"); }
        finally { setSendLoading(false); }
    };

    const handleCopyQuoteLink = async () => {
        if (lastBookingUrl) {
            try {
                await navigator.clipboard.writeText(lastBookingUrl);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2500);
                showFeedback("HDFC booking link copied to clipboard!", "success", 3000);
            } catch {
                alert(lastBookingUrl);
            }
            return;
        }
        setLinkLoading(true);
        try {
            const res = await generateQuote();
            if (!res) return;
            await navigator.clipboard.writeText(res.bookingUrl);
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 2500);
            showFeedback("HDFC booking link generated & copied!", "success", 3500);
        } catch (err: any) {
            alert(err?.message || "Failed to generate link");
        } finally {
            setLinkLoading(false);
        }
    };

    const fmtCurrency = (n: number) => `₹${n.toLocaleString("en-IN")}`;
    const todayStr = (() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; })();

    return (
        <div className="max-w-5xl mx-auto">
            {/* Header */}
            <div className="mb-8">
                <div className="flex items-center gap-3 mb-2">
                    <div className="p-2.5 bg-purple-100 rounded-xl"><ScrollText size={22} className="text-purple-600" /></div>
                    <div>
                        <h1 className="text-2xl font-black text-slate-800 tracking-tight">Quotation Generator</h1>
                        <p className="text-sm text-slate-500 font-medium">Create quotes, download PDFs, and send via WhatsApp</p>
                    </div>
                </div>
            </div>

            {/* Quotation Type Toggle */}
            <div className="mb-6 flex gap-2">
                <button onClick={() => setQuotationType("regular")}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-bold border-2 transition-all ${quotationType === "regular" ? "bg-purple-50 border-purple-300 text-purple-700" : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"}`}>
                    Regular Quotation
                </button>
                <button onClick={() => setQuotationType("multiple")}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-bold border-2 transition-all ${quotationType === "multiple" ? "bg-purple-50 border-purple-300 text-purple-700" : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"}`}>
                    Multiple Properties
                </button>
            </div>

            {successMsg && (
                <div className={`mb-6 p-4 rounded-xl flex items-center gap-3 border ${msgType === "warning"
                    ? "bg-amber-50 border-amber-300" : "bg-emerald-50 border-emerald-200"}`}>
                    {msgType === "warning"
                        ? <AlertTriangle size={18} className="text-amber-600 shrink-0" />
                        : <Check size={18} className="text-emerald-600 shrink-0" />}
                    <span className={`text-sm font-bold ${msgType === "warning" ? "text-amber-800" : "text-emerald-700"}`}>{successMsg}</span>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left: Form */}
                <div className="lg:col-span-2 space-y-5">
                    {/* Guest Details */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
                        <h2 className="text-sm font-black text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
                            <User size={15} className="text-purple-500" /> Guest Details
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-1.5">Name *</label>
                                <input value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Customer name"
                                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:border-purple-400 focus:outline-none" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-1.5">Phone *</label>
                                <div className="relative">
                                    <Phone size={14} className="absolute left-3 top-3 text-slate-400" />
                                    <input type="tel" value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} placeholder="10-digit number"
                                        className={`w-full border-2 rounded-xl pl-9 pr-4 py-2.5 text-sm font-medium focus:outline-none ${customerPhone.trim() && !parsedCustomerPhone
                                            ? "border-red-300 focus:border-red-400" : "border-slate-200 focus:border-purple-400"}`} />
                                </div>
                                {customerPhone.trim() && !parsedCustomerPhone && (
                                    <p className="text-[11px] font-medium text-red-500 mt-1">Enter a valid 10-digit mobile or +country code</p>
                                )}
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-1.5">Email</label>
                                <div className="relative">
                                    <Mail size={14} className="absolute left-3 top-3 text-slate-400" />
                                    <input value={customerEmail} onChange={e => setCustomerEmail(e.target.value)} placeholder="Optional"
                                        className="w-full border-2 border-slate-200 rounded-xl pl-9 pr-4 py-2.5 text-sm font-medium focus:border-purple-400 focus:outline-none" />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Property & Dates */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
                        <h2 className="text-sm font-black text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
                            <Home size={15} className="text-purple-500" /> Stay Details
                        </h2>
                        {/* Stay Mode Selector */}
                        <div className="mb-4 flex gap-2">
                            <button type="button" onClick={() => setStayType("night")}
                                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold border-2 transition-all ${stayType === "night"
                                    ? "bg-purple-50 border-purple-300 text-purple-700" : "bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300"}`}>
                                <Moon size={14} /> Night Stay
                            </button>
                            <button type="button" onClick={() => {
                                setStayType("one_day");
                                if (checkIn) setCheckOut(addDaysToYmd(checkIn, 1));
                            }}
                                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold border-2 transition-all ${stayType === "one_day"
                                    ? "bg-amber-50 border-amber-300 text-amber-800" : "bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300"}`}>
                                <Sun size={14} /> 1 Day Stay (11 AM – 8 PM)
                            </button>
                        </div>
                        {stayType === "one_day" && (
                            <div className="mb-4 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <p className="text-xs font-black text-amber-900">{ONE_DAY_BANNER_TITLE}</p>
                                        <p className="text-[11px] text-amber-700 mt-0.5">{ONE_DAY_WRITEUP}</p>
                                    </div>
                                    {supportsFoodChoice ? (
                                        <div className="inline-flex rounded-lg border border-amber-300 bg-white p-0.5">
                                            <button type="button" onClick={() => setMealPlan("with_lunch")}
                                                className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${mealPlan === "with_lunch" ? "bg-amber-600 text-white" : "text-slate-600 hover:text-slate-800"}`}>
                                                With Food
                                            </button>
                                            <button type="button" onClick={() => setMealPlan("without_food")}
                                                className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${mealPlan === "without_food" ? "bg-amber-600 text-white" : "text-slate-600 hover:text-slate-800"}`}>
                                                Without Food
                                            </button>
                                        </div>
                                    ) : hasBamboosaSelected ? (
                                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-800">Lunch Included (Veg)</span>
                                    ) : (
                                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600">Without Food</span>
                                    )}
                                </div>
                                {supportsFoodChoice && mealPlan === "with_lunch" && (
                                    <p className="text-[11px] font-semibold text-amber-800">Only Lunch (Veg) is included in 1-Day Stay With Food.</p>
                                )}
                            </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {quotationType === "regular" ? (
                                <>
                                    <div className="sm:col-span-2">
                                        <label className="block text-xs font-bold text-slate-500 mb-1.5">Property *</label>
                                        <div className="relative">
                                            <select value={selectedProperty}
                                                onChange={e => setSelectedProperty(e.target.value)}
                                                className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:border-purple-400 focus:outline-none appearance-none bg-white">
                                                <option value="">Select property...</option>
                                                {PROPERTIES.map(p => <option key={p.slug} value={p.name}>{p.name}</option>)}
                                            </select>
                                            <ChevronDown size={14} className="absolute right-3 top-3 text-slate-400 pointer-events-none" />
                                        </div>
                                    </div>
                                    {isMultiVilla && selectedProp?.villas && (
                                        <div className="sm:col-span-2">
                                            <label className="block text-xs font-bold text-slate-500 mb-2 flex items-center gap-1.5">
                                                <Building2 size={13} /> Select Villas / Cottages *
                                            </label>
                                            <div className="space-y-2">
                                                {selectedProp.villas.map(v => (
                                                    <div key={v.name} className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-3 border border-slate-200">
                                                        <div>
                                                            <span className="text-sm font-bold text-slate-700">{v.name}</span>
                                                            {v.unitCount > 1 && <span className="ml-2 text-xs text-slate-400">({v.unitCount} units)</span>}
                                                        </div>
                                                        {v.unitCount > 1 ? (
                                                            <div className="flex items-center border-2 border-slate-200 rounded-lg overflow-hidden bg-white">
                                                                <button onClick={() => setVillaQuantities(prev => ({ ...prev, [v.name]: Math.max(0, (prev[v.name] || 0) - 1) }))}
                                                                    className="px-2.5 py-1.5 text-slate-400 hover:text-slate-600 font-bold text-sm">−</button>
                                                                <span className="px-3 py-1.5 text-sm font-bold text-slate-700 min-w-[32px] text-center">{villaQuantities[v.name] || 0}</span>
                                                                <button onClick={() => setVillaQuantities(prev => ({ ...prev, [v.name]: Math.min(v.unitCount, (prev[v.name] || 0) + 1) }))}
                                                                    className="px-2.5 py-1.5 text-slate-400 hover:text-slate-600 font-bold text-sm">+</button>
                                                            </div>
                                                        ) : (
                                                            <button onClick={() => setVillaQuantities(prev => ({ ...prev, [v.name]: prev[v.name] ? 0 : 1 }))}
                                                                className={`px-4 py-1.5 rounded-lg text-xs font-bold border-2 transition-all ${villaQuantities[v.name] ? "bg-purple-50 border-purple-300 text-purple-700" : "bg-white border-slate-200 text-slate-400 hover:border-slate-300"}`}>
                                                                {villaQuantities[v.name] ? "Selected ✓" : "Select"}
                                                            </button>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </>
                            ) : (
                                /* ── Multiple Properties Mode ── */
                                <div className="sm:col-span-2 space-y-3">
                                    <label className="block text-xs font-bold text-slate-500 mb-1.5 flex items-center gap-1.5">
                                        <Building2 size={13} /> Select Properties & Villas *
                                    </label>
                                    {PROPERTIES.map(prop => (
                                        <div key={prop.slug} className="bg-slate-50 rounded-xl border border-slate-200 p-4">
                                            <p className="text-sm font-black text-slate-700 mb-2">{prop.name}</p>
                                            {prop.type === "multi" && prop.villas ? (
                                                <div className="space-y-2 pl-2">
                                                    {prop.villas.map(v => {
                                                        const key = `${prop.name}/${v.name}`;
                                                        return (
                                                            <div key={key} className="flex items-center justify-between">
                                                                <span className="text-xs font-medium text-slate-600">{v.name}{v.unitCount > 1 ? ` (${v.unitCount} units)` : ""}</span>
                                                                {v.unitCount > 1 ? (
                                                                    <div className="flex items-center border-2 border-slate-200 rounded-lg overflow-hidden bg-white">
                                                                        <button onClick={() => setMultiSelections(prev => ({ ...prev, [key]: Math.max(0, (prev[key] || 0) - 1) }))}
                                                                            className="px-2 py-1 text-slate-400 hover:text-slate-600 font-bold text-xs">−</button>
                                                                        <span className="px-2 py-1 text-xs font-bold text-slate-700 min-w-[24px] text-center">{multiSelections[key] || 0}</span>
                                                                        <button onClick={() => setMultiSelections(prev => ({ ...prev, [key]: Math.min(v.unitCount, (prev[key] || 0) + 1) }))}
                                                                            className="px-2 py-1 text-slate-400 hover:text-slate-600 font-bold text-xs">+</button>
                                                                    </div>
                                                                ) : (
                                                                    <button onClick={() => setMultiSelections(prev => ({ ...prev, [key]: prev[key] ? 0 : 1 }))}
                                                                        className={`px-3 py-1 rounded-lg text-xs font-bold border-2 transition-all ${multiSelections[key] ? "bg-purple-50 border-purple-300 text-purple-700" : "bg-white border-slate-200 text-slate-400 hover:border-slate-300"}`}>
                                                                        {multiSelections[key] ? "✓" : "Select"}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <button onClick={() => setMultiSelections(prev => ({ ...prev, [prop.name]: prev[prop.name] ? 0 : 1 }))}
                                                    className={`px-4 py-1.5 rounded-lg text-xs font-bold border-2 transition-all ${multiSelections[prop.name] ? "bg-purple-50 border-purple-300 text-purple-700" : "bg-white border-slate-200 text-slate-400 hover:border-slate-300"}`}>
                                                    {multiSelections[prop.name] ? "Selected ✓" : "Select"}
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            {stayType === "one_day" ? (
                                <>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-1.5">Stay Date * (Mon–Fri &amp; Sun)</label>
                                        <CustomDatePicker
                                            date={checkIn ? new Date(checkIn + "T12:00:00") : new Date()}
                                            disableSaturdays={true}
                                            unavailableDates={oneDayUnavailableDates}
                                            onDateChange={(d) => {
                                                const ymd = formatYmdLocal(d);
                                                if (ymd < todayStr) {
                                                    alert("Please choose today or a future date.");
                                                    return;
                                                }
                                                setCheckIn(ymd);
                                                setCheckOut(addDaysToYmd(ymd, 1));
                                            }}
                                            className="w-full justify-start border-2 border-slate-200 rounded-xl px-4 py-2.5"
                                        />
                                        {!checkIn && <p className="text-[11px] text-amber-700 mt-1 font-medium">Pick an eligible date (Saturdays &amp; prime dates blocked)</p>}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-1.5">Same-Day Timings</label>
                                        <div className="border-2 border-amber-200 bg-amber-50/50 rounded-xl px-4 py-2.5 text-sm font-bold text-amber-900 flex items-center gap-2 h-[42px]">
                                            <Sun size={14} className="text-amber-600" /> 11:00 AM – 8:00 PM
                                        </div>
                                    </div>
                                    {oneDayDateError && (
                                        <div className="sm:col-span-2 p-3 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2 text-xs font-bold text-red-700">
                                            <AlertTriangle size={15} className="shrink-0" />
                                            <span>{oneDayDateError}</span>
                                        </div>
                                    )}
                                </>
                            ) : (
                                <>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-1.5">Check-in *</label>
                                        <input type="date" value={checkIn} onChange={e => {
                                            const ci = e.target.value;
                                            setCheckIn(ci);
                                            if (ci && (!checkOut || checkOut <= ci)) {
                                                const d = new Date(ci + "T00:00:00");
                                                if (!isNaN(d.getTime())) {
                                                    d.setDate(d.getDate() + 1);
                                                    setCheckOut(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
                                                }
                                            }
                                        }} min={todayStr}
                                            className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:border-purple-400 focus:outline-none" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-1.5">Check-out *</label>
                                        <input type="date" value={checkOut} onChange={e => setCheckOut(e.target.value)} min={checkIn || todayStr}
                                            className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:border-purple-400 focus:outline-none" />
                                    </div>
                                </>
                            )}

                            {/* Live Availability Calendar (reuses add-to-cart AvailabilityCalendar in admin theme) */}
                            <div className="sm:col-span-2 pt-2 border-t border-slate-100 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                                        <CalendarDays size={13} className="text-purple-500" /> Live Availability Calendar
                                    </label>
                                    <span className="text-[11px] text-slate-400 font-medium">
                                        Click dates on calendar to select · Red = Booked
                                    </span>
                                </div>

                                {calendarUnits.length === 0 ? (
                                    <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-center text-xs text-slate-400 font-medium">
                                        {quotationType === "multiple"
                                            ? "Select one or more properties/villas above to view their booked dates"
                                            : "Select a property above to view already-booked dates & rates"}
                                    </div>
                                ) : (
                                    <>
                                        {/* Pill Switcher when multiple villas / properties are shown */}
                                        {calendarUnits.length > 1 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {calendarUnits.map(u => {
                                                    const isActive = activeCalUnit?.key === u.key;
                                                    const cInfo = unitConflictMap[u.key];
                                                    return (
                                                        <button
                                                            key={u.key}
                                                            type="button"
                                                            onClick={() => setFocusedCalendarKey(u.key)}
                                                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${isActive
                                                                ? "bg-purple-50 border-purple-400 text-purple-800 shadow-sm"
                                                                : cInfo?.status === "conflict" && u.isExplicitlySelected
                                                                    ? "bg-red-50/70 border-red-200 text-red-700 hover:border-red-300"
                                                                    : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"}`}
                                                        >
                                                            <span>{u.label}{u.requestedUnits > 1 ? ` × ${u.requestedUnits}` : ""}</span>
                                                            {cInfo?.status === "conflict" && (
                                                                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-red-100 text-red-700">Booked</span>
                                                            )}
                                                            {cInfo?.status === "available" && u.isExplicitlySelected && (
                                                                <span className="w-2 h-2 rounded-full bg-emerald-500" title="Available on selected dates" />
                                                            )}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {activeCalUnit && (() => {
                                            const spec = activeCalUnit.spec;
                                            let lp = livePricing[spec.liveKey];
                                            if (!lp) {
                                                const upper = spec.liveKey.toUpperCase();
                                                for (const [k, v] of Object.entries(livePricing)) {
                                                    if (k.toUpperCase() === upper) { lp = v; break; }
                                                }
                                            }
                                            if (!lp) lp = livePricing[spec.propertyName];

                                            const unitOneDayUnavailable = new Set<string>(oneDayUnavailableDates);
                                            if (lp?.dateOverrides) {
                                                for (const ds of Object.keys(lp.dateOverrides)) unitOneDayUnavailable.add(ds);
                                            }

                                            let calWdPrice = lp?.weekday !== undefined ? String(lp.weekday) : "0";
                                            let calWePrice = lp?.weekend !== undefined ? String(lp.weekend) : "0";
                                            const calSaPrice = lp?.saturday !== undefined ? String(lp.saturday) : undefined;
                                            let calOverrides: Record<string, number> | undefined;

                                            if (stayType === "one_day") {
                                                const subSlug = spec.villaName ? spec.villaName.toLowerCase().replace(/\s+/g, "-") : undefined;
                                                const lpInput = lp ? {
                                                    weekday: lp.weekday,
                                                    weekend: lp.weekend,
                                                    extraAdult: lp.extraAdult,
                                                    kidsPrice: lp.kidsCharge,
                                                } : undefined;
                                                calWdPrice = String(getOneDayRates({
                                                    propertySlug: activeCalUnit.propertySlug,
                                                    subSlug,
                                                    dayOfWeek: 1,
                                                    mealPlan,
                                                    livePricing: lpInput,
                                                }).basePrice);
                                                calWePrice = String(getOneDayRates({
                                                    propertySlug: activeCalUnit.propertySlug,
                                                    subSlug,
                                                    dayOfWeek: 0,
                                                    mealPlan,
                                                    livePricing: lpInput,
                                                }).basePrice);
                                            } else if (lp?.dateOverrides) {
                                                calOverrides = {};
                                                for (const [ds, ov] of Object.entries(lp.dateOverrides as Record<string, any>)) {
                                                    calOverrides[ds] = typeof ov === "object" && ov !== null ? Number(ov.price) : Number(ov);
                                                }
                                            }

                                            return (
                                                <AvailabilityCalendar
                                                    theme="admin"
                                                    propertyId={activeCalUnit.propertyId}
                                                    propertySlug={activeCalUnit.propertySlug}
                                                    subPropertyId={activeCalUnit.subPropertyId}
                                                    weekdayPrice={calWdPrice}
                                                    weekendPrice={calWePrice}
                                                    saturdayPrice={calSaPrice}
                                                    dateOverrides={stayType === "one_day" ? undefined : calOverrides}
                                                    initialCheckIn={checkIn ? new Date(checkIn + "T12:00:00") : null}
                                                    initialCheckOut={stayType === "night"
                                                        ? (checkOut ? new Date(checkOut + "T12:00:00") : null)
                                                        : (checkIn ? new Date(addDaysToYmd(checkIn, 1) + "T12:00:00") : null)}
                                                    totalUnits={activeCalUnit.totalUnits}
                                                    requestedUnits={activeCalUnit.requestedUnits}
                                                    oneDayMode={stayType === "one_day"}
                                                    disableSaturdays={stayType === "one_day"}
                                                    unavailableDates={stayType === "one_day" ? unitOneDayUnavailable : undefined}
                                                    onDatesChange={(ci, co) => {
                                                        if (!ci) return;
                                                        const ciYmd = formatYmdLocal(ci);
                                                        if (stayType === "one_day") {
                                                            setCheckIn(ciYmd);
                                                            setCheckOut(addDaysToYmd(ciYmd, 1));
                                                        } else {
                                                            setCheckIn(ciYmd);
                                                            if (co) setCheckOut(formatYmdLocal(co));
                                                        }
                                                    }}
                                                />
                                            );
                                        })()}

                                        {selectedConflicts.length > 0 && (
                                            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-2">
                                                <div className="flex items-center gap-2 text-xs font-extrabold text-red-700">
                                                    <AlertTriangle size={15} className="shrink-0" />
                                                    <span>Already booked / insufficient units on selected dates:</span>
                                                </div>
                                                <div className="space-y-1">
                                                    {selectedConflicts.map(({ unit, info }) => (
                                                        <div key={unit.key} className="flex items-center justify-between gap-2 text-xs text-red-700 bg-white/70 rounded-lg px-3 py-1.5 border border-red-100">
                                                            <span>
                                                                <strong>{unit.label}</strong>
                                                                {unit.totalUnits ? ` (only ${info.minAvail} of ${unit.totalUnits} free, requested ${unit.requestedUnits})` : ""}
                                                                : {info.conflictDates.join(", ")}
                                                            </span>
                                                            {activeCalUnit?.key !== unit.key && (
                                                                <button type="button" onClick={() => setFocusedCalendarKey(unit.key)}
                                                                    className="text-[11px] font-bold text-purple-700 hover:underline shrink-0">
                                                                    View Calendar
                                                                </button>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Guests & Food */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
                        <h2 className="text-sm font-black text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
                            <Users size={15} className="text-purple-500" /> Guests & Food
                        </h2>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                            <NumberInput label="Adults" value={adults} onChange={setAdults} min={1} max={20} icon={<Users size={14} />} />
                            <NumberInput label="Kids" value={kids} onChange={setKids} min={0} max={10} icon={<User size={14} />} />
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4">
                            <NumberInput label="Pets" value={pets} onChange={setPets} min={0} max={5} icon={<PawPrint size={14} />} />
                            {showMealsInputs && (
                                <>
                                    <NumberInput label="Regular Veg" value={regularCount} onChange={setRegularCount} min={0} max={30} icon={<UtensilsCrossed size={14} />} />
                                    <NumberInput label="Jain Veg" value={jainCount} onChange={setJainCount} min={0} max={30} icon={<UtensilsCrossed size={14} />} />
                                </>
                            )}
                            <div className="flex flex-col justify-end">
                                <label className="block text-xs font-bold text-slate-500 mb-1.5">Decoration</label>
                                <button onClick={() => setDecoration(!decoration)}
                                    className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border-2 transition-all h-[42px] ${decoration
                                        ? "bg-purple-50 border-purple-300 text-purple-700" : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"}`}>
                                    <PartyPopper size={14} /> {decoration ? "Decoration ✓" : "Add Decoration"}
                                </button>
                            </div>
                        </div>
                        {isMudBathEligible && (
                            <div className="mt-4 p-4 rounded-xl bg-amber-50/50 border-2 border-amber-200/70">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <p className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                                            <Droplets size={14} className="text-amber-700" /> Mud Bath Experience (Amstel Nest &amp; Ambrose)
                                        </p>
                                        <p className="text-[11px] text-amber-700 mt-0.5">1-hour therapeutic mud bath session · ₹1,500 (1p) / ₹2,000 (2p)</p>
                                    </div>
                                    <button type="button" onClick={() => setMudBath(!mudBath)}
                                        className={`px-4 py-2 rounded-xl text-xs font-bold border-2 transition-all ${mudBath
                                            ? "bg-amber-600 border-amber-600 text-white shadow-sm"
                                            : "bg-white border-amber-300 text-amber-800 hover:bg-amber-50"}`}>
                                        {mudBath ? `Added (+₹${mudBathPersons === 2 ? "2,000" : "1,500"}) ✓` : "Add Mud Bath"}
                                    </button>
                                </div>
                                {mudBath && (
                                    <div className="mt-3 pt-3 border-t border-amber-200/70 flex items-center gap-2">
                                        <span className="text-[11px] font-bold text-amber-900 mr-1">Guests:</span>
                                        <button type="button" onClick={() => setMudBathPersons(1)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${mudBathPersons === 1 ? "bg-amber-700 border-amber-700 text-white" : "bg-white border-amber-300 text-amber-800"}`}>
                                            1 Person · ₹1,500
                                        </button>
                                        <button type="button" onClick={() => setMudBathPersons(2)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${mudBathPersons === 2 ? "bg-amber-700 border-amber-700 text-white" : "bg-white border-amber-300 text-amber-800"}`}>
                                            2 People · ₹2,000
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right: Price Summary & Actions */}
                <div className="space-y-5">
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sticky top-8">
                        <h2 className="text-sm font-black text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
                            <IndianRupee size={15} className="text-emerald-500" /> Price Breakdown
                        </h2>

                        {pricing ? (
                            <div className="space-y-2.5">
                                <PriceRow
                                    label="Room Total"
                                    value={fmtCurrency(pricing.roomTotal)}
                                    sub={stayType === "one_day"
                                        ? `1 Day Stay${pricing.totalUnits > 1 ? ` × ${pricing.totalUnits} units` : ''}`
                                        : `${pricing.nights} night${pricing.nights > 1 ? 's' : ''}${pricing.totalUnits > 1 ? ` × ${pricing.totalUnits} units` : ''}`}
                                    bold
                                />
                                <PriceRow label="GST" value={fmtCurrency(pricing.gstAmount)} />
                                {pricing.extraAdultCharge > 0 && <PriceRow label="Extra Adults" value={fmtCurrency(pricing.extraAdultCharge)} />}
                                {pricing.extraKidsCharge > 0 && <PriceRow label="Extra Kids" value={fmtCurrency(pricing.extraKidsCharge)} />}
                                {pricing.specialDiscount > 0 && <PriceRow label="Special Discount" value={`-${fmtCurrency(pricing.specialDiscount)}`} green />}
                                {pricing.decorationCharge > 0 && <PriceRow label="Celebration Add-on" value={fmtCurrency(pricing.decorationCharge)} />}
                                {pricing.mudBathCharge > 0 && (
                                    <PriceRow
                                        label={`Mud Bath (${(pricing.mudBathPersons || mudBathPersons) === 2 ? '2 ppl' : '1 person'}, 1 hr)`}
                                        value={fmtCurrency(pricing.mudBathCharge)}
                                    />
                                )}
                                {pricing.petCharge > 0 && <PriceRow label="Pet Charges" value={fmtCurrency(pricing.petCharge)} />}
                                {pricing.manualDiscount > 0 && (
                                    <PriceRow label="Manual Discount" value={`-${fmtCurrency(pricing.manualDiscount)}`} green />
                                )}

                                {/* Manual Discount control right above Grand Total */}
                                <div className="pt-1">
                                    {(!showDiscountInput && manualDiscount <= 0) ? (
                                        <button type="button" onClick={() => setShowDiscountInput(true)}
                                            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border-2 border-dashed border-purple-300 text-purple-700 bg-purple-50/50 hover:bg-purple-50 transition-all">
                                            <Tag size={13} /> Manual Discount
                                        </button>
                                    ) : (
                                        <div className="p-3 rounded-xl border-2 border-dashed border-purple-300 bg-purple-50/50 space-y-2">
                                            <div className="flex items-center justify-between">
                                                <label className="text-[11px] font-bold text-purple-800 flex items-center gap-1">
                                                    <Tag size={12} /> Manual Discount (₹)
                                                </label>
                                                <button type="button" onClick={() => { setManualDiscount(0); setShowDiscountInput(false); }}
                                                    className="p-0.5 rounded text-purple-500 hover:text-red-600 transition-colors" title="Remove discount">
                                                    <X size={14} />
                                                </button>
                                            </div>
                                            <input
                                                type="number"
                                                min={0}
                                                value={manualDiscount === 0 ? "" : manualDiscount}
                                                onChange={e => setManualDiscount(Math.max(0, parseInt(e.target.value || "0", 10) || 0))}
                                                placeholder="Enter discount amount ₹"
                                                className="w-full border border-purple-200 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-800 bg-white focus:border-purple-400 focus:outline-none"
                                            />
                                        </div>
                                    )}
                                </div>

                                <div className="border-t-2 border-emerald-200 pt-3 mt-3">
                                    <div className="flex justify-between items-center">
                                        <span className="text-base font-black text-slate-800">Grand Total</span>
                                        <span className="text-xl font-black text-emerald-600">{fmtCurrency(pricing.totalAmount)}</span>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="text-center py-8 text-slate-400">
                                <CalendarDays size={32} className="mx-auto mb-2 opacity-50" />
                                <p className="text-sm font-medium">{oneDayDateError || "Select property & dates to see pricing"}</p>
                            </div>
                        )}

                        <div className="mt-6 space-y-3">
                            <button onClick={handleDownloadPDF}
                                disabled={!pricing || Boolean(oneDayDateError) || !customerName.trim() || !parsedCustomerPhone || pdfLoading || sendLoading || linkLoading}
                                className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl text-sm font-bold bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm">
                                {pdfLoading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Download PDF
                            </button>
                            <button onClick={handleSendWhatsApp}
                                disabled={!pricing || Boolean(oneDayDateError) || !customerName.trim() || !parsedCustomerPhone || sendLoading || pdfLoading || linkLoading}
                                className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm">
                                {sendLoading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Generate Quote & Send
                            </button>
                            <button onClick={handleCopyQuoteLink}
                                disabled={!pricing || Boolean(oneDayDateError) || !customerName.trim() || !parsedCustomerPhone || sendLoading || pdfLoading || linkLoading}
                                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border-2 border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                                {linkLoading ? <Loader2 size={14} className="animate-spin" /> : copiedLink ? <Check size={14} /> : <Link2 size={14} />}
                                {copiedLink ? "Payment Link Copied!" : "Generate & Copy HDFC Payment Link"}
                            </button>
                            <p className="text-[11px] text-slate-400 text-center font-medium">Sends PDF + booking link via WhatsApp</p>
                        </div>

                        {lastQuoteId && (
                            <div className="mt-4 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500 space-y-1.5">
                                <p><strong>Last Quote:</strong> {lastQuoteId}</p>
                                {lastBookingUrl && (
                                    <div className="flex items-center gap-2">
                                        <p className="truncate flex-1"><strong>Link:</strong> <a href={lastBookingUrl} target="_blank" className="text-purple-600 hover:underline">{lastBookingUrl}</a></p>
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                await navigator.clipboard.writeText(lastBookingUrl).catch(() => {});
                                                setCopiedLink(true);
                                                setTimeout(() => setCopiedLink(false), 2000);
                                            }}
                                            title="Copy link"
                                            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-purple-700 hover:border-purple-300 shrink-0"
                                        >
                                            {copiedLink ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

function NumberInput({ label, value, onChange, min, max, icon }: {
    label: string; value: number; onChange: (v: number) => void;
    min: number; max: number; icon: React.ReactNode;
}) {
    return (
        <div>
            <label className="block text-xs font-bold text-slate-500 mb-1.5">{label}</label>
            <div className="flex items-center border-2 border-slate-200 rounded-xl overflow-hidden">
                <button onClick={() => onChange(Math.max(min, value - 1))}
                    className="px-3 py-2.5 text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-colors font-bold">−</button>
                <div className="flex-1 flex items-center justify-center gap-1.5 text-sm font-bold text-slate-700">
                    <span className="text-slate-400">{icon}</span>{value}
                </div>
                <button onClick={() => onChange(Math.min(max, value + 1))}
                    className="px-3 py-2.5 text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-colors font-bold">+</button>
            </div>
        </div>
    );
}

function PriceRow({ label, value, sub, bold, green }: { label: string; value: string; sub?: string; bold?: boolean; green?: boolean }) {
    return (
        <div className="flex justify-between items-start">
            <div>
                <span className={`text-sm ${green ? "font-semibold text-emerald-700" : bold ? "font-bold text-slate-700" : "text-slate-500"}`}>{label}</span>
                {sub && <p className="text-[11px] text-slate-400 font-medium">{sub}</p>}
            </div>
            <span className={`text-sm ${green ? "font-bold text-emerald-600" : bold ? "font-bold text-slate-800" : "font-semibold text-slate-700"}`}>{value}</span>
        </div>
    );
}
