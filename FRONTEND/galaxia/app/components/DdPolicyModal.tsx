"use client";

import { useEffect } from "react";
import { X, ShieldAlert, PhoneCall, CreditCard, Sparkles } from "lucide-react";

interface DdCancellationPolicyCardProps {
    compact?: boolean;
    includePaymentAndRules?: boolean;
}

export function DdCancellationPolicyCard({
    compact = false,
    includePaymentAndRules = false,
}: DdCancellationPolicyCardProps) {
    return (
        <div className={`rounded-xl border border-cel-border bg-cel-card ${compact ? "p-5" : "p-5 sm:p-6"} text-left`}>
            <h3 className={`font-cinzel ${compact ? "text-xs" : "text-sm sm:text-base"} font-semibold text-cel-text uppercase tracking-wider mb-3`}>
                {includePaymentAndRules ? "Terms & Conditions" : "Booking & Cancellation Policy"}
            </h3>
            <div className="space-y-3">
                <div>
                    {includePaymentAndRules && (
                        <h4 className="font-inter text-xs font-semibold text-rose-light mb-1.5">
                            Cancellation &amp; Transfer Policy
                        </h4>
                    )}
                    <ul className={`list-disc pl-4 space-y-1.5 font-inter text-cel-text-secondary ${compact ? "text-[11px]" : "text-xs"} leading-relaxed`}>
                        <li>
                            <strong className="text-cel-text">Non-Refundable &amp; No Cancellations:</strong>{" "}
                            Cancellations are not allowed. All Digital Diaries bookings are strictly non-refundable once confirmed.
                        </li>
                        <li>
                            <strong className="text-cel-text">Date Transfer Available (₹400 Fee):</strong>{" "}
                            Bookings can be transferred to another available date with a{" "}
                            <strong className="text-rose-light">₹400 transfer fee</strong>. To request a date transfer, call{" "}
                            <a href="tel:+919892294042" className="text-rose-light underline hover:text-white transition-colors">
                                +91 98922 94042
                            </a>.
                        </li>
                    </ul>
                </div>

                {includePaymentAndRules && (
                    <>
                        <div className="border-t border-cel-border pt-3">
                            <h4 className="font-inter text-xs font-semibold text-rose-light mb-1">Payment Policy</h4>
                            <p className={`font-inter text-cel-text-secondary ${compact ? "text-[11px]" : "text-xs"} leading-relaxed`}>
                                50% payable online at booking · 50% payable in <strong>Cash Only</strong> at the venue.
                            </p>
                        </div>
                        <div className="border-t border-cel-border pt-3">
                            <h4 className="font-inter text-xs font-semibold text-rose-light mb-1">Venue Guidelines</h4>
                            <p className={`font-inter text-cel-text-secondary ${compact ? "text-[11px]" : "text-xs"} leading-relaxed`}>
                                Valid government-issued photo ID is mandatory for all guests. No party poppers or outside food is allowed. Please arrive 10 minutes before your slot.
                            </p>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

interface DdPolicyModalProps {
    isOpen: boolean;
    onClose: () => void;
    title?: string;
}

export function DdPolicyModal({
    isOpen,
    onClose,
    title = "Booking Cancellation & Transfer Policy",
}: DdPolicyModalProps) {
    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label={title}
        >
            <div
                className="relative w-full max-w-lg rounded-2xl border border-cel-border bg-[#141414] text-cel-text shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between px-6 py-4 border-b border-cel-border bg-gradient-to-r from-[#241015] to-[#141414]">
                    <div>
                        <p className="font-inter text-[10px] tracking-[0.25em] uppercase text-rose-light">Digital Diaries</p>
                        <h2 className="font-cinzel text-lg font-bold text-white">{title}</h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close policy dialog"
                        className="w-8 h-8 rounded-full border border-cel-border flex items-center justify-center text-cel-text-secondary hover:text-white hover:border-rose-medium transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto font-inter text-sm text-cel-text-secondary">
                    <div className="rounded-xl border border-rose-dark/40 bg-rose-dark/10 p-4">
                        <div className="flex items-center gap-2 text-rose-light font-semibold text-xs uppercase tracking-wider mb-1.5">
                            <ShieldAlert className="w-4 h-4" />
                            <span>Cancellation &amp; Refund Policy</span>
                        </div>
                        <p className="text-xs sm:text-sm text-cel-text leading-relaxed">
                            Cancellations are <strong>not allowed</strong>. All Digital Diaries bookings are{" "}
                            <strong>strictly non-refundable</strong> once confirmed.
                        </p>
                    </div>

                    <div className="rounded-xl border border-cel-border bg-cel-card p-4">
                        <div className="flex items-center gap-2 text-rose-light font-semibold text-xs uppercase tracking-wider mb-1.5">
                            <PhoneCall className="w-4 h-4" />
                            <span>Date Transfer Policy (₹400 Transfer Fee)</span>
                        </div>
                        <p className="text-xs sm:text-sm text-cel-text-secondary leading-relaxed">
                            Bookings are transferable to an alternate date (subject to slot availability) with a{" "}
                            <strong className="text-white">₹400 transfer fee</strong>. To request a date transfer, call{" "}
                            <a href="tel:+919892294042" className="text-rose-light font-semibold underline hover:text-white">
                                +91 98922 94042
                            </a>.
                        </p>
                    </div>

                    <div className="rounded-xl border border-cel-border bg-cel-card p-4">
                        <div className="flex items-center gap-2 text-rose-light font-semibold text-xs uppercase tracking-wider mb-1.5">
                            <CreditCard className="w-4 h-4" />
                            <span>Payment Policy</span>
                        </div>
                        <p className="text-xs sm:text-sm text-cel-text-secondary leading-relaxed">
                            50% payable online at booking · Remaining 50% payable in{" "}
                            <strong className="text-white">Cash Only</strong> at the venue prior to your screening.
                        </p>
                    </div>

                    <div className="rounded-xl border border-cel-border bg-cel-card p-4">
                        <div className="flex items-center gap-2 text-rose-light font-semibold text-xs uppercase tracking-wider mb-1.5">
                            <Sparkles className="w-4 h-4" />
                            <span>Venue Rules &amp; Check-In</span>
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-xs sm:text-sm text-cel-text-secondary">
                            <li>Valid government-issued photo ID is mandatory for all guests.</li>
                            <li>No party poppers or outside food is allowed.</li>
                            <li>Please arrive 10 minutes before your scheduled slot.</li>
                        </ul>
                    </div>
                </div>

                <div className="px-6 py-4 border-t border-cel-border bg-[#111111] flex justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        className="bg-gradient-to-r from-rose-medium to-rose-dark text-white font-cinzel font-semibold text-xs px-6 py-2.5 rounded-lg hover:shadow-lg hover:shadow-rose-dark/30 transition-all"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
}
