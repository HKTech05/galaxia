"use client";

import { useState, useEffect, useMemo } from "react";
import { Users, IndianRupee, X, Plus, Phone, User as UserIcon, CheckCircle } from "lucide-react";
import CustomDatePicker from "./CustomDatePicker";
import { api } from "../../lib/api";
import {
    StayMode,
    DayMealPlan,
    ONE_DAY_BANNER_TITLE,
    ONE_DAY_WRITEUP,
    formatYmdLocal,
    addDaysToYmd,
    isSaturdayYmd,
    isBamboosaIdentifier,
    supportsDayMealPlanToggle,
    buildStayTypeAddon,
    getOneDayRates,
    calculateOneDayGuestsBreakdown,
    allocateAmbroseOneDayGuests,
} from "@/lib/stayPricing";

interface ManualBookingModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    properties: string[];
    isCollab?: boolean;
    isPropertyPortal?: boolean;
}

const DECORATION_PRICE = 2000;
const AMBROSE_VILLAS = ["TAKE-1", "ALTA", "SANTORINI", "BAMBOOSA", "CYPRESS"];

export default function ManualBookingModal({ isOpen, onClose, onSuccess, properties, isCollab = false, isPropertyPortal = false }: ManualBookingModalProps) {
    const [manualForm, setManualForm] = useState({
        name: "",
        guests: 2,
        kids: 0,
        pets: 0,
        phone: "",
        email: "",
        checkInDate: new Date(),
        checkOutDate: new Date(new Date().setDate(new Date().getDate() + 1)),
        property: properties[0] || "Hill View",
        villa: (properties[0] || "").includes("Amstel") ? "Standard Cottage" : "TAKE-1",
        paymentMethod: "Cash"
    });

    // Ambrose specific selection state
    const [selectedAmbroseVillas, setSelectedAmbroseVillas] = useState<string[]>([]);

    // Amstel Nest specific selection quantities
    const [amstelStandardCount, setAmstelStandardCount] = useState<number>(1);
    const [amstelFamilySelected, setAmstelFamilySelected] = useState<boolean>(false);

    // Amara Farms specific selection quantities (up to 2 Couple, 2 Family)
    const [amaraCoupleCount, setAmaraCoupleCount] = useState<number>(1);
    const [amaraFamilyCount, setAmaraFamilyCount] = useState<number>(0);

    // DB property list and live pricing
    const [dbPropertyList, setDbPropertyList] = useState<any[]>([]);
    const [livePricing, setLivePricing] = useState<Record<string, { weekday: number; weekend: number; saturday: number; extraAdult: number; weekendExtraAdult?: number; kidsCharge: number; baseGuests: number; weekendBaseGuests?: number; saturdayBaseGuests?: number; dateOverrides?: Record<string, { price: number; extraAdult: number; kidsCharge: number; baseGuests: number }> }>>({});
    const [stayType, setStayType] = useState<StayMode>('night');
    const [dayMealPlan, setDayMealPlan] = useState<DayMealPlan>('with_lunch');
    const [livePrimeOverrides, setLivePrimeOverrides] = useState<Record<string, string[]>>({});

    // Split payment state
    const [customSplitMode, setCustomSplitMode] = useState(false);
    const [customPrepaid, setCustomPrepaid] = useState("");
    const [customBalance, setCustomBalance] = useState("");

    // Custom Base Price Override (Owner option)
    const [customPriceEnabled, setCustomPriceEnabled] = useState(false);
    const [customBasePriceInput, setCustomBasePriceInput] = useState("");

    // Decoration states
    const [manualDecoration, setManualDecoration] = useState(false);
    const [manualCakeMsg, setManualCakeMsg] = useState("");
    const [manualOccasion, setManualOccasion] = useState("Birthday");

    // Mud Bath states (Ambrose & Amstel Nest only)
    const [manualMudBath, setManualMudBath] = useState(false);
    const [manualMudBathPersons, setManualMudBathPersons] = useState<1 | 2>(1);
    const manualMudBathPrice = manualMudBathPersons === 2 ? 2000 : 1500;

    // Food preferences
    const [manualRegularCount, setManualRegularCount] = useState<string>("0");
    const [manualJainCount, setManualJainCount] = useState<string>("0");

    // Coupon states
    const [manualCouponCode, setManualCouponCode] = useState("");
    const [manualAppliedCoupon, setManualAppliedCoupon] = useState<{ code: string; discountType: string; discountValue: number } | null>(null);
    const [manualCouponError, setManualCouponError] = useState("");
    const [manualCouponLoading, setManualCouponLoading] = useState(false);
    const [manualDiscountAmount, setManualDiscountAmount] = useState(0);

    const isAmbrose = manualForm.property.includes("Ambrose");
    const isAmstel = manualForm.property.includes("Amstel");
    const isAmara = manualForm.property.includes("Amara");
    const isAmbroseOrAmstel = isAmbrose || isAmstel;
    const hasNonBamboosaVilla = selectedAmbroseVillas.some(v => supportsDayMealPlanToggle(manualForm.property, v));
    const hasBamboosaSelected = selectedAmbroseVillas.some(v => isBamboosaIdentifier(v));
    const showDayMealPlanToggle =
        stayType === 'one_day' &&
        (isAmstel ? supportsDayMealPlanToggle(manualForm.property) : isAmbrose && hasNonBamboosaVilla);
    const showFoodPreference =
        isAmbroseOrAmstel &&
        (stayType === 'night' ||
            (isAmstel && dayMealPlan === 'with_lunch') ||
            (isAmbrose && (hasBamboosaSelected || (hasNonBamboosaVilla && dayMealPlan === 'with_lunch'))));

    useEffect(() => {
        if (!showFoodPreference) {
            setManualRegularCount("0");
            setManualJainCount("0");
        }
    }, [showFoodPreference]);

    const oneDayPrimeDatesSet = useMemo(() => {
        const dates = new Set<string>();
        const propKey = manualForm.property.includes("Hill View")
            ? "Hill View"
            : manualForm.property.includes("Mount View")
                ? "Mount View"
                : manualForm.property.includes("Heavenly")
                    ? "Heavenly Villa"
                    : manualForm.property.includes("La Paraiso")
                        ? "La Paraiso"
                        : manualForm.property.includes("Amstel")
                            ? "Amstel Nest"
                            : manualForm.property.includes("Ambrose")
                                ? "Ambrose"
                                : manualForm.property.includes("Amara")
                                    ? "Amara Farms"
                                    : manualForm.property;

        const addDates = (arr?: string[]) => {
            if (!arr) return;
            for (const ds of arr) {
                const clean = String(ds || "").trim().slice(0, 10);
                if (clean) dates.add(clean);
            }
        };

        addDates(livePrimeOverrides[propKey]);

        if (isAmbrose) {
            for (const v of selectedAmbroseVillas) {
                addDates(livePrimeOverrides[`Ambrose/${v.toUpperCase()}`]);
            }
        } else if (isAmstel) {
            if (amstelStandardCount > 0) {
                addDates(livePrimeOverrides["Amstel Nest/STANDARD COTTAGE"]);
            }
            if (amstelFamilySelected) {
                addDates(livePrimeOverrides["Amstel Nest/FAMILY COTTAGE"]);
            }
        } else if (isAmara) {
            if (amaraCoupleCount > 0) {
                addDates(livePrimeOverrides["Amara Farms/COUPLE ROOM"]);
            }
            if (amaraFamilyCount > 0) {
                addDates(livePrimeOverrides["Amara Farms/FAMILY ROOM"]);
            }
        }

        return dates;
    }, [
        manualForm.property,
        livePrimeOverrides,
        isAmbrose,
        isAmstel,
        isAmara,
        selectedAmbroseVillas,
        amstelStandardCount,
        amstelFamilySelected,
        amaraCoupleCount,
        amaraFamilyCount,
    ]);

    const checkInYmd = formatYmdLocal(manualForm.checkInDate);
    const isOneDaySaturday = stayType === 'one_day' && isSaturdayYmd(checkInYmd);
    const isOneDayPrime = stayType === 'one_day' && oneDayPrimeDatesSet.has(checkInYmd);

    // Load property list and pricing from backend
    useEffect(() => {
        if (!isOpen) return;

        api.get("/properties").then(data => {
            if (Array.isArray(data)) setDbPropertyList(data);
        }).catch(() => {});

        const slugs = ["hill-view", "mount-view", "heavenly-villa", "la-paraiso", "amstel-nest", "ambrose", "amara-farms"];
        (async () => {
            const pm: Record<string, { weekday: number; weekend: number; saturday: number; extraAdult: number; weekendExtraAdult?: number; kidsCharge: number; baseGuests: number; weekendBaseGuests?: number; saturdayBaseGuests?: number; dateOverrides?: Record<string, { price: number; extraAdult: number; kidsCharge: number; baseGuests: number }> }> = {};
            const primeMap: Record<string, string[]> = {};
            for (const slug of slugs) {
                try {
                    const d = await api.get(`/properties/${slug}/availability`);
                    const mapName: Record<string, string> = { "hill-view": "Hill View", "mount-view": "Mount View", "heavenly-villa": "Heavenly Villa", "la-paraiso": "La Paraiso", "amstel-nest": "Amstel Nest", "ambrose": "Ambrose", "amara-farms": "Amara Farms" };
                    const propName = mapName[slug] || slug;

                    const parentOverrides = Object.keys(d.pricing?.dateOverrides || {});
                    if (parentOverrides.length > 0) {
                        primeMap[propName] = parentOverrides;
                    }
                    
                    if (d.pricing) {
                        const wd = d.pricing.weekday; 
                        const we = d.pricing.weekend; 
                        const sa = d.pricing.saturday;
                        const wdGuests = wd?.personsLabel ? (parseInt(wd.personsLabel.replace(/[^0-9]/g, '')) || 2) : 2;
                        const weGuests = we?.personsLabel ? (parseInt(we.personsLabel.replace(/[^0-9]/g, '')) || wdGuests) : wdGuests;
                        const saGuests = sa?.personsLabel ? (parseInt(sa.personsLabel.replace(/[^0-9]/g, '')) || weGuests) : weGuests;
                        const entry: any = {
                            weekday: wd ? parseInt(wd.price) : 0, 
                            weekend: we ? parseInt(we.price) : 0,
                            saturday: sa ? parseInt(sa.price) : (we ? parseInt(we.price) : 0),
                            extraAdult: wd?.extraAdult || we?.extraAdult || 0,
                            weekendExtraAdult: we?.extraAdult || wd?.extraAdult || 0,
                            kidsCharge: wd?.kidsPrice ?? we?.kidsPrice ?? 0, 
                            baseGuests: wdGuests,
                            weekendBaseGuests: weGuests,
                            saturdayBaseGuests: saGuests,
                        };
                        if (d.pricing.dateOverrides && Object.keys(d.pricing.dateOverrides).length > 0) {
                            entry.dateOverrides = {} as Record<string, { price: number; extraAdult: number; kidsCharge: number; baseGuests: number }>;
                            for (const [ds, price] of Object.entries(d.pricing.dateOverrides)) {
                                const det = d.pricing.dateOverrideDetails?.[ds];
                                const ovGuests = det?.personsLabel ? (parseInt(String(det.personsLabel).replace(/[^0-9]/g, '')) || entry.baseGuests) : entry.baseGuests;
                                entry.dateOverrides[ds] = {
                                    price: Number(price),
                                    extraAdult: det?.extraAdult ?? entry.extraAdult,
                                    kidsCharge: det?.kidsPrice ?? entry.kidsCharge,
                                    baseGuests: ovGuests,
                                };
                            }
                        }
                        pm[propName] = entry;
                    }

                    if (d.subProperties && d.subPropertyPricing) {
                        for (const sp of d.subProperties) {
                            const spP = d.subPropertyPricing[sp.id];
                            if (spP) {
                                const spOverrides = Object.keys(spP.dateOverrides || {});
                                if (spOverrides.length > 0) {
                                    primeMap[`${propName}/${sp.name.toUpperCase()}`] = spOverrides;
                                }
                                const spWd = spP.weekday; 
                                const spWe = spP.weekend; 
                                const spSa = spP.saturday;
                                if (!spWd && !spWe) continue;
                                const spWdGuests = spWd?.personsLabel ? (parseInt(spWd.personsLabel.replace(/[^0-9]/g, '')) || 2) : 2;
                                const spWeGuests = spWe?.personsLabel ? (parseInt(spWe.personsLabel.replace(/[^0-9]/g, '')) || spWdGuests) : spWdGuests;
                                const spSaGuests = spSa?.personsLabel ? (parseInt(spSa.personsLabel.replace(/[^0-9]/g, '')) || spWeGuests) : spWeGuests;
                                const spEntry: any = {
                                    weekday: spWd ? parseInt(spWd.price) : (spWe ? parseInt(spWe.price) : 0),
                                    weekend: spWe ? parseInt(spWe.price) : (spWd ? parseInt(spWd.price) : 0),
                                    saturday: spSa ? parseInt(spSa.price) : (spWe ? parseInt(spWe.price) : (spWd ? parseInt(spWd.price) : 0)),
                                    extraAdult: spWd?.extraAdult || spWe?.extraAdult || 2000, 
                                    kidsCharge: spWd?.kidsPrice ?? spWe?.kidsPrice ?? 1000, 
                                    baseGuests: spWdGuests,
                                    weekendBaseGuests: spWeGuests,
                                    saturdayBaseGuests: spSaGuests,
                                };
                                if (spP.dateOverrides && Object.keys(spP.dateOverrides).length > 0) {
                                    spEntry.dateOverrides = {} as Record<string, { price: number; extraAdult: number; kidsCharge: number; baseGuests: number }>;
                                    for (const [ds, price] of Object.entries(spP.dateOverrides)) {
                                        const det = spP.dateOverrideDetails?.[ds];
                                        const ovGuests = det?.personsLabel ? (parseInt(String(det.personsLabel).replace(/[^0-9]/g, '')) || spEntry.baseGuests) : spEntry.baseGuests;
                                        spEntry.dateOverrides[ds] = {
                                            price: Number(price),
                                            extraAdult: det?.extraAdult ?? spEntry.extraAdult,
                                            kidsCharge: det?.kidsPrice ?? spEntry.kidsCharge,
                                            baseGuests: ovGuests,
                                        };
                                    }
                                }
                                pm[`${propName}/${sp.name.toUpperCase()}`] = spEntry;
                            }
                        }
                    }
                } catch {}
            }
            setLivePricing(pm);
            setLivePrimeOverrides(primeMap);
        })();
    }, [isOpen]);

    // Reset some configurations when property selection changes
    const handlePropertyChange = (newProp: string) => {
        const isAmstelNew = newProp.includes("Amstel");
        const isAmaraNew = newProp.includes("Amara");
        const defaultVilla = isAmstelNew ? "Standard Cottage" : isAmaraNew ? "Couple Room" : "TAKE-1";
        setStayType('night');
        setDayMealPlan('with_lunch');
        setManualForm(prev => {
            const ciMid = new Date(prev.checkInDate.getFullYear(), prev.checkInDate.getMonth(), prev.checkInDate.getDate());
            const coMid = new Date(prev.checkOutDate.getFullYear(), prev.checkOutDate.getMonth(), prev.checkOutDate.getDate());
            let nextCo = prev.checkOutDate;
            if (coMid.getTime() <= ciMid.getTime()) {
                const nextYmd = addDaysToYmd(formatYmdLocal(ciMid), 1);
                nextCo = new Date(`${nextYmd}T00:00:00`);
            }
            return { ...prev, property: newProp, villa: defaultVilla, guests: isAmaraNew ? 2 : prev.guests, checkOutDate: nextCo };
        });
        
        if (isAmstelNew) {
            setAmstelStandardCount(1);
            setAmstelFamilySelected(false);
        }
        if (isAmaraNew) {
            setAmaraCoupleCount(1);
            setAmaraFamilyCount(0);
        }
        if (newProp.includes("Ambrose")) {
            setSelectedAmbroseVillas([]);
        }
    };

    const resolveSubPropertyId = (propertyName: string, villaName: string): number | null => {
        for (const p of dbPropertyList) {
            if (!propertyName.includes(p.name)) continue;
            if (p.subProperties && p.subProperties.length > 0) {
                for (const sp of p.subProperties) {
                    if (sp.name.toUpperCase() === villaName.toUpperCase() ||
                        sp.name.toLowerCase().replace(/\s+/g, '-') === villaName.toLowerCase().replace(/\s+/g, '-')) {
                        return sp.id;
                    }
                }
            }
        }
        return null;
    };

    const getUnitRates = (propName: string, villaName: string, day: number, isWeekend: boolean, isSaturday: boolean, currentDate?: Date) => {
        let basePrice = 0;
        let extraAdultPrice = 0;
        let kidsPrice = 0;
        let baseGuests = 2;

        let liveKey = "";
        if (propName.includes("Ambrose")) {
            liveKey = `Ambrose/${villaName.toUpperCase()}`;
        } else if (propName.includes("Amstel")) {
            liveKey = villaName === "Family Cottage" ? "Amstel Nest/FAMILY COTTAGE" : "Amstel Nest/STANDARD COTTAGE";
        } else {
            for (const k of Object.keys(livePricing)) {
                if (propName.includes(k)) { liveKey = k; break; }
            }
        }

        let lp = livePricing[liveKey];
        if (!lp) {
            const upperKey = liveKey.toUpperCase();
            for (const [k, v] of Object.entries(livePricing)) {
                if (k.toUpperCase() === upperKey) { lp = v; break; }
            }
        }
        if (!lp && (propName.includes("Amstel") || propName.includes("Ambrose"))) {
            const parentKey = propName.includes("Amstel") ? "Amstel Nest" : "Ambrose";
            lp = livePricing[parentKey];
        }

        const dateStr = currentDate ? `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}` : "";

        // Priority 1: DB date overrides (fetched from API — covers Nov 8-13 overrides, prime dates, etc.)
        if (dateStr && lp?.dateOverrides?.[dateStr]) {
            const dbOvr = lp.dateOverrides[dateStr];
            basePrice = dbOvr.price; extraAdultPrice = dbOvr.extraAdult; kidsPrice = dbOvr.kidsCharge; baseGuests = dbOvr.baseGuests;
        } else if (lp) {
            // Priority 2: DB base prices (weekday/weekend/saturday)
            basePrice = isSaturday ? lp.saturday : (day === 0 || day === 5) ? lp.weekend : lp.weekday;
            extraAdultPrice = lp.extraAdult;
            kidsPrice = lp.kidsCharge;
            baseGuests = isSaturday ? (lp.saturdayBaseGuests || lp.weekendBaseGuests || lp.baseGuests) : (day === 0 || day === 5) ? (lp.weekendBaseGuests || lp.baseGuests) : lp.baseGuests;
        } else {
            // Priority 3: Hardcoded fallback (safety net — only if API fails)
            const isDec31 = dateStr === "2026-12-31";
            if (propName.includes("Hill View")) { basePrice = isWeekend ? 3000 : 2000; extraAdultPrice = 600; kidsPrice = 400; }
            else if (propName.includes("Mount View")) { basePrice = isDec31 ? 8000 : (isWeekend ? 4000 : 3000); extraAdultPrice = isDec31 ? 3000 : 800; kidsPrice = isDec31 ? 1500 : 500; }
            else if (propName.includes("Heavenly")) { basePrice = isDec31 ? 9000 : (isWeekend ? 4950 : 3950); extraAdultPrice = isDec31 ? 3000 : 800; kidsPrice = isDec31 ? 1500 : 500; }
            else if (propName.includes("La Paraiso")) { basePrice = isDec31 ? 17000 : (isWeekend ? 7500 : 4950); extraAdultPrice = isDec31 ? 4000 : 1200; kidsPrice = isDec31 ? 2000 : 800; baseGuests = (isDec31 || isWeekend) ? 4 : 2; }
            else if (propName.includes("Amstel")) {
                if (villaName === "Family Cottage") {
                    basePrice = isDec31 ? 20000 : (isSaturday ? 12000 : (day === 0 || day === 5) ? 10000 : 9000);
                    extraAdultPrice = isDec31 ? 5000 : 2000; kidsPrice = isDec31 ? 3000 : 1000; baseGuests = 4;
                } else {
                    basePrice = isDec31 ? 10000 : (isSaturday ? 6950 : (day === 0 || day === 5) ? 5950 : 4950);
                    extraAdultPrice = isDec31 ? 5000 : 2000; kidsPrice = isDec31 ? 3000 : 1000; baseGuests = 2;
                }
            }
            else if (propName.includes("Ambrose")) {
                const vn = (villaName || "").toUpperCase();
                if (vn.includes("BAMBOOSA")) { basePrice = isDec31 ? 26000 : (isSaturday ? 13000 : isWeekend ? 11500 : 10500); extraAdultPrice = isDec31 ? 5000 : 2000; kidsPrice = isDec31 ? 3000 : 1000; baseGuests = 4; }
                else if (vn.includes("CYPRESS")) { basePrice = isDec31 ? 13000 : (isWeekend ? 6500 : 5500); extraAdultPrice = isDec31 ? 5000 : 2000; kidsPrice = isDec31 ? 3000 : 1000; baseGuests = 2; }
                else { basePrice = isDec31 ? 20000 : (isSaturday ? 12500 : (day === 0 || day === 5) ? 10500 : 5500); extraAdultPrice = isDec31 ? 5000 : 2000; kidsPrice = isDec31 ? 3000 : 1000; baseGuests = (isDec31 || isSaturday) ? 4 : 2; }
            }
        }

        return { basePrice, extraAdultPrice, kidsPrice, baseGuests };
    };

    const buildAmbroseLiveRatesByVilla = (): Record<string, { weekday?: number; weekend?: number; extraAdult?: number; kidsPrice?: number }> => {
        const ratesMap: Record<string, { weekday?: number; weekend?: number; extraAdult?: number; kidsPrice?: number }> = {};
        for (const v of selectedAmbroseVillas) {
            const lp = livePricing[`Ambrose/${v.toUpperCase()}`] || livePricing["Ambrose"];
            if (lp) {
                ratesMap[v] = {
                    weekday: lp.weekday,
                    weekend: lp.weekend,
                    extraAdult: lp.extraAdult,
                    kidsPrice: lp.kidsCharge,
                };
            }
        }
        return ratesMap;
    };

    const calculatePrice = () => {
        const isOneDay = stayType === 'one_day';
        const isAmstel = manualForm.property.includes("Amstel");
        const isAmbrose = manualForm.property.includes("Ambrose");
        const isAmara = manualForm.property.includes("Amara");
        if (isAmbrose && selectedAmbroseVillas.length === 0) {
            return {
                basePrice: 0,
                gstAmount: 0,
                totalAmount: 0,
                roomTotal: 0,
                extraAdultCharge: 0,
                extraKidsCharge: 0,
                nightlyRoomRate: 0,
                specialDiscount: 0,
            };
        }
        if (isAmstel && amstelStandardCount === 0 && !amstelFamilySelected) {
            return {
                basePrice: 0,
                gstAmount: 0,
                totalAmount: 0,
                roomTotal: 0,
                extraAdultCharge: 0,
                extraKidsCharge: 0,
                nightlyRoomRate: 0,
                specialDiscount: 0,
            };
        }
        if (isAmara && amaraCoupleCount === 0 && amaraFamilyCount === 0) {
            return {
                basePrice: 0,
                gstAmount: 0,
                totalAmount: 0,
                roomTotal: 0,
                extraAdultCharge: 0,
                extraKidsCharge: 0,
                nightlyRoomRate: 0,
                specialDiscount: 0,
            };
        }

        const rawStart = new Date(manualForm.checkInDate);
        const rawEnd = new Date(manualForm.checkOutDate);
        const start = new Date(rawStart.getFullYear(), rawStart.getMonth(), rawStart.getDate());
        const end = new Date(rawEnd.getFullYear(), rawEnd.getMonth(), rawEnd.getDate());
        const nights = isOneDay ? 1 : Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));

        if (isAmara) {
            if (isCollab) {
                return {
                    basePrice: 0, gstAmount: 0, totalAmount: 0, roomTotal: 0,
                    extraAdultCharge: 0, extraKidsCharge: 0, nightlyRoomRate: 0, specialDiscount: 0,
                };
            }
            const totalRooms = Math.max(1, amaraCoupleCount + amaraFamilyCount);
            const minBase = (amaraCoupleCount * 2) + (amaraFamilyCount * 4);
            const billableAdults = Math.max(minBase, manualForm.guests);
            const freeKidSlots = Math.max(0, minBase - manualForm.guests);
            const billableKids = Math.max(0, manualForm.kids - freeKidSlots);
            const lp = livePricing["Amara Farms"] || livePricing["Amara Farms/COUPLE ROOM"];
            const customRate = parseFloat(customBasePriceInput) || 0;
            const hasCustomRate = customPriceEnabled && customBasePriceInput.trim() !== "" && !isNaN(customRate);
            let roomTotal = 0;
            for (let i = 0; i < nights; i++) {
                const currentDate = new Date(start);
                currentDate.setDate(start.getDate() + i);
                const day = currentDate.getDay();
                const isWeekend = day === 0 || day === 5 || day === 6;
                const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
                const ov = lp?.dateOverrides?.[dateStr];
                const adultRate = ov?.extraAdult ?? (dateStr === "2026-12-31" ? 2500 : (isWeekend ? (lp?.weekendExtraAdult || 1800) : (lp?.extraAdult || 1200)));
                const kidRate = ov?.kidsCharge ?? lp?.kidsCharge ?? 800;
                roomTotal += hasCustomRate
                    ? customRate * totalRooms
                    : (billableAdults * adultRate) + (billableKids * kidRate);
            }
            let subtotal = roomTotal + (manualDecoration ? DECORATION_PRICE : 0);
            const baseBeforeCoupon = Math.round(subtotal);
            const gstBeforeCoupon = Math.round(baseBeforeCoupon * 0.05);
            const preDiscountTotal = baseBeforeCoupon + gstBeforeCoupon;
            let manualCouponDiscount = 0;
            if (manualAppliedCoupon) {
                if (manualAppliedCoupon.discountType === "percentage") {
                    manualCouponDiscount = Math.round(preDiscountTotal * manualAppliedCoupon.discountValue / 100);
                } else {
                    manualCouponDiscount = Number(manualAppliedCoupon.discountValue);
                }
            }
            const totalAfterCoupon = preDiscountTotal - manualCouponDiscount;
            const totalAfterAdmin = Math.max(0, totalAfterCoupon - manualDiscountAmount);
            const baseAmount = Math.round(totalAfterAdmin / 1.05);
            const gstAmount = totalAfterAdmin - baseAmount;
            let finalTotal = baseAmount + gstAmount + (manualForm.pets * 500);
            finalTotal = Math.round(finalTotal / 10) * 10;
            return {
                basePrice: baseAmount,
                gstAmount,
                totalAmount: finalTotal,
                roomTotal: Math.round(roomTotal),
                extraAdultCharge: 0,
                extraKidsCharge: 0,
                nightlyRoomRate: Math.round(roomTotal / nights / totalRooms),
                specialDiscount: 0,
            };
        }

        let roomTotal = 0;
        let extraAdultTotal = 0;
        let extraKidsTotal = 0;

        let totalBaseGuests = 0;
        let sampleExtraAdultPrice = 2000;
        let sampleKidsPrice = 1000;

        const customRate = parseFloat(customBasePriceInput) || 0;
        const hasCustomRate = customPriceEnabled && customBasePriceInput.trim() !== "" && !isNaN(customRate);
        let specialDiscount = 0;

        if (isOneDay) {
            const day = start.getDay();
            const isWeekend = day === 0 || day === 5 || day === 6;
            const isSaturday = day === 6;

            if (isAmstel) {
                if (amstelStandardCount > 0) {
                    const stdRates = getOneDayRates({
                        propertySlug: "amstel-nest",
                        subSlug: "Standard Cottage",
                        dayOfWeek: day,
                        mealPlan: dayMealPlan,
                    });
                    roomTotal += (hasCustomRate ? customRate : stdRates.basePrice) * amstelStandardCount;
                    totalBaseGuests += stdRates.baseGuests * amstelStandardCount;
                    sampleExtraAdultPrice = stdRates.extraAdultPrice;
                    sampleKidsPrice = stdRates.kidsPrice;
                }
                if (amstelFamilySelected) {
                    const famRates = getOneDayRates({
                        propertySlug: "amstel-nest",
                        subSlug: "Family Cottage",
                        dayOfWeek: day,
                        mealPlan: dayMealPlan,
                    });
                    roomTotal += hasCustomRate ? customRate : famRates.basePrice;
                    totalBaseGuests += famRates.baseGuests;
                    sampleExtraAdultPrice = famRates.extraAdultPrice;
                    sampleKidsPrice = famRates.kidsPrice;
                }
                const breakdown = calculateOneDayGuestsBreakdown({
                    adults: manualForm.guests,
                    kids: manualForm.kids,
                    baseGuestsPerUnit: totalBaseGuests,
                    unitCount: 1,
                    poolUnitsForBase: true,
                    extraAdultRate: sampleExtraAdultPrice,
                    kidsRate: sampleKidsPrice,
                });
                extraAdultTotal = breakdown.adultCharge;
                extraKidsTotal = breakdown.kidsCharge;
            } else if (isAmbrose) {
                const alloc = allocateAmbroseOneDayGuests({
                    villas: selectedAmbroseVillas,
                    totalAdults: manualForm.guests,
                    totalKids: manualForm.kids,
                    dayOfWeek: day,
                    mealPlan: dayMealPlan,
                    liveRatesByVilla: buildAmbroseLiveRatesByVilla(),
                    customUnitBasePrice: hasCustomRate ? customRate : undefined,
                });
                roomTotal = alloc.roomTotal;
                extraAdultTotal = alloc.extraAdultTotal;
                extraKidsTotal = alloc.extraKidsTotal;
            } else if (manualForm.property.includes("La Paraiso")) {
                const lpRates = getOneDayRates({
                    propertySlug: "la-paraiso",
                    dayOfWeek: day,
                    mealPlan: "without_food",
                });
                roomTotal = hasCustomRate ? customRate : lpRates.basePrice;
                const breakdown = calculateOneDayGuestsBreakdown({
                    adults: manualForm.guests,
                    kids: manualForm.kids,
                    baseGuestsPerUnit: lpRates.baseGuests,
                    unitCount: 1,
                    poolUnitsForBase: true,
                    extraAdultRate: lpRates.extraAdultPrice,
                    kidsRate: lpRates.kidsPrice,
                });
                extraAdultTotal = breakdown.adultCharge;
                extraKidsTotal = breakdown.kidsCharge;
            } else {
                const rates = getUnitRates(manualForm.property, manualForm.villa, day, isWeekend, isSaturday, start);
                roomTotal = hasCustomRate ? customRate : rates.basePrice;
                const breakdown = calculateOneDayGuestsBreakdown({
                    adults: manualForm.guests,
                    kids: manualForm.kids,
                    baseGuestsPerUnit: rates.baseGuests,
                    unitCount: 1,
                    poolUnitsForBase: true,
                    extraAdultRate: rates.extraAdultPrice,
                    kidsRate: rates.kidsPrice,
                });
                extraAdultTotal = breakdown.adultCharge;
                extraKidsTotal = breakdown.kidsCharge;
            }
        } else {
        for (let i = 0; i < nights; i++) {
            const currentDate = new Date(start);
            currentDate.setDate(start.getDate() + i);
            const day = currentDate.getDay();
            const isWeekend = day === 0 || day === 5 || day === 6;
            const isSaturday = day === 6;

            let nightBaseGuests = 0;
            let nightExtraAdultPrice = 2000;
            let nightKidsPrice = 1000;

            if (isAmstel) {
                if (amstelStandardCount > 0) {
                    const stdRates = getUnitRates(manualForm.property, "Standard Cottage", day, isWeekend, isSaturday, currentDate);
                    roomTotal += (hasCustomRate ? customRate : stdRates.basePrice) * amstelStandardCount;
                    nightBaseGuests += stdRates.baseGuests * amstelStandardCount;
                    nightExtraAdultPrice = stdRates.extraAdultPrice;
                    nightKidsPrice = stdRates.kidsPrice;
                }
                if (amstelFamilySelected) {
                    const famRates = getUnitRates(manualForm.property, "Family Cottage", day, isWeekend, isSaturday, currentDate);
                    roomTotal += (hasCustomRate ? customRate : famRates.basePrice);
                    nightBaseGuests += famRates.baseGuests;
                    nightExtraAdultPrice = famRates.extraAdultPrice;
                    nightKidsPrice = famRates.kidsPrice;
                }
            } else if (manualForm.property.includes("Ambrose")) {
                for (const villa of selectedAmbroseVillas) {
                    const rates = getUnitRates(manualForm.property, villa, day, isWeekend, isSaturday, currentDate);
                    roomTotal += (hasCustomRate ? customRate : rates.basePrice);
                    nightBaseGuests += rates.baseGuests;
                    nightExtraAdultPrice = rates.extraAdultPrice;
                    nightKidsPrice = rates.kidsPrice;
                }
            } else {
                const rates = getUnitRates(manualForm.property, manualForm.villa, day, isWeekend, isSaturday, currentDate);
                roomTotal += (hasCustomRate ? customRate : rates.basePrice);
                nightBaseGuests = rates.baseGuests;
                nightExtraAdultPrice = rates.extraAdultPrice;
                nightKidsPrice = rates.kidsPrice;
            }

            if (nightBaseGuests > 0 || (!isAmstel && !manualForm.property.includes("Ambrose"))) {
                const extraAdults = Math.max(0, manualForm.guests - nightBaseGuests);
                const freeKidsSlots = Math.max(0, nightBaseGuests - manualForm.guests);
                const extraKids = Math.max(0, manualForm.kids - freeKidsSlots);

                extraAdultTotal += extraAdults * nightExtraAdultPrice;
                extraKidsTotal += extraKids * nightKidsPrice;
            }
        }

        let nightSpecialDiscount = 0;
        if (isAmbrose) {
            const numVillas = selectedAmbroseVillas.length;
            if (numVillas > 0) {
                let guestsLeft = manualForm.guests;
                let kidsLeft = manualForm.kids;
                const villaGuests: Record<string, number> = {};
                const villaKids: Record<string, number> = {};
                selectedAmbroseVillas.forEach((v, idx) => {
                    if (idx === numVillas - 1) {
                        villaGuests[v] = Math.max(1, guestsLeft);
                        villaKids[v] = Math.max(0, kidsLeft);
                    } else {
                        const g = Math.max(1, Math.round(manualForm.guests / numVillas));
                        const k = Math.round(manualForm.kids / numVillas);
                        villaGuests[v] = g;
                        villaKids[v] = k;
                        guestsLeft -= g;
                        kidsLeft -= k;
                    }
                });

                // Saturday base rate already includes 4 guests at Rs 12,000 — no discount needed
            }
        } else if (manualForm.property.includes("La Paraiso")) {
            // La Paraiso no longer needs specialDiscount:
            // - Weekend: weekendBaseGuests=4 from DB handles "Up to 4 persons" correctly
            // - Weekday 4-person cap at 6500 is handled by the "special" pricing row in DB
            const totalG = manualForm.guests + manualForm.kids;
            const extraAdultCharge = livePricing["La Paraiso"]?.extraAdult || 1200;
            const kidsChargeNum = livePricing["La Paraiso"]?.kidsCharge || 800;
            const weekdayBase = livePricing["La Paraiso"]?.weekday || 4950;
            for (let i = 0; i < nights; i++) {
                const currentDate = new Date(start);
                currentDate.setDate(start.getDate() + i);
                const day = currentDate.getDay();
                const isWeekend = day === 0 || day === 5 || day === 6;
                if (!isWeekend && totalG === 4) {
                    const exAdults = Math.max(0, manualForm.guests - 2);
                    const freeKidsSlots = Math.max(0, 2 - manualForm.guests);
                    const extraKids = Math.max(0, manualForm.kids - freeKidsSlots);
                    const extraChargesForNight = (exAdults * extraAdultCharge) + (extraKids * kidsChargeNum);
                    const subtotalForNight = weekdayBase + extraChargesForNight;
                    if (subtotalForNight > 6500) {
                        nightSpecialDiscount += (subtotalForNight - 6500);
                    }
                }
            }
        }
        specialDiscount = nightSpecialDiscount;
        }

        if (isCollab) {
            return {
                basePrice: 0,
                gstAmount: 0,
                totalAmount: 0,
                roomTotal: 0,
                extraAdultCharge: 0,
                extraKidsCharge: 0,
                nightlyRoomRate: 0,
                specialDiscount: 0,
            };
        }

        let subtotal = roomTotal + extraAdultTotal + extraKidsTotal - specialDiscount;

        if (manualDecoration) subtotal += DECORATION_PRICE;
        if (manualMudBath && isAmbroseOrAmstel) subtotal += manualMudBathPrice;

        // Taxes are calculated on the base price before coupon discount
        const baseBeforeCoupon = Math.round(subtotal);
        const gstBeforeCoupon = Math.round(baseBeforeCoupon * 0.05);
        const preDiscountTotal = baseBeforeCoupon + gstBeforeCoupon;

        let manualCouponDiscount = 0;
        if (manualAppliedCoupon) {
            if (manualAppliedCoupon.discountType === "percentage") {
                manualCouponDiscount = Math.round(preDiscountTotal * manualAppliedCoupon.discountValue / 100);
            } else {
                manualCouponDiscount = Number(manualAppliedCoupon.discountValue);
            }
        }

        const totalAfterCoupon = preDiscountTotal - manualCouponDiscount;
        const totalAfterAdmin = Math.max(0, totalAfterCoupon - manualDiscountAmount);

        const baseAmount = Math.round(totalAfterAdmin / 1.05);
        const gstAmount = totalAfterAdmin - baseAmount;

        let finalTotal = baseAmount + gstAmount;
        finalTotal += manualForm.pets * 600;
        finalTotal = Math.round(finalTotal / 10) * 10;

        return {
            basePrice: baseAmount,
            gstAmount,
            totalAmount: finalTotal,
            roomTotal: Math.round(roomTotal),
            extraAdultCharge: Math.round(extraAdultTotal),
            extraKidsCharge: Math.round(extraKidsTotal),
            nightlyRoomRate: Math.round(roomTotal / nights),
            specialDiscount: Math.round(specialDiscount),
        };
    };

    const handleManualBookingSubmit = async () => {
        if (!manualForm.name || manualForm.name.trim() === '') {
            alert("Please provide the guest's name before booking.");
            return;
        }

        const isAmstel = manualForm.property.includes("Amstel");
        const isAmara = manualForm.property.includes("Amara");
        if (isAmstel && amstelStandardCount === 0 && !amstelFamilySelected) {
            alert("Please select at least one Standard Cottage or Family Cottage for booking.");
            return;
        }
        if (isAmara && amaraCoupleCount === 0 && amaraFamilyCount === 0) {
            alert("Please select at least one Couple Room or Family Room for Amara Farms.");
            return;
        }
        if (isAmara && !isCollab) {
            const minBase = (amaraCoupleCount * 2) + (amaraFamilyCount * 4);
            const maxA = (amaraCoupleCount * 3) + (amaraFamilyCount * 6);
            const maxK = (amaraCoupleCount * 3) + (amaraFamilyCount * 4);
            const maxT = (amaraCoupleCount * 4) + (amaraFamilyCount * 7);
            if (manualForm.guests < 1 || manualForm.guests > maxA) {
                alert(`Selected Amara rooms allow 1 to ${maxA} adults (min billing for ${minBase} applies).`);
                return;
            }
            if (manualForm.kids > maxK) {
                alert(`Selected Amara rooms allow at most ${maxK} kids.`);
                return;
            }
            if (manualForm.guests + manualForm.kids > maxT) {
                alert(`Selected Amara rooms allow at most ${maxT} total guests (adults + kids).`);
                return;
            }
        }

        const isOneDay = stayType === 'one_day';
        if (isOneDay) {
            if (isOneDaySaturday) {
                alert("1-Day Stay is not available on Saturdays. Please choose Sunday–Friday.");
                return;
            }
            if (isOneDayPrime) {
                alert("1-Day Stay is not available on prime or price-overridden dates. Please choose another date.");
                return;
            }
        }

        const rawStart = new Date(manualForm.checkInDate);
        const rawEnd = new Date(manualForm.checkOutDate);
        const start = new Date(rawStart.getFullYear(), rawStart.getMonth(), rawStart.getDate());
        const end = new Date(rawEnd.getFullYear(), rawEnd.getMonth(), rawEnd.getDate());
        const nights = isOneDay ? 1 : Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));

        const checkInDateStr = isOneDay
            ? formatYmdLocal(start)
            : `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
        const checkOutDateStr = isOneDay
            ? addDaysToYmd(checkInDateStr, 1)
            : `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;

        // Get Property ID
        let propId: number | null = null;
        for (const p of dbPropertyList) {
            if (manualForm.property.includes(p.name)) { propId = p.id; break; }
        }
        if (!propId) {
            const fallbackMap: Record<string, number> = {
                "Hill View": 1, "Mount View": 2, "Heavenly Villa": 3,
                "La Paraiso": 4, "Amstel Nest": 5, "Ambrose": 6, "Amara Farms": 7
            };
            propId = Object.entries(fallbackMap).find(([name]) => manualForm.property.includes(name))?.[1] || 1;
        }

        const isAmbrose = manualForm.property.includes("Ambrose");

        // Helper to check range overlap
        const getDatesInRange = (startDate: Date, endDate: Date): string[] => {
            const list: string[] = [];
            const temp = new Date(startDate);
            while (temp < endDate) {
                list.push(`${temp.getFullYear()}-${String(temp.getMonth() + 1).padStart(2, '0')}-${String(temp.getDate()).padStart(2, '0')}`);
                temp.setDate(temp.getDate() + 1);
            }
            return list;
        };
        const stayDates = isOneDay ? [checkInDateStr] : getDatesInRange(start, end);

        // 1. Conflict Validation
        try {
            if (isAmbrose) {
                if (selectedAmbroseVillas.length === 0) {
                    alert("Please select at least one Ambrose Villa.");
                    return;
                }
                for (const villa of selectedAmbroseVillas) {
                    const subPropId = resolveSubPropertyId(manualForm.property, villa);
                    if (subPropId) {
                        const data = await api.get(`/bookings/staycation/booked-dates?propertyId=${propId}&subPropertyId=${subPropId}&startDate=${checkInDateStr}&endDate=${checkOutDateStr}`);
                        const bookedDates = data.dates || [];
                        const conflicts = stayDates.filter(d => bookedDates.includes(d));
                        if (conflicts.length > 0) {
                            alert(`Ambrose Villa "${villa}" is booked/unavailable on: ${conflicts.join(", ")}`);
                            return;
                        }
                    }
                }
            } else if (isAmstel) {
                const stdSubPropId = resolveSubPropertyId(manualForm.property, "Standard Cottage");
                const famSubPropId = resolveSubPropertyId(manualForm.property, "Family Cottage");

                if (amstelStandardCount > 0 && stdSubPropId) {
                    const data = await api.get(`/bookings/staycation/booked-dates?propertyId=${propId}&subPropertyId=${stdSubPropId}&startDate=${checkInDateStr}&endDate=${checkOutDateStr}`);
                    const dateCounts = data.dateCounts || {};
                    const conflicts: string[] = [];
                    for (const d of stayDates) {
                        const bookedCount = dateCounts[d] || 0;
                        if (14 - bookedCount < amstelStandardCount) {
                            conflicts.push(d);
                        }
                    }
                    if (conflicts.length > 0) {
                        alert(`Standard Cottage does not have ${amstelStandardCount} units available on: ${conflicts.join(", ")}`);
                        return;
                    }
                }

                if (amstelFamilySelected && famSubPropId) {
                    const data = await api.get(`/bookings/staycation/booked-dates?propertyId=${propId}&subPropertyId=${famSubPropId}&startDate=${checkInDateStr}&endDate=${checkOutDateStr}`);
                    const bookedDates = data.dates || [];
                    const conflicts = stayDates.filter(d => bookedDates.includes(d));
                    if (conflicts.length > 0) {
                        alert(`Family Cottage is booked/unavailable on: ${conflicts.join(", ")}`);
                        return;
                    }
                }
            } else if (isAmara) {
                const coupleSubPropId = resolveSubPropertyId(manualForm.property, "Couple Room");
                const familySubPropId = resolveSubPropertyId(manualForm.property, "Family Room");

                if (amaraCoupleCount > 0 && coupleSubPropId) {
                    const data = await api.get(`/bookings/staycation/booked-dates?propertyId=${propId}&subPropertyId=${coupleSubPropId}&startDate=${checkInDateStr}&endDate=${checkOutDateStr}`);
                    const dateCounts = data.dateCounts || {};
                    const conflicts = stayDates.filter(d => (2 - (dateCounts[d] || 0)) < amaraCoupleCount);
                    if (conflicts.length > 0) {
                        alert(`Couple Room does not have ${amaraCoupleCount} room(s) available on: ${conflicts.join(", ")}`);
                        return;
                    }
                }
                if (amaraFamilyCount > 0 && familySubPropId) {
                    const data = await api.get(`/bookings/staycation/booked-dates?propertyId=${propId}&subPropertyId=${familySubPropId}&startDate=${checkInDateStr}&endDate=${checkOutDateStr}`);
                    const dateCounts = data.dateCounts || {};
                    const conflicts = stayDates.filter(d => (2 - (dateCounts[d] || 0)) < amaraFamilyCount);
                    if (conflicts.length > 0) {
                        alert(`Family Room does not have ${amaraFamilyCount} room(s) available on: ${conflicts.join(", ")}`);
                        return;
                    }
                }
            } else {
                const data = await api.get(`/bookings/staycation/booked-dates?propertyId=${propId}&startDate=${checkInDateStr}&endDate=${checkOutDateStr}`);
                const bookedDates = data.dates || [];
                const conflicts = stayDates.filter(d => bookedDates.includes(d));
                if (conflicts.length > 0) {
                    alert(`This property is booked/unavailable on: ${conflicts.join(", ")}`);
                    return;
                }
            }
        } catch (err: any) {
            console.error("Conflict check error:", err);
        }

        const calculated = calculatePrice();

        try {
            if (isAmstel) {
                const stdSubPropId = resolveSubPropertyId(manualForm.property, "Standard Cottage");
                const famSubPropId = resolveSubPropertyId(manualForm.property, "Family Cottage");

                if (amstelStandardCount > 0 && amstelFamilySelected) {
                    // BOTH Standard and Family Selected (split booking)
                    let stdRoomTotal = 0;
                    let famRoomTotal = 0;
                    const customRateSubmit = parseFloat(customBasePriceInput) || 0;
                    const hasCustomSubmit = customPriceEnabled && customBasePriceInput.trim() !== "" && !isNaN(customRateSubmit);

                    // Split guests
                    const stdCap = 2 * amstelStandardCount;
                    const famCap = 4;

                    const stdGuests = Math.min(stdCap, Math.max(1, manualForm.guests - 1));
                    const famGuests = Math.max(1, manualForm.guests - stdGuests);

                    let stdKids = 0;
                    let famKids = 0;
                    const stdExtraAdults = Math.max(0, stdGuests - stdCap);
                    const famExtraAdults = Math.max(0, famGuests - famCap);

                    let stdExtraAdultCharge = 0;
                    let stdExtraKidsCharge = 0;
                    let famExtraAdultCharge = 0;
                    let famExtraKidsCharge = 0;

                    if (isOneDay) {
                        const day = start.getDay();
                        const stdOneDayRates = getOneDayRates({
                            propertySlug: "amstel-nest",
                            subSlug: "Standard Cottage",
                            dayOfWeek: day,
                            mealPlan: dayMealPlan,
                        });
                        const famOneDayRates = getOneDayRates({
                            propertySlug: "amstel-nest",
                            subSlug: "Family Cottage",
                            dayOfWeek: day,
                            mealPlan: dayMealPlan,
                        });
                        stdRoomTotal = (hasCustomSubmit ? customRateSubmit : stdOneDayRates.basePrice) * amstelStandardCount;
                        famRoomTotal = hasCustomSubmit ? customRateSubmit : famOneDayRates.basePrice;

                        // Fill free base slots before splitting remaining kids
                        const stdFreeAdultSlots = Math.max(0, stdCap - stdGuests);
                        const famFreeAdultSlots = Math.max(0, famCap - famGuests);
                        let remKids = manualForm.kids;
                        const stdFreeKids = Math.min(remKids, stdFreeAdultSlots);
                        remKids -= stdFreeKids;
                        const famFreeKids = Math.min(remKids, famFreeAdultSlots);
                        remKids -= famFreeKids;
                        const stdOverflowKids = Math.round(remKids / 2);
                        const famOverflowKids = remKids - stdOverflowKids;
                        stdKids = stdFreeKids + stdOverflowKids;
                        famKids = famFreeKids + famOverflowKids;

                        const stdExtraKids = Math.max(0, stdKids - stdFreeAdultSlots);
                        const famExtraKids = Math.max(0, famKids - famFreeAdultSlots);

                        stdExtraAdultCharge = stdExtraAdults * stdOneDayRates.extraAdultPrice;
                        stdExtraKidsCharge = stdExtraKids * stdOneDayRates.kidsPrice;
                        famExtraAdultCharge = famExtraAdults * famOneDayRates.extraAdultPrice;
                        famExtraKidsCharge = famExtraKids * famOneDayRates.kidsPrice;
                    } else {
                        stdKids = Math.round(manualForm.kids / 2);
                        famKids = manualForm.kids - stdKids;

                        for (let i = 0; i < nights; i++) {
                            const currentDate = new Date(start);
                            currentDate.setDate(start.getDate() + i);
                            const day = currentDate.getDay();
                            const isWeekend = day === 0 || day === 5 || day === 6;
                            const isSaturday = day === 6;

                            const stdRates = getUnitRates(manualForm.property, "Standard Cottage", day, isWeekend, isSaturday, currentDate);
                            const famRates = getUnitRates(manualForm.property, "Family Cottage", day, isWeekend, isSaturday, currentDate);

                            stdRoomTotal += (hasCustomSubmit ? customRateSubmit : stdRates.basePrice) * amstelStandardCount;
                            famRoomTotal += hasCustomSubmit ? customRateSubmit : famRates.basePrice;

                            const stdCapN = stdRates.baseGuests * amstelStandardCount;
                            const famCapN = famRates.baseGuests;
                            const stdFreeKidsSlots = Math.max(0, stdCapN - stdGuests);
                            const famFreeKidsSlots = Math.max(0, famCapN - famGuests);

                            stdExtraAdultCharge += Math.max(0, stdGuests - stdCapN) * stdRates.extraAdultPrice;
                            stdExtraKidsCharge += Math.max(0, stdKids - stdFreeKidsSlots) * stdRates.kidsPrice;
                            famExtraAdultCharge += Math.max(0, famGuests - famCapN) * famRates.extraAdultPrice;
                            famExtraKidsCharge += Math.max(0, famKids - famFreeKidsSlots) * famRates.kidsPrice;
                        }
                    }

                    const stdPets = Math.round(manualForm.pets / 2);
                    const famPets = manualForm.pets - stdPets;

                    const stdDecorCharge = (manualDecoration ? DECORATION_PRICE : 0) + (isOneDay && manualMudBath ? manualMudBathPrice : 0);
                    const famDecorCharge = 0;

                    const stdRawBase = stdRoomTotal + stdExtraAdultCharge + stdExtraKidsCharge + stdDecorCharge;
                    const famRawBase = famRoomTotal + famExtraAdultCharge + famExtraKidsCharge + famDecorCharge;

                    // Split discounts equally
                    const couponAmt = manualAppliedCoupon ? (manualAppliedCoupon.discountType === "percentage" ? Math.round((stdRawBase + famRawBase) * manualAppliedCoupon.discountValue / 100) : manualAppliedCoupon.discountValue) : 0;
                    const totalDiscount = couponAmt + Math.round(manualDiscountAmount / 1.05);

                    const stdDiscount = Math.round(totalDiscount / 2);
                    const famDiscount = totalDiscount - stdDiscount;

                    // Direct base prices
                    const stdBasePrice = Math.max(0, stdRawBase - stdDiscount);
                    const famBasePrice = Math.max(0, famRawBase - famDiscount);

                    // Apply 5% GST directly
                    const stdGst = Math.round(stdBasePrice * 0.05);
                    const famGst = Math.round(famBasePrice * 0.05);

                    const stdTotal = stdBasePrice + stdGst + stdPets * 600;
                    const famTotal = famBasePrice + famGst + famPets * 600;

                    // Split advance equally
                    let stdAdvance = stdTotal;
                    let famAdvance = famTotal;
                    if (customSplitMode) {
                        const prepaidNum = parseInt(customPrepaid || '0');
                        stdAdvance = Math.round(prepaidNum / 2);
                        famAdvance = prepaidNum - stdAdvance;
                    }

                    const stdBalance = stdTotal - stdAdvance;
                    const famBalance = famTotal - famAdvance;

                    const regCount = parseInt(manualRegularCount) || 0;
                    const jCount = parseInt(manualJainCount) || 0;

                    const stdAddons: any[] = [];
                    const famAddons: any[] = [];

                    if (isOneDay) {
                        const stayTypeAddon = buildStayTypeAddon(dayMealPlan, false);
                        stdAddons.push(stayTypeAddon);
                        famAddons.push(stayTypeAddon);
                    }
                    if (manualDecoration) {
                        stdAddons.push({ name: 'Celebration Add-on', price: DECORATION_PRICE, cakeMessage: manualCakeMsg || '', occasion: manualOccasion });
                    }
                    if (manualMudBath) {
                        stdAddons.push({ name: 'Mud Bath', price: manualMudBathPrice, persons: manualMudBathPersons, duration: '1 hour', description: `Therapeutic mud bath for ${manualMudBathPersons} ${manualMudBathPersons === 1 ? 'person' : 'people'} (1 hour)` });
                    }
                    // Attach total food preference counts only to the standard cottage (first booking in split transaction)
                    if (!isOneDay || dayMealPlan === 'with_lunch') {
                        if (regCount > 0) stdAddons.push({ name: 'Food Preference', foodType: 'Regular', count: regCount });
                        if (jCount > 0) stdAddons.push({ name: 'Food Preference', foodType: 'Jain', count: jCount });
                    }

                    const commonPayload = {
                        customerName: manualForm.name,
                        customerPhone: manualForm.phone || "0000000000",
                        customerEmail: manualForm.email || null,
                        propertyId: propId,
                        checkInDate: checkInDateStr,
                        checkOutDate: checkOutDateStr,
                        securityDeposit: isCollab ? 0 : (manualForm.property.includes("Amstel") || manualForm.property.includes("Hill View") ? 2000 : 3000),
                        advancePaid: true,
                        advanceMethod: isCollab ? "Collab" : manualForm.paymentMethod,
                        source: isCollab ? "collab" : (isPropertyPortal ? "reception" : "admin"),
                        couponCode: manualAppliedCoupon?.code || null,
                        ...(isOneDay ? { stayType: "one_day" as const, extraPersonCharge: 0 } : {}),
                    };

                    await api.post("/bookings/staycation", {
                        ...commonPayload,
                        subPropertyId: stdSubPropId,
                        numGuests: manualForm.guests,
                        numKids: manualForm.kids || 0,
                        numPets: manualForm.pets || 0,
                        numCottages: amstelStandardCount,
                        nightlyRate: isCollab ? 0 : Math.round(stdRoomTotal / nights / amstelStandardCount),
                        totalAmount: isCollab ? 0 : stdTotal,
                        advanceAmount: isCollab ? 0 : stdAdvance,
                        balanceAmount: isCollab ? 0 : stdBalance,
                        basePrice: isCollab ? 0 : stdBasePrice,
                        extraAdultCharge: isCollab ? 0 : stdExtraAdultCharge,
                        extraKidsCharge: isCollab ? 0 : stdExtraKidsCharge,
                        gstAmount: isCollab ? 0 : stdGst,
                        discountAmount: isCollab ? 0 : stdDiscount,
                        addons: stdAddons.length > 0 ? stdAddons : null,
                    });

                    await api.post("/bookings/staycation", {
                        ...commonPayload,
                        subPropertyId: famSubPropId,
                        numGuests: manualForm.guests,
                        numKids: manualForm.kids || 0,
                        numPets: manualForm.pets || 0,
                        numCottages: 1,
                        nightlyRate: isCollab ? 0 : Math.round(famRoomTotal / nights),
                        totalAmount: isCollab ? 0 : famTotal,
                        advanceAmount: isCollab ? 0 : famAdvance,
                        balanceAmount: isCollab ? 0 : famBalance,
                        basePrice: isCollab ? 0 : famBasePrice,
                        extraAdultCharge: isCollab ? 0 : famExtraAdultCharge,
                        extraKidsCharge: isCollab ? 0 : famExtraKidsCharge,
                        gstAmount: isCollab ? 0 : famGst,
                        discountAmount: isCollab ? 0 : famDiscount,
                        addons: famAddons.length > 0 ? famAddons : null,
                    });
                } else if (amstelStandardCount > 0) {
                    // Standard Cottage ONLY
                    const stdAddons: any[] = [];
                    const regCount = parseInt(manualRegularCount) || 0;
                    const jCount = parseInt(manualJainCount) || 0;
                    if (isOneDay) {
                        stdAddons.push(buildStayTypeAddon(dayMealPlan, false));
                    }
                    if (manualDecoration) {
                        stdAddons.push({ name: 'Celebration Add-on', price: DECORATION_PRICE, cakeMessage: manualCakeMsg || '', occasion: manualOccasion });
                    }
                    if (!isOneDay || dayMealPlan === 'with_lunch') {
                        if (regCount > 0) stdAddons.push({ name: 'Food Preference', foodType: 'Regular', count: regCount });
                        if (jCount > 0) stdAddons.push({ name: 'Food Preference', foodType: 'Jain', count: jCount });
                    }

                    const commonPayload = {
                        customerName: manualForm.name,
                        customerPhone: manualForm.phone || "0000000000",
                        customerEmail: manualForm.email || null,
                        propertyId: propId,
                        checkInDate: checkInDateStr,
                        checkOutDate: checkOutDateStr,
                        securityDeposit: isCollab ? 0 : (manualForm.property.includes("Amstel") || manualForm.property.includes("Hill View") ? 2000 : 3000),
                        advancePaid: true,
                        advanceMethod: isCollab ? "Collab" : manualForm.paymentMethod,
                        source: isCollab ? "collab" : (isPropertyPortal ? "reception" : "admin"),
                        couponCode: manualAppliedCoupon?.code || null,
                        ...(isOneDay ? { stayType: "one_day" as const, extraPersonCharge: 0 } : {}),
                    };

                    await api.post("/bookings/staycation", {
                        ...commonPayload,
                        subPropertyId: stdSubPropId,
                        numGuests: manualForm.guests,
                        numKids: manualForm.kids || 0,
                        numPets: manualForm.pets || 0,
                        numCottages: amstelStandardCount,
                        nightlyRate: isCollab ? 0 : Math.round(calculated.nightlyRoomRate / amstelStandardCount),
                        totalAmount: isCollab ? 0 : calculated.totalAmount,
                        advanceAmount: isCollab ? 0 : (customSplitMode ? parseInt(customPrepaid || '0') : calculated.totalAmount),
                        balanceAmount: isCollab ? 0 : (customSplitMode ? parseInt(customBalance || '0') : 0),
                        basePrice: isCollab ? 0 : calculated.basePrice,
                        extraAdultCharge: isCollab ? 0 : calculated.extraAdultCharge,
                        extraKidsCharge: isCollab ? 0 : calculated.extraKidsCharge,
                        gstAmount: isCollab ? 0 : calculated.gstAmount,
                        discountAmount: isCollab ? 0 : manualDiscountAmount,
                        addons: stdAddons.length > 0 ? stdAddons : null,
                    });
                } else if (amstelFamilySelected) {
                    // Family Cottage ONLY
                    const famAddons: any[] = [];
                    const regCount = parseInt(manualRegularCount) || 0;
                    const jCount = parseInt(manualJainCount) || 0;
                    if (isOneDay) {
                        famAddons.push(buildStayTypeAddon(dayMealPlan, false));
                    }
                    if (manualDecoration) {
                        famAddons.push({ name: 'Celebration Add-on', price: DECORATION_PRICE, cakeMessage: manualCakeMsg || '', occasion: manualOccasion });
                    }
                    if (!isOneDay || dayMealPlan === 'with_lunch') {
                        if (regCount > 0) famAddons.push({ name: 'Food Preference', foodType: 'Regular', count: regCount });
                        if (jCount > 0) famAddons.push({ name: 'Food Preference', foodType: 'Jain', count: jCount });
                    }

                    const commonPayload = {
                        customerName: manualForm.name,
                        customerPhone: manualForm.phone || "0000000000",
                        customerEmail: manualForm.email || null,
                        propertyId: propId,
                        checkInDate: checkInDateStr,
                        checkOutDate: checkOutDateStr,
                        securityDeposit: isCollab ? 0 : (manualForm.property.includes("Amstel") || manualForm.property.includes("Hill View") ? 2000 : 3000),
                        advancePaid: true,
                        advanceMethod: isCollab ? "Collab" : manualForm.paymentMethod,
                        source: isCollab ? "collab" : (isPropertyPortal ? "reception" : "admin"),
                        couponCode: manualAppliedCoupon?.code || null,
                        ...(isOneDay ? { stayType: "one_day" as const, extraPersonCharge: 0 } : {}),
                    };

                    await api.post("/bookings/staycation", {
                        ...commonPayload,
                        subPropertyId: famSubPropId,
                        numGuests: manualForm.guests,
                        numKids: manualForm.kids || 0,
                        numPets: manualForm.pets || 0,
                        numCottages: 1,
                        nightlyRate: isCollab ? 0 : calculated.nightlyRoomRate,
                        totalAmount: isCollab ? 0 : calculated.totalAmount,
                        advanceAmount: isCollab ? 0 : (customSplitMode ? parseInt(customPrepaid || '0') : calculated.totalAmount),
                        balanceAmount: isCollab ? 0 : (customSplitMode ? parseInt(customBalance || '0') : 0),
                        basePrice: isCollab ? 0 : calculated.basePrice,
                        extraAdultCharge: isCollab ? 0 : calculated.extraAdultCharge,
                        extraKidsCharge: isCollab ? 0 : calculated.extraKidsCharge,
                        gstAmount: isCollab ? 0 : calculated.gstAmount,
                        discountAmount: isCollab ? 0 : manualDiscountAmount,
                        addons: famAddons.length > 0 ? famAddons : null,
                    });
                }

            } else if (isAmbrose) {
                if (isOneDay) {
                    const numVillas = selectedAmbroseVillas.length;
                    const customRateSubmit = parseFloat(customBasePriceInput) || 0;
                    const hasCustomSubmit = customPriceEnabled && customBasePriceInput.trim() !== "" && !isNaN(customRateSubmit);

                    const alloc = allocateAmbroseOneDayGuests({
                        villas: selectedAmbroseVillas,
                        totalAdults: manualForm.guests,
                        totalKids: manualForm.kids,
                        dayOfWeek: start.getDay(),
                        mealPlan: dayMealPlan,
                        liveRatesByVilla: buildAmbroseLiveRatesByVilla(),
                        customUnitBasePrice: hasCustomSubmit ? customRateSubmit : undefined,
                    });

                    let petsLeft = manualForm.pets;
                    const villaPets: Record<string, number> = {};
                    selectedAmbroseVillas.forEach((v, idx) => {
                        if (idx === numVillas - 1) {
                            villaPets[v] = Math.max(0, petsLeft);
                        } else {
                            const p = Math.round(manualForm.pets / numVillas);
                            villaPets[v] = p;
                            petsLeft -= p;
                        }
                    });

                    const villaRawBases: Record<string, number> = {};
                    alloc.perVilla.forEach((item, idx) => {
                        const decorChargeV = (idx === 0 && manualDecoration) ? DECORATION_PRICE : 0;
                        const mudBathChargeV = (idx === 0 && manualMudBath) ? manualMudBathPrice : 0;
                        villaRawBases[item.villaName] = item.roomTotal + item.extraAdultCharge + item.extraKidsCharge + decorChargeV + mudBathChargeV;
                    });

                    const totalRawBase = Object.values(villaRawBases).reduce((s, val) => s + val, 0);
                    const couponAmt = manualAppliedCoupon
                        ? (manualAppliedCoupon.discountType === "percentage"
                            ? Math.round(totalRawBase * manualAppliedCoupon.discountValue / 100)
                            : manualAppliedCoupon.discountValue)
                        : 0;
                    const totalDiscount = couponAmt + Math.round(manualDiscountAmount / 1.05);

                    let discountLeft = totalDiscount;
                    const villaDiscounts: Record<string, number> = {};
                    selectedAmbroseVillas.forEach((v, idx) => {
                        if (idx === numVillas - 1) {
                            villaDiscounts[v] = Math.max(0, discountLeft);
                        } else {
                            const d = Math.round(totalDiscount / numVillas);
                            villaDiscounts[v] = d;
                            discountLeft -= d;
                        }
                    });

                    const villaBasePrices: Record<string, number> = {};
                    const villaGsts: Record<string, number> = {};
                    const villaTotals: Record<string, number> = {};
                    selectedAmbroseVillas.forEach(v => {
                        villaBasePrices[v] = Math.max(0, villaRawBases[v] - villaDiscounts[v]);
                        villaGsts[v] = Math.round(villaBasePrices[v] * 0.05);
                        villaTotals[v] = villaBasePrices[v] + villaGsts[v] + villaPets[v] * 600;
                    });

                    const grandCombinedTotal = Object.values(villaTotals).reduce((s, val) => s + val, 0);
                    let advanceLeft = customSplitMode ? parseInt(customPrepaid || '0') : grandCombinedTotal;
                    const villaAdvances: Record<string, number> = {};
                    selectedAmbroseVillas.forEach((v, idx) => {
                        if (idx === numVillas - 1) {
                            villaAdvances[v] = Math.max(0, advanceLeft);
                        } else {
                            const adv = customSplitMode ? Math.round(parseInt(customPrepaid || '0') / numVillas) : villaTotals[v];
                            villaAdvances[v] = adv;
                            advanceLeft -= adv;
                        }
                    });

                    const commonPayload = {
                        customerName: manualForm.name,
                        customerPhone: manualForm.phone || "0000000000",
                        customerEmail: manualForm.email || null,
                        propertyId: propId,
                        checkInDate: checkInDateStr,
                        checkOutDate: checkOutDateStr,
                        securityDeposit: isCollab ? 0 : (manualForm.property.includes("Amstel") || manualForm.property.includes("Hill View") ? 2000 : 3000),
                        advancePaid: true,
                        advanceMethod: isCollab ? "Collab" : manualForm.paymentMethod,
                        source: isCollab ? "collab" : (isPropertyPortal ? "reception" : "admin"),
                        couponCode: manualAppliedCoupon?.code || null,
                        stayType: "one_day" as const,
                        extraPersonCharge: 0,
                    };

                    const firstFoodVilla = selectedAmbroseVillas.find(v => isBamboosaIdentifier(v) || dayMealPlan === 'with_lunch');

                    for (let idx = 0; idx < alloc.perVilla.length; idx++) {
                        const item = alloc.perVilla[idx];
                        const v = item.villaName;
                        const subPropId = resolveSubPropertyId(manualForm.property, v);
                        const villaIsBamboosa = isBamboosaIdentifier(v);
                        const villaAddons: any[] = [
                            buildStayTypeAddon(villaIsBamboosa ? 'with_lunch' : dayMealPlan, villaIsBamboosa),
                        ];
                        if (idx === 0 && manualDecoration) {
                            villaAddons.push({ name: 'Celebration Add-on', price: DECORATION_PRICE, cakeMessage: manualCakeMsg || '', occasion: manualOccasion });
                        }
                        if (idx === 0 && manualMudBath) {
                            villaAddons.push({ name: 'Mud Bath', price: manualMudBathPrice, persons: manualMudBathPersons, duration: '1 hour', description: `Therapeutic mud bath for ${manualMudBathPersons} ${manualMudBathPersons === 1 ? 'person' : 'people'} (1 hour)` });
                        }
                        if (v === firstFoodVilla) {
                            const regCount = parseInt(manualRegularCount) || 0;
                            const jCount = parseInt(manualJainCount) || 0;
                            if (regCount > 0) villaAddons.push({ name: 'Food Preference', foodType: 'Regular', count: regCount });
                            if (jCount > 0) villaAddons.push({ name: 'Food Preference', foodType: 'Jain', count: jCount });
                        }

                        await api.post("/bookings/staycation", {
                            ...commonPayload,
                            subPropertyId: subPropId,
                            numGuests: manualForm.guests,
                            numKids: manualForm.kids || 0,
                            numPets: manualForm.pets || 0,
                            numCottages: 1,
                            nightlyRate: isCollab ? 0 : Math.round(item.roomTotal),
                            totalAmount: isCollab ? 0 : villaTotals[v],
                            advanceAmount: isCollab ? 0 : villaAdvances[v],
                            balanceAmount: isCollab ? 0 : (villaTotals[v] - villaAdvances[v]),
                            basePrice: isCollab ? 0 : villaBasePrices[v],
                            extraAdultCharge: isCollab ? 0 : item.extraAdultCharge,
                            extraKidsCharge: isCollab ? 0 : item.extraKidsCharge,
                            gstAmount: isCollab ? 0 : villaGsts[v],
                            discountAmount: isCollab ? 0 : villaDiscounts[v],
                            addons: villaAddons,
                        });
                    }
                } else {
                // Ambrose (handles 1 or more villas)
                const numVillas = selectedAmbroseVillas.length;
                const customRateSubmit = parseFloat(customBasePriceInput) || 0;
                const hasCustomSubmit = customPriceEnabled && customBasePriceInput.trim() !== "" && !isNaN(customRateSubmit);

                // Distribute guests, kids, pets, food counts
                let guestsLeft = manualForm.guests;
                let kidsLeft = manualForm.kids;
                let petsLeft = manualForm.pets;
                let regLeft = parseInt(manualRegularCount) || 0;
                let jainLeft = parseInt(manualJainCount) || 0;

                const villaGuests: Record<string, number> = {};
                const villaKids: Record<string, number> = {};
                const villaPets: Record<string, number> = {};
                const villaReg: Record<string, number> = {};
                const villaJain: Record<string, number> = {};

                selectedAmbroseVillas.forEach((v, idx) => {
                    if (idx === numVillas - 1) {
                        villaGuests[v] = Math.max(1, guestsLeft);
                        villaKids[v] = Math.max(0, kidsLeft);
                        villaPets[v] = Math.max(0, petsLeft);
                        villaReg[v] = Math.max(0, regLeft);
                        villaJain[v] = Math.max(0, jainLeft);
                    } else {
                        const g = Math.max(1, Math.round(manualForm.guests / numVillas));
                        const k = Math.round(manualForm.kids / numVillas);
                        const p = Math.round(manualForm.pets / numVillas);
                        const r = Math.round((parseInt(manualRegularCount) || 0) / numVillas);
                        const j = Math.round((parseInt(manualJainCount) || 0) / numVillas);

                        villaGuests[v] = g;
                        villaKids[v] = k;
                        villaPets[v] = p;
                        villaReg[v] = r;
                        villaJain[v] = j;

                        guestsLeft -= g;
                        kidsLeft -= k;
                        petsLeft -= p;
                        regLeft -= r;
                        jainLeft -= j;
                    }
                });

                // Calculate per-night room & extra-guest charges for each villa (matches calculatePrice preview)
                const roomTotals: Record<string, number> = {};
                const villaExtraAdultCharges: Record<string, number> = {};
                const villaExtraKidsCharges: Record<string, number> = {};
                const villaRawBases: Record<string, number> = {};

                selectedAmbroseVillas.forEach((v, idx) => {
                    const guestsV = villaGuests[v];
                    const kidsV = villaKids[v];
                    let roomTotalV = 0;
                    let extraAdultChargeV = 0;
                    let extraKidsChargeV = 0;

                    for (let i = 0; i < nights; i++) {
                        const currentDate = new Date(start);
                        currentDate.setDate(start.getDate() + i);
                        const day = currentDate.getDay();
                        const isWeekend = day === 0 || day === 5 || day === 6;
                        const isSaturday = day === 6;
                        const rates = getUnitRates(manualForm.property, v, day, isWeekend, isSaturday, currentDate);

                        roomTotalV += hasCustomSubmit ? customRateSubmit : rates.basePrice;

                        const extraAdultsN = Math.max(0, guestsV - rates.baseGuests);
                        const freeKidsSlotsN = Math.max(0, rates.baseGuests - guestsV);
                        const extraKidsN = Math.max(0, kidsV - freeKidsSlotsN);

                        extraAdultChargeV += extraAdultsN * rates.extraAdultPrice;
                        extraKidsChargeV += extraKidsN * rates.kidsPrice;
                    }

                    roomTotals[v] = roomTotalV;
                    villaExtraAdultCharges[v] = extraAdultChargeV;
                    villaExtraKidsCharges[v] = extraKidsChargeV;

                    const decorChargeV = (idx === 0 && manualDecoration) ? DECORATION_PRICE : 0;
                    const mudBathChargeV = (idx === 0 && manualMudBath) ? manualMudBathPrice : 0;

                    villaRawBases[v] = roomTotalV + extraAdultChargeV + extraKidsChargeV + decorChargeV + mudBathChargeV;
                });

                const totalRawBase = Object.values(villaRawBases).reduce((s, val) => s + val, 0);
                const preDiscountTotal = Math.round(totalRawBase) + Math.round(Math.round(totalRawBase) * 0.05);

                const couponAmt = manualAppliedCoupon
                    ? (manualAppliedCoupon.discountType === "percentage"
                        ? Math.round(preDiscountTotal * manualAppliedCoupon.discountValue / 100)
                        : Number(manualAppliedCoupon.discountValue))
                    : 0;
                const totalDiscount = couponAmt + manualDiscountAmount;

                let discountLeft = totalDiscount;
                const villaDiscounts: Record<string, number> = {};
                selectedAmbroseVillas.forEach((v, idx) => {
                    if (idx === numVillas - 1) {
                        villaDiscounts[v] = Math.max(0, discountLeft);
                    } else {
                        const weight = totalRawBase > 0 ? (villaRawBases[v] / totalRawBase) : (1 / numVillas);
                        const d = Math.round(totalDiscount * weight);
                        villaDiscounts[v] = d;
                        discountLeft -= d;
                    }
                });

                // Base, GST, and totals for each villa (matches calculatePrice preview)
                const villaBasePrices: Record<string, number> = {};
                const villaGsts: Record<string, number> = {};
                const villaTotals: Record<string, number> = {};

                selectedAmbroseVillas.forEach(v => {
                    const vBaseBeforeCoupon = Math.round(villaRawBases[v]);
                    const vPreDiscount = vBaseBeforeCoupon + Math.round(vBaseBeforeCoupon * 0.05);
                    const vAfterDiscount = Math.max(0, vPreDiscount - villaDiscounts[v]);
                    villaBasePrices[v] = Math.round(vAfterDiscount / 1.05);
                    villaGsts[v] = vAfterDiscount - villaBasePrices[v];
                    villaTotals[v] = Math.round((villaBasePrices[v] + villaGsts[v] + villaPets[v] * 600) / 10) * 10;
                });

                const grandCombinedTotal = Object.values(villaTotals).reduce((s, val) => s + val, 0);

                let advanceLeft = customSplitMode ? parseInt(customPrepaid || '0') : grandCombinedTotal;
                const villaAdvances: Record<string, number> = {};
                selectedAmbroseVillas.forEach((v, idx) => {
                    if (idx === numVillas - 1) {
                        villaAdvances[v] = Math.max(0, advanceLeft);
                    } else {
                        const adv = customSplitMode ? Math.round(parseInt(customPrepaid || '0') / numVillas) : villaTotals[v];
                        villaAdvances[v] = adv;
                        advanceLeft -= adv;
                    }
                });

                const commonPayload = {
                    customerName: manualForm.name,
                    customerPhone: manualForm.phone || "0000000000",
                    customerEmail: manualForm.email || null,
                    propertyId: propId,
                    checkInDate: checkInDateStr,
                    checkOutDate: checkOutDateStr,
                    securityDeposit: isCollab ? 0 : (manualForm.property.includes("Amstel") || manualForm.property.includes("Hill View") ? 2000 : 3000),
                    advancePaid: true,
                    advanceMethod: isCollab ? "Collab" : manualForm.paymentMethod,
                    source: isCollab ? "collab" : (isPropertyPortal ? "reception" : "admin"),
                    couponCode: manualAppliedCoupon?.code || null,
                };

                for (const v of selectedAmbroseVillas) {
                    const subPropId = resolveSubPropertyId(manualForm.property, v);
                    const villaAddons: any[] = [];
                    const isFirstVilla = selectedAmbroseVillas.indexOf(v) === 0;
                    if (isFirstVilla && manualDecoration) {
                        villaAddons.push({ name: 'Celebration Add-on', price: DECORATION_PRICE, cakeMessage: manualCakeMsg || '', occasion: manualOccasion });
                    }
                    if (isFirstVilla && manualMudBath) {
                        villaAddons.push({ name: 'Mud Bath', price: manualMudBathPrice, persons: manualMudBathPersons, duration: '1 hour', description: `Therapeutic mud bath for ${manualMudBathPersons} ${manualMudBathPersons === 1 ? 'person' : 'people'} (1 hour)` });
                    }
                    // Attach total food preference counts only to the first villa booking (to avoid duplicating/inflating total counts in chef portal)
                    if (isFirstVilla) {
                        const regCount = parseInt(manualRegularCount) || 0;
                        const jCount = parseInt(manualJainCount) || 0;
                        if (regCount > 0) villaAddons.push({ name: 'Food Preference', foodType: 'Regular', count: regCount });
                        if (jCount > 0) villaAddons.push({ name: 'Food Preference', foodType: 'Jain', count: jCount });
                    }

                    const basePrice = villaBasePrices[v];
                    const extraAdultCharge = villaExtraAdultCharges[v];
                    const extraKidsCharge = villaExtraKidsCharges[v];

                    await api.post("/bookings/staycation", {
                        ...commonPayload,
                        subPropertyId: subPropId,
                        numGuests: manualForm.guests,
                        numKids: manualForm.kids || 0,
                        numPets: manualForm.pets || 0,
                        numCottages: 1,
                        nightlyRate: isCollab ? 0 : Math.round(roomTotals[v] / nights),
                        totalAmount: isCollab ? 0 : villaTotals[v],
                        advanceAmount: isCollab ? 0 : villaAdvances[v],
                        balanceAmount: isCollab ? 0 : (villaTotals[v] - villaAdvances[v]),
                        basePrice: isCollab ? 0 : basePrice,
                        extraAdultCharge: isCollab ? 0 : extraAdultCharge,
                        extraKidsCharge: isCollab ? 0 : extraKidsCharge,
                        gstAmount: isCollab ? 0 : villaGsts[v],
                        discountAmount: isCollab ? 0 : villaDiscounts[v],
                        addons: villaAddons.length > 0 ? villaAddons : null,
                    });
                }
                }
            } else if (isAmara) {
                const coupleSubPropId = resolveSubPropertyId(manualForm.property, "Couple Room");
                const familySubPropId = resolveSubPropertyId(manualForm.property, "Family Room");
                const amaraAddons: any[] = [];
                if (isOneDay) {
                    amaraAddons.push(buildStayTypeAddon("without_food", false));
                }
                if (manualDecoration) {
                    amaraAddons.push({ name: 'Celebration Add-on', price: DECORATION_PRICE, cakeMessage: manualCakeMsg || '', occasion: manualOccasion });
                }
                const amaraFamilySplitAddons = isOneDay ? [buildStayTypeAddon("without_food", false)] : null;

                const totalRooms = Math.max(1, amaraCoupleCount + amaraFamilyCount);
                const commonPayload = {
                    customerName: manualForm.name,
                    customerPhone: manualForm.phone || "0000000000",
                    customerEmail: manualForm.email || null,
                    propertyId: propId,
                    checkInDate: checkInDateStr,
                    checkOutDate: checkOutDateStr,
                    advancePaid: true,
                    advanceMethod: isCollab ? "Collab" : manualForm.paymentMethod,
                    source: isCollab ? "collab" : (isPropertyPortal ? "reception" : "admin"),
                    couponCode: manualAppliedCoupon?.code || null,
                    ...(isOneDay ? { stayType: "one_day" as const, extraPersonCharge: 0 } : {}),
                };

                if (amaraCoupleCount > 0 && amaraFamilyCount > 0) {
                    const totalAdv = customSplitMode ? parseInt(customPrepaid || '0') : calculated.totalAmount;
                    const coupleWeight = amaraCoupleCount / totalRooms;
                    const coupleTotal = isCollab ? 0 : Math.round((calculated.totalAmount * coupleWeight) / 10) * 10;
                    const familyTotal = isCollab ? 0 : Math.max(0, calculated.totalAmount - coupleTotal);
                    const coupleAdv = isCollab ? 0 : Math.min(coupleTotal, Math.round((totalAdv * coupleWeight) / 10) * 10);
                    const familyAdv = isCollab ? 0 : Math.max(0, totalAdv - coupleAdv);
                    const coupleGuests = Math.min(amaraCoupleCount * 3, Math.max(amaraCoupleCount * 2, Math.round(manualForm.guests * coupleWeight)));
                    const familyGuests = Math.max(0, manualForm.guests - coupleGuests);
                    const coupleKids = Math.round(manualForm.kids * coupleWeight);
                    const familyKids = Math.max(0, manualForm.kids - coupleKids);

                    await api.post("/bookings/staycation", {
                        ...commonPayload,
                        subPropertyId: coupleSubPropId,
                        numGuests: coupleGuests,
                        numKids: coupleKids,
                        numPets: manualForm.pets || 0,
                        numCottages: amaraCoupleCount,
                        nightlyRate: isCollab ? 0 : calculated.nightlyRoomRate,
                        totalAmount: coupleTotal,
                        advanceAmount: coupleAdv,
                        balanceAmount: Math.max(0, coupleTotal - coupleAdv),
                        securityDeposit: isCollab ? 0 : 2000 * amaraCoupleCount,
                        basePrice: isCollab ? 0 : Math.round(coupleTotal / 1.05),
                        extraAdultCharge: 0,
                        extraKidsCharge: 0,
                        gstAmount: isCollab ? 0 : coupleTotal - Math.round(coupleTotal / 1.05),
                        discountAmount: isCollab ? 0 : Math.round(manualDiscountAmount * coupleWeight),
                        addons: amaraAddons.length > 0 ? amaraAddons : null,
                    });

                    await api.post("/bookings/staycation", {
                        ...commonPayload,
                        subPropertyId: familySubPropId,
                        numGuests: familyGuests,
                        numKids: familyKids,
                        numPets: 0,
                        numCottages: amaraFamilyCount,
                        nightlyRate: isCollab ? 0 : calculated.nightlyRoomRate,
                        totalAmount: familyTotal,
                        advanceAmount: familyAdv,
                        balanceAmount: Math.max(0, familyTotal - familyAdv),
                        securityDeposit: isCollab ? 0 : 2000 * amaraFamilyCount,
                        basePrice: isCollab ? 0 : Math.round(familyTotal / 1.05),
                        extraAdultCharge: 0,
                        extraKidsCharge: 0,
                        gstAmount: isCollab ? 0 : familyTotal - Math.round(familyTotal / 1.05),
                        discountAmount: isCollab ? 0 : Math.max(0, manualDiscountAmount - Math.round(manualDiscountAmount * coupleWeight)),
                        addons: amaraFamilySplitAddons,
                    });
                } else {
                    const isFam = amaraFamilyCount > 0;
                    const roomCount = isFam ? amaraFamilyCount : amaraCoupleCount;
                    await api.post("/bookings/staycation", {
                        ...commonPayload,
                        subPropertyId: isFam ? familySubPropId : coupleSubPropId,
                        numGuests: manualForm.guests,
                        numKids: manualForm.kids || 0,
                        numPets: manualForm.pets || 0,
                        numCottages: roomCount,
                        nightlyRate: isCollab ? 0 : calculated.nightlyRoomRate,
                        totalAmount: isCollab ? 0 : calculated.totalAmount,
                        advanceAmount: isCollab ? 0 : (customSplitMode ? parseInt(customPrepaid || '0') : calculated.totalAmount),
                        balanceAmount: isCollab ? 0 : (customSplitMode ? parseInt(customBalance || '0') : 0),
                        securityDeposit: isCollab ? 0 : 2000 * roomCount,
                        basePrice: isCollab ? 0 : calculated.basePrice,
                        extraAdultCharge: 0,
                        extraKidsCharge: 0,
                        gstAmount: isCollab ? 0 : calculated.gstAmount,
                        discountAmount: isCollab ? 0 : manualDiscountAmount,
                        addons: amaraAddons.length > 0 ? amaraAddons : null,
                    });
                }
            } else {
                // Standalone villas (Hill View, Mount View, La Paraiso, Heavenly Villa)
                const bookingAddons: any[] = [];
                if (isOneDay) {
                    bookingAddons.push(buildStayTypeAddon("without_food", false));
                }
                if (manualDecoration) {
                    bookingAddons.push({ name: 'Celebration Add-on', price: DECORATION_PRICE, cakeMessage: manualCakeMsg || '', occasion: manualOccasion });
                }
                if (manualMudBath && isAmbroseOrAmstel) {
                    bookingAddons.push({ name: 'Mud Bath', price: manualMudBathPrice, persons: manualMudBathPersons, duration: '1 hour', description: `Therapeutic mud bath for ${manualMudBathPersons} ${manualMudBathPersons === 1 ? 'person' : 'people'} (1 hour)` });
                }

                await api.post("/bookings/staycation", {
                    customerName: manualForm.name,
                    customerPhone: manualForm.phone || "0000000000",
                    customerEmail: manualForm.email || null,
                    propertyId: propId,
                    subPropertyId: null,
                    numGuests: manualForm.guests,
                    numKids: manualForm.kids || 0,
                    numPets: manualForm.pets || 0,
                    numCottages: 1,
                    checkInDate: checkInDateStr,
                    checkOutDate: checkOutDateStr,
                    ...(isOneDay ? { stayType: "one_day" as const, extraPersonCharge: 0 } : {}),
                    nightlyRate: isCollab ? 0 : calculated.nightlyRoomRate,
                    totalAmount: isCollab ? 0 : calculated.totalAmount,
                    advanceAmount: isCollab ? 0 : (customSplitMode ? parseInt(customPrepaid || '0') : calculated.totalAmount),
                    balanceAmount: isCollab ? 0 : (customSplitMode ? parseInt(customBalance || '0') : 0),
                    securityDeposit: isCollab ? 0 : (manualForm.property.includes("Amstel") || manualForm.property.includes("Hill View") ? 2000 : 3000),
                    basePrice: isCollab ? 0 : calculated.basePrice,
                    extraAdultCharge: isCollab ? 0 : calculated.extraAdultCharge,
                    extraKidsCharge: isCollab ? 0 : calculated.extraKidsCharge,
                    gstAmount: isCollab ? 0 : calculated.gstAmount,
                    advancePaid: true,
                    advanceMethod: isCollab ? "Collab" : manualForm.paymentMethod,
                    source: isCollab ? "collab" : (isPropertyPortal ? "reception" : "admin"),
                    couponCode: manualAppliedCoupon?.code || null,
                    discountAmount: isCollab ? 0 : manualDiscountAmount,
                    addons: bookingAddons.length > 0 ? bookingAddons : null,
                });
            }

            onSuccess();
            onClose();

            // Reset forms
            setManualForm({
                name: "",
                guests: 2,
                kids: 0,
                pets: 0,
                phone: "",
                email: "",
                checkInDate: new Date(),
                checkOutDate: new Date(new Date().setDate(new Date().getDate() + 1)),
                property: properties[0] || "Hill View",
                villa: (properties[0] || "").includes("Amstel") ? "Standard Cottage" : "TAKE-1",
                paymentMethod: "Cash"
            });
            setSelectedAmbroseVillas([]);
            setAmstelStandardCount(1);
            setAmstelFamilySelected(false);
            setCustomSplitMode(false);
            setCustomPrepaid("");
            setCustomBalance("");
            setManualDecoration(false);
            setManualCakeMsg("");
            setManualMudBath(false);
            setManualMudBathPersons(1);
            setManualOccasion("Birthday");
            setManualRegularCount("0");
            setManualJainCount("0");
            setManualCouponCode("");
            setManualAppliedCoupon(null);
            setManualCouponError("");
            setManualDiscountAmount(0);
            setStayType('night');
            setDayMealPlan('with_lunch');

            alert("Manual booking created successfully!");

        } catch (err: any) {
            alert(err?.message || err?.error || "Failed to create manual booking");
        }
    };

    if (!isOpen) return null;

    const calcResult = calculatePrice();

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm px-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
                <div className="flex flex-shrink-0 items-center justify-between p-5 border-b border-slate-100 bg-slate-50">
                    <div>
                        <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                            <Plus className={isCollab ? "text-amber-500" : "text-purple-600"} size={20} />
                            {isCollab ? "Add Collab Booking" : "Add Manual Booking"}
                        </h3>
                        <p className="text-xs font-medium text-slate-500 mt-0.5">
                            {isCollab ? "Collaboration Booking — ₹0 pricing applied." : "Full 100% payment collection required."}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-lg transition-colors bg-white shadow-sm"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6">
                    {/* Guest Details */}
                    <div className="space-y-4">
                        <h4 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2">Guest Details</h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Guest Name</label>
                                <div className="relative">
                                    <UserIcon size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input type="text" value={manualForm.name} onChange={e => setManualForm({ ...manualForm, name: e.target.value })} className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 pl-9 pr-3 text-sm focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500" placeholder="e.g. Rahul Sharma" />
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Phone (Optional)</label>
                                <div className="relative">
                                    <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input type="tel" value={manualForm.phone} onChange={e => setManualForm({ ...manualForm, phone: e.target.value })} className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 pl-9 pr-3 text-sm focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500" placeholder="+91" />
                                </div>
                            </div>
                            <div className="space-y-1.5 sm:col-span-2">
                                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Email (Optional)</label>
                                <div className="relative">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></svg>
                                    <input type="email" value={manualForm.email} onChange={e => setManualForm({ ...manualForm, email: e.target.value })} className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 pl-9 pr-3 text-sm focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500" placeholder="guest@example.com" />
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Adults</label>
                                <div className="flex items-center gap-2">
                                    <Users size={14} className="text-slate-400" />
                                    <button type="button" onClick={() => setManualForm({ ...manualForm, guests: Math.max(1, manualForm.guests - 1) })} className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-lg flex items-center justify-center transition-colors border border-slate-200">−</button>
                                    <span className="w-10 text-center text-sm font-bold text-slate-800">{manualForm.guests}</span>
                                    <button type="button" onClick={() => setManualForm({ ...manualForm, guests: Math.min(100, manualForm.guests + 1) })} className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-lg flex items-center justify-center transition-colors border border-slate-200">+</button>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                                    {stayType === 'one_day'
                                        ? `Kids (5–12 yrs) — ₹${
                                            manualForm.property.includes('Hill View') ? '400'
                                            : manualForm.property.includes('Amara') ? '800'
                                            : (isAmbrose && hasBamboosaSelected && !hasNonBamboosaVilla) ? '1,000'
                                            : '500'
                                          }/kid`
                                        : `Kids (5–12 yrs) — ₹${manualForm.property.includes('Hill View') ? '400' : manualForm.property.includes('Mount View') ? '500' : manualForm.property.includes('Heavenly') ? '500' : (manualForm.property.includes('La Paraiso') || manualForm.property.includes('Amara')) ? '800' : '1,000'}/kid/night`
                                    }
                                </label>
                                <div className="flex items-center gap-2">
                                    <button type="button" onClick={() => setManualForm({ ...manualForm, kids: Math.max(0, manualForm.kids - 1) })} className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-lg flex items-center justify-center transition-colors border border-slate-200">−</button>
                                    <span className="w-10 text-center text-sm font-bold text-slate-800">{manualForm.kids}</span>
                                    <button type="button" onClick={() => setManualForm({ ...manualForm, kids: Math.min(100, manualForm.kids + 1) })} className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-lg flex items-center justify-center transition-colors border border-slate-200">+</button>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">{manualForm.property.includes('Amara') ? 'Pets (₹500/pet/trip)' : 'Pets (₹600/pet/trip)'}</label>
                                <div className="relative">
                                    <input type="text" inputMode="numeric" value={manualForm.pets} onChange={e => { const val = e.target.value.replace(/[^0-9]/g, ''); setManualForm({ ...manualForm, pets: Math.min(3, parseInt(val) || 0) }); }} className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500" placeholder="Max 3" />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Booking Details */}
                    <div className="space-y-4">
                        <h4 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2">Booking Info</h4>
                        <div className="space-y-1.5">
                            <label className="text-[13px] font-bold text-slate-600 uppercase tracking-wider">Stay Type</label>
                            <div className="bg-slate-100 rounded-lg p-1.5 flex gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setStayType('night');
                                        setManualForm(prev => {
                                            const ciMid = new Date(prev.checkInDate.getFullYear(), prev.checkInDate.getMonth(), prev.checkInDate.getDate());
                                            const coMid = new Date(prev.checkOutDate.getFullYear(), prev.checkOutDate.getMonth(), prev.checkOutDate.getDate());
                                            if (coMid.getTime() <= ciMid.getTime()) {
                                                const nextYmd = addDaysToYmd(formatYmdLocal(ciMid), 1);
                                                return { ...prev, checkInDate: ciMid, checkOutDate: new Date(`${nextYmd}T00:00:00`) };
                                            }
                                            return prev;
                                        });
                                    }}
                                    className={`flex-1 py-2.5 text-[13.5px] font-bold rounded-md transition-all ${stayType === 'night' ? 'bg-white shadow text-purple-700' : 'text-slate-500 hover:text-slate-700'}`}
                                >
                                    Night Stay
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setStayType('one_day');
                                        setDayMealPlan('with_lunch');
                                        setManualForm(prev => {
                                            const ciMid = new Date(prev.checkInDate.getFullYear(), prev.checkInDate.getMonth(), prev.checkInDate.getDate());
                                            return { ...prev, checkInDate: ciMid, checkOutDate: ciMid };
                                        });
                                    }}
                                    className={`flex-1 py-2.5 text-[13.5px] font-bold rounded-md transition-all ${stayType === 'one_day' ? 'bg-white shadow text-purple-700' : 'text-slate-500 hover:text-slate-700'}`}
                                >
                                    1 Day Stay
                                </button>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {stayType === 'night' ? (
                                <>
                                    <div className="space-y-1.5 flex flex-col justify-end">
                                        <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Check-in Date</label>
                                        <CustomDatePicker date={manualForm.checkInDate} onDateChange={(d) => setManualForm({ ...manualForm, checkInDate: d })} />
                                    </div>
                                    <div className="space-y-1.5 flex flex-col justify-end">
                                        <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Check-out Date</label>
                                        <CustomDatePicker date={manualForm.checkOutDate} onDateChange={(d) => setManualForm({ ...manualForm, checkOutDate: d })} />
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="space-y-1.5 flex flex-col justify-end">
                                        <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Stay Date</label>
                                        <CustomDatePicker
                                            disableSaturdays={true}
                                            unavailableDates={oneDayPrimeDatesSet}
                                            date={manualForm.checkInDate}
                                            onDateChange={(d) => {
                                                const dMid = new Date(d.getFullYear(), d.getMonth(), d.getDate());
                                                setManualForm(prev => ({ ...prev, checkInDate: dMid, checkOutDate: dMid }));
                                            }}
                                        />
                                    </div>
                                    <div className="p-3 rounded-xl border border-purple-200 bg-purple-50/60 flex flex-col justify-center">
                                        <p className="text-xs font-extrabold text-purple-800">{ONE_DAY_BANNER_TITLE}</p>
                                        <p className="text-[11px] font-bold text-purple-700 mt-0.5">11:00 AM – 8:00 PM (Same Day)</p>
                                        <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{ONE_DAY_WRITEUP}</p>
                                    </div>
                                    {(isOneDaySaturday || isOneDayPrime) && (
                                        <div className="col-span-1 sm:col-span-2 p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-bold">
                                            {isOneDaySaturday && isOneDayPrime
                                                ? "1-Day Stay is not available on Saturdays or prime/price-overridden dates. Please select another date."
                                                : isOneDaySaturday
                                                    ? "1-Day Stay is not available on Saturdays. Please choose Sunday–Friday."
                                                    : "1-Day Stay is not available on prime / price-overridden dates for the selected property/units. Please select another date."}
                                        </div>
                                    )}
                                </>
                            )}

                            {showDayMealPlanToggle && (
                                <div className="space-y-1.5 col-span-1 sm:col-span-2">
                                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">1-Day Meal Plan</label>
                                    <div className="bg-slate-100 rounded-lg p-1 flex gap-1">
                                        <button
                                            type="button"
                                            onClick={() => setDayMealPlan('with_lunch')}
                                            className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${dayMealPlan === 'with_lunch' ? 'bg-white shadow text-emerald-700' : 'text-slate-500 hover:text-slate-700'}`}
                                        >
                                            With Food
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setDayMealPlan('without_food')}
                                            className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${dayMealPlan === 'without_food' ? 'bg-white shadow text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}
                                        >
                                            Without Food
                                        </button>
                                    </div>
                                    {isAmbrose && hasBamboosaSelected && (
                                        <p className="text-[11px] font-medium text-emerald-700">Note: Bamboosa 1-Day Stay always includes lunch.</p>
                                    )}
                                </div>
                            )}
                            {stayType === 'one_day' && isAmbrose && hasBamboosaSelected && !hasNonBamboosaVilla && (
                                <div className="col-span-1 sm:col-span-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                                    Bamboosa 1-Day Stay includes lunch (With Food only).
                                </div>
                            )}

                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Property</label>
                                <select value={manualForm.property} onChange={e => handlePropertyChange(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 appearance-none font-medium text-slate-800">
                                    {properties.map(p => <option key={p} value={p}>{p}</option>)}
                                </select>
                            </div>

                            {manualForm.property.includes("Ambrose") && (
                                <div className="space-y-2 col-span-1 sm:col-span-2">
                                    <label className="block text-xs font-bold text-slate-500 mb-2">Select Ambrose Villas *</label>
                                    <div className="space-y-2">
                                        {AMBROSE_VILLAS.map(v => {
                                            const isSelected = selectedAmbroseVillas.includes(v);
                                            return (
                                                <div key={v} className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-3 border border-slate-200">
                                                    <span className="text-sm font-bold text-slate-700">{v}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedAmbroseVillas(prev => {
                                                                if (prev.includes(v)) {
                                                                    return prev.filter(x => x !== v);
                                                                } else {
                                                                    return [...prev, v];
                                                                }
                                                            });
                                                        }}
                                                        className={`px-4 py-1.5 rounded-lg text-xs font-bold border-2 transition-all flex items-center justify-center min-w-[80px] ${
                                                            isSelected
                                                                ? "bg-purple-50 border-purple-300 text-purple-700 font-extrabold"
                                                                : "bg-white border-slate-200 text-slate-400 hover:border-slate-300"
                                                        }`}
                                                    >
                                                        {isSelected ? "✓" : "Select"}
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {manualForm.property.includes("Amstel") && (
                                <div className="space-y-2 col-span-1 sm:col-span-2">
                                    <label className="block text-xs font-bold text-slate-500 mb-2">Select Villas / Cottages *</label>
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-3 border border-slate-200">
                                            <div>
                                                <span className="text-sm font-bold text-slate-700">Standard Cottage</span>
                                                <span className="ml-2 text-xs text-slate-400">(14 units)</span>
                                            </div>
                                            <div className="flex items-center border-2 border-slate-200 rounded-lg overflow-hidden bg-white">
                                                <button type="button" onClick={() => setAmstelStandardCount(prev => Math.max(0, prev - 1))} className="px-2.5 py-1.5 text-slate-400 hover:text-slate-600 font-bold text-sm">−</button>
                                                <span className="px-3 py-1.5 text-sm font-bold text-slate-700 min-w-[32px] text-center">{amstelStandardCount}</span>
                                                <button type="button" onClick={() => setAmstelStandardCount(prev => Math.min(14, prev + 1))} className="px-2.5 py-1.5 text-slate-400 hover:text-slate-600 font-bold text-sm">+</button>
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-3 border border-slate-200">
                                            <div>
                                                <span className="text-sm font-bold text-slate-700">Family Cottage</span>
                                                <span className="ml-2 text-xs text-slate-400">(1 unit)</span>
                                            </div>
                                            <button type="button" onClick={() => setAmstelFamilySelected(prev => !prev)} className={`px-4 py-1.5 rounded-lg text-xs font-bold border-2 transition-all ${amstelFamilySelected ? "bg-purple-50 border-purple-300 text-purple-700" : "bg-white border-slate-200 text-slate-400 hover:border-slate-300"}`}>
                                                {amstelFamilySelected ? "Selected ✓" : "Select"}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {manualForm.property.includes("Amara") && (
                                <div className="space-y-2 col-span-1 sm:col-span-2">
                                    <label className="block text-xs font-bold text-slate-500 mb-2">Select Amara Farms Rooms * (₹1,200 pp WD / ₹1,800 pp WE)</label>
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-3 border border-slate-200">
                                            <div>
                                                <span className="text-sm font-bold text-slate-700">Couple Room</span>
                                                <span className="ml-2 text-xs text-slate-400">(1–3 adults, min 2 billing, up to 2 rooms)</span>
                                            </div>
                                            <div className="flex items-center border-2 border-slate-200 rounded-lg overflow-hidden bg-white">
                                                <button type="button" onClick={() => setAmaraCoupleCount(prev => Math.max(0, prev - 1))} className="px-2.5 py-1.5 text-slate-400 hover:text-slate-600 font-bold text-sm">−</button>
                                                <span className="px-3 py-1.5 text-sm font-bold text-slate-700 min-w-[32px] text-center">{amaraCoupleCount}</span>
                                                <button type="button" onClick={() => setAmaraCoupleCount(prev => Math.min(2, prev + 1))} className="px-2.5 py-1.5 text-slate-400 hover:text-slate-600 font-bold text-sm">+</button>
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-3 border border-slate-200">
                                            <div>
                                                <span className="text-sm font-bold text-slate-700">Family Room</span>
                                                <span className="ml-2 text-xs text-slate-400">(1–6 adults, min 4 billing, up to 2 rooms)</span>
                                            </div>
                                            <div className="flex items-center border-2 border-slate-200 rounded-lg overflow-hidden bg-white">
                                                <button type="button" onClick={() => setAmaraFamilyCount(prev => Math.max(0, prev - 1))} className="px-2.5 py-1.5 text-slate-400 hover:text-slate-600 font-bold text-sm">−</button>
                                                <span className="px-3 py-1.5 text-sm font-bold text-slate-700 min-w-[32px] text-center">{amaraFamilyCount}</span>
                                                <button type="button" onClick={() => setAmaraFamilyCount(prev => Math.min(2, prev + 1))} className="px-2.5 py-1.5 text-slate-400 hover:text-slate-600 font-bold text-sm">+</button>
                                            </div>
                                        </div>
                                        {(amaraCoupleCount > 0 || amaraFamilyCount > 0) && (
                                            <p className="text-[11px] font-semibold text-purple-700 px-1">
                                                Selectable: 1–{(amaraCoupleCount * 3) + (amaraFamilyCount * 6)} adults (min {(amaraCoupleCount * 2) + (amaraFamilyCount * 4)} billing) · Max {(amaraCoupleCount * 3) + (amaraFamilyCount * 4)} kids · Deposit: ₹{((amaraCoupleCount + amaraFamilyCount) * 2000).toLocaleString('en-IN')}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Celebration Decoration Add-on */}
                    <div className="space-y-3">
                        <div className="flex items-start gap-3 p-4 border border-amber-200 rounded-xl bg-amber-50">
                            <input
                                type="checkbox"
                                id="manual-decoration"
                                checked={manualDecoration}
                                onChange={(e) => setManualDecoration(e.target.checked)}
                                className="mt-0.5 w-4 h-4 accent-purple-600 cursor-pointer"
                            />
                            <label htmlFor="manual-decoration" className="cursor-pointer flex-1">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-sm font-bold text-slate-800">Celebration Add-on</h4>
                                    <span className="text-sm font-bold text-amber-700">+ ₹{DECORATION_PRICE.toLocaleString('en-IN')}</span>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">Cake, balloons & banner</p>
                            </label>
                        </div>
                        {manualDecoration && (
                            <div className="grid grid-cols-1 gap-3 pl-2 animate-in fade-in">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase">Occasion</label>
                                    <select value={manualOccasion} onChange={(e) => setManualOccasion(e.target.value)} className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 appearance-none">
                                        <option>Birthday</option>
                                        <option>Anniversary</option>
                                    </select>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Mud Bath Add-on — Ambrose & Amstel Nest only */}
                    {isAmbroseOrAmstel && (
                        <div className="space-y-3">
                            <div className="flex items-start gap-3 p-4 border border-amber-900/20 rounded-xl bg-amber-50/50">
                                <input
                                    type="checkbox"
                                    id="manual-mudbath"
                                    checked={manualMudBath}
                                    onChange={(e) => setManualMudBath(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 accent-amber-800 cursor-pointer"
                                />
                                <label htmlFor="manual-mudbath" className="cursor-pointer flex-1">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-sm font-bold text-slate-800">Mud Bath Experience</h4>
                                        <span className="text-sm font-bold text-amber-800">+ ₹{manualMudBathPrice.toLocaleString('en-IN')}</span>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-0.5">Therapeutic 1-hour session (₹1,500 for 1 person · ₹2,000 for 2 people)</p>
                                </label>
                            </div>
                            {manualMudBath && (
                                <div className="grid grid-cols-2 gap-3 pl-2 animate-in fade-in">
                                    <div className="space-y-1">
                                        <label className="text-[10px] font-bold text-slate-500 uppercase">Guests</label>
                                        <select
                                            value={manualMudBathPersons}
                                            onChange={(e) => setManualMudBathPersons(parseInt(e.target.value) as 1 | 2)}
                                            className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-700"
                                        >
                                            <option value={1}>1 Person (₹1,500)</option>
                                            <option value={2}>2 People (₹2,000)</option>
                                        </select>
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-[10px] font-bold text-slate-500 uppercase">Duration</label>
                                        <div className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-600">
                                            1 Hour
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Food Preference — Ambrose & Amstel Nest only */}
                    {showFoodPreference && (
                        <div className="p-4 border border-emerald-200 rounded-xl bg-emerald-50 space-y-3">
                            <h4 className="text-sm font-bold text-slate-800">Food Preference</h4>
                            <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">Both options are vegetarian only</p>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase">Regular Veg Count</label>
                                    <input 
                                        type="number" 
                                        min="0"
                                        value={manualRegularCount} 
                                        onChange={(e) => setManualRegularCount(e.target.value)} 
                                        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 text-slate-800"
                                        placeholder="0"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase">Jain Veg Count</label>
                                    <input 
                                        type="number" 
                                        min="0"
                                        value={manualJainCount} 
                                        onChange={(e) => setManualJainCount(e.target.value)} 
                                        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 text-slate-800"
                                        placeholder="0"
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Custom Base Price Override (Owner Option) */}
                    {!isCollab && (
                        <div className="p-4 border border-purple-200 rounded-xl bg-purple-50/50 space-y-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <label htmlFor="customPriceToggle" className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5 cursor-pointer">
                                        <span>Custom Base Price Override (Owner)</span>
                                    </label>
                                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">Override standard property base rate with an unrestricted custom price</p>
                                </div>
                                <input
                                    id="customPriceToggle"
                                    type="checkbox"
                                    checked={customPriceEnabled}
                                    onChange={(e) => {
                                        setCustomPriceEnabled(e.target.checked);
                                        if (!e.target.checked) setCustomBasePriceInput("");
                                    }}
                                    className="w-4 h-4 accent-purple-600 cursor-pointer"
                                />
                            </div>
                            {customPriceEnabled && (
                                <div className="pt-2 border-t border-purple-100 space-y-1">
                                    <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                                        {stayType === 'one_day' ? 'Custom Base Rate Per Day (₹)' : 'Custom Base Rate Per Night (₹)'}
                                    </label>
                                    <div className="relative">
                                        <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="number"
                                            min="0"
                                            value={customBasePriceInput}
                                            onChange={(e) => setCustomBasePriceInput(e.target.value)}
                                            placeholder="Enter custom rate (e.g. 3500)"
                                            className="w-full bg-white border border-slate-200 rounded-lg py-2 pl-9 pr-3 text-sm font-bold text-slate-800 focus:outline-none focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Summary & Payment */}
                    <div className={`rounded-xl p-4 sm:p-5 border mt-2 ${isCollab ? 'bg-amber-50 border-amber-100' : 'bg-purple-50 border-purple-100'}`}>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                            <div>
                                <p className={`text-xs font-bold uppercase tracking-wider mb-1 ${isCollab ? 'text-amber-600' : 'text-purple-600'}`}>
                                    {isCollab ? 'Calculated Total (Collab)' : 'Calculated Total (Inc. Taxes)'}
                                </p>
                                <h2 className={`text-3xl font-black flex items-center ${isCollab ? 'text-amber-900' : 'text-purple-900'}`}>
                                    <IndianRupee size={24} className="mr-1" /> {calcResult.totalAmount.toLocaleString('en-IN')}
                                </h2>
                                <p className="text-xs text-slate-500 mt-1">Base ₹{calcResult.basePrice.toLocaleString('en-IN')} + Taxes ₹{calcResult.gstAmount.toLocaleString('en-IN')}</p>
                                {(calcResult.specialDiscount ?? 0) > 0 && (
                                    <p className="text-xs text-emerald-600 font-bold mt-1">
                                        Discount: -₹{(calcResult.specialDiscount ?? 0).toLocaleString('en-IN')}
                                    </p>
                                )}
                            </div>

                            {!isCollab ? (
                                <div className="bg-white p-1 rounded-lg border border-purple-200 flex">
                                    <button
                                        onClick={() => setManualForm({ ...manualForm, paymentMethod: "Cash" })}
                                        className={`flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-md text-sm font-bold transition-all ${manualForm.paymentMethod === 'Cash' ? 'bg-purple-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                                    >
                                        Cash
                                    </button>
                                    <button
                                        onClick={() => setManualForm({ ...manualForm, paymentMethod: "UPI" })}
                                        className={`flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-md text-sm font-bold transition-all ${manualForm.paymentMethod === 'UPI' ? 'bg-purple-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                                    >
                                        UPI
                                    </button>
                                </div>
                            ) : (
                                <div className="bg-amber-500 text-white px-4 py-2 rounded-lg font-bold text-sm select-none">
                                    Collaboration
                                </div>
                            )}
                        </div>

                        {/* Coupon Code */}
                        {!isCollab && (
                            <div className="mb-4">
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Coupon Code</label>
                                {manualAppliedCoupon ? (
                                    <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
                                        <div>
                                            <span className="text-sm font-bold text-emerald-700">✓ {manualAppliedCoupon.code}</span>
                                            <span className="text-xs text-emerald-600 ml-2">
                                                ({manualAppliedCoupon.discountType === 'percentage' ? `${manualAppliedCoupon.discountValue}% off` : `₹${manualAppliedCoupon.discountValue} off`})
                                            </span>
                                        </div>
                                        <button onClick={() => { setManualAppliedCoupon(null); setManualCouponCode(""); setManualCouponError(""); }} className="text-xs font-bold text-red-500 hover:text-red-700">Remove</button>
                                    </div>
                                ) : (
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={manualCouponCode}
                                            onChange={e => { setManualCouponCode(e.target.value.toUpperCase()); setManualCouponError(""); }}
                                            className="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold uppercase focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
                                            placeholder="ENTER CODE"
                                        />
                                        <button
                                            onClick={async () => {
                                                if (!manualCouponCode.trim()) return;
                                                setManualCouponLoading(true);
                                                setManualCouponError("");
                                                try {
                                                    const result = await api.post("/coupons/validate", { code: manualCouponCode });
                                                    if (result?.valid) {
                                                        setManualAppliedCoupon({ code: result.code, discountType: result.discountType, discountValue: result.discountValue });
                                                    } else {
                                                        setManualCouponError("Invalid or expired");
                                                    }
                                                } catch (err: any) {
                                                    setManualCouponError(err?.message || "Invalid code");
                                                } finally {
                                                    setManualCouponLoading(false);
                                                }
                                            }}
                                            disabled={manualCouponLoading || !manualCouponCode.trim()}
                                            className="shrink-0 px-3 sm:px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-lg transition-colors"
                                        >
                                            {manualCouponLoading ? "..." : "Apply"}
                                        </button>
                                    </div>
                                )}
                                {manualCouponError && <p className="text-xs text-red-500 font-bold mt-1">{manualCouponError}</p>}
                            </div>
                        )}

                        {/* Admin Discount */}
                        {!isCollab && (
                            <div className="border border-dashed border-purple-200 rounded-xl p-3 bg-purple-50/50 mb-4">
                                <label className="text-[10px] font-bold text-purple-600 tracking-wider mb-1.5 block">Admin Price Reduction (₹) — applied to Total (Base+GST)</label>
                                <div className="flex items-center gap-2">
                                    <div className="relative flex-1">
                                        <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-purple-400" />
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            value={manualDiscountAmount || ""}
                                            onChange={e => {
                                                const val = parseInt(e.target.value.replace(/[^0-9]/g, "")) || 0;
                                                setManualDiscountAmount(val);
                                            }}
                                            placeholder="0"
                                            className="w-full pl-8 pr-3 py-2 border border-purple-200 rounded-lg text-sm font-bold text-purple-800 focus:ring-2 focus:ring-purple-500/20 outline-none bg-white"
                                        />
                                    </div>
                                    {manualDiscountAmount > 0 && (
                                        <button onClick={() => setManualDiscountAmount(0)} className="p-2 text-purple-400 hover:text-purple-600 hover:bg-purple-100 rounded-lg transition-colors">
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Payment Split Mode */}
                        {!isCollab && (
                            <>
                                <div className="mb-4">
                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Payment Split</label>
                                    <div className="bg-slate-50 rounded-lg p-1 flex">
                                        <button type="button" onClick={() => { setCustomSplitMode(false); }} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${!customSplitMode ? 'bg-white shadow text-purple-700' : 'text-slate-500'}`}>Full Payment</button>
                                        <button type="button" onClick={() => { setCustomSplitMode(true); setCustomPrepaid(String(calcResult.totalAmount)); setCustomBalance('0'); }} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${customSplitMode ? 'bg-white shadow text-purple-700' : 'text-slate-500'}`}>Custom Split</button>
                                    </div>
                                </div>
                                {customSplitMode && (
                                    <div className="grid grid-cols-2 gap-3 mb-4 animate-in fade-in">
                                        <div>
                                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Prepaid (₹)</label>
                                            <input
                                                type="number"
                                                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold text-slate-800 focus:ring-2 focus:ring-purple-400 focus:border-purple-400"
                                                value={customPrepaid}
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    setCustomPrepaid(val);
                                                    const prepaidNum = parseInt(val || '0');
                                                    setCustomBalance(String(Math.max(0, calcResult.totalAmount - prepaidNum)));
                                                }}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Balance (₹)</label>
                                            <input
                                                type="number"
                                                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold text-slate-800 focus:ring-2 focus:ring-purple-400 focus:border-purple-400"
                                                value={customBalance}
                                                readOnly
                                            />
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                        <button
                            onClick={handleManualBookingSubmit}
                            disabled={!manualForm.name || isOneDaySaturday || isOneDayPrime}
                            className={`w-full font-bold py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 ${
                                isCollab
                                    ? 'bg-amber-500 hover:bg-amber-600 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-900 shadow-amber-500/20'
                                    : 'bg-purple-600 hover:bg-purple-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white shadow-purple-600/20'
                            }`}
                        >
                            <CheckCircle size={18} /> {isCollab ? "Confirm Collab Booking" : "Confirm Payment & Check-in"}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
