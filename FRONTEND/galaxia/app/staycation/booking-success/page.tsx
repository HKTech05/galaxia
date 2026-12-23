"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
    CalendarCheck,
    CheckCircle2,
    Download,
    Home,
    MapPin,
    ShieldCheck,
    User,
    Users,
} from "lucide-react";
import BookingCrossPromoCard from "../../components/BookingCrossPromoCard";
import {
    StaycationBookingSuccessData,
    formatBookingDisplayDate,
    formatBookingInr,
    loadBookingSuccessData,
    saveBookingSuccessData,
} from "@/lib/bookingSuccess";

export default function StaycationBookingSuccessPage() {
    const [data, setData] = useState<StaycationBookingSuccessData | null>(null);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
        const stored = loadBookingSuccessData("staycation");
        if (stored && stored.bookingRefs?.length > 0) {
            setData(stored);
            setMounted(true);
            return;
        }

        // Cross-origin / mobile in-app browser fallback: hydrate cleanly via ?orderId=&rt=
        const params = new URLSearchParams(window.location.search);
        const orderId = params.get("orderId");
        const rt = params.get("rt") || "";
        if (!orderId) {
            setData(stored);
            setMounted(true);
            return;
        }

        const token = localStorage.getItem("galaxia_token");
        fetch(`/api/payments/hdfc-stay/order-status/${encodeURIComponent(orderId)}${rt ? `?rt=${encodeURIComponent(rt)}` : ""}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        })
            .then((r) => (r.ok ? r.json() : null))
            .then((res) => {
                if (res?.successData) {
                    saveBookingSuccessData("staycation", res.successData);
                    setData(res.successData);
                } else {
                    setData(stored);
                }
            })
            .catch(() => setData(stored))
            .finally(() => setMounted(true));
    }, []);

    return (
        <div className="min-h-screen bg-cream-white py-10 sm:py-14 px-4 sm:px-6">
            <div className="max-w-3xl mx-auto">
                {/* Success Header Card */}
                <div className="rounded-2xl border border-border-light bg-white p-6 sm:p-8 shadow-sm text-center">
                    <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mb-4">
                        <CheckCircle2 className="w-9 h-9 text-emerald-600" />
                    </div>

                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-inter font-semibold uppercase tracking-wider mb-3">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Payment Verified
                    </span>

                    <h1 className="font-cinzel text-2xl sm:text-3xl font-bold text-text-primary">
                        Your payment is successful and your booking is confirmed
                    </h1>
                    <p className="mt-2.5 text-sm sm:text-base font-inter text-text-secondary max-w-xl mx-auto">
                        Thank you for choosing Galaxia Staycations. A confirmation email and WhatsApp voucher have been sent to your registered contact details.
                    </p>

                    {data && data.bookingRefs.length > 0 && (
                        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                            {data.bookingRefs.map((ref) => (
                                <span
                                    key={ref}
                                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#FAF7F0] border border-antique-gold/30 text-sm font-inter font-semibold text-text-primary"
                                >
                                    <span className="text-text-secondary font-normal">Booking Ref:</span>
                                    <span className="text-dark-gold">{ref}</span>
                                </span>
                            ))}
                            {data.paymentId && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-soft-gray border border-border-light text-xs font-inter text-text-secondary">
                                    Payment ID: <strong className="text-text-primary">{data.paymentId}</strong>
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {/* Booking Summary Card */}
                {mounted && data ? (
                    <div className="mt-6 rounded-2xl border border-border-light bg-white p-6 sm:p-8 shadow-sm space-y-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border-light">
                            <div>
                                <p className="text-xs font-inter uppercase tracking-wider text-text-muted">
                                    Reservation Summary
                                </p>
                                <h2 className="font-cinzel text-xl font-bold text-text-primary mt-0.5">
                                    {data.propertyName}
                                    {data.subPropertyName ? ` — ${data.subPropertyName}` : ""}
                                </h2>
                            </div>
                            {data.bookingRefs[0] && (
                                <a
                                    href={`/api/bookings/staycation/voucher/${encodeURIComponent(data.bookingRefs[0])}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-antique-gold/40 bg-[#FAF7F0] hover:bg-[#F3ECE0] text-xs font-inter font-semibold text-dark-gold transition-colors"
                                >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Download Voucher PDF</span>
                                </a>
                            )}
                        </div>

                        {/* Key Stay Details */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm font-inter">
                            <div className="rounded-xl bg-[#FAF8F4] border border-border-light p-4 space-y-2.5">
                                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-antique-gold">
                                    <MapPin className="w-3.5 h-3.5" />
                                    <span>Stay Schedule</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-text-secondary">Check-in</span>
                                    <span className="font-medium text-text-primary text-right">
                                        {formatBookingDisplayDate(data.checkInDate)}
                                        <span className="block text-[11px] text-text-muted">
                                            {data.stayType === "one_day" ? "11:00 AM" : "2:00 PM"}
                                        </span>
                                    </span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-text-secondary">Check-out</span>
                                    <span className="font-medium text-text-primary text-right">
                                        {data.stayType === "one_day"
                                            ? formatBookingDisplayDate(data.checkInDate)
                                            : formatBookingDisplayDate(data.checkOutDate)}
                                        <span className="block text-[11px] text-text-muted">
                                            {data.stayType === "one_day" ? "8:00 PM (Same Day)" : "11:00 AM"}
                                        </span>
                                    </span>
                                </div>
                                <div className="flex justify-between gap-2 pt-1 border-t border-border-light/70">
                                    <span className="text-text-secondary">Stay Plan</span>
                                    <span className="font-medium text-text-primary text-right">
                                        {data.stayType === "one_day"
                                            ? `1-Day Stay${data.mealPlanLabel ? ` (${data.mealPlanLabel})` : ""}`
                                            : `${data.nights} ${data.nights === 1 ? "Night" : "Nights"}`}
                                    </span>
                                </div>
                            </div>

                            <div className="rounded-xl bg-[#FAF8F4] border border-border-light p-4 space-y-2.5">
                                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-antique-gold">
                                    <User className="w-3.5 h-3.5" />
                                    <span>Guest Information</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-text-secondary">Primary Guest</span>
                                    <span className="font-medium text-text-primary text-right">{data.customerName}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-text-secondary">Mobile</span>
                                    <span className="font-medium text-text-primary text-right">{data.customerPhone}</span>
                                </div>
                                {data.customerEmail && (
                                    <div className="flex justify-between gap-2">
                                        <span className="text-text-secondary">Email</span>
                                        <span className="font-medium text-text-primary text-right break-all">
                                            {data.customerEmail}
                                        </span>
                                    </div>
                                )}
                                <div className="flex justify-between gap-2 pt-1 border-t border-border-light/70">
                                    <span className="text-text-secondary flex items-center gap-1">
                                        <Users className="w-3.5 h-3.5" /> Guests
                                    </span>
                                    <span className="font-medium text-text-primary text-right">{data.guestsSummary}</span>
                                </div>
                            </div>
                        </div>

                        {/* Multi-unit / Villa Breakdown if multiple items */}
                        {data.items && data.items.length > 0 && (
                            <div className="rounded-xl border border-border-light overflow-hidden">
                                <div className="px-4 py-2.5 bg-[#FAF7F0] border-b border-border-light text-xs font-inter font-semibold uppercase tracking-wider text-text-secondary">
                                    Booked Accommodations ({data.items.length})
                                </div>
                                <div className="divide-y divide-border-light">
                                    {data.items.map((item, idx) => (
                                        <div
                                            key={`${item.bookingRef || item.propertyName}-${idx}`}
                                            className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm font-inter"
                                        >
                                            <div>
                                                <p className="font-medium text-text-primary">
                                                    {item.subPropertyName || item.propertyName}
                                                    {item.unitCount > 1 ? ` × ${item.unitCount}` : ""}
                                                </p>
                                                <p className="text-xs text-text-secondary">
                                                    {item.numAdults} Adult{item.numAdults === 1 ? "" : "s"}
                                                    {item.numKids > 0 ? `, ${item.numKids} Kid${item.numKids === 1 ? "" : "s"}` : ""}
                                                    {item.numPets > 0 ? `, ${item.numPets} Pet${item.numPets === 1 ? "" : "s"}` : ""}
                                                    {item.mealPlanLabel ? ` · ${item.mealPlanLabel}` : ""}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                {typeof item.totalAmount === "number" && (
                                                    <span className="font-medium text-text-primary">
                                                        {formatBookingInr(item.totalAmount)}
                                                    </span>
                                                )}
                                                {item.bookingRef && data.items && data.items.length > 1 && (
                                                    <a
                                                        href={`/api/bookings/staycation/voucher/${encodeURIComponent(item.bookingRef)}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-xs font-semibold text-dark-gold hover:underline"
                                                    >
                                                        {item.bookingRef} ↗
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Selected Add-ons */}
                        {data.addons && data.addons.length > 0 && (
                            <div className="rounded-xl bg-[#FAF8F4] border border-border-light px-4 py-3">
                                <p className="text-xs font-inter font-semibold uppercase tracking-wider text-text-secondary mb-1.5">
                                    Selected Preferences & Add-ons
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {data.addons.map((addon, idx) => (
                                        <span
                                            key={`${addon}-${idx}`}
                                            className="px-2.5 py-1 rounded-md bg-white border border-border-light text-xs font-inter text-text-primary"
                                        >
                                            {addon}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Payment Breakdown */}
                        <div className="rounded-xl border border-border-light bg-[#FAF8F4] p-4 sm:p-5 space-y-2 text-sm font-inter">
                            <p className="text-xs font-semibold uppercase tracking-wider text-antique-gold mb-2">
                                Payment Summary
                            </p>
                            {typeof data.baseAmount === "number" && data.baseAmount > 0 && (
                                <div className="flex justify-between text-text-secondary">
                                    <span>Stay Charges</span>
                                    <span className="text-text-primary">{formatBookingInr(data.baseAmount)}</span>
                                </div>
                            )}
                            {typeof data.extraCharges === "number" && data.extraCharges > 0 && (
                                <div className="flex justify-between text-text-secondary">
                                    <span>Extra Guest Charges</span>
                                    <span className="text-text-primary">{formatBookingInr(data.extraCharges)}</span>
                                </div>
                            )}
                            {typeof data.petCharges === "number" && data.petCharges > 0 && (
                                <div className="flex justify-between text-text-secondary">
                                    <span>Pet Charges</span>
                                    <span className="text-text-primary">{formatBookingInr(data.petCharges)}</span>
                                </div>
                            )}
                            {typeof data.addonsTotal === "number" && data.addonsTotal > 0 && (
                                <div className="flex justify-between text-text-secondary">
                                    <span>Add-ons</span>
                                    <span className="text-text-primary">{formatBookingInr(data.addonsTotal)}</span>
                                </div>
                            )}
                            {typeof data.gstAmount === "number" && data.gstAmount > 0 && (
                                <div className="flex justify-between text-text-secondary">
                                    <span>Taxes & GST</span>
                                    <span className="text-text-primary">{formatBookingInr(data.gstAmount)}</span>
                                </div>
                            )}
                            {typeof data.discountAmount === "number" && data.discountAmount > 0 && (
                                <div className="flex justify-between text-emerald-700">
                                    <span>
                                        Discount{data.couponCode ? ` (${data.couponCode})` : ""}
                                    </span>
                                    <span>-{formatBookingInr(data.discountAmount)}</span>
                                </div>
                            )}

                            <div className="pt-2.5 mt-2 border-t border-border-light flex justify-between font-semibold text-base text-text-primary">
                                <span>Total Booking Amount</span>
                                <span>{formatBookingInr(data.totalAmount)}</span>
                            </div>

                            <div className="mt-3 pt-3 border-t border-border-light grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2.5">
                                    <p className="text-[11px] uppercase tracking-wider text-emerald-700 font-semibold">
                                        Paid Online
                                    </p>
                                    <p className="text-base font-bold text-emerald-800 mt-0.5">
                                        {formatBookingInr(data.paidNow)}
                                    </p>
                                </div>
                                <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5">
                                    <p className="text-[11px] uppercase tracking-wider text-amber-800 font-semibold">
                                        Balance at Venue
                                    </p>
                                    <p className="text-base font-bold text-amber-900 mt-0.5">
                                        {formatBookingInr(data.payAtVenue)}
                                    </p>
                                </div>
                                <div className="rounded-lg bg-white border border-border-light px-3 py-2.5">
                                    <p className="text-[11px] uppercase tracking-wider text-text-secondary font-semibold">
                                        Security Deposit
                                    </p>
                                    <p className="text-base font-bold text-text-primary mt-0.5">
                                        {formatBookingInr(data.securityDeposit)}
                                    </p>
                                    <p className="text-[10px] text-text-muted">Refundable at check-out</p>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : mounted ? (
                    <div className="mt-6 rounded-2xl border border-border-light bg-white p-6 text-center shadow-sm">
                        <p className="text-sm font-inter text-text-secondary">
                            Your booking has been recorded. Open <strong className="text-text-primary">View all bookings</strong> below to inspect full details and download your voucher at any time.
                        </p>
                    </div>
                ) : null}

                {/* Primary 2 Navigation Buttons */}
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Link
                        href="/dashboard?source=staycation"
                        className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#BA9731] to-[#8B7225] hover:opacity-95 text-white font-inter font-semibold text-sm shadow-md transition-all"
                    >
                        <CalendarCheck className="w-4 h-4" />
                        <span>View all bookings</span>
                    </Link>
                    <Link
                        href="/staycation"
                        className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-border-medium bg-white hover:bg-[#FAF8F4] text-text-primary font-inter font-semibold text-sm shadow-sm transition-all"
                    >
                        <Home className="w-4 h-4 text-dark-gold" />
                        <span>Home page</span>
                    </Link>
                </div>

                {/* Cross-Promotion Card Modal underneath the 2 action buttons */}
                <BookingCrossPromoCard target="celebration" />
            </div>
        </div>
    );
}
