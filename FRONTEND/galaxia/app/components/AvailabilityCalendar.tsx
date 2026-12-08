"use client";

import { useState, useMemo, useEffect } from "react";

interface CalendarProps {
    propertyId?: number | null;
    propertySlug?: string;
    subPropertyId?: number | null;
    weekdayPrice?: string;
    weekendPrice?: string;
    saturdayPrice?: string;
    primeDatePrice?: string;
    dateOverrides?: Record<string, number>;
    onDatesChange?: (checkIn: Date | null, checkOut: Date | null, nightlyRate: number, nights: number) => void;
    compact?: boolean;
    initialCheckIn?: Date | null;
    initialCheckOut?: Date | null;
    isDisabled?: boolean;
    totalUnits?: number;
    requestedUnits?: number;
    hidePrice?: boolean; // Hide prices (for multi-villa bookings with different prices)
    tall?: boolean;
    oneDayMode?: boolean;
    disableSaturdays?: boolean;
    unavailableDates?: Set<string>;
    theme?: "gold" | "admin";
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const formatPrice = (price: string | number | undefined) => {
    if (!price) return "N/A";
    const num = typeof price === "string" ? parseInt(price.replace(/[^0-9]/g, '')) : price;
    return `₹${num.toLocaleString('en-IN')}`;
};

// Format date as YYYY-MM-DD using local time (avoids UTC timezone shift)
const toLocalDateStr = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const getDayPrice = (date: Date, weekdayPrice: string, weekendPrice: string, saturdayPrice?: string, primeDatePrice?: string, bookedDates?: Set<string>, dateOverrides?: Record<string, number>) => {
    const dateStr = toLocalDateStr(date);
    if (bookedDates?.has(dateStr)) {
        return { price: "Booked", numPrice: 0, type: "booked" as const };
    }

    // Check for date-specific override
    if (dateOverrides) {
        let overridePrice = dateOverrides[dateStr];
        if (!overridePrice) {
            const shortKey = dateStr.slice(5); // e.g. "08-14"
            for (const [k, v] of Object.entries(dateOverrides)) {
                if (k === dateStr || k.endsWith(shortKey)) {
                    overridePrice = v;
                    break;
                }
            }
        }
        if (overridePrice) {
            return { price: formatPrice(overridePrice), numPrice: overridePrice, type: "prime" as "weekday" | "weekend" | "prime" | "booked" };
        }
    }

    const day = date.getDay();
    // Saturday = 6, Fri = 5 / Sun = 0
    const isSaturday = day === 6;
    const isWeekend = day === 0 || day === 5;
    const priceStr = isSaturday ? (saturdayPrice || weekendPrice) : isWeekend ? weekendPrice : weekdayPrice;
    const numPrice = parseInt(priceStr.replace(/[^0-9]/g, ''));

    return {
        price: formatPrice(priceStr),
        numPrice: numPrice,
        type: ((isSaturday || isWeekend) ? "weekend" : "weekday") as "weekday" | "weekend" | "prime" | "booked"
    };
};

const getMaintenancePrice = (date: Date) => {
    return { price: "Maintenance", numPrice: 0, type: "booked" as const };
};

type DayPriceType = "weekday" | "weekend" | "prime" | "booked" | "unavailable";

const getOneDayPrice = (
    date: Date,
    weekdayPrice: string,
    weekendPrice: string,
    bookedDates?: Set<string>,
    dateOverrides?: Record<string, number>,
    disableSaturdays?: boolean,
    unavailableDates?: Set<string>
): { price: string; numPrice: number; type: DayPriceType } => {
    const dateStr = toLocalDateStr(date);
    const dayOfWeek = date.getDay();
    if (
        (disableSaturdays && dayOfWeek === 6) ||
        unavailableDates?.has(dateStr) ||
        Boolean(dateOverrides?.[dateStr])
    ) {
        return { price: "Night only", numPrice: 0, type: "unavailable" };
    }
    if (bookedDates?.has(dateStr)) {
        return { price: "Booked", numPrice: 0, type: "booked" };
    }
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 5;
    const priceStr = isWeekend ? weekendPrice : weekdayPrice;
    const numPrice = parseInt(priceStr.replace(/[^0-9]/g, ''), 10) || 0;
    return {
        price: formatPrice(priceStr),
        numPrice,
        type: isWeekend ? "weekend" : "weekday"
    };
};

export default function AvailabilityCalendar({ propertyId: propId, propertySlug, subPropertyId, weekdayPrice = "0", weekendPrice = "0", saturdayPrice, primeDatePrice, dateOverrides, onDatesChange, compact = false, initialCheckIn, initialCheckOut, isDisabled, totalUnits, requestedUnits = 1, hidePrice, tall = false, oneDayMode = false, disableSaturdays = false, unavailableDates, theme = "gold" }: CalendarProps) {
    const isAdmin = theme === "admin";
    // Resolve slug to numeric ID if propertySlug is provided
    const [resolvedId, setResolvedId] = useState<number | null>(null);
    useEffect(() => {
        if (propId) { setResolvedId(propId); return; }
        if (!propertySlug) { setResolvedId(null); return; }
        let cancelled = false;
        (async () => {
            try {
                const baseUrl = typeof window !== "undefined" ? "/api" : "http://localhost:4000/api";
                const res = await fetch(`${baseUrl}/properties`);
                if (res.ok) {
                    const props = await res.json();
                    const found = props.find((p: any) => p.slug === propertySlug);
                    if (!cancelled) setResolvedId(found ? found.id : null);
                }
            } catch {}
        })();
        return () => { cancelled = true; };
    }, [propId, propertySlug]);
    const propertyId = resolvedId;
    const today = new Date();
    const [currentMonth, setCurrentMonth] = useState(initialCheckIn ? initialCheckIn.getMonth() : today.getMonth());
    const [currentYear, setCurrentYear] = useState(initialCheckIn ? initialCheckIn.getFullYear() : today.getFullYear());
    const [checkIn, setCheckIn] = useState<Date | null>(initialCheckIn || null);
    const [checkOut, setCheckOut] = useState<Date | null>(initialCheckOut || null);
    const [selectingCheckOut, setSelectingCheckOut] = useState(false);
    const [bookedDates, setBookedDates] = useState<Set<string>>(new Set());

    // Sync when parent updates initial dates (e.g. from localStorage load or mode switch)
    useEffect(() => {
        if (initialCheckIn !== undefined) {
            setCheckIn(initialCheckIn);
            if (initialCheckIn) {
                setCurrentMonth(initialCheckIn.getMonth());
                setCurrentYear(initialCheckIn.getFullYear());
            } else {
                setSelectingCheckOut(false);
            }
        }
        if (initialCheckOut !== undefined) setCheckOut(initialCheckOut);
    }, [
        initialCheckIn === undefined ? "undef" : initialCheckIn === null ? "null" : initialCheckIn.getTime(),
        initialCheckOut === undefined ? "undef" : initialCheckOut === null ? "null" : initialCheckOut.getTime(),
    ]);

    // Fetch booked dates from API (only when we have a valid numeric property ID)
    // Also stores booking counts per date when totalUnits is provided
    const [bookingCounts, setBookingCounts] = useState<Record<string, number>>({});
    useEffect(() => {
        if (!propertyId || propertyId <= 0) {
            setBookedDates(new Set());
            setBookingCounts({});
            return;
        }
        let cancelled = false;
        const fetchData = async () => {
            try {
                const startDate = toLocalDateStr(new Date(currentYear, currentMonth, 1));
                const endDate = toLocalDateStr(new Date(currentYear, currentMonth + 1, 0));
                const baseUrl = typeof window !== "undefined" ? "/api" : (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api');
                
                let url = `${baseUrl}/bookings/staycation/booked-dates?propertyId=${propertyId}&startDate=${startDate}&endDate=${endDate}`;
                if (subPropertyId) url += `&subPropertyId=${subPropertyId}`;
                
                const res = await fetch(url);
                if (res.ok && !cancelled) {
                    const data = await res.json();
                    setBookedDates(new Set(data.dates || []));
                    if (totalUnits && data.dateCounts) {
                        setBookingCounts(data.dateCounts);
                    } else {
                        setBookingCounts({});
                    }
                }
            } catch {
                // Silently fail — calendar will show all dates as available
            }
        };
        fetchData();
        // Auto-refresh every 30s for multi-unit properties to keep counts current
        const interval = totalUnits && totalUnits > 1 ? setInterval(fetchData, 30000) : null;
        return () => {
            cancelled = true;
            if (interval) clearInterval(interval);
        };
    }, [propertyId, subPropertyId, currentMonth, currentYear, totalUnits]);

    const prevMonth = () => {
        if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(currentYear - 1); }
        else setCurrentMonth(currentMonth - 1);
    };

    const nextMonth = () => {
        if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(currentYear + 1); }
        else setCurrentMonth(currentMonth + 1);
    };

