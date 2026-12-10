"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
    CalendarCheck,
    CheckCircle2,
    Clock,
    Download,
    Film,
    Home,
    Phone,
    ShieldCheck,
    User,
    Users,
} from "lucide-react";
import BookingCrossPromoCard from "../../components/BookingCrossPromoCard";
import {
    DdBookingSuccessData,
    formatBookingDisplayDate,
    formatBookingInr,
    formatLoveNestDisplay,
    loadBookingSuccessData,
} from "@/lib/bookingSuccess";

export default function CelebrationBookingSuccessPage() {
    const [data, setData] = useState<DdBookingSuccessData | null>(null);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
        setData(loadBookingSuccessData("dd"));
        setMounted(true);
    }, []);

    return (
        <div className="min-h-screen bg-cel-bg py-10 sm:py-14 px-4 sm:px-6 text-cel-text">
            <div className="max-w-3xl mx-auto">
                {/* Success Header Card */}
                <div className="rounded-2xl border border-cel-border bg-cel-card p-6 sm:p-8 shadow-2xl text-center">
                    <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center mb-4">
                        <CheckCircle2 className="w-9 h-9 text-emerald-400" />
                    </div>

                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-inter font-semibold uppercase tracking-wider mb-3">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Payment Verified
                    </span>

                    <h1 className="font-cinzel text-2xl sm:text-3xl font-bold text-cel-text">
                        Your payment is successful and your booking is confirmed
                    </h1>
                    <p className="mt-2.5 text-sm sm:text-base font-inter text-cel-text-secondary max-w-xl mx-auto">
                        Your private screening at Digital Diaries is locked in. We have sent your booking details and confirmation voucher via email and WhatsApp.
                    </p>

                    {data && (
                        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                            {data.bookingRef && (
                                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-rose-dark/15 border border-rose-medium/40 text-sm font-inter font-semibold text-cel-text">
                                    <span className="text-cel-text-secondary font-normal">Booking Ref:</span>
                                    <span className="text-rose-light">{data.bookingRef}</span>
                                </span>
                            )}
                            {data.paymentId && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141414] border border-cel-border text-xs font-inter text-cel-text-secondary">
                                    Payment ID: <strong className="text-cel-text">{data.paymentId}</strong>
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {/* Screening Summary Card */}
                {mounted && data ? (
                    <div className="mt-6 rounded-2xl border border-cel-border bg-cel-card p-6 sm:p-8 shadow-xl space-y-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-cel-border">
                            <div>
                                <p className="text-xs font-inter uppercase tracking-wider text-cel-text-muted">
                                    Screening Summary
                                </p>
                                <h2 className="font-cinzel text-xl font-bold text-cel-text mt-0.5">
                                    {formatLoveNestDisplay(data.screenName)} — {data.packageName}
                                </h2>
                            </div>
                            {data.bookingRef && (
                                <a
                                    href={`/api/bookings/dd/voucher/${encodeURIComponent(data.bookingRef)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-rose-medium/40 bg-rose-dark/15 hover:bg-rose-dark/25 text-xs font-inter font-semibold text-rose-light transition-colors"
                                >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Download Voucher PDF</span>
                                </a>
                            )}
                        </div>

                        {/* Key Screening & Guest Details */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm font-inter">
                            <div className="rounded-xl bg-[#141414] border border-cel-border p-4 space-y-2.5">
                                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-light">
                                    <Film className="w-3.5 h-3.5 text-rose-medium" />
                                    <span>Slot Details</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-cel-text-secondary">Date</span>
                                    <span className="font-medium text-cel-text text-right">
                                        {formatBookingDisplayDate(data.bookingDate)}
                                    </span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-cel-text-secondary flex items-center gap-1">
                                        <Clock className="w-3.5 h-3.5" /> Time Slot
                                    </span>
                                    <span className="font-medium text-cel-text text-right">{data.timeSlot}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-cel-text-secondary">Duration</span>
                                    <span className="font-medium text-cel-text text-right">
                                        {data.durationHours} {data.durationHours === 1 ? "Hour" : "Hours"}
                                    </span>
                                </div>
                                {data.occasion && (
                                    <div className="flex justify-between gap-2 pt-1 border-t border-cel-border">
                                        <span className="text-cel-text-secondary">Occasion</span>
                                        <span className="font-medium text-cel-text text-right">{data.occasion}</span>
                                    </div>
                                )}
                            </div>

                            <div className="rounded-xl bg-[#141414] border border-cel-border p-4 space-y-2.5">
                                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-light">
                                    <User className="w-3.5 h-3.5 text-rose-medium" />
                                    <span>Guest Information</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-cel-text-secondary">Booked By</span>
                                    <span className="font-medium text-cel-text text-right">{data.customerName}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-cel-text-secondary">Mobile</span>
                                    <span className="font-medium text-cel-text text-right">{data.customerPhone}</span>
                                </div>
                                {data.customerEmail && (
                                    <div className="flex justify-between gap-2">
                                        <span className="text-cel-text-secondary">Email</span>
                                        <span className="font-medium text-cel-text text-right break-all">
                                            {data.customerEmail}
                                        </span>
                                    </div>
                                )}
                                <div className="flex justify-between gap-2 pt-1 border-t border-cel-border">
                                    <span className="text-cel-text-secondary flex items-center gap-1">
                                        <Users className="w-3.5 h-3.5" /> Guests
                                    </span>
                                    <span className="font-medium text-cel-text text-right">
                                        {data.numGuests} {data.numGuests === 1 ? "Guest" : "Guests"}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Add-ons & Cake Message */}
                        {(data.addons.length > 0 || data.cakeMessage) && (
                            <div className="rounded-xl bg-[#141414] border border-cel-border px-4 py-3 space-y-2">
                                <p className="text-xs font-inter font-semibold uppercase tracking-wider text-rose-light">
                                    Celebration Add-ons
                                </p>
                                {data.addons.length > 0 && (
                                    <div className="flex flex-wrap gap-2">
                                        {data.addons.map((addon, idx) => (
                                            <span
                                                key={`${addon}-${idx}`}
                                                className="px-2.5 py-1 rounded-md bg-cel-card border border-cel-border text-xs font-inter text-cel-text"
                                            >
                                                {addon}
                                            </span>
                                        ))}
                                    </div>
                                )}
                                {data.cakeMessage && (
                                    <p className="text-xs font-inter text-cel-text-secondary">
                                        Cake Message: <span className="text-cel-text font-medium">{data.cakeMessage}</span>
                                    </p>
                                )}
                            </div>
                        )}

                        {/* Payment Breakdown */}
                        <div className="rounded-xl border border-cel-border bg-[#141414] p-4 sm:p-5 space-y-2 text-sm font-inter">
                            <p className="text-xs font-semibold uppercase tracking-wider text-rose-light mb-2">
                                Payment Summary
                            </p>
                            <div className="flex justify-between text-cel-text-secondary">
                                <span>Screen & Package Charges</span>
                                <span className="text-cel-text">{formatBookingInr(data.basePrice)}</span>
                            </div>
                            {data.extraPersonCharge > 0 && (
                                <div className="flex justify-between text-cel-text-secondary">
                                    <span>Extra Guest Charges</span>
                                    <span className="text-cel-text">{formatBookingInr(data.extraPersonCharge)}</span>
                                </div>
                            )}
                            {data.addonsTotal > 0 && (
                                <div className="flex justify-between text-cel-text-secondary">
                                    <span>Add-ons</span>
                                    <span className="text-cel-text">{formatBookingInr(data.addonsTotal)}</span>
                                </div>
                            )}
                            {typeof data.discountAmount === "number" && data.discountAmount > 0 && (
                                <div className="flex justify-between text-emerald-400">
                                    <span>
                                        Discount{data.couponCode ? ` (${data.couponCode})` : ""}
                                    </span>
                                    <span>-{formatBookingInr(data.discountAmount)}</span>
                                </div>
                            )}

                            <div className="pt-2.5 mt-2 border-t border-cel-border flex justify-between font-semibold text-base text-cel-text">
                                <span>Total Booking Amount</span>
                                <span>{formatBookingInr(data.totalAmount)}</span>
                            </div>

                            <div className="mt-3 pt-3 border-t border-cel-border grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5">
                                    <p className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                                        Paid Online (50%)
                                    </p>
                                    <p className="text-base font-bold text-emerald-200 mt-0.5">
                                        {formatBookingInr(data.paidNow)}
                                    </p>
                                </div>
                                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5">
                                    <p className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">
                                        Balance at Venue (50% Cash Only)
                                    </p>
                                    <p className="text-base font-bold text-amber-200 mt-0.5">
                                        {formatBookingInr(data.payAtVenue)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Non-refundable + Date Transfer Policy Reminder */}
                        <div className="rounded-xl border border-rose-medium/30 bg-rose-dark/10 p-4 text-xs font-inter text-cel-text-secondary leading-relaxed">
                            <p className="font-semibold text-rose-light mb-1">
                                Important Venue & Cancellation Note
                            </p>
                            <p>
                                Digital Diaries bookings are strictly non-cancellable and non-refundable. The remaining 50% balance is payable in{" "}
                                <strong className="text-cel-text">Cash Only</strong> prior to your screening. Date transfers are available for a ₹400 transfer fee — call{" "}
                                <a
                                    href="tel:+919892294042"
                                    className="inline-flex items-center gap-1 text-rose-light underline font-medium"
                                >
                                    <Phone className="w-3 h-3" />
                                    +91 98922 94042
                                </a>{" "}
                                for assistance.
                            </p>
                        </div>
                    </div>
                ) : mounted ? (
                    <div className="mt-6 rounded-2xl border border-cel-border bg-cel-card p-6 text-center shadow-xl">
                        <p className="text-sm font-inter text-cel-text-secondary">
                            Your booking has been recorded. Select <strong className="text-cel-text">View all bookings</strong> below to check full reservation details.
                        </p>
                    </div>
                ) : null}

                {/* Primary 2 Navigation Buttons */}
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Link
                        href="/dashboard?source=celebration"
                        className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#9f353a] to-[#b5484d] hover:opacity-95 text-white font-inter font-semibold text-sm shadow-lg transition-all"
                    >
                        <CalendarCheck className="w-4 h-4" />
                        <span>View all bookings</span>
                    </Link>
                    <Link
                        href="/celebration"
                        className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-cel-border bg-cel-card hover:bg-cel-card-hover text-cel-text font-inter font-semibold text-sm shadow-sm transition-all"
                    >
                        <Home className="w-4 h-4 text-rose-medium" />
                        <span>Home page</span>
                    </Link>
                </div>

                {/* Cross-Promotion Card Modal underneath the 2 action buttons */}
                <BookingCrossPromoCard target="staycation" />
            </div>
        </div>
    );
}
