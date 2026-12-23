"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { api } from "../../lib/api";
import { initiateHdfcStayCheckout } from "../../lib/hdfcCheckout";
import PhoneAuthModal from "../components/PhoneAuthModal";
import {
    CalendarDays, Users, User, Phone, Mail, Home, UtensilsCrossed,
    PartyPopper, PawPrint, IndianRupee, Loader2, Check, AlertTriangle,
    ChevronLeft, ChevronRight, Lock, LogIn, Building2, X, Tag, Droplets, Sun
} from "lucide-react";
import DateSelectionBar from "../components/DateSelectionBar";
import AvailabilityCalendar from "../components/AvailabilityCalendar";
import { useBookedDates } from "../hooks/useBookedDates";
import {
    StayMode, DayMealPlan,
    ONE_DAY_BANNER_TITLE, ONE_DAY_WRITEUP,
    addDaysToYmd, isSaturdayYmd, getOneDayRates, buildStayTypeAddon, isBamboosaIdentifier,
} from "../../lib/stayPricing";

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

function makePricingKey(
    propertyName: string,
    villaQuantities: Record<string, number>,
    checkInStr: string,
    checkOutStr: string,
    adults: number,
    kids: number,
    pets: number,
    decoration: boolean,
    couponCode?: string,
    stayType: StayMode = "night",
    mealPlan: DayMealPlan = "with_lunch",
    mudBath = false,
    mudBathPersons = 1,
    manualDiscount = 0,
) {
    const activeVq = Object.entries(villaQuantities || {})
        .filter(([, q]) => (Number(q) || 0) > 0)
        .sort(([a], [b]) => a.localeCompare(b));
    return JSON.stringify([
        propertyName, activeVq, checkInStr, checkOutStr, adults, kids, pets, decoration, couponCode || "",
        stayType, mealPlan, mudBath, mudBathPersons, manualDiscount,
    ]);
}

// ── Property slug map ──
const SLUG_MAP: Record<string, string> = {
    "Hill View": "hill-view", "Mount View": "mount-view",
    "Heavenly Villa": "heavenly-villa", "La Paraiso": "la-paraiso",
    "Amstel Nest": "amstel-nest", "Ambrose": "ambrose", "Amara Farms": "amara-farms",
};

const resolvePropertySlug = (propName: string, quantities?: Record<string, number>) => {
    const activeVillas = Object.keys(quantities || {}).filter(k => (quantities || {})[k] > 0);
    const firstName = activeVillas[0] || propName || "";
    const combined = `${propName} ${firstName}`.toLowerCase();

    if (combined.includes("amara") || combined.includes("couple room") || combined.includes("family room")) {
        const isFam = combined.includes("family");
        return {
            slug: "amara-farms",
            subSlug: isFam ? "amarafamily" : "amaracouple",
            isFamily: isFam,
        };
    }
    if (combined.includes("amstel") || combined.includes("standard cottage") || combined.includes("family cottage")) {
        const isFam = combined.includes("family");
        return {
            slug: "amstel-nest",
            subSlug: isFam ? "family-cottage" : "standard-cottage",
            isFamily: isFam,
        };
    }
    if (combined.includes("ambrose") || ["take-1", "alta", "santorini", "bamboosa", "cypress"].some(v => combined.includes(v))) {
        const sub = ["take-1", "alta", "santorini", "bamboosa", "cypress"].find(v => combined.includes(v));
        return { slug: "ambrose", subSlug: sub };
    }
    if (combined.includes("hill view") || combined.includes("hill-view")) return { slug: "hill-view" };
    if (combined.includes("mount view") || combined.includes("mount-view")) return { slug: "mount-view" };
    if (combined.includes("heavenly")) return { slug: "heavenly-villa" };
    if (combined.includes("la paraiso") || combined.includes("paraiso")) return { slug: "la-paraiso" };

    return { slug: SLUG_MAP[propName] || "amstel-nest" };
};

