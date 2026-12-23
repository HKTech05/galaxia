"use client";

import { useState, useEffect, useMemo, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
    AlertCircle,
    Check,
    Clock,
    Home,
    RefreshCw,
    Search,
    SearchX,
    ShoppingBag,
    UtensilsCrossed,
    X,
} from "lucide-react";
import { api, getToken } from "../../lib/api";
import {
    InventoryScope,
    MENU_CATEGORIES,
    MenuItem,
    ServiceWindowStatus,
    formatINR,
    getPropertyQuery,
    getServiceWindowStatus,
    getVillasForScope,
    inferScopeFromVilla,
    isLimeItem,
} from "../../lib/hospitality";
import { CategoryIcon3D } from "../components/hospitality/CategoryIcon3D";
import { FoodPropsBackground } from "../components/hospitality/FoodPropsBackground";
import { MenuItemCard } from "../components/hospitality/MenuItemCard";
import { FlatAddonCard, MudBathCard } from "../components/hospitality/AddonCard";
import { LockedCategoryBanner } from "../components/hospitality/LockedCategoryBanner";
import "./hospitality-menu.css";

const DEFAULT_MENU_ITEMS: MenuItem[] = [
    { id: "water", name: "Mineral water ", price: 40, category: "Cold Beverages & Mocktails" },
    { id: "fresh_lime_soda", name: "Fresh lime soda", price: 150, category: "Cold Beverages & Mocktails" },
    { id: "fresh_lime_water", name: "Fresh Lime Water", price: 120, category: "Cold Beverages & Mocktails" },
    { id: "tea", name: "Tea", price: 50, category: "Hot Beverages" },
    { id: "coffee", name: "Coffee", price: 60, category: "Hot Beverages" },
    { id: "kanda_bhaji", name: "Kanda Bhaji", price: 210, category: "High Tea Specials" },
    { id: "mud_bath_1", name: "Mud Bath (1 Person)", price: 1500, category: "Experiences & Add-ons" },
    { id: "mud_bath_2", name: "Mud Bath (2 Persons)", price: 2000, category: "Experiences & Add-ons" },
    { id: "mud_bath_3", name: "Mud Bath (3 Persons)", price: 3000, category: "Experiences & Add-ons" },
    { id: "celebration_decor", name: "Celebration decoration", price: 2000, category: "Experiences & Add-ons" },
];

const DEFAULT_WINDOW_STATUS: ServiceWindowStatus = {
    isRegularOpen: true,
    regularCountdown: "",
    isHighTeaOpen: false,
    highTeaCountdown: "",
};