    const calendarDays = useMemo(() => {
        const firstDay = new Date(currentYear, currentMonth, 1).getDay();
        const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
        const days: ({ date: Date; price: string; numPrice: number; type: DayPriceType } | null)[] = [];

        for (let i = 0; i < firstDay; i++) days.push(null);

        for (let d = 1; d <= daysInMonth; d++) {
            const date = new Date(currentYear, currentMonth, d);
            const info = isDisabled
                ? getMaintenancePrice(date)
                : oneDayMode
                    ? getOneDayPrice(date, weekdayPrice, weekendPrice, bookedDates, dateOverrides, disableSaturdays, unavailableDates)
                    : getDayPrice(date, weekdayPrice, weekendPrice, saturdayPrice, primeDatePrice, bookedDates, dateOverrides);
            days.push({ date, ...info });
        }

        return days;
    }, [currentMonth, currentYear, weekdayPrice, weekendPrice, saturdayPrice, primeDatePrice, bookedDates, dateOverrides, isDisabled, oneDayMode, disableSaturdays, unavailableDates]);

    const isPast = (date: Date) => {
        const t = new Date();
        t.setHours(0, 0, 0, 0);
        return date < t;
    };

    const isSameDay = (a: Date, b: Date) =>
        a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

    const isInRange = (date: Date) => {
        if (oneDayMode) return false;
        if (!checkIn || !checkOut) return false;
        return date > checkIn && date < checkOut;
    };

