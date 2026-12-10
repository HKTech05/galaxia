"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { PropertyData } from "../../../data/properties";
import ImageSlideshow from "../../../components/ImageSlideshow";
import AvailabilityCalendar from "../../../components/AvailabilityCalendar";
import DateSelectionBar from "../../../components/DateSelectionBar";
import { useBookedDates } from "../../../hooks/useBookedDates";

interface AmaraFarmsRoomClientProps {
    parent: PropertyData;
    villa: {
        id: string;
        name: string;
        theme: string;
        description: string;
        image: string;
        maxPersons?: number;
        maxAdults?: number;
        maxKids?: number;
        configuration?: string[];
        pricing?: {
            weekday: { price: string; persons: string };
            weekend: { price: string; persons: string };
            saturday?: { price: string; persons: string };
            primeDates?: string;
        };
    };
}

export default function AmaraFarmsRoomClient({ parent, villa }: AmaraFarmsRoomClientProps) {
    const isFamily = villa.id === "amarafamily";
    const defaultWeekdayMin = isFamily ? "4,800" : "2,400";
    const defaultWeekendMin = isFamily ? "7,200" : "3,600";
    const [adultWeekdayRate, setAdultWeekdayRate] = useState(1200);
    const [adultWeekendRate, setAdultWeekendRate] = useState(1800);
    const [kidRate, setKidRate] = useState(800);
    const [calCheckIn, setCalCheckIn] = useState<Date | null>(null);
    const [calCheckOut, setCalCheckOut] = useState<Date | null>(null);
    const [dbPropertyId, setDbPropertyId] = useState<number | null>(null);
    const [dbSubPropertyId, setDbSubPropertyId] = useState<number | null>(null);
    const [isVillaDisabled, setIsVillaDisabled] = useState(false);
    const [liveWeekday, setLiveWeekday] = useState<string | null>(null);
    const [liveWeekend, setLiveWeekend] = useState<string | null>(null);
    const [liveSaturday, setLiveSaturday] = useState<string | null>(null);
    const [livePersonsLabel, setLivePersonsLabel] = useState<string | null>(null);
    const [dateOverrides, setDateOverrides] = useState<Record<string, number>>({});
    const [dateWarning, setDateWarning] = useState('');

    // Fetch booked dates for the date picker
    const bookedDatesForPicker = useBookedDates(dbPropertyId, dbSubPropertyId);

    // Read persisted search dates
    useEffect(() => {
        const ci = localStorage.getItem('galaxia_search_checkin');
        const co = localStorage.getItem('galaxia_search_checkout');
        if (ci) setCalCheckIn(new Date(ci + 'T12:00:00'));
        if (co) setCalCheckOut(new Date(co + 'T12:00:00'));
    }, []);

    // Validate persisted dates against booked dates for this sub-villa
    useEffect(() => {
        if (!dbPropertyId || !dbSubPropertyId || !calCheckIn || !calCheckOut) return;
        const fmtD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        (async () => {
            try {
                const ciStr = fmtD(calCheckIn);
                const coStr = fmtD(calCheckOut);
                const url = `/api/bookings/staycation/booked-dates?propertyId=${dbPropertyId}&subPropertyId=${dbSubPropertyId}&startDate=${ciStr}&endDate=${coStr}`;
                const res = await fetch(url);
                if (!res.ok) return;
                const data = await res.json();
                const booked: string[] = data.dates || [];
                // Check if any date in range is booked
                for (let d = new Date(calCheckIn); d < calCheckOut; d.setDate(d.getDate() + 1)) {
                    const ds = fmtD(d);
                    if (booked.includes(ds)) {
                        setCalCheckIn(null);
                        setCalCheckOut(null);
                        setDateWarning('The dates you selected are not available for this villa. Please select new dates.');
                        localStorage.removeItem('galaxia_search_checkin');
                        localStorage.removeItem('galaxia_search_checkout');
                        return;
                    }
                }
            } catch {}
        })();
    }, [dbPropertyId, dbSubPropertyId]);

    // Site images from admin panel
    const [siteImages, setSiteImages] = useState<Record<string, { id: number; url: string }[]>>({});

    // Cart state
    const [cartCount, setCartCount] = useState(0);
    const [isInCart, setIsInCart] = useState(false);
    const [cartMessage, setCartMessage] = useState("");

    const refreshCart = useCallback(() => {
        try {
            const cart = JSON.parse(localStorage.getItem("ambrose_cart") || "[]");
            setCartCount(cart.length);
            setIsInCart(cart.some((item: any) => item.villaId === villa.id && item.property === "amara-farms"));
        } catch { setCartCount(0); setIsInCart(false); }
    }, [villa.id]);

    useEffect(() => {
        refreshCart();
        const handler = () => refreshCart();
        window.addEventListener("cart-update", handler);
        return () => window.removeEventListener("cart-update", handler);
    }, [refreshCart]);

    // Fetch site images
    useEffect(() => {
        const baseUrl = typeof window !== "undefined" ? "/api" : (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api');
        fetch(`${baseUrl}/site-images`).then(r => r.json()).then(data => {
            if (data && typeof data === 'object') setSiteImages(data);
        }).catch(() => {});
    }, []);

    const addToCart = () => {
        try {
            const cart = JSON.parse(localStorage.getItem("ambrose_cart") || "[]");
            if (cart.some((item: any) => item.villaId === villa.id && item.property === "amara-farms")) {
                setCartMessage("Already in cart!");
                setTimeout(() => setCartMessage(""), 2000);
                return;
            }
            if (cart.length >= 4) {
                setCartMessage("Max 4 units in cart");
                setTimeout(() => setCartMessage(""), 2000);
                return;
            }
            cart.push({
                villaId: villa.id,
                villaName: villa.name,
                theme: villa.theme,
                weekdayPrice: liveWeekday || villa.pricing?.weekday.price || defaultWeekdayMin,
                weekendPrice: liveWeekend || villa.pricing?.weekend.price || defaultWeekendMin,
                saturdayPrice: liveWeekend || villa.pricing?.weekend.price || defaultWeekendMin,
                personsLabel: livePersonsLabel || villa.pricing?.weekday.persons || (isFamily ? "min 4 guests" : "min 2 guests"),
                maxPersons: villa.maxPersons || (isFamily ? 7 : 4),
                maxAdults: villa.maxAdults || (isFamily ? 6 : 3),
                maxKids: villa.maxKids ?? (isFamily ? 4 : 3),
                property: "amara-farms",
                unitCount: 1,
                extraAdultRate: adultWeekdayRate,
                weekendAdultRate: adultWeekendRate,
                kidsRate: kidRate,
            });
            localStorage.setItem("ambrose_cart", JSON.stringify(cart));
            window.dispatchEvent(new Event("cart-update"));
            if (calCheckIn && calCheckOut) {
                const fmtD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
                localStorage.setItem("ambrose_cart_dates", JSON.stringify({ checkIn: fmtD(calCheckIn), checkOut: fmtD(calCheckOut) }));
            }
            refreshCart();
            setCartMessage("Added to cart!");
            setTimeout(() => setCartMessage(""), 2000);
        } catch {}
    };

    const removeFromCart = () => {
        try {
            const cart = JSON.parse(localStorage.getItem("ambrose_cart") || "[]").filter((item: any) => !(item.villaId === villa.id && item.property === "amara-farms"));
            localStorage.setItem("ambrose_cart", JSON.stringify(cart));
            window.dispatchEvent(new Event("cart-update"));
            refreshCart();
        } catch {}
    };

    // Fetch DB property IDs + live pricing
    useEffect(() => {
        (async () => {
            try {
                const baseUrl = typeof window !== "undefined" ? "/api" : (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api');
                const res = await fetch(`${baseUrl}/properties/amara-farms/availability`);
                if (res.ok) {
                    const data = await res.json();
                    if (data.isActive === false) {
                        window.location.replace('/staycation/unavailable');
                        return;
                    }
                    const sub = (data.subProperties || []).find((sp: any) => sp.id === parseInt(villa.id) || sp.slug === villa.id);
                    if (sub && sub.isActive === false) {
                        window.location.replace('/staycation/unavailable');
                        return;
                    }

                    const subId = sub?.id;
                    const spPricing = subId && data.subPropertyPricing ? data.subPropertyPricing[subId] : null;
                    if (spPricing) {
                        if (spPricing.weekday) {
                            setLiveWeekday(spPricing.weekday.price);
                            if (spPricing.weekday.extraAdult) setAdultWeekdayRate(spPricing.weekday.extraAdult);
                            if (spPricing.weekday.kidsPrice) setKidRate(spPricing.weekday.kidsPrice);
                            if (spPricing.weekday.personsLabel) setLivePersonsLabel(spPricing.weekday.personsLabel);
                        }
                        if (spPricing.weekend) {
                            setLiveWeekend(spPricing.weekend.price);
                            setLiveSaturday(spPricing.weekend.price);
                            if (spPricing.weekend.extraAdult) setAdultWeekendRate(spPricing.weekend.extraAdult);
                        }
                        if (spPricing.dateOverrides) setDateOverrides(spPricing.dateOverrides);
                    } else if (data.pricing) {
                        if (data.pricing.weekday) {
                            setLiveWeekday(data.pricing.weekday.price);
                            if (data.pricing.weekday.extraAdult) setAdultWeekdayRate(data.pricing.weekday.extraAdult);
                            if (data.pricing.weekday.kidsPrice) setKidRate(data.pricing.weekday.kidsPrice);
                        }
                        if (data.pricing.weekend) {
                            setLiveWeekend(data.pricing.weekend.price);
                            setLiveSaturday(data.pricing.weekend.price);
                            if (data.pricing.weekend.extraAdult) setAdultWeekendRate(data.pricing.weekend.extraAdult);
                        }
                        if (data.pricing.dateOverrides) setDateOverrides(data.pricing.dateOverrides);
                    }

                    const resMeta = await fetch(`${baseUrl}/properties/amara-farms`);
                    if (resMeta.ok) {
                        const dbProp = await resMeta.json();
                        setDbPropertyId(dbProp.id);
                        const subMeta = (dbProp.subProperties || []).find((sp: any) => sp.slug === villa.id);
                        if (subMeta) setDbSubPropertyId(subMeta.id);
                    }
                }
            } catch { /* silently fail */ }
        })();
    }, [villa.id]);

    // Use dynamic site-images if available, otherwise static fallback (filter empty strings to avoid Next/Image crash)
    const dynamicSlideshow = (siteImages[`amara-farms/${villa.id}/slideshow`] || []).map(i => i.url);
    const parentSlideshow = (siteImages[`amara-farms/slideshow`] || []).map(i => i.url);
    const images = [...dynamicSlideshow, ...parentSlideshow, villa.image, ...parent.images].filter(Boolean);
    const weekdayPrice = liveWeekday || villa.pricing?.weekday.price || defaultWeekdayMin;
    const weekendPrice = liveWeekend || villa.pricing?.weekend.price || defaultWeekendMin;
    const saturdayPrice = weekendPrice;

    const fmtDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const bookNowUrl = `/staycation/amara-farms/${villa.id}/book${calCheckIn ? `?checkIn=${fmtDate(calCheckIn)}` : ''}${calCheckOut ? `&checkOut=${fmtDate(calCheckOut)}` : ''}`;

    return (
        <div>
            <ImageSlideshow images={images} alt={villa.name} />

            {/* Breadcrumb */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between border-b border-border-light">
                <nav className="flex items-center gap-2 text-xs font-inter text-text-muted">
                    <Link href="/" className="hover:text-antique-gold transition-colors">Home</Link>
                    <span>/</span>
                    <Link href="/staycation" className="hover:text-antique-gold transition-colors">Staycation</Link>
                    <span>/</span>
                    <Link href="/staycation/amara-farms" className="hover:text-antique-gold transition-colors">Amara Farms</Link>
                    <span>/</span>
                    <span className="text-antique-gold">{villa.name}</span>
                </nav>
            </div>

            {/* Hero Info */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
                <div className="max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 mb-4">
                        <div className="inline-block px-3 py-1 bg-antique-gold/10 border border-antique-gold/30 rounded-full">
                            <span className="text-dark-gold font-inter text-[10px] tracking-widest uppercase">{villa.theme}</span>
                        </div>
                        <div className="inline-block px-3 py-1 bg-emerald-50 border border-emerald-200 rounded-full">
                            <span className="text-emerald-700 font-inter text-[10px] font-semibold tracking-widest uppercase">Pure Veg Property</span>
                        </div>
                    </div>
                    <h1 className="font-cinzel text-4xl sm:text-5xl md:text-6xl font-bold text-text-primary mb-4 tracking-tight">
                        {villa.name}
                    </h1>
                    <p className="font-inter text-base sm:text-lg text-text-secondary leading-relaxed mb-6">{villa.description}</p>
                    <div className="flex flex-wrap items-center gap-4 text-text-muted font-inter text-sm">
                        <span className="flex items-center gap-2">
                            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /></svg>
                            {parent.location}
                        </span>
                        <span className="text-xs text-text-muted">Check-in: {parent.checkIn} · Check-out: {parent.checkOut}</span>
                    </div>
                </div>
            </section>

            {/* Configuration & Amenities */}
            <section className="border-t border-border-light bg-white">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
                    <div className="flex items-center gap-3 mb-8">
                        <div className="w-10 h-[2px] bg-antique-gold" />
                        <h2 className="font-cinzel text-xl sm:text-2xl font-semibold text-text-primary">Room Configuration &amp; Amenities</h2>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                        {villa.configuration && villa.configuration.map((item, i) => (
                            <div key={i} className="flex items-center gap-3 p-3 sm:p-4 rounded-lg border border-border-light bg-soft-gray/30 hover:border-antique-gold/30 transition-all">
                                <span className="w-1.5 h-1.5 rounded-full bg-antique-gold/50 shrink-0" />
                                <span className="text-text-primary font-inter text-xs sm:text-sm">{item}</span>
                            </div>
                        ))}
                        {parent.amenities
                            .filter((amenity) => {
                                if (!villa.configuration) return true;
                                const configLower = villa.configuration.map((c: string) => c.toLowerCase());
                                return !configLower.some((c: string) => c.includes(amenity.name.toLowerCase()) || amenity.name.toLowerCase().includes(c));
                            })
                            .map((amenity, i) => (
                            <div key={`amenity-${i}`} className="flex items-center gap-3 p-3 sm:p-4 rounded-lg border border-border-light bg-white hover:border-antique-gold/30 hover:shadow-sm transition-all">
                                <span className="text-antique-gold">★</span>
                                <span className="text-text-primary font-inter text-xs sm:text-sm">{amenity.name}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Pricing & Availability */}
            <section className="border-t border-border-light bg-white">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
                    <div className="flex items-center gap-3 mb-8">
                        <div className="w-10 h-[2px] bg-antique-gold" />
                        <h2 className="font-cinzel text-xl sm:text-2xl font-semibold text-text-primary">Pricing & Availability</h2>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                        <div>
                            {dateWarning && (
                                <div className="mb-3 p-3 rounded-lg bg-amber-50 border border-amber-300/60 flex items-start gap-2.5">
                                    <svg className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
                                    <div className="flex-1">
                                        <p className="text-sm font-inter font-semibold text-amber-800">Dates Unavailable</p>
                                        <p className="text-xs font-inter text-amber-700 mt-0.5">{dateWarning}</p>
                                    </div>
                                    <button onClick={() => setDateWarning('')} className="text-amber-400 hover:text-amber-600 transition-colors shrink-0 mt-0.5">
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                    </button>
                                </div>
                            )}
                            <div className="mb-4">
                                <DateSelectionBar
                                    checkIn={calCheckIn ? fmtDate(calCheckIn) : undefined}
                                    checkOut={calCheckOut ? fmtDate(calCheckOut) : undefined}
                                    disabledDates={bookedDatesForPicker.size > 0 ? bookedDatesForPicker : undefined}
                                    onDatesChange={(ci, co) => {
                                        setCalCheckIn(new Date(ci + 'T12:00:00'));
                                        setCalCheckOut(new Date(co + 'T12:00:00'));
                                        setDateWarning('');
                                        localStorage.setItem('galaxia_search_checkin', ci);
                                        localStorage.setItem('galaxia_search_checkout', co);
                                    }}
                                />
                            </div>
                            <AvailabilityCalendar
                                propertyId={dbPropertyId}
                                subPropertyId={dbSubPropertyId}
                                weekdayPrice={weekdayPrice}
                                weekendPrice={weekendPrice}
                                saturdayPrice={saturdayPrice}
                                dateOverrides={dateOverrides}
                                initialCheckIn={calCheckIn}
                                initialCheckOut={calCheckOut}
                                isDisabled={isVillaDisabled}
                                totalUnits={2}
                                tall={true}
                            />
                            <div className="mt-5 flex flex-col sm:flex-row gap-3">
                                <Link href={bookNowUrl} className="block w-full sm:flex-1 bg-gradient-to-r from-antique-gold to-dark-gold text-white font-cinzel font-semibold text-sm px-6 py-3 rounded-lg text-center hover:shadow-lg hover:shadow-antique-gold/20 transition-all duration-300">
                                    BOOK NOW
                                </Link>
                                {isInCart ? (
                                    <button onClick={removeFromCart} className="block w-full sm:flex-1 border-2 border-red-400 text-red-600 font-inter font-semibold text-sm px-6 py-3 rounded-lg text-center hover:bg-red-50 transition-all duration-300 flex items-center justify-center gap-2">
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                        Remove from Cart
                                    </button>
                                ) : (
                                    <button onClick={addToCart} className="block w-full sm:flex-1 border-2 border-antique-gold/50 text-antique-gold font-inter font-semibold text-sm px-6 py-3 rounded-lg text-center hover:bg-antique-gold/5 transition-all duration-300 flex items-center justify-center gap-2">
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" /></svg>
                                        Add to Cart
                                    </button>
                                )}
                                {cartCount > 0 && (
                                    <Link href="/staycation/ambrose/book-multi" className="flex items-center justify-center gap-2 w-full sm:flex-1 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-inter font-bold text-sm px-6 py-3 rounded-lg hover:shadow-lg hover:shadow-emerald-500/20 transition-all duration-300">
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" /></svg>
                                        View Cart ({cartCount})
                                    </Link>
                                )}
                            </div>
                            {cartMessage && (
                                <div className="mt-2 text-sm font-inter font-medium text-antique-gold animate-fade-in">{cartMessage}</div>
                            )}
                        </div>
                        <div className="space-y-5">
                            <div className="rounded-xl border border-border-light bg-soft-gray/30 p-5 sm:p-6 shadow-sm">
                                <h3 className="font-cinzel text-base font-semibold text-text-primary mb-4">Per-Person Pricing (Excl. 5% GST)</h3>
                                <div className="space-y-3">
                                    <div className="flex justify-between text-sm font-inter"><span className="text-text-secondary">Weekday Rate (Mon–Thu)</span><span className="text-text-primary font-medium">₹{adultWeekdayRate.toLocaleString('en-IN')} pp (min ₹{weekdayPrice}/room)</span></div>
                                    <div className="flex justify-between text-sm font-inter"><span className="text-text-secondary">Weekend Rate (Fri–Sun)</span><span className="text-text-primary font-medium">₹{adultWeekendRate.toLocaleString('en-IN')} pp (min ₹{weekendPrice}/room)</span></div>
                                    <div className="flex justify-between text-sm font-inter"><span className="text-text-secondary">Kids (5–12 yrs)</span><span className="text-text-primary">₹{kidRate.toLocaleString('en-IN')} per child (all days)</span></div>
                                    <div className="flex justify-between text-sm font-inter"><span className="text-text-secondary">Pets</span><span className="text-text-primary font-medium">₹500 per pet per trip (Allowed)</span></div>
                                </div>
                            </div>
                            <div className="rounded-xl border border-border-light bg-soft-gray/30 p-5 sm:p-6 shadow-sm">
                                <h3 className="font-cinzel text-base font-semibold text-text-primary mb-4">Food Policy</h3>
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-inter font-medium mb-2 bg-emerald-50 text-emerald-700 border border-emerald-200 mr-1.5">VEG &amp; NON-VEG (À LA CARTE)</span>
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-inter font-medium mb-2 bg-amber-50 text-amber-700 border border-amber-200">RATES WITHOUT FOOD</span>
                                <p className="text-text-secondary font-inter text-sm">{parent.foodPolicy.details}</p>
                                {parent.foodPolicy.menuFile && (
                                    <div className="flex flex-wrap gap-2.5 mt-4">
                                        <a href={parent.foodPolicy.menuFile} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-antique-gold text-dark-gold font-inter text-xs font-medium hover:bg-antique-gold/10 transition-all duration-300">
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                                            View Menu
                                        </a>
                                        <a href={`/api/download?url=${encodeURIComponent(parent.foodPolicy.menuFile!)}&name=${encodeURIComponent(parent.name + "-Menu")}`} download className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-antique-gold to-dark-gold text-white font-inter text-xs font-medium hover:shadow-md hover:shadow-antique-gold/20 transition-all duration-300">
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                                            Download Menu
                                        </a>
                                    </div>
                                )}
                            </div>
                            <div className="rounded-xl border border-border-light bg-soft-gray/30 p-5 sm:p-6 shadow-sm">
                                <h3 className="font-cinzel text-base font-semibold text-text-primary mb-4">Booking &amp; Deposit</h3>
                                <div className="space-y-2 text-sm font-inter">
                                    <div className="flex justify-between"><span className="text-text-secondary">Security Deposit</span><span className="text-text-primary">₹2,000 per room</span></div>
                                    <div className="flex justify-between"><span className="text-text-secondary">Refund</span><span className="text-text-primary">Refund at checkout</span></div>
                                    <div className="flex justify-between"><span className="text-text-secondary">Power Backup</span><span className="text-text-primary">Inverter (No Generators)</span></div>
                                    <div className="pt-3 mt-3 border-t border-border-light">
                                        <p className="text-text-muted text-[10px] uppercase tracking-wider font-semibold mb-1">Booking Amount Payment</p>
                                        <p className="text-text-secondary text-xs">80% payable online at booking · 20% payable at the venue</p>
                                    </div>
                                </div>
                            </div>
                            <div className="rounded-xl border border-border-light bg-soft-gray/30 p-5 sm:p-6 shadow-sm">
                                <h3 className="font-cinzel text-base font-semibold text-text-primary mb-4">Cancellation Policy</h3>
                                <ul className="list-disc pl-4 space-y-2 text-xs text-text-secondary font-inter">
                                    <li><strong>21+ days before check-in:</strong> 10% deduction from the booking amount.</li>
                                    <li><strong>11–20 days before check-in:</strong> 50% of the booking amount will be retained.</li>
                                    <li><strong>Cancellation within 10 days of check-in:</strong> No refund applicable.</li>
                                    <li>Festival dates, long weekends, and peak season bookings are strictly non-refundable.</li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Location */}
            <section className="border-t border-border-light">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
                    <div className="flex items-center gap-3 mb-8">
                        <div className="w-10 h-[2px] bg-antique-gold" />
                        <h2 className="font-cinzel text-xl sm:text-2xl font-semibold text-text-primary">Location & Directions</h2>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                        <div>
                            <p className="text-text-secondary font-inter text-sm mb-4">{parent.location}</p>
                            {parent.googleMap && <a href={parent.googleMap} target="_blank" rel="noopener noreferrer" className="text-antique-gold font-inter text-xs hover:text-dark-gold transition-colors inline-block mb-6">OPEN GOOGLE MAPS →</a>}
                            <div className="space-y-3">
                                <details className="group border border-border-light rounded-lg">
                                    <summary className="flex items-center justify-between p-4 cursor-pointer text-text-primary font-cinzel text-xs sm:text-sm font-semibold uppercase tracking-wider">
                                        Nearest Railway Station
                                        <svg className="w-4 h-4 text-antique-gold transform group-open:rotate-180 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                                    </summary>
                                    <div className="px-4 pb-4 text-text-secondary font-inter text-sm">
                                        Karjat (30-40 mins journey from station via auto/cab).
                                    </div>
                                </details>
                                <details className="group border border-border-light rounded-lg">
                                    <summary className="flex items-center justify-between p-4 cursor-pointer text-text-primary font-cinzel text-xs sm:text-sm font-semibold uppercase tracking-wider">
                                        Local Transportation (Auto-Rickshaw)
                                        <svg className="w-4 h-4 text-antique-gold transform group-open:rotate-180 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                                    </summary>
                                    <div className="px-4 pb-4 text-text-secondary font-inter text-sm">
                                        ₹450–₹500 auto fare available from Karjat Station via <strong>Ashok</strong>: <a href="tel:+918983736999" className="text-antique-gold hover:text-dark-gold transition-colors font-medium">+91 89837 36999</a>.
                                    </div>
                                </details>
                            </div>
                        </div>
                        <div className="rounded-xl overflow-hidden border border-border-light h-64 sm:h-80 bg-soft-gray flex items-center justify-center">
                            {(parent as any).googleMapSrc ? (
                                <iframe 
                                    src={(parent as any).googleMapSrc} 
                                    className="w-full h-full border-0" 
                                    allowFullScreen 
                                    loading="lazy" 
                                    referrerPolicy="no-referrer-when-downgrade"
                                />
                            ) : (
                                <div className="text-center px-6">
                                    <svg className="w-12 h-12 text-border-medium mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                                    <p className="text-text-muted font-inter text-sm">Google Maps Location</p>
                                    <p className="text-text-muted font-inter text-xs mt-1">{parent.location}</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* Book Now CTA */}
            <section className="border-t border-border-light bg-gradient-to-r from-soft-gray via-cream-white to-soft-gray">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16 text-center">
                    <p className="text-antique-gold font-inter text-xs tracking-[0.3em] uppercase mb-3">Ready to Experience</p>
                    <h2 className="font-cinzel text-2xl sm:text-3xl md:text-4xl font-bold text-text-primary mb-4">{villa.name}</h2>
                    <p className="text-text-secondary font-inter text-sm max-w-lg mx-auto mb-8">{villa.description}</p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                        <Link href={bookNowUrl} className="bg-gradient-to-r from-antique-gold to-dark-gold text-white font-cinzel font-semibold text-sm px-8 py-3.5 rounded-full hover:shadow-lg hover:shadow-antique-gold/20 transition-all duration-300">
                            Book Now — ₹{adultWeekdayRate.toLocaleString('en-IN')} pp Weekday
                        </Link>
                        {!isInCart && (
                            <button onClick={addToCart} className="border border-antique-gold/30 text-antique-gold font-inter text-sm px-8 py-3.5 rounded-full hover:bg-antique-gold/5 transition-all duration-300 flex items-center gap-2">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" /></svg>
                                Add Another Room
                            </button>
                        )}
                        <Link href="/staycation/amara-farms" className="border border-antique-gold/30 text-antique-gold font-inter text-sm px-8 py-3.5 rounded-full hover:bg-antique-gold/5 transition-all duration-300">
                            Back to All Rooms
                        </Link>
                    </div>
                </div>
            </section>



        </div>
    );
}