export function EMenuContent({
    overrideVilla,
    disableTimers,
    isOwnerMode,
    propertyScope: explicitScope,
    embedded = false,
}: {
    overrideVilla?: string;
    disableTimers?: boolean;
    isOwnerMode?: boolean;
    propertyScope?: InventoryScope;
    embedded?: boolean;
}) {
    const searchParams = useSearchParams();
    const rawVillaInput = overrideVilla || searchParams.get("villa") || "";
    const paramProp = (searchParams.get("property") || "").toLowerCase();
    const propertyScope: InventoryScope =
        explicitScope ??
        (paramProp === "amara" || paramProp === "amara-farms" || inferScopeFromVilla(rawVillaInput) === "amara"
            ? "amara"
            : "ambrose");
    const villasList = useMemo(() => getVillasForScope(propertyScope), [propertyScope]);
    const propertyQuery = getPropertyQuery(propertyScope);
    const skipCheckinGuard = !!isOwnerMode || propertyScope === "amara";

    const match = useMemo(() => {
        if (!rawVillaInput) return null;
        const slug = rawVillaInput.toLowerCase().replace(/-/g, " ");
        return villasList.find((v) => {
            const normalizedVal = v.value.toLowerCase().replace(/-/g, " ");
            return normalizedVal === slug || v.value.toLowerCase() === rawVillaInput.toLowerCase();
        });
    }, [rawVillaInput, villasList]);

    const isLockedVilla = !!match;
    const initialVillaValue = match ? match.value : "";

    const [selectedVilla, setSelectedVilla] = useState(initialVillaValue);
    const [searchQuery, setSearchQuery] = useState("");

    // Dynamic menu state (Amara starts blank until items are manually added)
    const [menuItems, setMenuItems] = useState<MenuItem[]>(
        propertyScope === "amara" ? [] : DEFAULT_MENU_ITEMS
    );
    const [loadingMenu, setLoadingMenu] = useState(propertyScope === "amara");

    useEffect(() => {
        let cancelled = false;
        setLoadingMenu(true);
        api.get<MenuItem[]>(`/hospitality/menu${propertyQuery}`)
            .then((data) => {
                if (!cancelled && Array.isArray(data)) {
                    setMenuItems(data);
                }
            })
            .catch((err) => {
                console.error("Error fetching menu:", err);
            })
            .finally(() => {
                if (!cancelled) setLoadingMenu(false);
            });
        return () => {
            cancelled = true;
        };
    }, [propertyQuery]);

    // Active checked-in villas state
    const [activeVillas, setActiveVillas] = useState<string[]>([]);
    const [loadingActiveVillas, setLoadingActiveVillas] = useState(!skipCheckinGuard);

    const fetchActiveVillas = useCallback(async () => {
        if (skipCheckinGuard) {
            setLoadingActiveVillas(false);
            return;
        }
        setLoadingActiveVillas(true);
        try {
            const res = await fetch(`/api/hospitality/active-villas${propertyQuery}`);
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data.activeVillas)) {
                    setActiveVillas(data.activeVillas);
                }
            }
        } catch (err) {
            console.error("Error fetching active villas:", err);
        } finally {
            setLoadingActiveVillas(false);
        }
    }, [skipCheckinGuard, propertyQuery]);

    useEffect(() => {
        fetchActiveVillas();
    }, [fetchActiveVillas]);

    const normalizeVilla = (str: string) => (str || "").toLowerCase().replace(/[\s-_]/g, "");

    const isVillaCheckedIn = useMemo(() => {
        if (skipCheckinGuard) return true;
        if (!selectedVilla) return false;
        const normSelected = normalizeVilla(selectedVilla);
        return activeVillas.some((v) => normalizeVilla(v) === normSelected);
    }, [selectedVilla, activeVillas, skipCheckinGuard]);

    // Quantity selections & item notes
    const [quantities, setQuantities] = useState<Record<string, number>>({});
    const [comments, setComments] = useState<Record<string, string>>({});

    // IST service windows (Regular: 8:30 AM - 11:00 PM; High Tea: 4:30 PM - 6:30 PM)
    const [windowStatus, setWindowStatus] = useState<ServiceWindowStatus>(DEFAULT_WINDOW_STATUS);

    useEffect(() => {
        if (disableTimers || isOwnerMode) {
            setWindowStatus({
                isRegularOpen: true,
                regularCountdown: "",
                isHighTeaOpen: true,
                highTeaCountdown: "",
            });
            return;
        }
        const updateTimer = () => {
            setWindowStatus(getServiceWindowStatus(new Date()));
        };
        updateTimer();
        const interval = window.setInterval(updateTimer, 1000);
        return () => window.clearInterval(interval);
    }, [disableTimers, isOwnerMode]);

    const isRegularUnlocked = Boolean(disableTimers || isOwnerMode || windowStatus.isRegularOpen);
    const isHighTeaUnlocked = Boolean(disableTimers || isOwnerMode || windowStatus.isHighTeaOpen);

    const isCategoryLocked = useCallback(
        (categoryName: string): boolean => {
            if (disableTimers || isOwnerMode) return false;
            if (categoryName === "High Tea Specials" || categoryName === "High Tea") {
                return !isHighTeaUnlocked;
            }
            return !isRegularUnlocked;
        },
        [disableTimers, isOwnerMode, isHighTeaUnlocked, isRegularUnlocked]
    );

    const handleCommentChange = (id: string, text: string) => {
        setComments((prev) => ({
            ...prev,
            [id]: text,
        }));
    };

    // Add-on Mud Bath single-tier state: 1 | 2 | 3 persons (preserved from original behavior)
    const [mudBathPersons, setMudBathPersons] = useState<1 | 2 | 3>(1);

    const handleSelectMudBathPersons = (persons: 1 | 2 | 3) => {
        if (isCategoryLocked("Experiences & Add-ons")) return;
        setMudBathPersons(persons);
        const newId = persons === 1 ? "mud_bath_1" : persons === 2 ? "mud_bath_2" : "mud_bath_3";
        const item = menuItems.find((m) => m.id === newId);
        const currentStock = item && typeof item.stock === "number" ? item.stock : Infinity;
        if (currentStock <= 0) {
            alert("Sorry, this option is currently sold out!");
            return;
        }

        setQuantities((prev) => {
            const existingQty = prev["mud_bath_1"] || prev["mud_bath_2"] || prev["mud_bath_3"] || 1;
            const updated = { ...prev };
            delete updated["mud_bath_1"];
            delete updated["mud_bath_2"];
            delete updated["mud_bath_3"];
            updated[newId] = existingQty;
            return updated;
        });
    };

    const handleToggleMudBath = () => {
        if (isCategoryLocked("Experiences & Add-ons")) return;
        const targetId = mudBathPersons === 1 ? "mud_bath_1" : mudBathPersons === 2 ? "mud_bath_2" : "mud_bath_3";
        const item = menuItems.find((m) => m.id === targetId);
        const currentStock = item && typeof item.stock === "number" ? item.stock : Infinity;

        setQuantities((prev) => {
            const isChecked = !!(prev["mud_bath_1"] || prev["mud_bath_2"] || prev["mud_bath_3"]);
            const updated = { ...prev };
            delete updated["mud_bath_1"];
            delete updated["mud_bath_2"];
            delete updated["mud_bath_3"];
            if (!isChecked) {
                if (currentStock <= 0) {
                    alert("Sorry, this option is currently sold out!");
                    return prev;
                }
                updated[targetId] = 1;
            }
            return updated;
        });
    };

    const handleIncrementMudBath = () => {
        if (isCategoryLocked("Experiences & Add-ons")) return;
        const targetId = mudBathPersons === 1 ? "mud_bath_1" : mudBathPersons === 2 ? "mud_bath_2" : "mud_bath_3";
        handleIncrement(targetId);
    };

    const handleDecrementMudBath = () => {
        const targetId = mudBathPersons === 1 ? "mud_bath_1" : mudBathPersons === 2 ? "mud_bath_2" : "mud_bath_3";
        handleDecrement(targetId);
    };

    const handleMudBathCommentChange = (text: string) => {
        setComments((prev) => ({
            ...prev,
            mud_bath_1: text,
            mud_bath_2: text,
            mud_bath_3: text,
        }));
    };

    // Submit states
    const [submitting, setSubmitting] = useState(false);
    const [submitSuccess, setSubmitSuccess] = useState(false);
    const [submitError, setSubmitError] = useState("");

    useEffect(() => {
        if (initialVillaValue) {
            setSelectedVilla(initialVillaValue);
        }
    }, [initialVillaValue]);

    const handleIncrement = (id: string) => {
        const item = menuItems.find((m) => m.id === id);
        if (item && isCategoryLocked(item.category)) return;
        const currentStock = item && typeof item.stock === "number" ? item.stock : Infinity;

        setQuantities((prev) => {
            const currentQty = prev[id] || 0;
            if (currentQty >= currentStock) {
                alert(`Sorry, only ${currentStock} units of ${item?.name || "this item"} are available in stock.`);
                return prev;
            }
            return {
                ...prev,
                [id]: currentQty + 1,
            };
        });
    };

    const handleDecrement = (id: string) => {
        setQuantities((prev) => {
            const current = prev[id] || 0;
            if (current <= 1) {
                const updated = { ...prev };
                delete updated[id];
                return updated;
            }
            return {
                ...prev,
                [id]: current - 1,
            };
        });
    };

    const handleCheckboxToggle = (id: string) => {
        const item = menuItems.find((m) => m.id === id);
        if (item && isCategoryLocked(item.category)) return;
        const currentStock = item && typeof item.stock === "number" ? item.stock : Infinity;
        if (currentStock <= 0) {
            alert("Sorry, this item is sold out!");
            return;
        }

        setQuantities((prev) => {
            if (prev[id]) {
                const updated = { ...prev };
                delete updated[id];
                return updated;
            }
            return {
                ...prev,
                [id]: 1,
            };
        });
    };

    const isItemVisible = (item: MenuItem) => !item.hidden && item.visible !== false;

    const visibleMenuItems = useMemo(
        () => menuItems.filter(isItemVisible),
        [menuItems]
    );

    const filteredItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return visibleMenuItems;
        return visibleMenuItems.filter((item) => {
            const cat = String(item.category || "").toLowerCase();
            const isMudMatch = item.id.startsWith("mud_bath_") && ("mud bath".includes(q) || "rejuvenating natural therapeutic mud bath".includes(q));
            return item.name.toLowerCase().includes(q) || cat.includes(q) || isMudMatch;
        });
    }, [visibleMenuItems, searchQuery]);

    const itemsByCategory = useMemo(() => {
        const map: Record<string, MenuItem[]> = {};
        for (const cat of MENU_CATEGORIES) {
            map[cat.name] = [];
        }
        for (const item of filteredItems) {
            const key = item.category || "Cold Beverages & Mocktails";
            if (!map[key]) map[key] = [];
            map[key].push(item);
        }
        return map;
    }, [filteredItems]);

    const visibleCategories = useMemo(
        () =>
            MENU_CATEGORIES.filter((cat) => (itemsByCategory[cat.name]?.length ?? 0) > 0),
        [itemsByCategory]
    );

    const activeCartEntries = useMemo(() => {
        return Object.entries(quantities)
            .map(([itemId, qty]) => {
                const item = menuItems.find((m) => m.id === itemId);
                if (!item || qty <= 0) return null;
                if (isCategoryLocked(item.category)) return null;
                if (typeof item.stock === "number" && item.stock <= 0) return null;
                return { item, qty };
            })
            .filter((entry): entry is { item: MenuItem; qty: number } => Boolean(entry));
    }, [quantities, menuItems, isCategoryLocked]);

    const totalCartQty = useMemo(
        () => activeCartEntries.reduce((sum, e) => sum + e.qty, 0),
        [activeCartEntries]
    );

    const totalCartAmount = useMemo(
        () =>
            isOwnerMode
                ? 0
                : activeCartEntries.reduce((sum, e) => sum + (e.item.price || 0) * e.qty, 0),
        [activeCartEntries, isOwnerMode]
    );

    const hasSelections = totalCartQty > 0;

    const handleSubmit = async () => {
        if (!selectedVilla) {
            alert("Please select your Villa/Cottage first.");
            return;
        }

        if (!isVillaCheckedIn && !skipCheckinGuard) {
            alert("Complete your check-in in order to view this page and place orders.");
            return;
        }

        if (activeCartEntries.length === 0) {
            alert("No unlocked items selected to order.");
            return;
        }

        setSubmitting(true);
        setSubmitError("");
        try {
            const selectedItems = activeCartEntries.map(({ item, qty }) => ({
                id: item.id,
                name: item.name,
                quantity: qty,
                price: isOwnerMode ? 0 : item.price || 0,
                category: item.category || "Cold Beverages & Mocktails",
                comment: comments[item.id] || "",
            }));

            // Group selected items by category; split Cold Beverages & Mocktails (and legacy Normal) into Housekeeping vs Chef lime items
            const groupedBatches: Array<{ itemCategory: string; payload: typeof selectedItems; label: string }> = [];

            const byCat = new Map<string, typeof selectedItems>();
            for (const item of selectedItems) {
                const list = byCat.get(item.category) ?? [];
                list.push(item);
                byCat.set(item.category, list);
            }

            for (const [catName, list] of byCat.entries()) {
                if (catName === "Cold Beverages & Mocktails" || catName === "Normal") {
                    const housekeepingList = list.filter((i) => !isLimeItem(i));
                    const chefLimeList = list.filter((i) => isLimeItem(i));
                    if (housekeepingList.length > 0) {
                        groupedBatches.push({ itemCategory: catName, payload: housekeepingList, label: catName });
                    }
                    if (chefLimeList.length > 0) {
                        groupedBatches.push({ itemCategory: catName, payload: chefLimeList, label: `${catName} (fresh)` });
                    }
                } else {
                    groupedBatches.push({ itemCategory: catName, payload: list, label: catName });
                }
            }

            const token = isOwnerMode
                ? getToken() || (typeof window !== "undefined" ? localStorage.getItem("galaxia_admin_token") : null)
                : getToken();
            const requestHeaders: Record<string, string> = { "Content-Type": "application/json" };
            if (token) requestHeaders["Authorization"] = `Bearer ${token}`;

            for (const batch of groupedBatches) {
                const res = await fetch("/api/hospitality/requests", {
                    method: "POST",
                    headers: requestHeaders,
                    body: JSON.stringify({
                        villaName: selectedVilla,
                        itemCategory: batch.itemCategory,
                        items: batch.payload,
                        isOwnerMode: !!isOwnerMode,
                        ...(propertyScope === "amara" ? { property: "amara" } : {}),
                    }),
                });
                if (!res.ok) {
                    const errBody = await res.json().catch(() => null);
                    throw new Error(errBody?.error || `Failed to submit ${batch.label} request`);
                }
            }

            setSubmitSuccess(true);
            setQuantities({});
            setComments({});
        } catch (err: unknown) {
            const msg = err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.";
            setSubmitError(msg);
        } finally {
            setSubmitting(false);
        }
    };

    const selectedVillaDisplay =
        villasList.find((v) => v.value === selectedVilla)?.name || selectedVilla;

    // Add-on helpers scoped to visible filtered items
    const addonSectionItems = itemsByCategory["Experiences & Add-ons"] ?? [];
    const mb1 = addonSectionItems.find((m) => m.id === "mud_bath_1");
    const mb2 = addonSectionItems.find((m) => m.id === "mud_bath_2");
    const mb3 = addonSectionItems.find((m) => m.id === "mud_bath_3");
    const activeMudBathId = mudBathPersons === 1 ? "mud_bath_1" : mudBathPersons === 2 ? "mud_bath_2" : "mud_bath_3";
    const isMudBathChecked = !!(quantities["mud_bath_1"] || quantities["mud_bath_2"] || quantities["mud_bath_3"]);
    const mudBathQty = quantities["mud_bath_1"] || quantities["mud_bath_2"] || quantities["mud_bath_3"] || 0;
    const mudBathItem = addonSectionItems.find((m) => m.id === activeMudBathId) || mb1 || mb2 || mb3;
    const isMudBathSoldOut = typeof mudBathItem?.stock === "number" && mudBathItem.stock <= 0;
    const otherAddons = addonSectionItems.filter((item) => !item.id.startsWith("mud_bath_"));

    return (
        <div
            className={`hospitality-menu-scope relative ${
                embedded ? "rounded-3xl overflow-hidden py-4" : "min-h-screen"
            }`}
        >
            <FoodPropsBackground embedded={embedded} />

            <div className="relative z-10 mx-auto max-w-2xl px-4 py-6 sm:py-8">
                {/* Hero Card with 3D Resort Dining Emblem */}
                <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#c2590a] via-[#9a3f06] to-[#682504] px-5 py-5 text-white shadow-[0_14px_28px_-8px_rgba(120,53,15,0.45),inset_0_1px_1px_rgba(255,255,255,0.25)] sm:px-8 sm:py-7">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-xs font-bold tracking-[0.16em] text-amber-200 uppercase">
                                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white/15 shadow-inner">
                                    ☕
                                </span>
                                <span>
                                    {propertyScope === "amara"
                                        ? "Galaxia Resorts • Amara Farms"
                                        : "Galaxia Resorts"}
                                </span>
                            </div>
                            <h1 className="mt-2 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
                                In-Villa Hospitality Menu
                            </h1>
                            <p className="mt-2 text-xs leading-relaxed text-amber-100/90 sm:text-sm">
                                Order refreshments or High Tea items directly to your villa. Charges will be automatically added to your food bill.
                            </p>
                        </div>

                        {/* 3D Cloche Emblem */}
                        <div className="shrink-0 pt-1">
                            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-200/30 bg-gradient-to-br from-amber-300/25 to-amber-950/30 shadow-[0_10px_20px_-5px_rgba(0,0,0,0.35),inset_0_1px_2px_rgba(255,255,255,0.35)] backdrop-blur-xs sm:h-20 sm:w-20">
                                <svg viewBox="0 0 64 64" className="h-12 w-12 drop-shadow-[0_4px_6px_rgba(0,0,0,0.4)] sm:h-14 sm:w-14" fill="none">
                                    <defs>
                                        <linearGradient id="hero-cloche" x1="32" y1="14" x2="32" y2="44" gradientUnits="userSpaceOnUse">
                                            <stop offset="0%" stopColor="#fef3c7" />
                                            <stop offset="55%" stopColor="#fbbf24" />
                                            <stop offset="100%" stopColor="#b45309" />
                                        </linearGradient>
                                    </defs>
                                    <circle cx="32" cy="14" r="3.8" fill="#fef08a" />
                                    <path d="M10 42a22 22 0 0 1 44 0H10Z" fill="url(#hero-cloche)" />
                                    <path d="M17 36c3-8 8.5-13 15-15" stroke="#fffbeb" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />
                                    <rect x="6" y="43" width="52" height="5.5" rx="2.75" fill="#fde68a" />
                                </svg>
                            </div>
                        </div>
                    </div>
                </header>

                {/* Your Villa / Cottage or Room Selector Card */}
                <section className="mt-4 rounded-2xl border border-amber-900/10 bg-white/95 p-4 shadow-[0_8px_20px_-6px_rgba(120,53,15,0.12)] backdrop-blur-xs sm:p-5">
                    <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-amber-100 to-amber-200 text-amber-900 shadow-2xs">
                            <Home className="h-3.5 w-3.5" />
                        </span>
                        <label className="text-[11px] font-bold tracking-[0.14em] text-stone-400 uppercase">
                            {propertyScope === "amara" ? "Your Room" : "Your Villa / Cottage"}
                        </label>
                    </div>
                    {isLockedVilla ? (
                        <div className="mt-2.5 rounded-xl border border-amber-200/80 bg-gradient-to-b from-amber-50 to-amber-100/50 px-4 py-3 text-center text-sm font-bold text-amber-950 shadow-[inset_0_1px_2px_rgba(255,255,255,0.9)]">
                            {selectedVillaDisplay}
                        </div>
                    ) : (
                        <select
                            value={selectedVilla}
                            onChange={(e) => setSelectedVilla(e.target.value)}
                            className="mt-2.5 w-full rounded-xl border border-amber-200/80 bg-amber-50/40 px-4 py-3 text-sm font-semibold text-amber-950 outline-none focus:border-amber-600 focus:bg-white focus:ring-2 focus:ring-amber-500/20 transition-all"
                        >
                            <option value="">
                                {propertyScope === "amara"
                                    ? "Select your Room..."
                                    : "Select your Villa / Cottage..."}
                            </option>
                            {villasList.map((villa) => (
                                <option key={villa.value} value={villa.value}>
                                    {villa.name}
                                </option>
                            ))}
                        </select>
                    )}
                </section>

                {/* Status Gates (Loading, No Villa Selected, Not Checked In) */}
                {loadingActiveVillas || loadingMenu ? (
                    <div className="mt-4 rounded-2xl border border-amber-900/10 bg-white/95 p-12 text-center shadow-sm backdrop-blur-xs space-y-3">
                        <RefreshCw className="animate-spin text-amber-700 mx-auto" size={30} />
                        <p className="text-sm font-bold text-stone-800">
                            {loadingActiveVillas
                                ? "Checking room check-in status..."
                                : "Loading menu items..."}
                        </p>
                        <p className="text-xs text-stone-400">Verifying your active stay details</p>
                    </div>
                ) : !selectedVilla ? (
                    <div className="mt-4 rounded-2xl border border-amber-900/10 bg-white/95 p-8 text-center shadow-sm backdrop-blur-xs space-y-3">
                        <AlertCircle className="text-amber-600 mx-auto" size={32} />
                        <h3 className="font-bold text-stone-800 text-base">
                            Select Your Room / Cottage
                        </h3>
                        <p className="text-xs text-stone-500">
                            Please choose your assigned cottage above to view the in-villa menu.
                        </p>
                    </div>
                ) : !isVillaCheckedIn ? (
                    <div className="mt-4 rounded-3xl border border-amber-200/80 bg-white/95 p-8 sm:p-10 text-center shadow-sm backdrop-blur-xs space-y-5">
                        <div className="w-16 h-16 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-center mx-auto text-amber-700 shadow-sm">
                            <AlertCircle size={32} />
                        </div>
                        <div className="space-y-2 max-w-md mx-auto">
                            <h2 className="text-xl sm:text-2xl font-bold text-stone-800 tracking-tight">
                                Complete your checkin in order to view this page
                            </h2>
                            <p className="text-xs sm:text-sm font-medium text-stone-500 leading-relaxed">
                                This in-villa dining menu is operational only for guests currently checked in to{" "}
                                <span className="font-bold text-amber-950">{selectedVillaDisplay}</span>.
                            </p>
                            <p className="text-xs text-stone-400">
                                If you have just arrived, please complete your check-in with our front desk reception to activate your menu and start ordering.
                            </p>
                        </div>
                        <div className="pt-2 flex justify-center">
                            <button
                                type="button"
                                onClick={fetchActiveVillas}
                                className="inline-flex items-center gap-2 bg-gradient-to-r from-amber-700 to-amber-800 hover:from-amber-800 hover:to-amber-900 text-white font-bold text-xs px-5 py-3 rounded-xl shadow-md shadow-amber-900/20 transition-all cursor-pointer"
                            >
                                <RefreshCw size={14} />
                                Check Again / Refresh
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Search Input */}
                        {visibleMenuItems.length > 0 && (
                            <div className="mt-4">
                                <div className="relative">
                                    <Search className="pointer-events-none absolute top-1/2 left-3.5 z-10 h-4 w-4 -translate-y-1/2 text-stone-400" />
                                    <input
                                        type="search"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Search any dish, drink, or add-on..."
                                        aria-label="Search menu items"
                                        className="w-full rounded-2xl border border-amber-900/10 bg-white/95 py-3 pr-10 pl-10 text-sm text-stone-800 placeholder-stone-400 shadow-sm backdrop-blur-xs outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-500/20"
                                    />
                                    {searchQuery && (
                                        <button
                                            type="button"
                                            onClick={() => setSearchQuery("")}
                                            aria-label="Clear search"
                                            className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-stone-400 hover:bg-amber-100 hover:text-amber-900 cursor-pointer"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Single-Column Categorized Menu Sections */}
                        <main className="mt-4 space-y-4">
                            {visibleMenuItems.length === 0 ? (
                                <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-900/10 bg-white/95 px-6 py-12 text-center shadow-sm backdrop-blur-xs">
                                    <UtensilsCrossed className="mb-2.5 h-8 w-8 text-amber-700/60" />
                                    <p className="text-sm font-semibold text-stone-800">
                                        No menu items added yet
                                    </p>
                                    <p className="mt-1 text-xs text-stone-500">
                                        Items added from Inventory Management will appear here.
                                    </p>
                                </div>
                            ) : visibleCategories.length === 0 ? (
                                <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-900/10 bg-white/95 px-6 py-12 text-center shadow-sm">
                                    <SearchX className="mb-2.5 h-8 w-8 text-stone-400" />
                                    <p className="text-sm font-semibold text-stone-800">
                                        No items found for &ldquo;{searchQuery}&rdquo;
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setSearchQuery("")}
                                        className="mt-3 rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 cursor-pointer"
                                    >
                                        Clear Search
                                    </button>
                                </div>
                            ) : (
                                visibleCategories.map((category) => {
                                    const items = itemsByCategory[category.name] ?? [];
                                    const isHighTeaSection = Boolean(category.isTimeLocked);
                                    const isAddonSection = Boolean(category.isAddonSection);
                                    const sectionLocked = isCategoryLocked(category.name);
                                    const countdown = isHighTeaSection
                                        ? windowStatus.highTeaCountdown
                                        : windowStatus.regularCountdown;

                                    // Compute displayed item count (collapsing Mud Bath tiers into 1 visual card)
                                    const mudBathCount = isAddonSection && (mb1 || mb2 || mb3) ? 1 : 0;
                                    const displayCount = isAddonSection
                                        ? mudBathCount + otherAddons.length
                                        : items.length;

                                    return (
                                        <section
                                            key={category.id}
                                            className="overflow-hidden rounded-2xl border border-amber-900/10 bg-white/95 shadow-sm backdrop-blur-xs"
                                        >
                                            {/* Section Header with 3D Medallion */}
                                            <div className="border-b border-stone-100 px-4 py-4 sm:px-5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-3">
                                                        <CategoryIcon3D name={category.iconName} size="md" />
                                                        <div>
                                                            <h2 className="text-sm font-bold tracking-wide text-stone-800 uppercase">
                                                                {category.name}
                                                            </h2>
                                                            <p className="mt-0.5 text-xs text-stone-400">
                                                                {isHighTeaSection
                                                                    ? "Orders can be served from 4:30 PM to 6:30 PM"
                                                                    : "Orders can be served from 8:30 AM to 11:00 PM"}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    {sectionLocked && countdown ? (
                                                        <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 font-mono text-xs font-extrabold text-rose-700">
                                                            <Clock className="h-3 w-3 animate-pulse" />
                                                            {countdown}
                                                        </div>
                                                    ) : (
                                                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-200/70">
                                                            {displayCount}
                                                        </span>
                                                    )}
                                                </div>

                                                {sectionLocked && (
                                                    <LockedCategoryBanner
                                                        title={isHighTeaSection ? "Locked Until 4:30 PM" : "Locked Until 8:30 AM"}
                                                        message={
                                                            isHighTeaSection
                                                                ? "High Tea specialties unlock automatically between 4:30 PM and 6:30 PM every day."
                                                                : "Ordering unlocks automatically between 8:30 AM and 11:00 PM every day."
                                                        }
                                                        countdownLabel={countdown}
                                                    />
                                                )}
                                            </div>

                                            {/* Single-Column Item List */}
                                            <div className="divide-y divide-stone-100">
                                                {isAddonSection ? (
                                                    <>
                                                        {(mb1 || mb2 || mb3) && (
                                                            <MudBathCard
                                                                mb1={mb1}
                                                                mb2={mb2}
                                                                mb3={mb3}
                                                                selectedPersons={mudBathPersons}
                                                                isChecked={isMudBathChecked}
                                                                quantity={mudBathQty}
                                                                note={comments[activeMudBathId] || ""}
                                                                isSoldOut={isMudBathSoldOut}
                                                                isLocked={sectionLocked}
                                                                isOwnerMode={isOwnerMode}
                                                                onToggle={handleToggleMudBath}
                                                                onSelectPersons={handleSelectMudBathPersons}
                                                                onIncrement={handleIncrementMudBath}
                                                                onDecrement={handleDecrementMudBath}
                                                                onUpdateNote={handleMudBathCommentChange}
                                                            />
                                                        )}
                                                        {otherAddons.map((item) => (
                                                            <FlatAddonCard
                                                                key={item.id}
                                                                item={item}
                                                                quantity={quantities[item.id] || 0}
                                                                note={comments[item.id] || ""}
                                                                isLocked={sectionLocked}
                                                                isOwnerMode={isOwnerMode}
                                                                notePlaceholder={
                                                                    item.id === "celebration_decor"
                                                                        ? "Occasion or decoration instructions (e.g. Birthday, Anniversary setup on bed)..."
                                                                        : "Preferred time or notes (e.g. Tomorrow 10:00 AM)..."
                                                                }
                                                                onToggle={handleCheckboxToggle}
                                                                onIncrement={handleIncrement}
                                                                onDecrement={handleDecrement}
                                                                onUpdateNote={handleCommentChange}
                                                            />
                                                        ))}
                                                    </>
                                                ) : (
                                                    items.map((item) => (
                                                        <MenuItemCard
                                                            key={item.id}
                                                            item={item}
                                                            quantity={quantities[item.id] || 0}
                                                            note={comments[item.id] || ""}
                                                            isLocked={sectionLocked}
                                                            isOwnerMode={isOwnerMode}
                                                            onToggle={handleCheckboxToggle}
                                                            onIncrement={handleIncrement}
                                                            onDecrement={handleDecrement}
                                                            onUpdateNote={handleCommentChange}
                                                        />
                                                    ))
                                                )}
                                            </div>
                                        </section>
                                    );
                                })
                            )}
                        </main>

                        {submitError && (
                            <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-700">
                                <AlertCircle size={16} className="shrink-0" />
                                <span>{submitError}</span>
                            </div>
                        )}

                        {/* Sticky Bottom Submit Order Bar */}
                        {visibleMenuItems.length > 0 && (
                            <div className="sticky bottom-4 z-20 mt-6">
                                <div className="rounded-2xl border border-amber-900/15 bg-white/95 p-3.5 shadow-lg backdrop-blur-md">
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2.5 text-xs text-stone-600">
                                            <ShoppingBag className="h-4 w-4 shrink-0 text-amber-700" />
                                            {hasSelections ? (
                                                <span>
                                                    <strong className="text-stone-900">
                                                        {totalCartQty} {totalCartQty === 1 ? "item" : "items"}
                                                    </strong>{" "}
                                                    ·{" "}
                                                    <strong className="tabular-nums text-amber-900">
                                                        {isOwnerMode ? "Free (Owner)" : formatINR(totalCartAmount)}
                                                    </strong>
                                                </span>
                                            ) : (
                                                <span>Select items above to place an order</span>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            disabled={!selectedVilla || !hasSelections || submitting}
                                            onClick={handleSubmit}
                                            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                                        >
                                            {submitting ? (
                                                <>
                                                    <RefreshCw size={15} className="animate-spin" />
                                                    Submitting...
                                                </>
                                            ) : (
                                                "Submit Order"
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Real Order Submission Confirmation Modal */}
            {submitSuccess && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c140d]/60 p-4 backdrop-blur-xs"
                    onClick={() => setSubmitSuccess(false)}
                >
                    <div
                        className="w-full max-w-sm overflow-hidden rounded-3xl border border-[#e3d7c6] bg-white shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="bg-gradient-to-br from-emerald-700 to-emerald-900 px-5 py-5 text-center text-white">
                            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
                                <Check size={26} className="stroke-[3px] text-emerald-100" />
                            </div>
                            <h3 className="text-lg font-bold">Request Submitted!</h3>
                            <p className="mt-1 text-xs font-medium text-emerald-100/90">
                                Order Received Successfully
                            </p>
                        </div>
                        <div className="p-6 text-center">
                            <p className="text-xs leading-relaxed text-[#6b5d4e] mb-5">
                                Your refreshments request has been sent to our hospitality desk. The items will be served shortly.
                            </p>
                            <button
                                type="button"
                                onClick={() => setSubmitSuccess(false)}
                                className="w-full rounded-xl bg-amber-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-amber-900 cursor-pointer"
                            >
                                Submit Another Request
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function HospitalityEMenuPage({ overrideVilla }: { overrideVilla?: string }) {
    return (
        <Suspense
            fallback={
                <div className="hospitality-menu-scope flex min-h-screen flex-col items-center justify-center py-20 text-stone-500 gap-3">
                    <RefreshCw size={36} className="animate-spin text-amber-700" />
                    <p className="text-sm font-semibold tracking-wide">Loading menu...</p>
                </div>
            }
        >
            <EMenuContent overrideVilla={overrideVilla} />
        </Suspense>
    );
}