    const isSelected = (date: Date) => {
        if (checkIn && isSameDay(date, checkIn)) return true;
        if (!oneDayMode && checkOut && isSameDay(date, checkOut)) return true;
        return false;
    };

    const handleDayClick = (day: { date: Date; type: string; numPrice: number } | null) => {
        // Calendar is view-only when no onDatesChange callback is provided
        if (!onDatesChange) return;
        if (!day || isPast(day.date)) return;
        if (day.type === "unavailable") return;
        if (oneDayMode) {
            if (day.type === "booked") return;
            const nextDay = new Date(day.date);
            nextDay.setDate(nextDay.getDate() + 1);
            setCheckIn(day.date);
            setCheckOut(nextDay);
            setSelectingCheckOut(false);
            onDatesChange(day.date, nextDay, day.numPrice, 1);
            return;
        }
        // Block clicking booked dates only for check-in selection; checkout on a booked date is allowed
        if (day.type === "booked" && (!selectingCheckOut || !checkIn)) return;

        if (!selectingCheckOut || !checkIn) {
            // Selecting check-in
            setCheckIn(day.date);
            setCheckOut(null);
            setSelectingCheckOut(true);
        } else {
            // Selecting check-out
            if (day.date <= checkIn) {
                // If selected date is before check-in, reset
                setCheckIn(day.date);
                setCheckOut(null);
                setSelectingCheckOut(true);
            } else {
                // Check if any dates in the range (check-in to check-out) are booked
                const hasBookedInRange = (() => {
                    const d = new Date(checkIn);
                    d.setDate(d.getDate() + 1);
                    while (d < day.date) {
                        if (bookedDates.has(toLocalDateStr(d))) return true;
                        d.setDate(d.getDate() + 1);
                    }
                    return false;
                })();

                if (hasBookedInRange) {
                    // Can't select range over booked dates — reset to new check-in
                    setCheckIn(day.date);
                    setCheckOut(null);
                    setSelectingCheckOut(true);
                    return;
                }

                setCheckOut(day.date);
                setSelectingCheckOut(false);

                // Calculate total
                if (onDatesChange) {
                    const nights = Math.ceil((day.date.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24));
                    // Average nightly rate based on first night
                    const firstNightInfo = getDayPrice(checkIn, weekdayPrice, weekendPrice, saturdayPrice, primeDatePrice, bookedDates, dateOverrides);
                    onDatesChange(checkIn, day.date, firstNightInfo.numPrice, nights);
                }
            }
        }
    };