const toLocalDateStr = (d: Date | null) => {
    if (!d) return "";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

function CustomerQuoteInner() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const quoteId = searchParams.get("quoteId") || "";

    // ── State ──
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [quoteData, setQuoteData] = useState<any>(null);
    const [quotePricing, setQuotePricing] = useState<any>(null);
    const [serverPricingState, setServerPricingState] = useState<{ key: string; pricing: any } | null>(null);
    const [livePricing, setLivePricing] = useState<Record<string, any>>({});
    const [propertyMeta, setPropertyMeta] = useState<Record<string, any>>({});
    const calcSeqRef = useRef(0);

    // Editable form state
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [checkIn, setCheckIn] = useState<Date | null>(null);
    const [checkOut, setCheckOut] = useState<Date | null>(null);
    const [adults, setAdults] = useState(2);
    const [kids, setKids] = useState(0);
    const [pets, setPets] = useState(0);
    const [decoration, setDecoration] = useState(false);
    const [regularCount, setRegularCount] = useState(0);
    const [jainCount, setJainCount] = useState(0);
    const [propertyName, setPropertyName] = useState("");
    const [villaQuantities, setVillaQuantities] = useState<Record<string, number>>({});
    const [stayType, setStayType] = useState<StayMode>("night");
    const [mealPlan, setMealPlan] = useState<DayMealPlan>("with_lunch");
    const [mudBath, setMudBath] = useState(false);
    const [mudBathPersons, setMudBathPersons] = useState<1 | 2>(1);
    const [manualDiscount, setManualDiscount] = useState(0);

    // Availability & Property ID
    const [availData, setAvailData] = useState<any>(null);
    const [dbCatalog, setDbCatalog] = useState<Record<string, {
        id: number;
        name: string;
        slug: string;
        subProperties: { id: number; name: string; slug: string; unitCount: number }[];
    }>>({});
    const [focusedCalKey, setFocusedCalKey] = useState<string>("");
    const [multiBookedDates, setMultiBookedDates] = useState<Set<string>>(new Set());
    const [dbPropertyId, setDbPropertyId] = useState<number | null>(null);
    const [dbSubPropertyMap, setDbSubPropertyMap] = useState<Record<string, number>>({});
    const [dbSubPropertyUnitsMap, setDbSubPropertyUnitsMap] = useState<Record<number, number>>({});

    const subPropertyId = (() => {
        const activeVillas = Object.entries(villaQuantities).filter(([, q]) => q > 0);
        if (activeVillas.length === 1) {
            const villaName = activeVillas[0][0];
            return dbSubPropertyMap[villaName.toUpperCase()] || null;
        }
        return null;
    })();

    const activeSubPropertyUnits = subPropertyId ? dbSubPropertyUnitsMap[subPropertyId] : undefined;

    // Auth
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [showLogin, setShowLogin] = useState(false);

    // Booking
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [bookingError, setBookingError] = useState("");
    const [dateConflict, setDateConflict] = useState(false);

    // Coupon
    const [couponCode, setCouponCode] = useState("");
    const [couponData, setCouponData] = useState<any>(null);
    const [couponError, setCouponError] = useState("");
    const [couponLoading, setCouponLoading] = useState(false);

    // ── Fetch quote data ──
    useEffect(() => {
        if (!quoteId) { setError("No quote ID provided"); setLoading(false); return; }
        (async () => {
            try {
                const res = await api.get(`/quotations/${quoteId}/data`);
                const d = res.data;
                setQuoteData(d);
                setQuotePricing(res.pricing);
                setPropertyName(d.propertyName);
                const nameParts = (d.customerName || "").split(" ");
                setFirstName(nameParts[0] || "");
                setLastName(nameParts.slice(1).join(" ") || "");
                setPhone(d.customerPhone || "");
                setEmail(d.customerEmail || "");
                const loadedStayType: StayMode = d.stayType === "one_day" ? "one_day" : "night";
                const loadedMealPlan: DayMealPlan = d.mealPlan === "without_food" ? "without_food" : "with_lunch";
                const loadedMudBath = Boolean(d.mudBath);
                const loadedMudBathPersons: 1 | 2 = Number(d.mudBathPersons) === 2 ? 2 : 1;
                const loadedManualDiscount = Number(d.manualDiscount) || 0;
                const effectiveCoStr = loadedStayType === "one_day" && d.checkIn
                    ? (d.checkOut && d.checkOut > d.checkIn ? d.checkOut : addDaysToYmd(d.checkIn, 1))
                    : (d.checkOut || "");

                setStayType(loadedStayType);
                setMealPlan(loadedMealPlan);
                setMudBath(loadedMudBath);
                setMudBathPersons(loadedMudBathPersons);
                setManualDiscount(loadedManualDiscount);
                setCheckIn(d.checkIn ? new Date(d.checkIn + "T00:00:00") : null);
                setCheckOut(effectiveCoStr ? new Date(effectiveCoStr + "T00:00:00") : null);
                setAdults(d.adults || 2);
                setKids(d.kids || 0);
                setPets(d.pets || 0);
                setDecoration(d.decoration || false);
                setRegularCount(d.regularCount !== undefined ? d.regularCount : (d.foodType === "Jain" ? 0 : ((d.adults || 2) + (d.kids || 0))));
                setJainCount(d.jainCount !== undefined ? d.jainCount : (d.foodType === "Jain" ? ((d.adults || 2) + (d.kids || 0)) : 0));
                const initialVq: Record<string, number> = (d.villaQuantities && Object.keys(d.villaQuantities).length > 0)
                    ? d.villaQuantities
                    : (d.villaName ? { [d.villaName]: 1 } : {});
                if (Object.keys(initialVq).length > 0) setVillaQuantities(initialVq);
                if (res?.pricing) {
                    const initKey = makePricingKey(
                        d.propertyName || "",
                        initialVq,
                        d.checkIn || "",
                        effectiveCoStr,
                        d.adults || 2,
                        d.kids || 0,
                        d.pets || 0,
                        d.decoration || false,
                        "",
                        loadedStayType,
                        loadedMealPlan,
                        loadedMudBath,
                        loadedMudBathPersons,
                        loadedManualDiscount,
                    );
                    setServerPricingState({ key: initKey, pricing: res.pricing });
                }
            } catch (err: any) {
                setError(err?.message || "Failed to load quotation. It may have expired.");
            } finally { setLoading(false); }
        })();
    }, [quoteId]);

    // ── Check auth (customer profile endpoint, never admin /auth/me) ──
    useEffect(() => {
        const token = localStorage.getItem("galaxia_token");
        if (!token) return;
        (async () => {
            try {
                const user = await api.get("/users/me");
                if (user?.id) {
                    setIsLoggedIn(true);
                    if (user?.phone) setPhone(prev => prev || String(user.phone).replace(/^\+91/, ""));
                    if (user?.fullName && user.fullName !== "Phone User" && user.fullName !== "Guest") {
                        const parts = user.fullName.split(" ");
                        setFirstName(prev => prev || parts[0] || "");
                        setLastName(prev => prev || parts.slice(1).join(" ") || "");
                    }
                }
            } catch {
                setIsLoggedIn(false);
            }
        })();
    }, []);

    // ── Fetch availability (used for metadata/pricing) ──
    useEffect(() => {
        if (!propertyName) return;
        const { slug } = resolvePropertySlug(propertyName, villaQuantities);
        if (slug) {
            (async () => {
                try {
                    const data = await api.get(`/properties/${slug}/availability`);
                    setAvailData(data);
                } catch { }
            })();
        }
    }, [propertyName, villaQuantities]);

    // ── Fetch live pricing (authoritative endpoint linked to DB + overrides, with focus refresh) ──
    const loadLivePricing = useCallback(async () => {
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
                        entry.dateOverrides = {};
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

    // Fetch DB property ID & full property catalog on propertyName load
    useEffect(() => {
        if (!propertyName) return;
        (async () => {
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
                const { slug } = resolvePropertySlug(propertyName, villaQuantities);
                const dbProp = props.find((p: any) => p.slug === slug);
                if (dbProp) {
                    setDbPropertyId(dbProp.id);
                    if (dbProp.subProperties) {
                        const map: Record<string, number> = {};
                        const unitsMap: Record<number, number> = {};
                        for (const sp of dbProp.subProperties) {
                            map[sp.name.toUpperCase()] = sp.id;
                            map[sp.slug || sp.name.toLowerCase().replace(/\s+/g, "-")] = sp.id;
                            unitsMap[sp.id] = sp.unitCount || 1;
                        }
                        setDbSubPropertyMap(map);
                        setDbSubPropertyUnitsMap(unitsMap);
                    }
                }
            } catch (err) {
                console.error("Failed to fetch property data:", err);
            }
        })();
    }, [propertyName, villaQuantities]);

    const activeUnitSpecs = (() => {
        const list: { spec: ResolvedUnitSpec; qty: number }[] = [];
        for (const [vName, rawQty] of Object.entries(villaQuantities)) {
            const qty = Number(rawQty) || 0;
            if (qty <= 0) continue;
            list.push({ spec: resolveUnitSpec(vName, propertyName), qty });
        }
        if (list.length === 0 && propertyName) {
            if (propertyName.includes(" + ")) {
                for (const part of propertyName.split(" + ")) {
                    const m = part.match(/^(.+?)\s*\((.+?)\)$/);
                    list.push({ spec: m ? resolveUnitSpec(m[2], m[1]) : resolveUnitSpec(part, part), qty: 1 });
                }
            } else {
                list.push({ spec: resolveUnitSpec(propertyName, propertyName), qty: 1 });
            }
        }
        return list;
    })();

    const customerCalUnits = activeUnitSpecs.map(({ spec, qty }) => {
        const propSlug = SLUG_MAP[spec.propertyName] || resolvePropertySlug(spec.propertyName).slug;
        const dbProp = dbCatalog[propSlug];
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
        return {
            key: spec.villaName ? `${spec.propertyName}/${spec.villaName}` : spec.propertyName,
            spec,
            label: spec.villaName ? `${spec.propertyName} · ${spec.villaName}` : spec.propertyName,
            propertyId: dbProp?.id ?? null,
            propertySlug: propSlug,
            subPropertyId: matchedSp?.id ?? null,
            totalUnits: matchedSp && matchedSp.unitCount > 1 ? matchedSp.unitCount : undefined,
            requestedUnits: qty,
        };
    });

    const focusedCustomerCalUnit = customerCalUnits.find(u => u.key === focusedCalKey) || customerCalUnits[0] || null;
    const customerCalUnitsSig = customerCalUnits.map(u => `${u.key}:${u.propertyId ?? ""}:${u.subPropertyId ?? ""}:${u.requestedUnits}`).join("|");

    useEffect(() => {
        if (customerCalUnits.length === 0) {
            setMultiBookedDates(new Set());
            return;
        }
        let cancelled = false;
        const now = new Date();
        const startDate = toLocalDateStr(new Date(now.getFullYear(), now.getMonth(), 1));
        const endDate = toLocalDateStr(new Date(now.getFullYear(), now.getMonth() + 18, 0));

        Promise.all(customerCalUnits.map(async (u) => {
            if (!u.propertyId || u.propertyId <= 0) return new Set<string>();
            try {
                let url = `/bookings/staycation/booked-dates?propertyId=${u.propertyId}&startDate=${startDate}&endDate=${endDate}`;
                if (u.subPropertyId) url += `&subPropertyId=${u.subPropertyId}`;
                const data = await api.get(url);
                const s = new Set<string>(data?.dates || []);
                if (u.requestedUnits > 1 && data?.dateCounts && data?.capacity) {
                    const cap = Number(data.capacity);
                    for (const [ds, cnt] of Object.entries(data.dateCounts as Record<string, number>)) {
                        if (cap - Number(cnt || 0) < u.requestedUnits) s.add(ds);
                    }
                }
                return s;
            } catch {
                return new Set<string>();
            }
        })).then((sets) => {
            if (cancelled) return;
            const merged = new Set<string>();
            for (const s of sets) s.forEach(d => merged.add(d));
            setMultiBookedDates(merged);
        });
        return () => { cancelled = true; };
    }, [customerCalUnitsSig]);

    // Fetch booked dates for the current property/sub-property (shared with DateSelectionBar)
    const singleBookedDatesForPicker = useBookedDates(dbPropertyId, subPropertyId);
    const bookedDatesForPicker = Object.keys(dbCatalog).length > 0 ? multiBookedDates : singleBookedDatesForPicker;

    // ── Check date conflict when dates change ──
    useEffect(() => {
        if (!checkIn || !checkOut) { setDateConflict(false); return; }
        let conflict = false;
        const start = new Date(checkIn);
        const end = new Date(checkOut);
        for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            if (bookedDatesForPicker.has(key)) { conflict = true; break; }
        }
        setDateConflict(conflict);
    }, [checkIn, checkOut, bookedDatesForPicker]);

    const hasAmstelOrAmbroseUnit = activeUnitSpecs.some(u => u.spec.propertyName === "Amstel Nest" || u.spec.propertyName === "Ambrose");
    const isMudBathEligible = hasAmstelOrAmbroseUnit && (
        Boolean(quoteData?.mudBath) ||
        activeUnitSpecs.some(u =>
            (u.spec.propertyName === "Amstel Nest" || u.spec.propertyName === "Ambrose") &&
            propertyMeta[u.spec.propertyName]?.mudBathEnabled !== false
        )
    );
    const supportsOneDayFoodChoice = stayType === "one_day" && activeUnitSpecs.some(u =>
        u.spec.propertyName === "Amstel Nest" ||
        (u.spec.propertyName === "Ambrose" && !isBamboosaIdentifier(u.spec.villaName))
    );
    const hasBamboosaUnit = activeUnitSpecs.some(u => isBamboosaIdentifier(u.spec.villaName));
    const isAmstelOrAmbrose = stayType === "night"
        ? hasAmstelOrAmbroseUnit
        : (hasBamboosaUnit || (supportsOneDayFoodChoice && mealPlan === "with_lunch"));

    const oneDayUnavailableDates = (() => {
        const set = new Set<string>();
        if (stayType !== "one_day") return set;
        for (const { spec } of activeUnitSpecs) {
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
        const spP = (subPropertyId && availData?.subPropertyPricing) ? availData.subPropertyPricing[subPropertyId] : null;
        if (spP?.dateOverrides) {
            for (const ds of Object.keys(spP.dateOverrides)) set.add(ds);
        }
        if (availData?.pricing?.dateOverrides) {
            for (const ds of Object.keys(availData.pricing.dateOverrides)) set.add(ds);
        }
        return set;
    })();

    const oneDayDateError = (() => {
        if (stayType !== "one_day" || !checkIn) return null;
        const ciYmd = toLocalDateStr(checkIn);
        if (isSaturdayYmd(ciYmd)) return "1-Day Stay is not available on Saturdays. Please choose another date.";
        if (oneDayUnavailableDates.has(ciYmd)) return "1-Day Stay is not available on prime / price-overridden dates. Please choose another date.";
        return null;
    })();

    // ── Price calculation (synced 1:1 with backend quotations.ts + live DB pricing & overrides) ──
    const currentInputKey = (propertyName && checkIn && (stayType === "one_day" || checkOut))
        ? makePricingKey(
            propertyName,
            villaQuantities,
            toLocalDateStr(checkIn),
            stayType === "one_day" ? addDaysToYmd(toLocalDateStr(checkIn), 1) : toLocalDateStr(checkOut),
            adults,
            kids,
            pets,
            decoration,
            couponData?.code || "",
            stayType,
            mealPlan,
            isMudBathEligible ? mudBath : false,
            (isMudBathEligible && mudBath) ? mudBathPersons : 1,
            manualDiscount,
        )
        : "";

    const livePrice = useCallback(() => {
        if (!checkIn || !propertyName) return null;
        const isOneDay = stayType === "one_day";
        const effectiveCo = isOneDay ? new Date(addDaysToYmd(toLocalDateStr(checkIn), 1) + "T00:00:00") : checkOut;
        if (!effectiveCo || effectiveCo <= checkIn) return null;
        if (isOneDay && oneDayDateError) return null;
        const nights = isOneDay ? 1 : Math.max(1, Math.ceil((effectiveCo.getTime() - checkIn.getTime()) / (1000 * 3600 * 24)));

        const unitSelections = activeUnitSpecs;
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
            if (spec.propertyName === "Hill View") {
                const ov: Record<string, number> = { "2026-08-14": 4950, "2026-08-15": 4950, "2026-10-02": 4000, "2026-10-03": 4000 };
                basePrice = ov[dateStr] ?? (isWe ? 3000 : 2000);
                extraAdultPrice = 600; kidsPrice = 400; baseGuests = 2;
            } else if (spec.propertyName === "Mount View") {
                const ov: Record<string, number> = { "2026-08-14": 5950, "2026-08-15": 5950, "2026-10-02": 5000, "2026-10-03": 5000, "2026-12-31": 8000 };
                basePrice = ov[dateStr] ?? (isWe ? 4000 : 3000);
                extraAdultPrice = dateStr === "2026-12-31" ? 3000 : 800;
                kidsPrice = dateStr === "2026-12-31" ? 1500 : 500;
                baseGuests = 2;
            } else if (spec.propertyName === "Heavenly Villa") {
                const ov: Record<string, number> = { "2026-08-14": 5950, "2026-08-15": 5950, "2026-10-02": 5950, "2026-10-03": 5950, "2026-12-31": 9000 };
                basePrice = ov[dateStr] ?? (isWe ? 4950 : 3950);
                extraAdultPrice = dateStr === "2026-12-31" ? 3000 : 800;
                kidsPrice = dateStr === "2026-12-31" ? 1500 : 500;
                baseGuests = 2;
            } else if (spec.propertyName === "La Paraiso") {
                const ov: Record<string, number> = { "2026-08-14": 8500, "2026-08-15": 9500, "2026-10-02": 8500, "2026-10-03": 9500, "2026-12-31": 17000 };
                basePrice = ov[dateStr] ?? (isWe ? 7500 : 4950);
                extraAdultPrice = dateStr === "2026-12-31" ? 4000 : 1200;
                kidsPrice = dateStr === "2026-12-31" ? 2000 : 800;
                baseGuests = (ov[dateStr] || isWe) ? 4 : 2;
            } else if (spec.propertyName === "Amstel Nest") {
                const isFamily = (spec.villaName || "").toLowerCase().includes("family");
                if (isFamily) {
                    const ov: Record<string, number> = { "2026-08-14": 11000, "2026-08-15": 13500, "2026-10-02": 11000, "2026-10-03": 13000, "2026-12-31": 20000 };
                    basePrice = ov[dateStr] ?? (isSat ? 12000 : isFriSun ? 10000 : 9000);
                    baseGuests = 4;
                } else {
                    const ov: Record<string, number> = { "2026-08-14": 7950, "2026-08-15": 8500, "2026-10-02": 6950, "2026-10-03": 7950, "2026-12-31": 10000 };
                    basePrice = ov[dateStr] ?? (isSat ? 6950 : isFriSun ? 5950 : 4950);
                    baseGuests = 2;
                }
                extraAdultPrice = dateStr === "2026-12-31" ? 5000 : 2000;
                kidsPrice = dateStr === "2026-12-31" ? 3000 : 1000;
            } else if (spec.propertyName === "Ambrose") {
                const vn = (spec.villaName || "").toUpperCase();
                const isNov = dateStr >= "2026-11-08" && dateStr <= "2026-11-13";
                if (vn.includes("BAMBOOSA")) {
                    basePrice = dateStr === "2026-12-31" ? 26000 : isNov ? 13000 : (isSat ? 13000 : isFriSun ? 11500 : 10500);
                    baseGuests = 4;
                } else if (vn.includes("CYPRESS")) {
                    basePrice = dateStr === "2026-12-31" ? 13000 : isNov ? 6500 : (isWe ? 6500 : 5500);
                    baseGuests = 2;
                } else {
                    basePrice = dateStr === "2026-12-31" ? 20000 : isNov ? 12500 : (isSat ? 12500 : isFriSun ? 10500 : 5500);
                    baseGuests = (dateStr === "2026-12-31" || isNov || isWe) ? 4 : 2;
                }
                extraAdultPrice = dateStr === "2026-12-31" ? 5000 : 2000;
                kidsPrice = dateStr === "2026-12-31" ? 3000 : 1000;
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
                const day = checkIn.getDay();
                const expanded: { basePrice: number; baseGuests: number; extraAdultPrice: number; kidsPrice: number; idx: number; adultsAssigned: number; extraAdults: number; extraKids: number }[] = [];
                let unitCounter = 0;
                for (const { spec, qty } of nonAmaraSelections) {
                    const propSlug = SLUG_MAP[spec.propertyName] || "";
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
                    const d = new Date(checkIn);
                    d.setDate(checkIn.getDate() + i);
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
                const d = new Date(checkIn);
                d.setDate(checkIn.getDate() + i);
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
                    adultRate = isWe
                        ? (lp.weekendExtraAdult > 0 ? lp.weekendExtraAdult : (lp.weekend > 0 ? Math.round(lp.weekend / minMult) : 1800))
                        : (lp.extraAdult > 0 ? lp.extraAdult : 1200);
                    if (lp.kidsCharge >= 0) kidRate = lp.kidsCharge;
                }
                roomTotal += billableAdults * adultRate;
                extraKidsTotal += billableKids * kidRate;
            }
        }

        const isPureAmara = amaraUnits > 0 && nonAmaraUnits === 0;
        const hasMudBathUnit = unitSelections.some(u => u.spec.propertyName === "Amstel Nest" || u.spec.propertyName === "Ambrose");
        const mudBathCharge = (mudBath && hasMudBathUnit) ? (mudBathPersons === 2 ? 2000 : 1500) : 0;

        const primaryProp = unitSelections[0]?.spec.propertyName || propertyName;
        const meta = propertyMeta[primaryProp];
        const celebrationPrice = meta?.celebrationPrice ?? 2000;
        const gstPercent = meta?.gstPercent ?? 5;

        const petCharges = pets * (isPureAmara ? 500 : 600);
        const subtotal = roomTotal + extraAdultTotal + extraKidsTotal + petCharges;
        const gstBase = Math.max(0, subtotal - specialDiscount);
        const gst = Math.round(gstBase * (gstPercent / 100));
        const preDiscountTotal = gstBase + gst;
        const decorationCharge = decoration ? celebrationPrice : 0;
        const totalBeforeManual = preDiscountTotal + decorationCharge + mudBathCharge;
        const effectiveManualDiscount = Math.min(Math.max(0, Math.round(manualDiscount || 0)), totalBeforeManual);
        let total = Math.round(Math.max(0, totalBeforeManual - effectiveManualDiscount) / 10) * 10;
        const advance = Math.round(Math.round(total * 0.8) / 10) * 10;

        return {
            nights, totalUnits, stayType, mealPlan, roomTotal: Math.round(roomTotal), gst, gstAmount: gst,
            extraAdultCharge: Math.round(extraAdultTotal), extraKidsCharge: Math.round(extraKidsTotal),
            decorationCharge, mudBathCharge, mudBathPersons: mudBathCharge > 0 ? mudBathPersons : 0,
            manualDiscount: effectiveManualDiscount,
            petCharge: petCharges, petCharges,
            subtotal: gstBase, preDiscountTotal,
            specialDiscount,
            couponDiscount: 0,
            totalAmount: total, advanceAmount: advance, balanceAmount: total - advance,
        };
    }, [checkIn, checkOut, propertyName, adults, kids, pets, decoration, villaQuantities, stayType, mealPlan, mudBath, mudBathPersons, manualDiscount, oneDayDateError, livePricing, propertyMeta]);

    useEffect(() => {
        if (!propertyName || !checkIn || (stayType === "night" && (!checkOut || checkOut <= checkIn))) return;
        if (stayType === "one_day" && oneDayDateError) return;
        const ciStr = toLocalDateStr(checkIn);
        const coStr = stayType === "one_day" ? addDaysToYmd(ciStr, 1) : toLocalDateStr(checkOut);
        const reqKey = makePricingKey(
            propertyName,
            villaQuantities,
            ciStr,
            coStr,
            adults,
            kids,
            pets,
            decoration,
            couponData?.code || "",
            stayType,
            mealPlan,
            isMudBathEligible ? mudBath : false,
            (isMudBathEligible && mudBath) ? mudBathPersons : 1,
            manualDiscount,
        );
        const seq = ++calcSeqRef.current;
        const timer = setTimeout(async () => {
            try {
                const activeVillas: Record<string, number> = {};
                for (const [k, q] of Object.entries(villaQuantities)) {
                    if ((Number(q) || 0) > 0) activeVillas[k] = Number(q);
                }
                const res = await api.post("/quotations/calculate", {
                    propertyName,
                    villaName: quoteData?.villaName,
                    villaQuantities: Object.keys(activeVillas).length > 0 ? activeVillas : undefined,
                    checkIn: ciStr,
                    checkOut: coStr,
                    adults,
                    kids,
                    pets,
                    decoration,
                    stayType,
                    mealPlan,
                    mudBath: isMudBathEligible ? mudBath : false,
                    mudBathPersons: (isMudBathEligible && mudBath) ? mudBathPersons : 1,
                    manualDiscount: Math.max(0, Math.round(manualDiscount || 0)),
                    couponCode: couponData?.code || undefined,
                });
                if (seq === calcSeqRef.current && res?.pricing) {
                    setServerPricingState({ key: reqKey, pricing: res.pricing });
                }
            } catch { }
        }, 120);
        return () => clearTimeout(timer);
    }, [propertyName, quoteData?.villaName, villaQuantities, checkIn, checkOut, adults, kids, pets, decoration, couponData, livePricing, stayType, mealPlan, isMudBathEligible, mudBath, mudBathPersons, manualDiscount, oneDayDateError]);

    const localPricing = (() => {
        const base = livePrice();
        if (!base) return null;
        if (couponData && couponData.discountValue > 0) {
            const preDiscountTotal = base.preDiscountTotal ?? (base.roomTotal + base.extraAdultCharge + base.extraKidsCharge + base.petCharge - (base.specialDiscount || 0) + base.gst);
            let discount = 0;
            if (couponData.discountType === 'percentage') discount = Math.round(preDiscountTotal * couponData.discountValue / 100);
            else discount = Math.round(couponData.discountValue);
            const addonsTotal = (base.decorationCharge || 0) + (base.mudBathCharge || 0);
            discount = Math.min(discount, preDiscountTotal + addonsTotal);
            const afterCoupon = Math.max(0, preDiscountTotal - discount + addonsTotal);
            const effManual = Math.min(base.manualDiscount || 0, afterCoupon);
            const newTotal = Math.round(Math.max(0, afterCoupon - effManual) / 10) * 10;
            const advance = Math.round(Math.round(newTotal * 0.8) / 10) * 10;
            return { ...base, couponDiscount: discount, manualDiscount: effManual, totalAmount: newTotal, advanceAmount: advance, balanceAmount: newTotal - advance };
        }
        return { ...base, couponDiscount: 0 };
    })();

    const pricing = (serverPricingState && currentInputKey && serverPricingState.key === currentInputKey)
        ? serverPricingState.pricing
        : (localPricing || quotePricing);

    // ── Coupon handler ──
    const handleApplyCoupon = async () => {
        if (!couponCode.trim()) return;
        setCouponLoading(true); setCouponError("");
        try {
            const res = await api.post("/coupons/validate", { code: couponCode.trim(), type: "staycation" });
            setCouponData(res);
        } catch (err: any) {
            setCouponError(err?.message || "Invalid coupon");
            setCouponData(null);
        } finally { setCouponLoading(false); }
    };

    // ── Payment handler ──
    const handleBookNow = async () => {
        if (!isLoggedIn) { setShowLogin(true); return; }
        let normalizedPhoneDigits = phone.replace(/\D/g, '');
        if (normalizedPhoneDigits.length === 12 && normalizedPhoneDigits.startsWith('91')) {
            normalizedPhoneDigits = normalizedPhoneDigits.slice(2);
        } else if (normalizedPhoneDigits.length === 11 && normalizedPhoneDigits.startsWith('0')) {
            normalizedPhoneDigits = normalizedPhoneDigits.slice(1);
        }
        if (!phone.trim() || normalizedPhoneDigits.length !== 10 || /^0+$/.test(normalizedPhoneDigits)) {
            setBookingError("Please enter a valid 10-digit phone number."); return;
        }
        if (!firstName.trim()) { setBookingError("Please enter your first name."); return; }
        if (!checkIn || (stayType === "night" && !checkOut) || !pricing) { setBookingError("Please select valid dates."); return; }
        if (oneDayDateError) { setBookingError(oneDayDateError); return; }
        if (dateConflict) { setBookingError("Selected dates are unavailable. Please choose different dates."); return; }

        setIsSubmitting(true); setBookingError("");

        try {
            const customerName = `${firstName} ${lastName}`.trim();
            const cleanPhone = normalizedPhoneDigits;
            const ciStr = `${checkIn.getFullYear()}-${String(checkIn.getMonth() + 1).padStart(2, '0')}-${String(checkIn.getDate()).padStart(2, '0')}`;
            const coStr = stayType === "one_day"
                ? addDaysToYmd(ciStr, 1)
                : `${checkOut!.getFullYear()}-${String(checkOut!.getMonth() + 1).padStart(2, '0')}-${String(checkOut!.getDate()).padStart(2, '0')}`;

            // Resolve ALL active quoted units against live DB catalog
            let liveProps: any[] = [];
            try {
                liveProps = await api.get("/properties");
            } catch { }

            const resolvedUnits = customerCalUnits.map((u) => {
                const slug = u.propertySlug;
                const propRow = liveProps.find((p: any) => p.slug === slug) || dbCatalog[slug];
                const propId = propRow?.id || u.propertyId || dbPropertyId;
                let subId = u.subPropertyId;
                if (!subId && u.spec.villaName && propRow?.subProperties?.length) {
                    const targetSlug = u.spec.villaName.toLowerCase().replace(/\s+/g, "-");
                    const targetUpper = u.spec.villaName.toUpperCase();
                    const sp = propRow.subProperties.find((s: any) =>
                        s.slug === targetSlug ||
                        s.name.toUpperCase() === targetUpper ||
                        (u.spec.amaraRoomType === "couple" && s.slug === "amaracouple") ||
                        (u.spec.amaraRoomType === "family" && s.slug === "amarafamily")
                    );
                    if (sp) subId = sp.id;
                }
                return { ...u, resolvedPropertyId: propId, resolvedSubPropertyId: subId };
            });

            if (resolvedUnits.length === 0 || resolvedUnits.some((u) => !u.resolvedPropertyId)) {
                throw new Error("Could not resolve property configuration. Please contact support.");
            }

            // Build addons (preserve exact decoration price from live pricing)
            const addons: any[] = [];
            if (decoration) {
                addons.push({
                    name: 'Celebration Add-on',
                    price: pricing.decorationCharge || 2000,
                    description: 'Cake, balloons, and a banner',
                });
            }
            if (mudBath && isMudBathEligible) {
                const mbPrice = pricing.mudBathCharge || (mudBathPersons === 2 ? 2000 : 1500);
                addons.push({
                    name: 'Mud Bath',
                    price: mbPrice,
                    persons: mudBathPersons,
                    duration: '1 hour',
                    description: `Therapeutic mud bath for ${mudBathPersons} ${mudBathPersons === 1 ? 'person' : 'people'} (1 hour)`
                });
            }
            if (stayType === "one_day") {
                const isBamboosaOnlyQuote = hasBamboosaUnit && !supportsOneDayFoodChoice;
                addons.push(buildStayTypeAddon(mealPlan, isBamboosaOnlyQuote));
            }
            if (isAmstelOrAmbrose) {
                if (regularCount > 0) {
                    addons.push({ name: 'Food Preference', foodType: 'Regular', count: regularCount });
                }
                if (jainCount > 0) {
                    addons.push({ name: 'Food Preference', foodType: 'Jain', count: jainCount });
                }
            }

            const totalCottages = Object.values(villaQuantities).reduce((s, q) => s + q, 0) || resolvedUnits.reduce((s, u) => s + u.requestedUnits, 0) || 1;
            const { slug: primarySlug } = resolvePropertySlug(propertyName, villaQuantities);
            if (resolvedUnits.every((u) => u.propertySlug === "amara-farms")) {
                let coupleCnt = 0;
                let familyCnt = 0;
                for (const [k, q] of Object.entries(villaQuantities)) {
                    if (q <= 0) continue;
                    if (k.toLowerCase().includes("family")) familyCnt += q;
                    else coupleCnt += q;
                }
                if (coupleCnt === 0 && familyCnt === 0) {
                    if ((propertyName || "").toLowerCase().includes("family")) familyCnt = 1;
                    else coupleCnt = 1;
                }
                const minBase = coupleCnt * 2 + familyCnt * 4;
                const maxA = coupleCnt * 3 + familyCnt * 6;
                const maxK = coupleCnt * 3 + familyCnt * 4;
                const maxT = coupleCnt * 4 + familyCnt * 7;
                if (adults < 1 || adults > maxA) {
                    throw new Error(`Amara Farms selected room(s) allow 1 to ${maxA} adults (min billing for ${minBase} applies).`);
                }
                if (kids > maxK || adults + kids > maxT) {
                    throw new Error(`Selected Amara Farms room(s) allow up to ${maxK} kids and ${maxT} total guests.`);
                }
            }

            const getUnitDeposit = (propSlug: string, qty: number) =>
                propSlug === "amara-farms" ? 2000 * qty : (propSlug === "amstel-nest" || propSlug === "hill-view") ? 2000 : 3000;

            const depositForBooking = resolvedUnits.length === 1
                ? getUnitDeposit(primarySlug || resolvedUnits[0].propertySlug, totalCottages)
                : resolvedUnits.reduce((s, u) => s + getUnitDeposit(u.propertySlug, u.requestedUnits), 0);

            const hasCouponApplied = Boolean(couponData?.code);
            const manualDiscVal = pricing.manualDiscount || 0;
            const totalDiscountVal =
                (hasCouponApplied ? (pricing.couponDiscount || 0) : manualDiscVal) +
                (pricing.specialDiscount || 0);
            const quoteAddonLabels = addons.map((a: any) =>
                a.foodType
                    ? `Food Preference: ${a.foodType}${a.count ? ` (${a.count})` : ""}`
                    : (a.label || a.name)
            );
            const extraTotal = (pricing.extraAdultCharge || 0) + (pricing.extraKidsCharge || 0);

            const splitEvenly = (total: number, weights: number[]): number[] => {
                const wSum = weights.reduce((a, b) => a + b, 0) || 1;
                const parts = weights.map((w) => Math.floor((total * w) / wSum));
                let rem = total - parts.reduce((a, b) => a + b, 0);
                for (let i = 0; i < parts.length && rem > 0; i++, rem--) parts[i] += 1;
                return parts;
            };

            const weights = resolvedUnits.map((u) => u.requestedUnits || 1);
            const splitTotals = splitEvenly(pricing.totalAmount, weights);
            const splitAdvances = splitEvenly(pricing.advanceAmount, weights);
            const splitBases = splitEvenly(pricing.roomTotal, weights);
            const splitExtras = splitEvenly(extraTotal, weights);
            const splitGsts = splitEvenly(pricing.gst, weights);

            const successSummary = {
                propertyName,
                subPropertyName: resolvedUnits.length === 1 ? resolvedUnits[0].spec.villaName : undefined,
                checkInDate: ciStr,
                checkOutDate: coStr,
                nights: pricing.nights,
                stayType,
                mealPlanLabel: stayType === "one_day"
                    ? (mealPlan === "without_food" ? "Stay Only (No Meal)" : "With Veg Lunch")
                    : undefined,
                guestsSummary: `${adults} Adult${adults === 1 ? "" : "s"}${kids > 0 ? `, ${kids} Kid${kids === 1 ? "" : "s"}` : ""}${pets > 0 ? `, ${pets} Pet${pets === 1 ? "" : "s"}` : ""}`,
                customerName,
                customerPhone: cleanPhone,
                customerEmail: email || undefined,
                items: resolvedUnits.map((u, idx) => ({
                    propertyName: u.spec.propertyName,
                    subPropertyName: u.spec.villaName,
                    unitCount: u.requestedUnits,
                    numAdults: idx === 0 ? adults : 0,
                    numKids: idx === 0 ? kids : 0,
                    numPets: idx === 0 ? pets : 0,
                    stayType,
                    totalAmount: splitTotals[idx],
                })),
                baseAmount: pricing.roomTotal,
                extraCharges: extraTotal,
                petCharges: pricing.petCharge || 0,
                addonsTotal: (pricing.decorationCharge || 0) + (pricing.mudBathCharge || 0),
                gstAmount: pricing.gst,
                discountAmount: totalDiscountVal,
                couponCode: couponData?.code || undefined,
                totalAmount: pricing.totalAmount,
                paidNow: pricing.advanceAmount,
                payAtVenue: pricing.balanceAmount,
                securityDeposit: depositForBooking,
                addons: quoteAddonLabels,
                quoteId,
            };

            const singleUnit = resolvedUnits[0];
            const bookingPayload: Record<string, any> = resolvedUnits.length === 1
                ? {
                    customerName, customerPhone: cleanPhone, customerEmail: email || null,
                    propertyId: singleUnit.resolvedPropertyId,
                    subPropertyId: singleUnit.resolvedSubPropertyId || subPropertyId || null,
                    propertySlug: singleUnit.propertySlug,
                    propertyName: singleUnit.spec.propertyName,
                    subPropertyName: singleUnit.spec.villaName,
                    numGuests: adults, numKids: kids, numPets: pets,
                    numCottages: totalCottages,
                    checkInDate: ciStr, checkOutDate: coStr,
                    ...(stayType === "one_day" ? { stayType: "one_day" as const, mealPlan } : {}),
                    nightlyRate: pricing.nights > 0 ? Math.round(pricing.roomTotal / pricing.nights) : 0,
                    basePrice: pricing.roomTotal,
                    extraPersonCharge: stayType === "one_day" ? 0 : extraTotal,
                    extraAdultCharge: pricing.extraAdultCharge,
                    extraKidsCharge: pricing.extraKidsCharge,
                    gstAmount: pricing.gst,
                    totalAmount: pricing.totalAmount,
                    advanceAmount: pricing.advanceAmount,
                    balanceAmount: pricing.balanceAmount,
                    securityDeposit: depositForBooking,
                    advancePaid: true,
                    source: "quotation",
                    quoteId,
                    couponCode: couponData?.code || null,
                    discountAmount: hasCouponApplied ? (pricing.couponDiscount || 0) : manualDiscVal,
                    specialDiscount: hasCouponApplied
                        ? ((pricing.specialDiscount || 0) + manualDiscVal)
                        : (pricing.specialDiscount || 0),
                    addons: addons.length > 0 ? addons : null,
                    successSummary,
                }
                : {
                    isMulti: true,
                    customerName, customerPhone: cleanPhone, customerEmail: email || null,
                    checkInDate: ciStr, checkOutDate: coStr,
                    propertyName,
                    source: "quotation",
                    quoteId,
                    ...(stayType === "one_day" ? { stayType: "one_day" as const, mealPlan } : {}),
                    couponCode: couponData?.code || null,
                    discountAmount: hasCouponApplied ? (pricing.couponDiscount || 0) : manualDiscVal,
                    specialDiscount: hasCouponApplied
                        ? ((pricing.specialDiscount || 0) + manualDiscVal)
                        : (pricing.specialDiscount || 0),
                    addons: addons.length > 0 ? addons : null,
                    successSummary,
                    items: resolvedUnits.map((u, idx) => {
                        const unitAddons = idx === 0
                            ? addons
                            : (stayType === "one_day"
                                ? [buildStayTypeAddon(mealPlan, isBamboosaIdentifier(u.spec.villaName))]
                                : []);
                        return {
                            propertyId: u.resolvedPropertyId,
                            subPropertyId: u.resolvedSubPropertyId,
                            propertySlug: u.propertySlug,
                            propertyName: u.spec.propertyName,
                            subPropertyName: u.spec.villaName,
                            villaId: u.spec.villaName?.toLowerCase().replace(/\s+/g, "-"),
                            unitCount: u.requestedUnits,
                            numGuests: idx === 0 ? adults : 1,
                            numKids: idx === 0 ? kids : 0,
                            numPets: idx === 0 ? pets : 0,
                            nightlyRate: pricing.nights > 0 ? Math.round(splitBases[idx] / pricing.nights) : 0,
                            basePrice: splitBases[idx],
                            extraPersonCharge: stayType === "one_day" ? 0 : splitExtras[idx],
                            extraAdultCharge: idx === 0 ? pricing.extraAdultCharge : 0,
                            extraKidsCharge: idx === 0 ? pricing.extraKidsCharge : 0,
                            gstAmount: splitGsts[idx],
                            totalAmount: splitTotals[idx],
                            advanceAmount: splitAdvances[idx],
                            balanceAmount: Math.max(0, splitTotals[idx] - splitAdvances[idx]),
                            securityDeposit: getUnitDeposit(u.propertySlug, u.requestedUnits),
                            couponCode: idx === 0 ? (couponData?.code || undefined) : undefined,
                            discountAmount: idx === 0 ? (hasCouponApplied ? (pricing.couponDiscount || 0) : manualDiscVal) : 0,
                            specialDiscount: idx === 0 ? (hasCouponApplied ? ((pricing.specialDiscount || 0) + manualDiscVal) : (pricing.specialDiscount || 0)) : 0,
                            source: "quotation",
                            ...(stayType === "one_day" ? { stayType: "one_day" as const, mealPlan } : {}),
                            addons: unitAddons.length > 0 ? unitAddons : null,
                        };
                    }),
                };

            await initiateHdfcStayCheckout({
                amount: pricing.advanceAmount,
                bookingPayload,
                returnPath: `/customerquote?quoteId=${encodeURIComponent(quoteId || "")}`,
            });
        } catch (err: any) {
            if (err?.message?.includes("409") || err?.message?.toLowerCase().includes("no longer available")) {
                setDateConflict(true);
                setBookingError("These dates are no longer available. Please select new dates or request a new quote.");
            } else {
                setBookingError(err?.message || "Payment initiation failed. Please try again.");
            }
            setIsSubmitting(false);
        }
    };

    // ── Helpers ──
    const fmtCurrency = (n: number) => `₹${n.toLocaleString("en-IN")}`;
    const fmtDateStr = (d: Date | null) => d ? d.toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }) : "—";

    // ── Loading / Error ──
    if (loading) return (
        <div className="min-h-screen flex items-center justify-center bg-[#faf9f6]">
            <div className="text-center"><Loader2 size={32} className="animate-spin text-[#C4A265] mx-auto mb-3" /><p className="text-sm text-[#555]">Loading your quotation...</p></div>
        </div>
    );
    if (error) return (
        <div className="min-h-screen flex items-center justify-center bg-[#faf9f6]">
            <div className="max-w-md mx-auto text-center p-8 bg-white rounded-2xl border border-[#e8e5dd] shadow-sm">
                <AlertTriangle size={40} className="text-red-400 mx-auto mb-4" />
                <h2 className="text-lg font-bold text-[#1a1a2e] mb-2">Quotation Not Found</h2>
                <p className="text-sm text-[#555]">{error}</p>
            </div>
        </div>
    );

    const nights = pricing?.nights || 0;

    return (
        <div className="min-h-screen bg-[#faf9f6]">
            {/* Header */}
            <div className="bg-[#1a1a2e] py-6">
                <div className="max-w-5xl mx-auto px-4 text-center">
                    <h1 className="text-2xl text-[#C4A265] tracking-[0.15em] font-bold" style={{ fontFamily: "'Playfair Display', serif" }}>GALAXIA</h1>
                    <div className="w-12 h-[1px] bg-[#C4A265] mx-auto my-2" />
                    <p className="text-xs text-[#C4A265]/70 tracking-[0.3em] uppercase">Staycation Quotation</p>
                </div>
            </div>

            {/* Quote badge */}
            <div className="max-w-5xl mx-auto px-4 -mt-4">
                <div className="inline-flex items-center gap-2 bg-white border border-[#C4A265]/30 rounded-full px-4 py-1.5 shadow-sm">
                    <span className="text-xs font-bold text-[#C4A265]">Quote</span>
                    <span className="text-xs font-mono font-bold text-[#1a1a2e]">{quoteId}</span>
                </div>
            </div>

            <div className="max-w-5xl mx-auto px-4 py-8">
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                    {/* Left: Form (3 cols) */}
                    <div className="lg:col-span-3 space-y-6">
                        {/* Property info */}
                        <div className="bg-white rounded-2xl border border-[#e8e5dd] p-6 shadow-sm">
                            <h2 className="text-xs font-bold text-[#C4A265] uppercase tracking-[0.2em] mb-3 flex items-center gap-2">
                                <Home size={14} /> Property
                            </h2>
                            <p className="text-xl font-bold text-[#1a1a2e]" style={{ fontFamily: "'Playfair Display', serif" }}>{propertyName}</p>
                            {stayType === "one_day" && (
                                <div className="mt-3 p-3.5 rounded-xl bg-amber-50/70 border border-[#C4A265]/40 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1a1a2e]">
                                            <Sun size={14} className="text-[#C4A265]" /> {ONE_DAY_BANNER_TITLE}
                                        </span>
                                        {supportsOneDayFoodChoice ? (
                                            <div className="inline-flex rounded-lg border border-[#C4A265]/40 bg-white p-0.5">
                                                <button type="button" onClick={() => setMealPlan("with_lunch")}
                                                    className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${mealPlan === "with_lunch" ? "bg-[#1a1a2e] text-[#C4A265]" : "text-[#555] hover:text-[#1a1a2e]"}`}>
                                                    With Food
                                                </button>
                                                <button type="button" onClick={() => setMealPlan("without_food")}
                                                    className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${mealPlan === "without_food" ? "bg-[#1a1a2e] text-[#C4A265]" : "text-[#555] hover:text-[#1a1a2e]"}`}>
                                                    Without Food
                                                </button>
                                            </div>
                                        ) : hasBamboosaUnit ? (
                                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-[#C4A265]/30 text-[#1a1a2e]">Lunch Included (Veg)</span>
                                        ) : (
                                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-[#e8e5dd] text-[#555]">Without Food</span>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-[#555]">{ONE_DAY_WRITEUP}</p>
                                </div>
                            )}
                            {Object.entries(villaQuantities).filter(([, q]) => q > 0).length > 0 && (
                                <div className="mt-3 space-y-2">
                                    {Object.entries(villaQuantities).filter(([, q]) => q > 0).map(([name, qty]) => (
                                        <div key={name} className="flex items-center justify-between bg-[#C4A265]/10 rounded-xl px-4 py-3 border border-[#C4A265]/20">
                                            <div>
                                                <p className="text-sm font-bold text-[#1a1a2e]">{name}</p>
                                                <p className="text-xs text-[#555]">{qty} unit{qty > 1 ? 's' : ''}</p>
                                            </div>
                                            <button onClick={() => setVillaQuantities(prev => {
                                                const next = { ...prev };
                                                delete next[name];
                                                return next;
                                            })}
                                                className="p-1.5 rounded-lg hover:bg-red-100 text-[#555] hover:text-red-500 transition-colors">
                                                <X size={14} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <p className="mt-1 text-xs text-[#555]">Karjat, Maharashtra, India</p>
                        </div>

                        {/* Date Picker Bar & Calendar */}
                        <div className="space-y-4">
                            <h2 className="text-xs font-bold text-[#C4A265] uppercase tracking-[0.2em] mb-1 flex items-center gap-2">
                                <CalendarDays size={14} /> Select Dates
                            </h2>
                            <DateSelectionBar
                                checkIn={checkIn ? toLocalDateStr(checkIn) : undefined}
                                checkOut={checkOut ? toLocalDateStr(checkOut) : undefined}
                                disabledDates={bookedDatesForPicker.size > 0 ? bookedDatesForPicker : undefined}
                                oneDayMode={stayType === "one_day"}
                                disableSaturdays={stayType === "one_day"}
                                unavailableDates={stayType === "one_day" ? oneDayUnavailableDates : undefined}
                                onDatesChange={(ci, co) => {
                                    setCheckIn(new Date(ci + "T00:00:00"));
                                    setCheckOut(new Date(co + "T00:00:00"));
                                }}
                                onCheckoutCleared={() => {
                                    setCheckOut(null);
                                }}
                            />
                            {(() => {
                                const calSpec = focusedCustomerCalUnit?.spec || null;
                                const fallbackResolved = resolvePropertySlug(propertyName, villaQuantities);
                                const slug = focusedCustomerCalUnit?.propertySlug || fallbackResolved.slug;
                                const isFamily = calSpec
                                    ? (calSpec.amaraRoomType === "family" || (calSpec.villaName || "").toLowerCase().includes("family"))
                                    : Boolean(fallbackResolved.isFamily);
                                const isAmstel = slug === "amstel-nest";
                                const activeVUpper = (calSpec?.villaName || Object.keys(villaQuantities).find(k => villaQuantities[k] > 0) || "").toUpperCase();

                                const liveKeyForCalendar = calSpec?.liveKey || (() => {
                                    if (slug === "amstel-nest") return isFamily ? "Amstel Nest/FAMILY COTTAGE" : "Amstel Nest/STANDARD COTTAGE";
                                    if (slug === "amara-farms") return isFamily ? "Amara Farms/FAMILY ROOM" : "Amara Farms/COUPLE ROOM";
                                    if (slug === "ambrose") {
                                        const amb = ["TAKE-1", "ALTA", "SANTORINI", "BAMBOOSA", "CYPRESS"].find(v => activeVUpper.includes(v)) || "TAKE-1";
                                        return `Ambrose/${amb}`;
                                    }
                                    const mapSlug: Record<string, string> = {
                                        "hill-view": "Hill View", "mount-view": "Mount View",
                                        "heavenly-villa": "Heavenly Villa", "la-paraiso": "La Paraiso",
                                    };
                                    return mapSlug[slug] || propertyName;
                                })();
                                const lp = livePricing[liveKeyForCalendar] || livePricing[calSpec?.propertyName || (SLUG_MAP[propertyName] ? propertyName : liveKeyForCalendar.split("/")[0])];

                                const calPropId = focusedCustomerCalUnit?.propertyId ?? dbPropertyId;
                                const calSubPropId = focusedCustomerCalUnit ? focusedCustomerCalUnit.subPropertyId : subPropertyId;
                                const calTotalUnits = focusedCustomerCalUnit ? focusedCustomerCalUnit.totalUnits : activeSubPropertyUnits;
                                const calReqUnits = focusedCustomerCalUnit?.requestedUnits || 1;
                                const spPricing = (calSubPropId && availData?.subPropertyPricing) ? availData.subPropertyPricing[calSubPropId] : null;

                                let wdPrice: string | undefined = lp?.weekday !== undefined ? String(lp.weekday) : (spPricing?.weekday?.price || availData?.pricing?.weekday?.price);
                                let wePrice: string | undefined = lp?.weekend !== undefined ? String(lp.weekend) : (spPricing?.weekend?.price || availData?.pricing?.weekend?.price);
                                let saPrice: string | undefined = lp?.saturday !== undefined ? String(lp.saturday) : (spPricing?.saturday?.price || availData?.pricing?.saturday?.price);

                                let dateOverrides: Record<string, number> | undefined;
                                if (lp) {
                                    dateOverrides = {};
                                    if (lp.dateOverrides) {
                                        for (const [ds, ov] of Object.entries(lp.dateOverrides as Record<string, any>)) {
                                            dateOverrides[ds] = typeof ov === "object" && ov !== null ? Number(ov.price) : Number(ov);
                                        }
                                    }
                                } else if (spPricing?.dateOverrides && Object.keys(spPricing.dateOverrides).length > 0) {
                                    dateOverrides = spPricing.dateOverrides;
                                } else if (availData?.pricing) {
                                    dateOverrides = availData.pricing.dateOverrides || {};
                                }

                                if (isAmstel) {
                                    if (!wdPrice) wdPrice = isFamily ? "9,000" : "4,950";
                                    if (!wePrice) wePrice = isFamily ? "10,000" : "5,950";
                                    if (!saPrice) saPrice = isFamily ? "12,000" : "6,950";
                                    if (dateOverrides === undefined) {
                                        dateOverrides = isFamily
                                            ? { "2026-08-14": 11000, "2026-08-15": 13500, "2026-10-02": 11000, "2026-10-03": 13000, "2026-12-31": 20000 }
                                            : { "2026-08-14": 7950, "2026-08-15": 8500, "2026-10-02": 6950, "2026-10-03": 7950, "2026-12-31": 10000 };
                                    }
                                } else if (slug === "hill-view") {
                                    if (!wdPrice) wdPrice = "2,000"; if (!wePrice) wePrice = "3,000"; if (!saPrice) saPrice = "3,000";
                                    if (dateOverrides === undefined) dateOverrides = { "2026-08-14": 4950, "2026-08-15": 4950, "2026-10-02": 4000, "2026-10-03": 4000 };
                                } else if (slug === "mount-view") {
                                    if (!wdPrice) wdPrice = "3,000"; if (!wePrice) wePrice = "4,000"; if (!saPrice) saPrice = "4,000";
                                    if (dateOverrides === undefined) dateOverrides = { "2026-08-14": 5950, "2026-08-15": 5950, "2026-10-02": 5000, "2026-10-03": 5000, "2026-12-31": 8000 };
                                } else if (slug === "heavenly-villa") {
                                    if (!wdPrice) wdPrice = "3,950"; if (!wePrice) wePrice = "4,950"; if (!saPrice) saPrice = "4,950";
                                    if (dateOverrides === undefined) dateOverrides = { "2026-08-14": 5950, "2026-08-15": 5950, "2026-10-02": 5950, "2026-10-03": 5950, "2026-12-31": 9000 };
                                } else if (slug === "la-paraiso") {
                                    if (!wdPrice) wdPrice = "4,950"; if (!wePrice) wePrice = "7,500"; if (!saPrice) saPrice = "7,500";
                                    if (dateOverrides === undefined) dateOverrides = { "2026-08-14": 8500, "2026-08-15": 9500, "2026-10-02": 8500, "2026-10-03": 9500, "2026-12-31": 17000 };
                                } else if (slug === "amara-farms") {
                                    if (!wdPrice) wdPrice = isFamily ? "4,800" : "2,400";
                                    if (!wePrice) wePrice = isFamily ? "7,200" : "3,600";
                                    if (!saPrice) saPrice = wePrice;
                                    if (dateOverrides === undefined) dateOverrides = { "2026-12-31": isFamily ? 10000 : 5000 };
                                } else if (slug === "ambrose") {
                                    if (activeVUpper.includes("BAMBOOSA")) {
                                        if (!wdPrice) wdPrice = "10,500"; if (!wePrice) wePrice = "11,500"; if (!saPrice) saPrice = "13,000";
                                        if (dateOverrides === undefined) dateOverrides = { "2026-11-08": 13000, "2026-11-09": 13000, "2026-11-10": 13000, "2026-11-11": 13000, "2026-11-12": 13000, "2026-11-13": 13000, "2026-12-31": 26000 };
                                    } else if (activeVUpper.includes("CYPRESS")) {
                                        if (!wdPrice) wdPrice = "5,500"; if (!wePrice) wePrice = "6,500"; if (!saPrice) saPrice = "6,500";
                                        if (dateOverrides === undefined) dateOverrides = { "2026-11-08": 6500, "2026-11-09": 6500, "2026-11-10": 6500, "2026-11-11": 6500, "2026-11-12": 6500, "2026-11-13": 6500, "2026-12-31": 13000 };
                                    } else {
                                        if (!wdPrice) wdPrice = "5,500"; if (!wePrice) wePrice = "10,500"; if (!saPrice) saPrice = "12,500";
                                        if (dateOverrides === undefined) dateOverrides = { "2026-11-08": 12500, "2026-11-09": 12500, "2026-11-10": 12500, "2026-11-11": 12500, "2026-11-12": 12500, "2026-11-13": 12500, "2026-12-31": 20000 };
                                    }
                                }

                                let calWdPrice = wdPrice;
                                let calWePrice = wePrice;
                                if (stayType === "one_day") {
                                    const subSlugForOneDay = (() => {
                                        if (slug === "amstel-nest") return isFamily ? "family-cottage" : "standard-cottage";
                                        if (slug === "ambrose") {
                                            return ["take-1", "alta", "santorini", "bamboosa", "cypress"].find(v => activeVUpper.toLowerCase().includes(v)) || "take-1";
                                        }
                                        return undefined;
                                    })();
                                    const wd1 = getOneDayRates({
                                        propertySlug: slug,
                                        subSlug: subSlugForOneDay,
                                        dayOfWeek: 1,
                                        mealPlan,
                                        livePricing: lp ? { weekday: lp.weekday, weekend: lp.weekend, extraAdult: lp.extraAdult, kidsPrice: lp.kidsCharge } : undefined,
                                    });
                                    const we1 = getOneDayRates({
                                        propertySlug: slug,
                                        subSlug: subSlugForOneDay,
                                        dayOfWeek: 0,
                                        mealPlan,
                                        livePricing: lp ? { weekday: lp.weekday, weekend: lp.weekend, extraAdult: lp.extraAdult, kidsPrice: lp.kidsCharge } : undefined,
                                    });
                                    calWdPrice = String(wd1.basePrice);
                                    calWePrice = String(we1.basePrice);
                                }

                                return (
                                    <div className="space-y-3">
                                        {customerCalUnits.length > 1 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {customerCalUnits.map(u => {
                                                    const active = focusedCustomerCalUnit?.key === u.key;
                                                    return (
                                                        <button
                                                            key={u.key}
                                                            type="button"
                                                            onClick={() => setFocusedCalKey(u.key)}
                                                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${active
                                                                ? "bg-[#1a1a2e] border-[#1a1a2e] text-[#C4A265]"
                                                                : "bg-white border-[#e8e5dd] text-[#555] hover:border-[#C4A265]"}`}
                                                        >
                                                            {u.label}{u.requestedUnits > 1 ? ` × ${u.requestedUnits}` : ""}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                        <AvailabilityCalendar
                                            propertyId={calPropId}
                                            propertySlug={slug}
                                            subPropertyId={calSubPropId}
                                            weekdayPrice={calWdPrice}
                                            weekendPrice={calWePrice}
                                            saturdayPrice={saPrice}
                                            dateOverrides={dateOverrides}
                                            primeDatePrice={availData?.pricing?.primeDates || ""}
                                            initialCheckIn={checkIn}
                                            initialCheckOut={checkOut}
                                            compact
                                            totalUnits={calTotalUnits}
                                            requestedUnits={calReqUnits}
                                            oneDayMode={stayType === "one_day"}
                                            disableSaturdays={stayType === "one_day"}
                                            unavailableDates={stayType === "one_day" ? oneDayUnavailableDates : undefined}
                                        />
                                    </div>
                                );
                            })()}
                            {checkIn && (stayType === "one_day" || checkOut) && (
                                stayType === "one_day" ? (
                                    <div className="flex items-center justify-between bg-white border border-[#e8e5dd] rounded-xl px-4 py-3 shadow-sm">
                                        <div className="text-xs"><span className="text-[#555]">Check-in:</span> <strong className="text-[#1a1a2e]">{fmtDateStr(checkIn)} · 11:00 AM</strong></div>
                                        <div className="text-xs text-[#C4A265] font-bold">1 Day Stay</div>
                                        <div className="text-xs"><span className="text-[#555]">Check-out:</span> <strong className="text-[#1a1a2e]">{fmtDateStr(checkIn)} · 8:00 PM</strong></div>
                                    </div>
                                ) : checkOut && (
                                    <div className="flex items-center justify-between bg-white border border-[#e8e5dd] rounded-xl px-4 py-3 shadow-sm">
                                        <div className="text-xs"><span className="text-[#555]">Check-in:</span> <strong className="text-[#1a1a2e]">{fmtDateStr(checkIn)}</strong></div>
                                        <div className="text-xs text-[#C4A265] font-bold">{nights} night{nights > 1 ? 's' : ''}</div>
                                        <div className="text-xs"><span className="text-[#555]">Check-out:</span> <strong className="text-[#1a1a2e]">{fmtDateStr(checkOut)}</strong></div>
                                    </div>
                                )
                            )}
                            {oneDayDateError && (
                                <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 shadow-sm">
                                    <AlertTriangle size={18} className="text-red-500 mt-0.5 shrink-0" />
                                    <div>
                                        <p className="text-sm font-bold text-red-700">1-Day Stay unavailable on this date</p>
                                        <p className="text-xs text-red-600 mt-1">{oneDayDateError}</p>
                                    </div>
                                </div>
                            )}
                            {dateConflict && (
                                <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 shadow-sm">
                                    <AlertTriangle size={18} className="text-red-500 mt-0.5 shrink-0" />
                                    <div>
                                        <p className="text-sm font-bold text-red-700">Dates no longer available</p>
                                        <p className="text-xs text-red-600 mt-1">Some of the selected dates are already booked or blocked. Please select new dates or request a new quote.</p>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Guest Details */}
                        <div className="bg-white rounded-2xl border border-[#e8e5dd] p-6 shadow-sm">
                            <h2 className="text-xs font-bold text-[#C4A265] uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
                                <User size={14} /> Guest Details
                            </h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-[#555] mb-1.5">First Name *</label>
                                    <input value={firstName} onChange={e => setFirstName(e.target.value)}
                                        className="w-full border border-[#e8e5dd] rounded-xl px-4 py-2.5 text-sm text-[#1a1a2e] focus:border-[#C4A265] focus:outline-none bg-[#faf9f6]" />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-[#555] mb-1.5">Last Name</label>
                                    <input value={lastName} onChange={e => setLastName(e.target.value)}
                                        className="w-full border border-[#e8e5dd] rounded-xl px-4 py-2.5 text-sm text-[#1a1a2e] focus:border-[#C4A265] focus:outline-none bg-[#faf9f6]" />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-[#555] mb-1.5 flex items-center gap-1"><Phone size={12} /> Phone *</label>
                                    <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="10-digit number"
                                        className="w-full border border-[#e8e5dd] rounded-xl px-4 py-2.5 text-sm text-[#1a1a2e] focus:border-[#C4A265] focus:outline-none bg-[#faf9f6]" />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-[#555] mb-1.5 flex items-center gap-1"><Mail size={12} /> Email</label>
                                    <input value={email} onChange={e => setEmail(e.target.value)} placeholder="Optional"
                                        className="w-full border border-[#e8e5dd] rounded-xl px-4 py-2.5 text-sm text-[#1a1a2e] focus:border-[#C4A265] focus:outline-none bg-[#faf9f6]" />
                                </div>
                            </div>
                        </div>

                        {/* Guests & Add-ons */}
                        <div className="bg-white rounded-2xl border border-[#e8e5dd] p-6 shadow-sm">
                            <h2 className="text-xs font-bold text-[#C4A265] uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
                                <Users size={14} /> Guests & Preferences
                            </h2>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                <GuestCounter label="Adults" value={adults} onChange={setAdults} min={1} max={20} />
                                <GuestCounter label="Kids (5-12)" value={kids} onChange={setKids} min={0} max={10} />
                                <GuestCounter label="Pets" value={pets} onChange={setPets} min={0} max={3} />
                                <div>
                                    <label className="block text-xs font-semibold text-[#555] mb-1.5">Celebration</label>
                                    <button onClick={() => setDecoration(!decoration)}
                                        className={`w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold border transition-all
                                            ${decoration ? "bg-[#C4A265]/10 border-[#C4A265] text-[#1a1a2e]" : "bg-[#faf9f6] border-[#e8e5dd] text-[#555] hover:border-[#C4A265]/50"}`}>
                                        <PartyPopper size={13} /> {decoration ? "Added ✓" : "+₹2,000"}
                                    </button>
                                </div>
                            </div>
                            {isMudBathEligible && (
                                <div className="mt-4 p-4 rounded-xl bg-amber-50/50 border border-[#C4A265]/40">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <p className="text-xs font-bold text-[#1a1a2e] flex items-center gap-1.5">
                                                <Droplets size={14} className="text-[#C4A265]" /> Mud Bath Experience
                                            </p>
                                            <p className="text-[11px] text-[#555] mt-0.5">1-hour therapeutic mud bath session · ₹1,500 (1 person) / ₹2,000 (2 people)</p>
                                        </div>
                                        <button type="button" onClick={() => setMudBath(!mudBath)}
                                            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${mudBath
                                                ? "bg-[#C4A265]/15 border-[#C4A265] text-[#1a1a2e]"
                                                : "bg-[#faf9f6] border-[#e8e5dd] text-[#555] hover:border-[#C4A265]/50"}`}>
                                            {mudBath ? `Added (+₹${mudBathPersons === 2 ? "2,000" : "1,500"}) ✓` : "+₹1,500 / ₹2,000"}
                                        </button>
                                    </div>
                                    {mudBath && (
                                        <div className="mt-3 pt-3 border-t border-[#C4A265]/20 flex items-center gap-2">
                                            <span className="text-[11px] font-semibold text-[#555] mr-1">Guests:</span>
                                            <button type="button" onClick={() => setMudBathPersons(1)}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${mudBathPersons === 1 ? "bg-[#1a1a2e] border-[#1a1a2e] text-[#C4A265]" : "bg-white border-[#e8e5dd] text-[#555]"}`}>
                                                1 Person · ₹1,500
                                            </button>
                                            <button type="button" onClick={() => setMudBathPersons(2)}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${mudBathPersons === 2 ? "bg-[#1a1a2e] border-[#1a1a2e] text-[#C4A265]" : "bg-white border-[#e8e5dd] text-[#555]"}`}>
                                                2 People · ₹2,000
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                            {isAmstelOrAmbrose && (
                                <div className="mt-4 grid grid-cols-2 gap-4">
                                    <GuestCounter label="Regular Veg Meals" value={regularCount} onChange={setRegularCount} min={0} max={30} />
                                    <GuestCounter label="Jain Veg Meals" value={jainCount} onChange={setJainCount} min={0} max={30} />
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right: Price Summary (2 cols) */}
                    <div className="lg:col-span-2">
                        <div className="bg-white rounded-2xl border border-[#e8e5dd] shadow-sm p-6 sticky top-8">
                            <h2 className="text-xs font-bold text-[#C4A265] uppercase tracking-[0.2em] mb-4">Your Stay</h2>

                            {pricing ? (
                                <>
                                    <div className="space-y-2.5 text-sm">
                                        <div className="flex justify-between"><span className="text-[#555]">Base Price</span><span className="font-bold text-[#1a1a2e]">{fmtCurrency(pricing.roomTotal + pricing.gst)}</span></div>
                                        {pricing.extraAdultCharge > 0 && <div className="flex justify-between"><span className="text-[#555]">Extra Adults</span><span className="font-semibold text-[#1a1a2e]">{fmtCurrency(pricing.extraAdultCharge)}</span></div>}
                                        {pricing.extraKidsCharge > 0 && <div className="flex justify-between"><span className="text-[#555]">Extra Kids</span><span className="font-semibold text-[#1a1a2e]">{fmtCurrency(pricing.extraKidsCharge)}</span></div>}
                                        {pricing.specialDiscount > 0 && <div className="flex justify-between text-[#16a34a] font-semibold"><span className="text-[#16a34a]">Special Discount</span><span>-{fmtCurrency(pricing.specialDiscount)}</span></div>}
                                        {pricing.decorationCharge > 0 && <div className="flex justify-between"><span className="text-[#555]">Celebration</span><span className="font-semibold text-[#1a1a2e]">{fmtCurrency(pricing.decorationCharge)}</span></div>}
                                        {pricing.mudBathCharge > 0 && <div className="flex justify-between"><span className="text-[#555]">Mud Bath ({(pricing.mudBathPersons || mudBathPersons) === 2 ? '2 ppl' : '1 person'}, 1 hr)</span><span className="font-semibold text-[#1a1a2e]">{fmtCurrency(pricing.mudBathCharge)}</span></div>}
                                        {pricing.petCharge > 0 && <div className="flex justify-between"><span className="text-[#555]">Pets</span><span className="font-semibold text-[#1a1a2e]">{fmtCurrency(pricing.petCharge)}</span></div>}
                                        {(pricing.manualDiscount > 0) && <div className="flex justify-between text-[#16a34a] font-semibold"><span className="text-[#16a34a]">Discount</span><span>-{fmtCurrency(pricing.manualDiscount)}</span></div>}
                                    </div>

                                    <div className="border-t border-[#C4A265]/30 mt-4 pt-4">
                                        {pricing.couponDiscount > 0 && (
                                            <div className="flex justify-between mb-2">
                                                <span className="text-[#16a34a] text-sm font-bold">Coupon Discount</span>
                                                <span className="font-bold text-[#16a34a]">-{fmtCurrency(pricing.couponDiscount)}</span>
                                            </div>
                                        )}
                                        <div className="flex justify-between items-center">
                                            <span className="text-base font-bold text-[#1a1a2e]" style={{ fontFamily: "'Playfair Display', serif" }}>Total Amount</span>
                                            <span className="text-xl font-bold text-[#C4A265]">{fmtCurrency(pricing.totalAmount)}</span>
                                        </div>
                                    </div>

                                    <div className="mt-4 p-3 bg-[#faf9f6] rounded-xl space-y-1.5 text-xs">
                                        <div className="flex justify-between"><span className="text-[#555]">Pay Now (80%)</span><span className="font-bold text-[#16a34a]">{fmtCurrency(pricing.advanceAmount)}</span></div>
                                        <div className="flex justify-between"><span className="text-[#555]">Pay at Venue (20%)</span><span className="font-semibold text-[#1a1a2e]">{fmtCurrency(pricing.balanceAmount)}</span></div>
                                    </div>
                                </>
                            ) : (
                                <div className="text-center py-6 text-[#555]"><CalendarDays size={28} className="mx-auto mb-2 opacity-40" /><p className="text-xs">Select dates to see pricing</p></div>
                            )}

                            {/* Coupon Code */}
                            <div className="mt-4">
                                <label className="block text-xs font-semibold text-[#555] mb-1.5 flex items-center gap-1"><Tag size={12} /> Coupon Code</label>
                                {couponData ? (
                                    <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-xl px-4 py-2.5">
                                        <div>
                                            <p className="text-xs font-bold text-green-700">{couponData.code} applied</p>
                                            <p className="text-[10px] text-green-600">
                                                {couponData.discountType === 'percentage' ? `${couponData.discountValue}% off` : `₹${couponData.discountValue} off`}
                                            </p>
                                        </div>
                                        <button onClick={() => { setCouponData(null); setCouponCode(""); setCouponError(""); }}
                                            className="text-red-400 hover:text-red-600 transition-colors"><X size={14} /></button>
                                    </div>
                                ) : (
                                    <div className="flex gap-2">
                                        <input value={couponCode} onChange={e => setCouponCode(e.target.value.toUpperCase())}
                                            placeholder="Enter code"
                                            className="flex-1 border border-[#e8e5dd] rounded-xl px-3 py-2 text-xs text-[#1a1a2e] focus:border-[#C4A265] focus:outline-none bg-[#faf9f6] uppercase tracking-wider" />
                                        <button onClick={handleApplyCoupon} disabled={couponLoading || !couponCode.trim()}
                                            className="px-4 py-2 rounded-xl text-xs font-bold bg-[#1a1a2e] text-[#C4A265] hover:bg-[#2a2a4e] disabled:opacity-40 transition-colors">
                                            {couponLoading ? "..." : "Apply"}
                                        </button>
                                    </div>
                                )}
                                {couponError && <p className="mt-1 text-[10px] text-red-500 font-medium">{couponError}</p>}
                            </div>

                            {bookingError && (
                                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium">{bookingError}</div>
                            )}

                            <button onClick={handleBookNow}
                                disabled={!pricing || dateConflict || Boolean(oneDayDateError) || isSubmitting}
                                className="w-full mt-6 flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-xl text-sm font-bold tracking-wide transition-all shadow-sm
                                    bg-[#1a1a2e] text-[#C4A265] hover:bg-[#2a2a4e] disabled:opacity-40 disabled:cursor-not-allowed">
                                {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : isLoggedIn ? <Lock size={16} /> : <LogIn size={16} />}
                                {isSubmitting ? "Processing..." : isLoggedIn ? `Pay ${pricing ? fmtCurrency(pricing.advanceAmount) : ''} & Book` : "Login & Book"}
                            </button>

                            <p className="mt-3 text-[10px] text-center text-[#888]">
                                {stayType === "one_day"
                                    ? "Non-refundable • Check-in: 11 AM • Check-out: 8 PM (Same Day)"
                                    : `Non-refundable • Check-in: 1 PM • Check-out: ${propertyName.toLowerCase().includes("amara") ? "10 AM" : "11 AM"}`}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Phone Auth Modal (matches site-wide 4-digit WhatsApp OTP flow without reloading quote edits) */}
            {showLogin && (
                <PhoneAuthModal
                    onClose={() => setShowLogin(false)}
                    onSuccess={() => {
                        setShowLogin(false);
                        setIsLoggedIn(true);
                        try {
                            const stored = JSON.parse(localStorage.getItem("galaxia_user") || "{}");
                            if (stored?.phone) setPhone(prev => prev || String(stored.phone).replace(/^\+91/, ""));
                            if (stored?.fullName && stored.fullName !== "Phone User" && stored.fullName !== "Guest") {
                                const parts = stored.fullName.split(" ");
                                setFirstName(prev => prev || parts[0] || "");
                                setLastName(prev => prev || parts.slice(1).join(" ") || "");
                            }
                        } catch { }
                    }}
                />
            )}
        </div>
    );
}

function GuestCounter({ label, value, onChange, min, max }: {
    label: string; value: number; onChange: (v: number) => void; min: number; max: number;
}) {
    return (
        <div>
            <label className="block text-xs font-semibold text-[#555] mb-1.5">{label}</label>
            <div className="flex items-center border border-[#e8e5dd] rounded-xl overflow-hidden bg-[#faf9f6]">
                <button onClick={() => onChange(Math.max(min, value - 1))}
                    className="px-3 py-2.5 text-[#555] hover:text-[#1a1a2e] hover:bg-[#e8e5dd]/50 transition-colors font-bold text-sm">−</button>
                <span className="flex-1 text-center text-sm font-bold text-[#1a1a2e]">{value}</span>
                <button onClick={() => onChange(Math.min(max, value + 1))}
                    className="px-3 py-2.5 text-[#555] hover:text-[#1a1a2e] hover:bg-[#e8e5dd]/50 transition-colors font-bold text-sm">+</button>
            </div>
        </div>
    );
}

export default function CustomerQuotePage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen flex items-center justify-center bg-[#faf9f6]">
                <Loader2 size={32} className="animate-spin text-[#C4A265]" />
            </div>
        }>
            <CustomerQuoteInner />
        </Suspense>
    );
}
