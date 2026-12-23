"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock, RefreshCw, ShieldCheck } from "lucide-react";
import { saveBookingSuccessData } from "@/lib/bookingSuccess";
import { clearPendingStayContext, loadPendingStayContext } from "@/lib/hdfcCheckout";

function StaycationPaymentCallbackInner() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const [phase, setPhase] = useState<"verifying" | "pending" | "failed" | "conflict">("verifying");
    const [message, setMessage] = useState("Verifying your payment securely with HDFC SmartGateway...");
    const [hdfcStatus, setHdfcStatus] = useState<string>("");
    const [txnId, setTxnId] = useState<string>("");
    const [orderId, setOrderId] = useState<string>("");
    const [returnPath, setReturnPath] = useState<string>("/staycation");
    const [checkingAgain, setCheckingAgain] = useState(false);
    const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pollAttemptsRef = useRef(0);

    const finishSuccess = (data: any, currentOrderId: string) => {
        if (data?.successData) {
            saveBookingSuccessData("staycation", data.successData);
        }
        const ctx = loadPendingStayContext();
        try {
            if (ctx?.clearCartOnSuccess || ctx?.returnPath?.includes("/book-multi") || data?.successData?.items?.length > 1) {
                localStorage.removeItem("ambrose_cart");
                window.dispatchEvent(new Event("cart-update"));
            }
        } catch {
            // non-fatal
        }
        const rt = data?.receiptToken || ctx?.receiptToken || "";
        clearPendingStayContext();
        const qs = new URLSearchParams();
        if (currentOrderId) qs.set("orderId", currentOrderId);
        if (rt) qs.set("rt", rt);
        router.replace(`/staycation/booking-success${qs.toString() ? `?${qs.toString()}` : ""}`);
    };

    const pollOrderStatus = async (targetOrderId: string, receiptToken: string) => {
        try {
            const token = typeof window !== "undefined" ? localStorage.getItem("galaxia_token") : null;
            const res = await fetch(
                `/api/payments/hdfc-stay/order-status/${encodeURIComponent(targetOrderId)}${receiptToken ? `?rt=${encodeURIComponent(receiptToken)}` : ""}`,
                {
                    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
                }
            );
            const data = await res.json().catch(() => ({}));
            if (data.hdfcStatus) setHdfcStatus(data.hdfcStatus);
            if (data.txnId) setTxnId(data.txnId);

            if (res.ok && data.verified && data.status === "success") {
                finishSuccess(data, targetOrderId);
                return;
            }
            if (res.status === 409 || data.status === "conflict_refund_needed") {
                setPhase("conflict");
                setMessage(data.error || "Dates were booked by another guest while payment was finishing. Please contact support with your Transaction ID for an automatic refund.");
                return;
            }
            if (data.status === "failed") {
                setPhase("failed");
                setMessage(data.error || `Payment was declined or cancelled (${data.hdfcStatus || "FAILED"}).`);
                return;
            }

            // Still PENDING / PENDING_VBV / processing
            pollAttemptsRef.current += 1;
            if (pollAttemptsRef.current <= 8) {
                setPhase("pending");
                setMessage("Your bank is still confirming this payment. Waiting for confirmation...");
                pollTimerRef.current = setTimeout(() => {
                    pollOrderStatus(targetOrderId, receiptToken);
                }, 3000);
            } else {
                setPhase("pending");
                setMessage("Your payment is still pending confirmation from HDFC Bank. Once confirmed, your booking voucher will arrive automatically via WhatsApp and Email.");
            }
        } catch (err: any) {
            setPhase("failed");
            setMessage(err?.message || "Unable to verify payment status right now.");
        }
    };

    useEffect(() => {
        const pendingCtx = loadPendingStayContext();
        if (pendingCtx?.returnPath) {
            setReturnPath(pendingCtx.returnPath);
        }

        const params: Record<string, string> = {};
        searchParams.forEach((value, key) => {
            params[key] = value;
        });

        const urlErr = params.error;
        const currentOrderId = params.order_id || pendingCtx?.orderId || "";
        setOrderId(currentOrderId);

        if (urlErr && !currentOrderId) {
            setPhase("failed");
            setMessage(urlErr);
            return;
        }

        if (!currentOrderId) {
            setPhase("failed");
            setMessage("No HDFC order reference was returned. If money was deducted, please check My Bookings in a few moments.");
            return;
        }

        const runVerification = async () => {
            try {
                // Use signed return verification when HDFC signature params are present; else fall back to S2S order status poll
                if (params.signature) {
                    const res = await fetch("/api/payments/hdfc-stay/verify-return", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(params),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (data.hdfcStatus) setHdfcStatus(data.hdfcStatus);
                    if (data.txnId) setTxnId(data.txnId);

                    if (res.ok && data.verified && data.status === "success") {
                        finishSuccess(data, currentOrderId);
                        return;
                    }
                    if (res.status === 409 || data.status === "conflict_refund_needed") {
                        setPhase("conflict");
                        setMessage(data.error || "Dates were booked by another guest while payment completed.");
                        return;
                    }
                    if (data.status === "pending" || data.status === "processing") {
                        await pollOrderStatus(currentOrderId, data.receiptToken || pendingCtx?.receiptToken || "");
                        return;
                    }
                    setPhase("failed");
                    setMessage(data.error || `Payment was not completed (${data.hdfcStatus || "FAILED"}).`);
                    return;
                }

                await pollOrderStatus(currentOrderId, pendingCtx?.receiptToken || "");
            } catch (err: any) {
                setPhase("failed");
                setMessage(err?.message || "Payment verification failed. Please contact support if amount was debited.");
            }
        };

        runVerification();

        return () => {
            if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
        };
    }, [searchParams]);

    const handleManualRecheck = async () => {
        if (!orderId || checkingAgain) return;
        setCheckingAgain(true);
        const pendingCtx = loadPendingStayContext();
        pollAttemptsRef.current = 6;
        await pollOrderStatus(orderId, pendingCtx?.receiptToken || "");
        setCheckingAgain(false);
    };

    return (
        <div className="min-h-screen bg-cream-white flex items-center justify-center px-4 py-12">
            <div className="max-w-lg w-full rounded-2xl border border-border-light bg-white p-7 sm:p-9 shadow-sm text-center space-y-5">
                {phase === "verifying" && (
                    <>
                        <div className="w-14 h-14 mx-auto rounded-full bg-[#FAF7F0] border border-antique-gold/40 flex items-center justify-center">
                            <div className="w-7 h-7 border-2 border-antique-gold border-t-transparent rounded-full animate-spin" />
                        </div>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF7F0] text-dark-gold text-xs font-inter font-semibold uppercase tracking-wider">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            HDFC SmartGateway
                        </span>
                        <h1 className="font-cinzel text-2xl font-bold text-text-primary">
                            Confirming Your Booking
                        </h1>
                        <p className="text-sm font-inter text-text-secondary">{message}</p>
                        <p className="text-xs font-inter text-text-muted">Please do not close or refresh this window.</p>
                    </>
                )}

                {phase === "pending" && (
                    <>
                        <div className="w-14 h-14 mx-auto rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center">
                            <Clock className="w-7 h-7 text-amber-600" />
                        </div>
                        <h1 className="font-cinzel text-2xl font-bold text-text-primary">
                            Payment Confirmation Pending
                        </h1>
                        <p className="text-sm font-inter text-text-secondary">{message}</p>
                        {orderId && (
                            <div className="rounded-xl bg-[#FAF8F4] border border-border-light p-3.5 text-xs font-inter text-text-secondary space-y-1">
                                <div>Order Ref: <strong className="text-text-primary">{orderId}</strong></div>
                                {hdfcStatus && <div>Gateway Status: <strong className="text-amber-700">{hdfcStatus}</strong></div>}
                            </div>
                        )}
                        <div className="flex flex-wrap justify-center gap-3 pt-2">
                            <button
                                onClick={handleManualRecheck}
                                disabled={checkingAgain}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-dark-gold text-white text-sm font-inter font-semibold hover:opacity-95 disabled:opacity-60"
                            >
                                <RefreshCw className={`w-4 h-4 ${checkingAgain ? "animate-spin" : ""}`} />
                                Check Payment Status
                            </button>
                            <Link
                                href="/dashboard"
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border-light bg-white text-text-primary text-sm font-inter font-medium hover:bg-soft-gray"
                            >
                                Go to My Bookings
                            </Link>
                        </div>
                    </>
                )}

                {phase === "conflict" && (
                    <>
                        <div className="w-14 h-14 mx-auto rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center">
                            <AlertCircle className="w-7 h-7 text-amber-600" />
                        </div>
                        <h1 className="font-cinzel text-2xl font-bold text-text-primary">
                            Date Conflict Detected — Refund Initiated
                        </h1>
                        <p className="text-sm font-inter text-text-secondary">{message}</p>
                        {(txnId || orderId) && (
                            <div className="rounded-xl bg-[#FAF8F4] border border-border-light p-3.5 text-xs font-inter text-text-secondary space-y-1">
                                {orderId && <div>Order ID: <strong className="text-text-primary">{orderId}</strong></div>}
                                {txnId && <div>Transaction ID: <strong className="text-text-primary">{txnId}</strong></div>}
                            </div>
                        )}
                        <div className="flex flex-wrap justify-center gap-3 pt-2">
                            <Link
                                href="/staycation/contact"
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-dark-gold text-white text-sm font-inter font-semibold"
                            >
                                Contact Support
                            </Link>
                            <Link
                                href={returnPath}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border-light bg-white text-text-primary text-sm font-inter font-medium"
                            >
                                Choose Other Dates
                            </Link>
                        </div>
                    </>
                )}

                {phase === "failed" && (
                    <>
                        <div className="w-14 h-14 mx-auto rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center">
                            <AlertCircle className="w-7 h-7 text-rose-600" />
                        </div>
                        <h1 className="font-cinzel text-2xl font-bold text-text-primary">
                            Payment Not Completed
                        </h1>
                        <p className="text-sm font-inter text-text-secondary">{message}</p>
                        {(orderId || hdfcStatus) && (
                            <div className="rounded-xl bg-[#FAF8F4] border border-border-light p-3.5 text-xs font-inter text-text-secondary space-y-1">
                                {orderId && <div>Order ID: <strong className="text-text-primary">{orderId}</strong></div>}
                                {hdfcStatus && <div>Gateway Status: <strong className="text-rose-700">{hdfcStatus}</strong></div>}
                            </div>
                        )}
                        <div className="flex flex-wrap justify-center gap-3 pt-2">
                            <Link
                                href={returnPath}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-antique-gold to-dark-gold text-white text-sm font-inter font-semibold"
                            >
                                <CheckCircle2 className="w-4 h-4 hidden" />
                                Try Payment Again
                            </Link>
                            <Link
                                href="/staycation"
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border-light bg-white text-text-primary text-sm font-inter font-medium"
                            >
                                Back to Staycations
                            </Link>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

export default function StaycationPaymentCallbackPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-cream-white flex items-center justify-center px-4">
                    <div className="w-8 h-8 border-2 border-antique-gold border-t-transparent rounded-full animate-spin" />
                </div>
            }
        >
            <StaycationPaymentCallbackInner />
        </Suspense>
    );
}