    const formatDateShort = (d: Date) => `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
    const hasPrimeLegend = !oneDayMode && (Boolean(primeDatePrice) || Boolean(dateOverrides && Object.keys(dateOverrides).length > 0));

    return (
        <div className={`${isAdmin ? "rounded-2xl border border-slate-200" : "rounded-xl border border-border-light"} bg-white shadow-sm ${compact ? "p-3 sm:p-4" : "p-5 sm:p-6"}`}>
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
                <button type="button" onClick={prevMonth} className={`w-7 h-7 flex items-center justify-center border transition-all ${isAdmin
                    ? "rounded-lg border-slate-200 text-slate-500 hover:border-purple-400 hover:text-purple-600 hover:bg-purple-50/50"
                    : "rounded-full border-border-light hover:border-antique-gold hover:text-antique-gold text-text-muted"}`}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <h3 className={`${isAdmin ? "font-bold text-slate-800" : "font-cinzel font-semibold text-text-primary"} ${compact ? "text-sm" : "text-base sm:text-lg"}`}>
                    {MONTH_NAMES[currentMonth]} {currentYear}
                </h3>
                <button type="button" onClick={nextMonth} className={`w-7 h-7 flex items-center justify-center border transition-all ${isAdmin
                    ? "rounded-lg border-slate-200 text-slate-500 hover:border-purple-400 hover:text-purple-600 hover:bg-purple-50/50"
                    : "rounded-full border-border-light hover:border-antique-gold hover:text-antique-gold text-text-muted"}`}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </button>
            </div>

            {/* Selected dates display */}
            {(oneDayMode ? Boolean(checkIn) : (checkIn || selectingCheckOut)) && (
                oneDayMode ? (
                    <div className={`flex items-center justify-center mb-3 pb-3 border-b ${isAdmin ? "border-slate-200" : "border-border-light"}`}>
                        <div className="text-center">
                            <p className={`text-[9px] uppercase tracking-wider font-bold ${isAdmin ? "text-amber-700" : "font-inter text-text-muted font-normal"}`}>1 Day Stay</p>
                            <p className={`text-xs font-semibold ${isAdmin ? "text-slate-800" : "font-inter font-medium text-text-primary"}`}>
                                {checkIn ? `${formatDateShort(checkIn)} · 11 AM – 8 PM` : "Select"}
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className={`flex items-center gap-3 mb-3 pb-3 border-b ${isAdmin ? "border-slate-200" : "border-border-light"}`}>
                        <div className="flex-1 text-center">
                            <p className={`text-[9px] uppercase tracking-wider ${isAdmin ? "font-bold text-slate-400" : "font-inter text-text-muted"}`}>Check-in</p>
                            <p className={`text-xs ${isAdmin
                                ? `font-bold ${checkIn ? "text-slate-800" : "text-slate-400"}`
                                : `font-inter font-medium ${checkIn ? "text-text-primary" : "text-text-muted"}`}`}>
                                {checkIn ? formatDateShort(checkIn) : "Select"}
                            </p>
                        </div>
                        <svg className={`w-4 h-4 shrink-0 ${isAdmin ? "text-purple-500" : "text-antique-gold"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 8l4 4m0 0l-4 4m4-4H3" /></svg>
                        <div className="flex-1 text-center">
                            <p className={`text-[9px] uppercase tracking-wider ${isAdmin ? "font-bold text-slate-400" : "font-inter text-text-muted"}`}>Check-out</p>
                            <p className={`text-xs ${isAdmin
                                ? `font-bold ${checkOut ? "text-slate-800" : "text-slate-400"}`
                                : `font-inter font-medium ${checkOut ? "text-text-primary" : "text-text-muted"}`}`}>
                                {checkOut ? formatDateShort(checkOut) : (selectingCheckOut ? "Select" : "—")}
                            </p>
                        </div>
                    </div>
                )
            )}

            {/* Day names */}
            <div className="grid grid-cols-7 mb-1">
                {DAY_NAMES.map((d) => (
                    <div key={d} className={`text-center uppercase tracking-wider py-1 ${compact ? "text-[8px]" : "text-[10px] sm:text-xs"} ${isAdmin ? "font-bold text-slate-400" : "font-inter font-medium text-text-muted"}`}>{d}</div>
                ))}
            </div>

            {/* Calendar grid */}
            <div className="grid grid-cols-7">
                {calendarDays.map((day, i) => {
                    const selected = day && isSelected(day.date);
                    const inRange = day && isInRange(day.date);
                    const past = day && isPast(day.date);
                    const booked = day?.type === "booked";
                    const unavailable = day?.type === "unavailable";

                    return (
                        <div
                            key={i}
                            onClick={() => handleDayClick(day)}
                            className={`relative border-t ${isAdmin ? "border-slate-100" : "border-border-light/50"} ${compact ? "py-1 min-h-[40px]" : tall ? "py-1.5 sm:py-2 lg:py-3.5 min-h-[52px] sm:min-h-[60px] lg:min-h-[78px]" : "py-1.5 sm:py-2 min-h-[52px] sm:min-h-[60px]"} ${day && !past && !booked && !unavailable
                                ? `cursor-pointer transition-colors ${isAdmin ? "hover:bg-purple-50/70" : "hover:bg-antique-gold/5"}`
                                : ""} ${isAdmin && booked && !past && !selected ? "bg-red-50/50" : ""} ${selected ? (isAdmin ? "!bg-purple-100" : "!bg-antique-gold/15") : ""} ${inRange ? (isAdmin ? "bg-purple-50/60" : "bg-antique-gold/5") : ""}`}
                        >
                            {day && (
                                <div className={`text-center ${past || unavailable ? "opacity-40" : ""}`}>
                                    <p className={`${isAdmin ? "font-semibold" : "font-inter font-medium"} mb-0.5 ${compact ? "text-[10px]" : "text-xs sm:text-sm"} ${selected
                                        ? (isAdmin ? "text-purple-700 font-bold" : "text-antique-gold font-bold")
                                        : (booked || unavailable) && !past
                                            ? `${isAdmin && booked ? "text-red-400" : isAdmin ? "text-slate-400" : "text-text-muted"} line-through`
                                            : day.type === "prime"
                                                ? (isAdmin ? "text-amber-600 font-bold" : "text-warning font-semibold")
                                                : (isAdmin ? "text-slate-700" : "text-text-primary")
                                        }`}>
                                        {day.date.getDate()}
                                    </p>
                                    {/* Hide booked/count/price info for past dates */}
                                    {!past && (
                                        <>
                                    {booked ? (
                                        <span className={`${isAdmin ? "font-bold" : "font-inter"} ${day.price === 'Maintenance' ? 'text-amber-500' : (isAdmin ? 'text-red-500' : 'text-red-400')} ${compact ? "text-[7px]" : "text-[8px] sm:text-[9px]"}`}>
                                            {day.price}
                                        </span>
                                    ) : unavailable ? (
                                        <span className={`${isAdmin ? "font-medium text-slate-400" : "font-inter text-text-muted"} ${compact ? "text-[7px]" : "text-[8px] sm:text-[9px]"}`}>
                                            {day.price}
                                        </span>
                                    ) : (
                                        <>
                                            {totalUnits ? (() => {
                                                const dateStr = toLocalDateStr(day.date);
                                                const count = bookingCounts[dateStr] || 0;
                                                const avail = totalUnits - count;
                                                if (avail <= 0) return <span className={`${isAdmin ? "" : "font-inter"} text-[7px] sm:text-[8px] text-red-500 font-bold block`}>Booked</span>;
                                                if (avail < requestedUnits) return <span className={`${isAdmin ? "" : "font-inter"} text-[7px] sm:text-[8px] text-amber-600 font-bold block`}>{avail} left</span>;
                                                return (
                                                    <>
                                                        <span className={`${isAdmin ? "" : "font-inter"} text-[7px] sm:text-[8px] ${count >= 10 ? 'text-red-600' : count >= 5 ? 'text-amber-600' : 'text-emerald-600'} font-medium block`}>
                                                            {count > 0 ? `${count} booked` : '0'} / {totalUnits}
                                                        </span>
                                                        {!hidePrice && (
                                                            <span className={`${isAdmin ? "font-medium" : "font-inter"} ${compact ? "text-[7px]" : "text-[7px] sm:text-[8px]"} ${day.type === "prime" ? (isAdmin ? "text-amber-600" : "text-warning") : day.type === "weekend" ? (isAdmin ? "text-purple-600" : "text-antique-gold") : (isAdmin ? "text-slate-400" : "text-text-muted")}`}>
                                                                {formatPrice(day.price)}
                                                            </span>
                                                        )}
                                                    </>
                                                );
                                            })() : (
                                                !hidePrice && (
                                                    <span className={`${isAdmin ? "font-medium" : "font-inter"} ${compact ? "text-[7px]" : "text-[8px] sm:text-[9px]"} ${day.type === "prime" ? (isAdmin ? "text-amber-600" : "text-warning") :
                                                        day.type === "weekend" ? (isAdmin ? "text-purple-600" : "text-antique-gold") :
                                                            (isAdmin ? "text-slate-400" : "text-text-muted")
                                                        }`}>
                                                        {formatPrice(day.price)}
                                                    </span>
                                                )
                                            )}
                                        </>
                                    )}
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Legend */}
            {!compact && (
                <div className={`flex flex-wrap items-center gap-3 sm:gap-4 mt-4 pt-4 border-t ${isAdmin ? "border-slate-200" : "border-border-light"}`}>
                    <div className="flex items-center gap-1.5">
                        <span className={`w-2.5 h-2.5 rounded-full ${isAdmin ? "bg-slate-300" : "bg-text-muted/30"}`} />
                        <span className={`text-[10px] ${isAdmin ? "font-medium text-slate-500" : "font-inter text-text-muted"}`}>Weekday</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className={`w-2.5 h-2.5 rounded-full ${isAdmin ? "bg-purple-500" : "bg-antique-gold"}`} />
                        <span className={`text-[10px] ${isAdmin ? "font-medium text-slate-500" : "font-inter text-text-muted"}`}>Weekend</span>
                    </div>
                    {hasPrimeLegend && (
                        <div className="flex items-center gap-1.5">
                            <span className={`w-2.5 h-2.5 rounded-full ${isAdmin ? "bg-amber-500" : "bg-warning"}`} />
                            <span className={`text-[10px] ${isAdmin ? "font-medium text-slate-500" : "font-inter text-text-muted"}`}>Prime</span>
                        </div>
                    )}
                    {oneDayMode && (
                        <div className="flex items-center gap-1.5">
                            <span className={`w-2.5 h-2.5 rounded-full ${isAdmin ? "bg-slate-300" : "bg-text-muted/40"}`} />
                            <span className={`text-[10px] ${isAdmin ? "font-medium text-slate-500" : "font-inter text-text-muted"}`}>Night only</span>
                        </div>
                    )}
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-300" />
                        <span className={`text-[10px] ${isAdmin ? "font-medium text-slate-500" : "font-inter text-text-muted"}`}>Booked</span>
                    </div>
                </div>
            )}
        </div>
    );
}
