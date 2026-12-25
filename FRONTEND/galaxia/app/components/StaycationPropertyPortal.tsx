"use client";

import { useState, useEffect, useCallback } from "react";
import { Users, Info, Clock, CheckCircle, CheckCircle2, Ban, IndianRupee, RotateCcw, BedDouble, AlertTriangle, AlertCircle, X, Plus, CalendarDays, Phone, User as UserIcon, Upload, Camera, Loader2, MessageSquare, Image as ImageIcon, FileText, ChevronRight } from "lucide-react";
import CustomDatePicker from "./CustomDatePicker";
import IdProofModal from "./IdProofModal";
import { api } from "../../lib/api";
import ManualBookingModal from "./ManualBookingModal";
import { compressImage } from "../../lib/imageCompressor";
import { getStayMetaFromBooking, formatYmdLocal } from "@/lib/stayPricing";

const normalizeBookingYmd = (dateVal: unknown): string => {
    if (!dateVal) return "";
    if (dateVal instanceof Date) return formatYmdLocal(dateVal);
    const trimmed = String(dateVal).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? "" : formatYmdLocal(parsed);
};

const isUnitOccupiedOnDates = (opt: string, selectedBooking: any, bookings: any[]) => {
    if (!selectedBooking) return false;
    const sStartStr = normalizeBookingYmd(selectedBooking.rawCheckInDate);
    const sEndStr = normalizeBookingYmd(selectedBooking.rawCheckOutDate);

    return bookings.some(b => {
        if (b.rawId === selectedBooking.rawId) return false;
        const st = (b.status || "").toLowerCase();
        if (st !== "checked in" && st !== "checked_in") return false;
        if (!b.assignedUnit) return false;
        const units = b.assignedUnit.split(", ").map((u: string) => u.trim());
        if (!units.includes(opt)) return false;

        // Date overlap check using normalized YYYY-MM-DD strings
        const bStartStr = normalizeBookingYmd(b.rawCheckInDate);
        const bEndStr = normalizeBookingYmd(b.rawCheckOutDate);
        if (bStartStr && bEndStr && sStartStr && sEndStr) {
            if (bStartStr === bEndStr && sStartStr === sEndStr) {
                return bStartStr === sStartStr;
            }
            if (bStartStr === bEndStr) {
                return bStartStr >= sStartStr && bStartStr < sEndStr;
            }
            if (sStartStr === sEndStr) {
                return sStartStr >= bStartStr && sStartStr < bEndStr;
            }
            if (bStartStr >= sEndStr || bEndStr <= sStartStr) {
                return false; // No date overlap
            }
        }
        return true;
    });
};

const getUnitOptions = (booking: any) => {
    if (!booking) return [];
    const parent = (booking.parentProperty || "").toLowerCase();
    const sub = (booking.property || "").toLowerCase();
    
    if (parent.includes("amara") || sub.includes("amara")) {
        if (sub.includes("family") || sub.includes("amarafamily")) {
            return ["Family Room 1", "Family Room 2"];
        }
        return ["Couple Room 1", "Couple Room 2"];
    }
    if (parent.includes("amstel") || sub.includes("amstel")) {
        if (sub.includes("family")) {
            return ["Family Cottage"];
        } else {
            return [
                "Cottage 1", "Cottage 2", "Cottage 3", "Cottage 4", "Cottage 5",
                "Cottage 6", "Cottage 7", "Cottage 8", "Cottage 9", "Cottage 11",
                "Cottage 12", "Cottage 13", "Cottage 14", "Cottage 15"
            ];
        }
    } else if (parent.includes("ambrose") || sub.includes("ambrose")) {
        return ["TAKE-1", "ALTA", "SANTORINI", "BAMBOOSA", "CYPRESS"];
    }
    return [booking.property || ""];
};

type AddonEntry = {
    name?: string;
    quantity?: number | string;
};

type HospitalityAddonRequest = {
    status?: string;
    villaName?: string;
    items?: unknown;
    booking?: {
        property?: {
            slug?: string;
            name?: string;
        } | null;
    } | null;
};

/** Flatten booking addons JSON (handles nested transfer arrays, strings, or single objects). */
const flattenAddons = (raw: unknown): AddonEntry[] => {
    if (!raw) return [];
    let parsed: unknown = raw;
    if (typeof parsed === "string") {
        try {
            parsed = JSON.parse(parsed);
        } catch {
            return [];
        }
    }
    if (Array.isArray(parsed)) {
        const result: AddonEntry[] = [];
        for (const item of parsed) {
            if (!item) continue;
            if (Array.isArray(item) || typeof item === "string") {
                result.push(...flattenAddons(item));
            } else if (typeof item === "object") {
                result.push(item as AddonEntry);
            }
        }
        return result;
    }
    if (typeof parsed === "object") return [parsed as AddonEntry];
    return [];
};

/** Identify hospitality add-on requests belonging to Amstel Nest cottages. */
const isAmstelHospitalityRequest = (req: HospitalityAddonRequest): boolean => {
    const propSlug = String(req?.booking?.property?.slug || "").toLowerCase();
    const propName = String(req?.booking?.property?.name || "").toLowerCase();
    if (propSlug) return propSlug === "amstel-nest";
    if (propName) return propName.includes("amstel");
    const villa = String(req?.villaName || "").toLowerCase();
    return villa.includes("cottage") || villa.includes("amstel");
};

export default function StaycationPropertyPortal({
    properties,
    portalName,
    showAddonSummary = false,
}: {
    properties: string[];
    portalName: string;
    showAddonSummary?: boolean;
}) {
    const [bookings, setBookings] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [userRole, setUserRole] = useState<string>("");
    const [username, setUsername] = useState<string>("");

    useEffect(() => {
        api.get<any>("/auth/me").then(data => {
            setUserRole(data?.role || "");
            setUsername(data?.username || "");
        }).catch(() => {});
    }, []);

    const isTestViewer = userRole === "test_viewer" || username === "test";
    const normalizedUsername = (username || "").trim().toLowerCase();
    const isRanjit = normalizedUsername === "ranjit";
    const isAmaraPortal = portalName.toLowerCase().includes("amara");

    // Date Range Filters
    const [startDate, setStartDate] = useState(new Date());
    const [endDate, setEndDate] = useState(new Date());
    const [receptionistMode, setReceptionistMode] = useState<"checkin" | "checkout">("checkin");
    const [hospitalityAddons, setHospitalityAddons] = useState<HospitalityAddonRequest[]>([]);
    const activeDateStr = formatYmdLocal(startDate);

    useEffect(() => {
        if (!showAddonSummary || !activeDateStr) return;
        let cancelled = false;
        api.get(`/hospitality/requests?category=${encodeURIComponent("Experiences & Add-ons,Add-ons")}&date=${activeDateStr}`)
            .then((data: unknown) => {
                if (!cancelled) {
                    setHospitalityAddons(Array.isArray(data) ? (data as HospitalityAddonRequest[]) : []);
                }
            })
            .catch(() => {
                if (!cancelled) setHospitalityAddons([]);
            });
        return () => {
            cancelled = true;
        };
    }, [showAddonSummary, activeDateStr]);

    // Fetch bookings from API
    const fetchBookings = useCallback(async () => {
        try {
            const data = await api.get("/bookings/staycation");
            if (Array.isArray(data) && data.length > 0) {
                const mapped = data.map((b: any) => {
                    const meta = getStayMetaFromBooking(b);
                    const formattedCheckIn = b.checkInDate ? new Date(b.checkInDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : "";
                    const formattedCheckOut = meta.isOneDayStay
                        ? formattedCheckIn
                        : (b.checkOutDate ? new Date(b.checkOutDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : "");
                    return {
                        id: b.bookingRef || `#ST-${b.id}`,
                        rawId: b.id,
                        customer: b.customerName || "Unknown",
                        phone: b.customerPhone || "",
                        property: b.subProperty 
                            ? b.subProperty.name 
                            : (b.property?.name || "Unknown"),
                        parentProperty: b.property?.name || "Unknown",
                        guests: b.numGuests || 0,
                        kids: b.numKids || 0,
                        pets: b.numPets || 0,
                        checkInDate: formattedCheckIn,
                        checkOutDate: formattedCheckOut,
                        rawCheckInDate: b.checkInDate,
                        rawCheckOutDate: b.checkOutDate,
                        checkInTime: meta.isOneDayStay ? meta.checkInTime : "1:00 PM",
                        checkOutTime: meta.isOneDayStay ? meta.checkOutTime : "10:00 AM",
                        isOneDayStay: meta.isOneDayStay,
                        isDayStay: meta.isOneDayStay,
                        isBamboosa: meta.isBamboosa,
                        stayTypeBadge: meta.stayTypeBadge,
                        showFoodBadge: meta.showFoodBadge,
                        foodBadge: meta.foodBadge,
                        depositAmt: `₹${(b.securityDeposit !== null && b.securityDeposit !== undefined ? b.securityDeposit : (b.property?.name?.toLowerCase().includes("amara") ? 2000 * (b.numCottages || 1) : (b.property?.name?.includes("Amstel") || b.property?.name?.includes("Hill View")) ? 2000 : 3000)).toLocaleString('en-IN')}`,
                        remainingAmt: `₹${(b.balanceAmount || 0).toLocaleString('en-IN')}`,
                        idProofUrl: b.idProofUrl || null,
                        propertyId: b.propertyId,
                        subPropertyId: b.subPropertyId,
                        guestIds: (b.guestIds || []).map((g: any) => ({
                            id: g.id,
                            fileName: g.fileName,
                            fileType: g.fileType,
                        })),
                        rawStatus: b.status,
                        status: b.status === "checked_out" ? "Completed" : 
                                b.status === "confirmed" ? "Confirmed" : 
                                b.status === "checked_in" ? "Checked In" : 
                                b.status || "Pending",
                        addons: b.addons || null,
                        totalAmount: b.totalAmount || 0,
                        numCottages: b.numCottages || 1,
                        depositRefunded: b.depositRefunded || false,
                        depositRefundMethod: b.depositRefundMethod || null,
                        depositRefundedAt: b.depositRefundedAt || null,
                        depositMethod: b.depositMethod || null,
                        balanceMethod: b.balanceMethod || null,
                        depositCollected: b.depositCollected || false,
                        balanceCollected: b.balanceCollected || false,
                        upiPayments: b.upiPayments || [],
                        foodBills: b.foodBills || [],
                        extraGuestCharge: (b.extraGuests || []).reduce((sum: number, eg: any) => sum + (eg.chargeAmount || 0), 0),
                        extraGuestPayment: (b.extraGuests || []).map((eg: any) => eg.paymentMethod).filter(Boolean).join(", ") || "UPI",
                        extraGuests: b.extraGuests || [],
                        assignedUnit: b.assignedUnit || null,
                        comments: b.comments || null,
                    };
                });
                setBookings(mapped);
            }
        } catch (err) {
            console.error("Failed to fetch staycation bookings:", err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchBookings(); }, [fetchBookings]);

    const [isActionModalOpen, setIsActionModalOpen] = useState(false);
    const [selectedBooking, setSelectedBooking] = useState<any>(null);
    const [modalType, setModalType] = useState<"checkin" | "checkout">("checkin");
    const [previewGuestId, setPreviewGuestId] = useState<{ id: number; fileName: string | null; fileType: string | null } | null>(null);

    const [showReportModal, setShowReportModal] = useState(false);
    const [reportDate, setReportDate] = useState<string>(() => formatYmdLocal(new Date()));
    const [reportProperty, setReportProperty] = useState<"ambrose" | "amstel-nest" | "both">("both");
    const [reportLoading, setReportLoading] = useState(false);

    const generateDailyReportPDF = async () => {
        if (!reportDate) { alert("Please select a date"); return; }
        setReportLoading(true);
        try {
            const data = await api.get<{ bookings: any[]; summary: any }>(`/bookings/staycation/daily-report?date=${reportDate}&property=${reportProperty}`);
            if (!data || !data.bookings) { alert("No data returned"); setReportLoading(false); return; }

            const { default: jsPDF } = await import("jspdf");
            const autoTable = (await import("jspdf-autotable")).default;

            const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
            const pageWidth = doc.internal.pageSize.getWidth();

            // Title
            const propLabel = reportProperty === "ambrose" ? "Ambrose" : reportProperty === "amstel-nest" ? "Amstel Nest" : "Ambrose + Amstel Nest";
            const dateFormatted = new Date(reportDate + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });

            doc.setFontSize(18);
            doc.setFont("helvetica", "bold");
            doc.text("Galaxia Resorts — Daily Guest Report", pageWidth / 2, 15, { align: "center" });

            doc.setFontSize(12);
            doc.setFont("helvetica", "normal");
            doc.text(`Date: ${dateFormatted}  |  Property: ${propLabel}`, pageWidth / 2, 23, { align: "center" });

            doc.setFontSize(9);
            doc.setTextColor(100);
            doc.text(`Generated on: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`, pageWidth / 2, 28, { align: "center" });
            doc.setTextColor(0);

            // Table rows
            const tableRows = data.bookings.map((b: any, idx: number) => [
                idx + 1,
                b.customerName,
                b.propertyName + (b.subPropertyName ? ` (${b.subPropertyName})` : ""),
                b.numCottages,
                new Date(b.checkInDate + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
                new Date(b.checkOutDate + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
                b.stayType === "1 Day" || b.checkInDate === b.checkOutDate ? "1 Day" : b.numNights,
                b.numAdults,
                b.numChildren,
                b.foodPreference || "",
                `Rs. ${b.balanceAmount.toLocaleString("en-IN")}`,
                b.comments || ""
            ]);

            const margin = 14;
            autoTable(doc, {
                startY: 33,
                margin: { left: margin, right: margin },
                head: [[
                    "#", "Guest Name", "Property", "Villas", "Check-in", "Check-out", "Nights", "Adults", "Children", "Food Pref", "Balance", "Comments"
                ]],
                body: tableRows,
                theme: "grid",
                headStyles: { fillColor: [55, 48, 107], textColor: [255, 255, 255], fontSize: 8, fontStyle: "bold", halign: "center" },
                bodyStyles: { fontSize: 8, cellPadding: 2 },
                columnStyles: {
                    0: { halign: "center", cellWidth: 8 },
                    1: { cellWidth: 42 },
                    2: { cellWidth: 45 },
                    3: { halign: "center", cellWidth: 12 },
                    4: { halign: "center", cellWidth: 22 },
                    5: { halign: "center", cellWidth: 22 },
                    6: { halign: "center", cellWidth: 12 },
                    7: { halign: "center", cellWidth: 12 },
                    8: { halign: "center", cellWidth: 12 },
                    9: { cellWidth: 25 },
                    10: { halign: "right", cellWidth: 20 },
                    11: { cellWidth: 35 }
                }
            });

            // ─── Summary section — rounded colored cards ───
            const finalY = (doc as any).lastAutoTable?.finalY || 180;
            let yPos = finalY + 12;

            // Check if we need a new page for summary
            if (yPos > doc.internal.pageSize.getHeight() - 65) {
                doc.addPage();
                yPos = 15;
            }

            const s = data.summary;

            doc.setFontSize(13);
            doc.setFont("helvetica", "bold");
            doc.setTextColor(30, 30, 60);
            doc.text("Summary", 14, yPos);
            yPos += 8;

            // Helper: draw a rounded card (valueFontSize defaults to 16)
            const drawCard = (x: number, y: number, w: number, h: number, bgColor: number[], borderColor: number[], label: string, value: string, labelColor: number[], valueColor: number[], valueFontSize = 16) => {
                doc.setFillColor(bgColor[0], bgColor[1], bgColor[2]);
                doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
                doc.setLineWidth(0.4);
                doc.roundedRect(x, y, w, h, 3, 3, "FD");
                doc.setFontSize(7);
                doc.setFont("helvetica", "bold");
                doc.setTextColor(labelColor[0], labelColor[1], labelColor[2]);
                doc.text(label, x + w / 2, y + 7, { align: "center" });
                doc.setFontSize(valueFontSize);
                doc.setFont("helvetica", "bold");
                doc.setTextColor(valueColor[0], valueColor[1], valueColor[2]);
                doc.text(value, x + w / 2, y + (valueFontSize >= 14 ? 17 : 16), { align: "center" });
            };

            const cardH = 24;
            const gap = 5;
            const usableWidth = pageWidth - 2 * margin;

            // --- Row 1: Ambrose Adults, Ambrose Kids, Amstel Adults, Amstel Kids, Total Guests ---
            const row1CardW = 48;
            const row1TotalW = row1CardW * 5 + gap * 4;
            const row1StartX = margin + (usableWidth - row1TotalW) / 2;

            // Ambrose Adults — green tint
            drawCard(row1StartX, yPos, row1CardW, cardH,
                [230, 250, 235], [160, 210, 170],
                "AMBROSE ADULTS", String(s.ambrose?.adults || 0),
                [40, 120, 60], [20, 100, 40]
            );
            // Ambrose Kids — lighter green
            drawCard(row1StartX + (row1CardW + gap), yPos, row1CardW, cardH,
                [240, 255, 240], [180, 220, 180],
                "AMBROSE KIDS", String(s.ambrose?.children || 0),
                [60, 130, 70], [30, 110, 40]
            );
            // Amstel Adults — blue tint
            drawCard(row1StartX + (row1CardW + gap) * 2, yPos, row1CardW, cardH,
                [230, 240, 255], [150, 180, 230],
                "AMSTEL ADULTS", String(s.amstelNest?.adults || 0),
                [40, 70, 150], [20, 50, 140]
            );
            // Amstel Kids — lighter blue
            drawCard(row1StartX + (row1CardW + gap) * 3, yPos, row1CardW, cardH,
                [238, 245, 255], [170, 195, 240],
                "AMSTEL KIDS", String(s.amstelNest?.children || 0),
                [60, 90, 160], [30, 60, 150]
            );
            // Total Guests — dark card
            drawCard(row1StartX + (row1CardW + gap) * 4, yPos, row1CardW, cardH,
                [35, 40, 65], [35, 40, 65],
                "TOTAL GUESTS", String(s.grandTotal?.total || 0),
                [180, 190, 220], [255, 255, 255]
            );

            yPos += cardH + 8;

            // --- Row 2: Check-ins Today, Jain, Regular (+ Without Food when present) ---
            const withoutFoodCount = s.foodPreference?.withoutFood || 0;
            const hasWithoutFood = withoutFoodCount > 0;
            const row2CardW = hasWithoutFood ? 48 : 60;
            const row2Count = hasWithoutFood ? 4 : 3;
            const row2TotalW = row2CardW * row2Count + gap * (row2Count - 1);
            const row2StartX = margin + (usableWidth - row2TotalW) / 2;

            // Check-ins today — orange tint
            drawCard(row2StartX, yPos, row2CardW, cardH,
                [255, 243, 230], [245, 200, 150],
                "CHECK-INS TODAY", String(s.totalCheckIns || 0),
                [180, 100, 20], [200, 80, 0]
            );
            // Jain — warm yellow
            drawCard(row2StartX + row2CardW + gap, yPos, row2CardW, cardH,
                [255, 248, 230], [230, 200, 140],
                "JAIN", String(s.foodPreference?.jain || 0),
                [160, 120, 30], [180, 100, 0]
            );
            // Regular — light teal
            drawCard(row2StartX + (row2CardW + gap) * 2, yPos, row2CardW, cardH,
                [230, 248, 245], [160, 210, 200],
                "REGULAR (VEG)", String(s.foodPreference?.regular || 0),
                [40, 120, 110], [20, 100, 90]
            );
            if (hasWithoutFood) {
                // Without Food — soft rose/slate tint
                drawCard(row2StartX + (row2CardW + gap) * 3, yPos, row2CardW, cardH,
                    [255, 241, 242], [244, 180, 190],
                    "WITHOUT FOOD", String(withoutFoodCount),
                    [159, 18, 57], [136, 19, 55]
                );
            }

            doc.save(`daily_guest_report_${reportDate}.pdf`);
        } catch (err) {
            console.error("Failed to generate daily report PDF:", err);
            alert("Failed to generate Daily Guest Report PDF");
        } finally {
            setReportLoading(false);
        }
    };
    const [previewPaymentProof, setPreviewPaymentProof] = useState<any | null>(null);
    const [previewPaymentProofUrl, setPreviewPaymentProofUrl] = useState<string | null>(null);
    const [previewPaymentProofLoading, setPreviewPaymentProofLoading] = useState<boolean>(false);

    useEffect(() => {
        if (!previewPaymentProof) {
            setPreviewPaymentProofUrl(null);
            return;
        }

        let cancelled = false;
        (async () => {
            setPreviewPaymentProofLoading(true);
            try {
                const token = localStorage.getItem("galaxia_admin_token") || localStorage.getItem("galaxia_token") || "";
                const res = await fetch(`/api/upi-payments/image/${previewPaymentProof.id}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                if (cancelled) return;
                if (!res.ok) {
                    throw new Error("Failed to load");
                }
                const blob = await res.blob();
                if (cancelled) return;
                setPreviewPaymentProofUrl(URL.createObjectURL(blob));
            } catch (err) {
                console.error("Error loading payment proof:", err);
            } finally {
                if (!cancelled) setPreviewPaymentProofLoading(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [previewPaymentProof]);

    // Payment collection states
    const [collected20, setCollected20] = useState<string | null>(null);
    const [collectedSec, setCollectedSec] = useState<string | null>(null);
    // UPI proof files
    const [upiProofBalance, setUpiProofBalance] = useState<File | null>(null);
    const [upiProofDeposit, setUpiProofDeposit] = useState<File | null>(null);
    // Split payment amounts
    const [splitCashBalance, setSplitCashBalance] = useState<number>(0);
    const [splitUpiBalance, setSplitUpiBalance] = useState<number>(0);
    const [splitCashDeposit, setSplitCashDeposit] = useState<number>(0);
    const [splitUpiDeposit, setSplitUpiDeposit] = useState<number>(0);

    // Cancel modal state
    const [cancelModalBooking, setCancelModalBooking] = useState<any>(null);

    // Add Extra Guest states
    const [isAddGuestModalOpen, setIsAddGuestModalOpen] = useState(false);
    const [extraGuestForm, setExtraGuestForm] = useState({
        guests: 0,
        kids: 0,
        pets: 0,
        driverStay: 0,
        driverFood: 0,
        driverStayAndFood: 0,
        paymentMethod: "UPI",
        idFileName: ""
    });

    // Driver pricing from DB
    const [driverBasePrices, setDriverBasePrices] = useState({ stay: 500, food: 1000, stay_food: 1500 });
    useEffect(() => {
        api.get("/properties/driver-pricing").then((rows: any[]) => {
            const base = { stay: 500, food: 1000, stay_food: 1500 };
            for (const r of (rows || [])) {
                if (!r.overrideDate) base[r.type as keyof typeof base] = r.basePrice;
            }
            setDriverBasePrices(base);
        }).catch(() => {});
    }, []);

    // Food Bill modal states
    const [isFoodBillModalOpen, setIsFoodBillModalOpen] = useState(false);
    const [foodBillBooking, setFoodBillBooking] = useState<any>(null);
    const [foodBillForm, setFoodBillForm] = useState({ description: "", amount: "", paymentMethod: "cash" });
    const [foodBillUpiProof, setFoodBillUpiProof] = useState<File | null>(null);
    const [foodBillSubmitting, setFoodBillSubmitting] = useState(false);

    // Food Bill warning states
    const [foodBillWarningBooking, setFoodBillWarningBooking] = useState<any>(null);
    const [checkingFoodBill, setCheckingFoodBill] = useState(false);

    // E-menu food bill states
    const [foodBillItems, setFoodBillItems] = useState<Array<{ id: string; description: string; amount: number; isEMenu?: boolean }>>([]);
    const [customTotalAmount, setCustomTotalAmount] = useState<number | null>(null);
    const [customDescription, setCustomDescription] = useState<string | null>(null);
    const [assignedUnitInput, setAssignedUnitInput] = useState<string>("");
    const [multiAssignedUnits, setMultiAssignedUnits] = useState<string[]>([]);
    const [upiProofRefund, setUpiProofRefund] = useState<File | null>(null);
    const [uploadingRefund, setUploadingRefund] = useState(false);
    const [isAmbroseOverriding, setIsAmbroseOverriding] = useState<boolean>(false);

    useEffect(() => {
        if (selectedBooking && modalType === "checkin") {
            setIsAmbroseOverriding(false);
            const parent = (selectedBooking.parentProperty || "").toLowerCase();
            const isAmbrose = parent.includes("ambrose");
            
            if (isAmbrose) {
                setAssignedUnitInput(selectedBooking.property || "");
                setMultiAssignedUnits([selectedBooking.property || ""]);
            } else {
                const allOpts = getUnitOptions(selectedBooking);
                const opts = allOpts.filter(opt => !isUnitOccupiedOnDates(opt, selectedBooking, bookings));

                const numCottages = selectedBooking.numCottages || 1;
                if (numCottages > 1) {
                    const arr: string[] = [];
                    for (let i = 0; i < numCottages; i++) {
                        arr.push(opts[i] || opts[0] || allOpts[0] || "");
                    }
                    setMultiAssignedUnits(arr);
                } else {
                    if (opts.length > 0) {
                        const bookingProperty = (selectedBooking.property || "").toLowerCase();
                        const matchedIdx = opts.findIndex(opt => opt.toLowerCase() === bookingProperty || opt.toLowerCase().includes(bookingProperty));
                        if (matchedIdx !== -1) {
                            setAssignedUnitInput(opts[matchedIdx]);
                        } else {
                            setAssignedUnitInput(opts[0]);
                        }
                    } else {
                        setAssignedUnitInput(allOpts[0] || "");
                    }
                }
            }
        }
    }, [selectedBooking, modalType, bookings]);

    useEffect(() => {
        if (isFoodBillModalOpen && foodBillBooking) {
            const fetchEMenuRequests = async () => {
                try {
                    const token = localStorage.getItem("galaxia_admin_token") || localStorage.getItem("galaxia_token") || "";
                    const res = await fetch(`/api/hospitality/requests?bookingId=${foodBillBooking.rawId}&isBilled=false&status=fulfilled`, {
                        headers: { Authorization: `Bearer ${token}` }
                    });
                    if (res.ok) {
                        const data = await res.json();
                        const itemsList: Array<{ id: string; description: string; amount: number; isEMenu?: boolean }> = [];
                        data.forEach((req: any) => {
                            if (Array.isArray(req.items)) {
                                req.items.forEach((item: any, idx: number) => {
                                    itemsList.push({
                                        id: `emenu-${req.id}-${idx}`,
                                        description: `${item.name} x${item.quantity}${item.comment ? ` (${item.comment})` : ''}`,
                                        amount: (item.price || 0) * (item.quantity || 0),
                                        isEMenu: true
                                    });
                                });
                            }
                        });
                        setFoodBillItems(itemsList);
                    } else {
                        setFoodBillItems([]);
                    }
                } catch (err) {
                    console.error("Error fetching e-menu requests:", err);
                    setFoodBillItems([]);
                }
                setCustomTotalAmount(null);
                setCustomDescription(null);
            };
            fetchEMenuRequests();
        } else {
            setFoodBillItems([]);
            setCustomTotalAmount(null);
            setCustomDescription(null);
        }
    }, [isFoodBillModalOpen, foodBillBooking]);

    const handleCheckoutWithFoodBillCheck = async (booking: any) => {
        if (isTestViewer) {
            alert("Action disabled in test verification mode");
            return;
        }
        if (!booking.isCheckedIn && booking.rawStatus !== "checked_in" && booking.status !== "Checked In") {
            alert("This guest has not completed check-in yet. Please complete check-in first.");
            return;
        }

        const isManagerRestricted = ["ranjit", "devi", "devidas"].includes((username || "").toLowerCase());
        const isAmbroseOrAmstelOrAmara = portalName.toLowerCase().includes("ambrose") || portalName.toLowerCase().includes("amstel") || portalName.toLowerCase().includes("amara");

        if (!isManagerRestricted || !isAmbroseOrAmstelOrAmara) {
            // Owners/other roles or non-food bill portals: proceed directly
            setSelectedBooking(booking);
            setModalType('checkout');
            setIsActionModalOpen(true);
            return;
        }
        
        // Check for unbilled e-menu orders
        setCheckingFoodBill(true);
        try {
            const token = localStorage.getItem("galaxia_admin_token") || localStorage.getItem("galaxia_token") || "";
            const res = await fetch(`/api/hospitality/requests?bookingId=${booking.rawId}&isBilled=false&status=fulfilled`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await res.json();
            const unbilledOrders = Array.isArray(data) ? data : [];
            
            if (unbilledOrders.length > 0) {
                // Has unbilled food orders — show warning
                setFoodBillWarningBooking(booking);
            } else {
                // No unbilled food orders — proceed normally
                setSelectedBooking(booking);
                setModalType('checkout');
                setIsActionModalOpen(true);
            }
        } catch (err) {
            console.error("Failed to check food bill status:", err);
            // On error, still show warning to be safe
            setFoodBillWarningBooking(booking);
        } finally {
            setCheckingFoodBill(false);
        }
    };

    const handleFoodBillSubmit = async () => {
        if (!foodBillBooking) return;

        const sumOfItems = foodBillItems.reduce((sum, item) => sum + (parseInt(item.amount as any) || 0), 0);
        const finalAmount = customTotalAmount !== null ? customTotalAmount : sumOfItems;
        const autoDescription = foodBillItems.map(item => `${item.description} (₹${item.amount})`).join(", ");
        const finalDescription = (customDescription !== null ? customDescription : autoDescription).trim();

        if (!finalDescription || !finalAmount || finalAmount <= 0) {
            alert("Description and a positive Amount are required.");
            return;
        }

        setFoodBillSubmitting(true);
        try {
            let upiProofUrl = null;
            let upiProofKey = null;
             if (foodBillForm.paymentMethod === "upi" && foodBillUpiProof) {
                 const compressed = await compressImage(foodBillUpiProof);
                 const formData = new FormData();
                 formData.append("file", compressed);
                 formData.append("category", "food-bill-proofs");
                 const uploadData = await api.upload<{ url: string }>("/uploads/general", formData);
                 upiProofUrl = uploadData.url;
                 try {
                     const urlObj = new URL(uploadData.url);
                     upiProofKey = urlObj.pathname.slice(1);
                 } catch {
                     upiProofKey = uploadData.url;
                 }
             }
            await api.post("/stay-food-bills", {
                bookingId: foodBillBooking.rawId,
                description: finalDescription,
                amount: finalAmount,
                paymentMethod: foodBillForm.paymentMethod,
                upiProofUrl,
                upiProofKey,
            });

            // Mark e-menu requests as billed
            try {
                const token = localStorage.getItem("galaxia_admin_token") || localStorage.getItem("galaxia_token") || "";
                await fetch(`/api/hospitality/requests/bill/${foodBillBooking.rawId}`, {
                    method: "PUT",
                    headers: { 
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json"
                    }
                });
            } catch (err) {
                console.error("Failed to mark hospitality requests as billed:", err);
            }

            setIsFoodBillModalOpen(false);
            setFoodBillForm({ description: "", amount: "", paymentMethod: "cash" });
            setFoodBillUpiProof(null);
            fetchBookings();
            alert("Food bill added successfully!");
        } catch (err) {
            console.error("Failed to add food bill:", err);
            const msg = err instanceof Error ? err.message : "";
            alert(msg ? `Failed to add food bill: ${msg}` : "Failed to add food bill");
        } finally {
            setFoodBillSubmitting(false);
        }
    };

    const isAmaraBooking = (b: any) => {
        if (!b) return false;
        const s = ((b.parentProperty || "") + " " + (b.property || "")).toLowerCase();
        return s.includes("amara");
    };

    const calculateAmaraExtraAdultTotal = (b: any, count: number) => {
        if (!b || count <= 0) return 0;
        const start = b.rawCheckInDate ? new Date(b.rawCheckInDate) : new Date();
        const end = b.rawCheckOutDate ? new Date(b.rawCheckOutDate) : new Date();
        const nights = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));
        let total = 0;
        for (let i = 0; i < nights; i++) {
            const d = new Date(start);
            d.setDate(d.getDate() + i);
            const day = d.getDay();
            const isWeekend = day === 0 || day === 5 || day === 6; // Fri, Sat, Sun
            total += (isWeekend ? 1800 : 1200) * count;
        }
        return total;
    };

    const getGuestPricing = (booking: any) => {
        const prop = booking?.property || "";
        const parentProp = booking?.parentProperty || "";
        let extraAdultPrice = 0;
        let extraKidPrice = 1000;
        if (prop.toLowerCase().includes("amara") || parentProp.toLowerCase().includes("amara")) {
            const start = booking?.rawCheckInDate ? new Date(booking.rawCheckInDate) : new Date();
            const day = start.getDay();
            const isWeekend = day === 0 || day === 5 || day === 6;
            extraAdultPrice = isWeekend ? 1800 : 1200;
            extraKidPrice = 800;
        }
        else if (prop.includes("Hill View") || parentProp.includes("Hill View")) { extraAdultPrice = 600; extraKidPrice = 400; }
        else if (prop.includes("Mount View") || parentProp.includes("Mount View")) { extraAdultPrice = 800; extraKidPrice = 500; }
        else if (prop.includes("Heavenly Villa") || parentProp.includes("Heavenly Villa")) { extraAdultPrice = 800; extraKidPrice = 500; }
        else if (prop.includes("La Paraiso") || parentProp.includes("La Paraiso")) { extraAdultPrice = 1200; extraKidPrice = 800; }
        else if (prop.includes("Amstel") || parentProp.includes("Amstel")) { extraAdultPrice = 2000; extraKidPrice = 1000; }
        else if (prop.includes("Ambrose") || parentProp.includes("Ambrose")) { extraAdultPrice = 2000; extraKidPrice = 1000; }
        return { extraAdultPrice, extraKidPrice };
    };

    const calculateExtraGuestPrice = (
        includeGuests = true,
        includePets = true,
        includeDriverStay = true,
        includeDriverFood = true,
        includeDriverStayAndFood = true,
        includeKids = true
    ) => {
        if (!selectedBooking) return 0;

        const start = selectedBooking.rawCheckInDate ? new Date(selectedBooking.rawCheckInDate) : new Date();
        const end = selectedBooking.rawCheckOutDate ? new Date(selectedBooking.rawCheckOutDate) : new Date();
        const nights = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));

        const { extraAdultPrice, extraKidPrice } = getGuestPricing(selectedBooking);
        const isAmara = isAmaraBooking(selectedBooking);

        let total = 0;
        if (includeGuests) {
            total += isAmara
                ? calculateAmaraExtraAdultTotal(selectedBooking, extraGuestForm.guests || 0)
                : extraAdultPrice * (extraGuestForm.guests || 0) * nights;
        }
        if (includeKids) total += extraKidPrice * (extraGuestForm.kids || 0) * nights;
        if (includePets) total += isAmara ? 500 * (extraGuestForm.pets || 0) : 600 * (extraGuestForm.pets || 0) * nights;
        if (includeDriverStay) total += driverBasePrices.stay * (extraGuestForm.driverStay || 0) * nights;
        if (includeDriverFood) total += driverBasePrices.food * (extraGuestForm.driverFood || 0) * nights;
        if (includeDriverStayAndFood) total += driverBasePrices.stay_food * (extraGuestForm.driverStayAndFood || 0) * nights;

        return Math.round(total);
    };

    const handleAddExtraGuestSubmit = async () => {
        if (!selectedBooking) return;
        const totalCost = calculateExtraGuestPrice();
        if (totalCost <= 0) {
            alert("Please select at least one extra guest, kid, pet, or driver addable.");
            return;
        }
        try {
            const start = selectedBooking.rawCheckInDate ? new Date(selectedBooking.rawCheckInDate) : new Date();
            const end = selectedBooking.rawCheckOutDate ? new Date(selectedBooking.rawCheckOutDate) : new Date();
            const nights = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));
            const { extraAdultPrice, extraKidPrice } = getGuestPricing(selectedBooking);
            const isAmara = isAmaraBooking(selectedBooking);

            if (extraGuestForm.guests > 0) {
                const extraCharge = isAmara
                    ? calculateAmaraExtraAdultTotal(selectedBooking, extraGuestForm.guests)
                    : extraAdultPrice * extraGuestForm.guests * nights;
                await api.post(`/bookings/staycation/${selectedBooking.rawId}/extra-guest`, {
                    guestName: extraGuestForm.guests === 1 ? "Extra Guest" : `Extra Guest (${extraGuestForm.guests})`,
                    idProofType: "Uploaded",
                    chargeAmount: extraCharge,
                    paymentMethod: extraGuestForm.paymentMethod,
                    count: extraGuestForm.guests,
                    isKid: false
                });
            }
            if (extraGuestForm.kids > 0) {
                const extraKidsCharge = extraKidPrice * extraGuestForm.kids * nights;
                await api.post(`/bookings/staycation/${selectedBooking.rawId}/extra-guest`, {
                    guestName: extraGuestForm.kids === 1 ? "Extra Kid" : `Extra Kid (${extraGuestForm.kids})`,
                    idProofType: "None",
                    chargeAmount: extraKidsCharge,
                    paymentMethod: extraGuestForm.paymentMethod,
                    count: extraGuestForm.kids,
                    isKid: true
                });
            }
            if (extraGuestForm.pets > 0) {
                const petsCharge = isAmara ? 500 * extraGuestForm.pets : 600 * extraGuestForm.pets * nights;
                if (petsCharge > 0) {
                    await api.post(`/bookings/staycation/${selectedBooking.rawId}/extra-guest`, {
                        guestName: `Pet (${extraGuestForm.pets})`,
                        idProofType: "None",
                        chargeAmount: petsCharge,
                        paymentMethod: extraGuestForm.paymentMethod,
                        count: extraGuestForm.pets,
                        isPet: true
                    });
                }
            }
            if (extraGuestForm.driverStay > 0) {
                const driverStayCharge = driverBasePrices.stay * extraGuestForm.driverStay * nights;
                if (driverStayCharge > 0) {
                    await api.post(`/bookings/staycation/${selectedBooking.rawId}/extra-guest`, {
                        guestName: `Driver - Stay (${extraGuestForm.driverStay})`,
                        idProofType: "None",
                        chargeAmount: driverStayCharge,
                        paymentMethod: extraGuestForm.paymentMethod,
                        count: extraGuestForm.driverStay,
                        isDriver: true
                    });
                }
            }
            if (extraGuestForm.driverFood > 0) {
                const driverFoodCharge = driverBasePrices.food * extraGuestForm.driverFood * nights;
                if (driverFoodCharge > 0) {
                    await api.post(`/bookings/staycation/${selectedBooking.rawId}/extra-guest`, {
                        guestName: `Driver - Food (${extraGuestForm.driverFood})`,
                        idProofType: "None",
                        chargeAmount: driverFoodCharge,
                        paymentMethod: extraGuestForm.paymentMethod,
                        count: extraGuestForm.driverFood,
                        isDriver: true
                    });
                }
            }
            if (extraGuestForm.driverStayAndFood > 0) {
                const driverStayAndFoodCharge = driverBasePrices.stay_food * extraGuestForm.driverStayAndFood * nights;
                if (driverStayAndFoodCharge > 0) {
                    await api.post(`/bookings/staycation/${selectedBooking.rawId}/extra-guest`, {
                        guestName: `Driver - Stay + Food (${extraGuestForm.driverStayAndFood})`,
                        idProofType: "None",
                        chargeAmount: driverStayAndFoodCharge,
                        paymentMethod: extraGuestForm.paymentMethod,
                        count: extraGuestForm.driverStayAndFood,
                        isDriver: true
                    });
                }
            }
            fetchBookings();
            setIsAddGuestModalOpen(false);
        } catch (err) {
            alert("Failed to add extra guest / addable");
        }
    };

    // Manual Booking states
    const [isManualBookingOpen, setIsManualBookingOpen] = useState(false);


    useEffect(() => {
        if (!isActionModalOpen) {
            setCollected20(null);
            setCollectedSec(null);
            setSplitCashBalance(0);
            setSplitUpiBalance(0);
            setSplitCashDeposit(0);
            setSplitUpiDeposit(0);
        }
    }, [isActionModalOpen]);


    // Filter to logically evaluate if a booking intersects the query date range.
    const todaysBookings = bookings.map(b => {
        const matchesProperty = properties.some(p => b.property.includes(p) || (b.parentProperty && b.parentProperty === p));
        if (!matchesProperty) return null;
        
        // Normalize status check to lowercase to handle both backend and frontend casings
        const normStatus = (b.status || "").toLowerCase();
        if (normStatus === "cancelled" || normStatus === "transferred" || normStatus === "no_show" || normStatus === "no-show") return null;

        const fmtLocalDateStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        const selectedDateStr = fmtLocalDateStr(startDate);
        const todayLocalYmd = formatYmdLocal(new Date());

        const rawCID = b.rawCheckInDate ? b.rawCheckInDate.slice(0, 10) : "";
        const rawCOD = b.rawCheckOutDate ? b.rawCheckOutDate.slice(0, 10) : "";

        if (receptionistMode === "checkin") {
            // Active check-ins today: check-in <= selected day AND checkout > selected day (or same-day 1-day stay)
            const isActiveToday = (rawCID <= selectedDateStr && rawCOD > selectedDateStr) || (b.isOneDayStay && rawCID === selectedDateStr);
            if (isActiveToday) {
                const isContinue = rawCID < selectedDateStr;
                const isCheckedIn = b.rawStatus === "checked_in" || b.status === "Checked In" || b.status === "checked_in";
                let resolvedStatus = "Pending";
                if (isCheckedIn) {
                    resolvedStatus = "Checked In";
                } else if (b.rawStatus === "checked_out" || b.status === "checked_out" || b.status === "Completed") {
                    resolvedStatus = "Checked Out";
                }
                return { ...b, isContinue, status: resolvedStatus, isCheckedIn };
            }
        } else {
            // Checkout today: Night Stay on rawCOD === selectedDateStr; 1-Day Stay on same-day rawCID === selectedDateStr (or overdue checked_in past midnight)
            const isCheckoutToday =
                (!b.isOneDayStay && rawCOD === selectedDateStr) ||
                (b.isOneDayStay && rawCID === selectedDateStr) ||
                (b.isOneDayStay && (b.rawStatus === "checked_in" || b.status === "Checked In") && rawCID < selectedDateStr && selectedDateStr <= todayLocalYmd);
            if (isCheckoutToday) {
                const isCheckedOut = b.rawStatus === "checked_out" || b.status === "Completed" || b.status === "checked_out" || b.status === "checked-out";
                const isCheckedIn = b.rawStatus === "checked_in" || b.status === "Checked In" || b.status === "checked_in";
                const resolvedStatus = isCheckedOut ? "Checked Out" : isCheckedIn ? "Checked In" : "Pending";
                return { ...b, status: resolvedStatus, isCheckedIn };
            }
        }
        return null;
    }).filter(Boolean) as any[];

    const handleAction = async (booking: any, newStatus: string) => {
        try {
            const numericId = booking.rawId;

            // Upload UPI proof images first if checking in
            if (newStatus === "Checked In" && selectedBooking) {
                const balanceAmt = parseInt(selectedBooking.remainingAmt.replace('₹', '').replace(/,/g, '')) || 0;
                const depositAmt = parseInt(selectedBooking.depositAmt.replace('₹', '').replace(/,/g, '')) || 0;

                const token = localStorage.getItem("galaxia_admin_token") || localStorage.getItem("galaxia_token") || "";
                const employee = await api.get(`/employees?propertyId=${selectedBooking.propertyId || ''}`);
                const empId = Array.isArray(employee) && employee[0] ? employee[0].id : null;

                const hasUpiBalance = collected20 === "UPI" || (collected20 === "Split" && splitUpiBalance > 0);
                const actualUpiBalanceAmt = collected20 === "UPI" ? balanceAmt : splitUpiBalance;
                
                let balanceUpiPromise = Promise.resolve();
                if (hasUpiBalance && upiProofBalance) {
                    const compressed = await compressImage(upiProofBalance);
                    const fd = new FormData();
                    fd.append("file", compressed);
                    if (empId) fd.append("employeeId", String(empId));
                    fd.append("bookingRef", booking.id || '');
                    fd.append("guestName", booking.customer || '');
                    fd.append("amount", String(actualUpiBalanceAmt));
                    fd.append("paymentType", "balance");
                    fd.append("note", `Balance — ${selectedBooking.property}`);
                    balanceUpiPromise = api.upload("/upi-payments/upload", fd);
                }

                const hasUpiDeposit = collectedSec === "UPI" || (collectedSec === "Split" && splitUpiDeposit > 0);
                const actualUpiDepositAmt = collectedSec === "UPI" ? depositAmt : splitUpiDeposit;
                
                let depositUpiPromise = Promise.resolve();
                if (hasUpiDeposit && upiProofDeposit) {
                    const compressed = await compressImage(upiProofDeposit);
                    const fd = new FormData();
                    fd.append("file", compressed);
                    if (empId) fd.append("employeeId", String(empId));
                    fd.append("bookingRef", booking.id || '');
                    fd.append("guestName", booking.customer || '');
                    fd.append("amount", String(actualUpiDepositAmt));
                    fd.append("paymentType", "deposit");
                    fd.append("note", `Security deposit — ${selectedBooking.property}`);
                    depositUpiPromise = api.upload("/upi-payments/upload", fd);
                }

                await Promise.all([balanceUpiPromise, depositUpiPromise]);
            }

            if (newStatus === "Checked Out" || newStatus === "Completed") {
                if (booking.rawStatus !== "checked_in" && booking.status !== "Checked In") {
                    alert("Cannot check out a booking that has not completed check-in.");
                    return;
                }
            }

            await api.patch(`/bookings/staycation/${numericId}/status`, { 
                status: newStatus === "Checked In" ? "checked_in" : 
                        newStatus === "Cancelled" ? "cancelled" : 
                        (newStatus === "Checked Out" || newStatus === "Completed") ? "checked_out" : "confirmed",
                ...(newStatus === "Checked In" ? { 
                    assignedUnit: selectedBooking && selectedBooking.numCottages > 1 
                        ? multiAssignedUnits.filter(Boolean).join(", ") 
                        : assignedUnitInput 
                } : {})
            });
            
            // Record payment if checking in
            if (newStatus === "Checked In" && selectedBooking) {
                const balanceAmt = parseInt(selectedBooking.remainingAmt.replace('₹', '').replace(/,/g, '')) || 0;
                const depositAmt = parseInt(selectedBooking.depositAmt.replace('₹', '').replace(/,/g, '')) || 0;

                if (collected20 === "Split") {
                    if (splitCashBalance > 0) {
                        await api.post(`/bookings/staycation/${numericId}/payment`, {
                            paymentType: "balance",
                            amount: splitCashBalance,
                            method: "Cash"
                        });
                    }
                    if (splitUpiBalance > 0) {
                        await api.post(`/bookings/staycation/${numericId}/payment`, {
                            paymentType: "balance",
                            amount: splitUpiBalance,
                            method: "UPI"
                        });
                    }
                } else {
                    await api.post(`/bookings/staycation/${numericId}/payment`, {
                        paymentType: "balance",
                        amount: balanceAmt,
                        method: collected20
                    });
                }

                if (collectedSec === "Split") {
                    if (splitCashDeposit > 0) {
                        await api.post(`/bookings/staycation/${numericId}/payment`, {
                            paymentType: "deposit",
                            amount: splitCashDeposit,
                            method: "Cash"
                        });
                    }
                    if (splitUpiDeposit > 0) {
                        await api.post(`/bookings/staycation/${numericId}/payment`, {
                            paymentType: "deposit",
                            amount: splitUpiDeposit,
                            method: "UPI"
                        });
                    }
                } else {
                    await api.post(`/bookings/staycation/${numericId}/payment`, {
                        paymentType: "deposit",
                        amount: depositAmt,
                        method: collectedSec
                    });
                }

                // Reset states
                setUpiProofBalance(null);
                setUpiProofDeposit(null);
                setSplitCashBalance(0);
                setSplitUpiBalance(0);
                setSplitCashDeposit(0);
                setSplitUpiDeposit(0);
            }

            fetchBookings();
        } catch (err) {
            alert("Failed to update booking status");
        }
    };

    const handleUpdateComments = async (bookingId: number | string, newComments: string) => {
        try {
            await api.patch(`/bookings/staycation/${bookingId}`, {
                comments: newComments
            });
            setBookings(prev => prev.map(b => b.id === bookingId ? { ...b, comments: newComments } : b));
        } catch (err) {
            console.error("Failed to update comments:", err);
            alert("Failed to update comments.");
        }
    };

    // Manager check-in restrictions (Ranjit / Devidas only)
    const isManagerRestricted = ["ranjit", "devi", "devidas"].includes((username || "").toLowerCase());
    const todayStr = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; })();
    const selectedDateStr = (() => { const d = startDate; return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; })();
    const isFutureDate = selectedDateStr > todayStr;
    
    // Find pending checkouts (bookings that are checked in but checkout date is today or earlier)
    const pendingPastCheckouts = isManagerRestricted ? bookings.filter(b => {
        const cod = b.rawCheckOutDate ? b.rawCheckOutDate.slice(0, 10) : "";
        const st = (b.status || "").toLowerCase();
        // Must have a checkout date that is today or before
        if (!cod || cod > todayStr) return false;
        // Must still be in checked-in state (not completed)
        if (st === "checked_in" || st === "checked in") return true;
        return false;
    }) : [];
    
    const checkinBlocked = isManagerRestricted && (isFutureDate || pendingPastCheckouts.length > 0);

    // Compute selected-date Mud Bath & Decoration totals (booking add-ons + hospitality e-menu add-ons)
    const { mudBathCount, decorationCount } = (() => {
        if (!showAddonSummary) return { mudBathCount: 0, decorationCount: 0 };

        let mudBath = 0;
        let decoration = 0;

        for (const b of bookings) {
            const matchesProperty = properties.some(
                (p) => b.property.includes(p) || (b.parentProperty && b.parentProperty === p)
            );
            if (!matchesProperty) continue;

            const normStatus = (b.status || "").toLowerCase();
            if (
                normStatus === "cancelled" ||
                normStatus === "transferred" ||
                normStatus === "no_show" ||
                normStatus === "no-show"
            ) {
                continue;
            }

            const rawCID = b.rawCheckInDate ? b.rawCheckInDate.slice(0, 10) : "";
            const rawCOD = b.rawCheckOutDate ? b.rawCheckOutDate.slice(0, 10) : "";
            const isActiveOnDate =
                (rawCID <= selectedDateStr && rawCOD > selectedDateStr) ||
                (b.isOneDayStay && rawCID === selectedDateStr);
            if (!isActiveOnDate) continue;

            for (const addon of flattenAddons(b.addons)) {
                const name = String(addon?.name || "").trim().toLowerCase();
                if (name === "mud bath") {
                    mudBath += Math.max(1, Number(addon?.quantity ?? 1) || 1);
                } else if (name === "celebration add-on") {
                    decoration += Math.max(1, Number(addon?.quantity ?? 1) || 1);
                }
            }
        }

        for (const req of hospitalityAddons) {
            if (!isAmstelHospitalityRequest(req)) continue;
            if (String(req?.status || "").toLowerCase() === "cancelled") continue;
            let items = req?.items;
            if (typeof items === "string") {
                try {
                    items = JSON.parse(items);
                } catch {
                    items = [];
                }
            }
            if (!Array.isArray(items)) continue;
            for (const item of items) {
                const qty = Math.max(0, Number(item?.quantity ?? 1) || 0);
                if (qty <= 0) continue;
                const itemId = String(item?.id || "").trim().toLowerCase();
                const itemName = String(item?.name || "").trim().toLowerCase();
                if (itemId.startsWith("mud_bath") || itemName.includes("mud bath")) {
                    mudBath += qty;
                } else if (
                    itemId === "celebration_decor" ||
                    itemName.includes("decoration") ||
                    itemName.includes("celebration decor")
                ) {
                    decoration += qty;
                }
            }
        }

        return { mudBathCount: mudBath, decorationCount: decoration };
    })();

    return (
        <>
        <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300">
            {/* Header Info */}
            <div className="flex flex-col gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-800 tracking-tight">
                            {portalName.replace(" | Owner View", "")}
                        </h1>
                        <p className="text-sm font-medium text-slate-500 mt-1">Bookings dashboard filtered by checkin/checkout mode.</p>
                    </div>
                    {showAddonSummary && (
                        <div className="grid grid-cols-2 gap-3 sm:min-w-[280px] shrink-0">
                            <div className="bg-amber-50 border-amber-200 text-amber-800 border rounded-xl p-3 text-center">
                                <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">Mud Bath</p>
                                <p className="text-2xl font-black mt-0.5">{mudBathCount}</p>
                            </div>
                            <div className="bg-purple-50 border-purple-200 text-purple-700 border rounded-xl p-3 text-center">
                                <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">Decoration</p>
                                <p className="text-2xl font-black mt-0.5">{decorationCount}</p>
                            </div>
                        </div>
                    )}
                </div>
                <div className="flex flex-col md:flex-row items-start md:items-center gap-3">
                    <button
                        onClick={isTestViewer ? undefined : () => setIsManualBookingOpen(true)}
                        disabled={isTestViewer}
                        title={isTestViewer ? "Action disabled in test verification mode" : undefined}
                        className={`bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm flex items-center gap-2 transition-colors mr-2 border border-purple-700 ${isTestViewer ? "opacity-50 cursor-not-allowed" : ""}`}
                    >
                        <Plus size={16} /> <span className="hidden sm:inline">Manual Booking</span><span className="sm:hidden">New Booking</span>
                    </button>
                    <div className="flex items-center gap-3 flex-wrap">
                        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl shadow-sm border border-slate-200">
                            <button
                                onClick={() => setReceptionistMode("checkin")}
                                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 ${
                                    receptionistMode === "checkin"
                                        ? "bg-white text-indigo-600 shadow-sm border border-slate-200/50"
                                        : "text-slate-500 hover:text-slate-800"
                                }`}
                            >
                                Checkins
                            </button>
                            <button
                                onClick={() => setReceptionistMode("checkout")}
                                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 ${
                                    receptionistMode === "checkout"
                                        ? "bg-white text-indigo-600 shadow-sm border border-slate-200/50"
                                        : "text-slate-500 hover:text-slate-800"
                                }`}
                            >
                                Checkouts
                            </button>
                        </div>
                         <CustomDatePicker date={startDate} onDateChange={(d) => {
                             setStartDate(d);
                             setEndDate(d);
                         }} />
                         {!portalName.toLowerCase().includes("amara") && (
                         <button
                             onClick={() => {
                                 setReportDate(formatYmdLocal(startDate));
                                 const lowerPortal = portalName.toLowerCase();
                                 if (lowerPortal.includes("ambrose")) {
                                     setReportProperty("ambrose");
                                 } else if (lowerPortal.includes("amstel")) {
                                     setReportProperty("amstel-nest");
                                 } else {
                                     setReportProperty("both");
                                 }
                                 setShowReportModal(true);
                             }}
                             className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg shadow-indigo-500/25 hover:shadow-xl hover:shadow-indigo-500/30 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                         >
                             <FileText size={16} /> Daily Report
                         </button>
                         )}
                     </div>
                </div>
            </div>

            {checkinBlocked && receptionistMode === 'checkin' && (
                <div className="bg-red-50 border border-red-200 rounded-2xl shadow-sm p-4 flex items-center gap-3 text-red-800 mb-6">
                    <AlertTriangle size={24} className="text-red-600 shrink-0" />
                    <div>
                        <h3 className="font-bold">Check-ins Blocked</h3>
                        <p className="text-sm font-medium mt-1">
                            {pendingPastCheckouts.length > 0 
                                ? `⚠ ${pendingPastCheckouts.length} checkout(s) from today or earlier are still pending. Complete all checkouts before taking new check-ins.` 
                                : "⚠ Future date check-ins are not allowed. You can only perform check-ins for today's date."}
                        </p>
                    </div>
                </div>
            )}

            {todaysBookings.length === 0 ? (
                <div className="bg-white border text-center border-slate-200 rounded-2xl shadow-sm p-16 flex flex-col items-center justify-center">
                    <div className="w-16 h-16 bg-slate-50 border border-slate-100 rounded-full flex items-center justify-center mb-4 text-slate-400">
                        <BedDouble size={32} />
                    </div>
                    <h2 className="text-xl font-bold text-slate-800 tracking-tight mb-2">No Bookings Found</h2>
                    <p className="text-sm font-medium text-slate-500">There are no {receptionistMode === "checkin" ? "checkins" : "checkouts"} today.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-6">
                    {todaysBookings.map((booking) => (
                        <div key={booking.id} className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col md:flex-row">

                            {/* Left Col: Details */}
                            <div className="p-6 md:w-2/3 border-b md:border-b-0 md:border-r border-slate-100">
                                <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
                                    <div className="flex items-center flex-wrap gap-2">
                                        <span className="text-sm font-bold text-slate-800">{booking.id}</span>
                                        <span className="inline-flex items-center px-2.5 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold rounded border border-emerald-100 uppercase tracking-wider">
                                            {booking.property}
                                        </span>
                                        {booking.stayTypeBadge && (
                                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border uppercase tracking-wider ${
                                                booking.isOneDayStay
                                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                                    : "bg-indigo-50 text-indigo-700 border-indigo-200"
                                            }`}>
                                                {booking.stayTypeBadge}
                                            </span>
                                        )}
                                        {booking.showFoodBadge && booking.foodBadge && (
                                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border uppercase tracking-wider ${
                                                booking.foodBadge === "With Food"
                                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                    : "bg-rose-50 text-rose-700 border-rose-200"
                                            }`}>
                                                {booking.foodBadge}
                                            </span>
                                        )}
                                    </div>
                                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${
                                        booking.status === 'Checked In' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' :
                                        booking.status === 'Checked Out' ? 'bg-slate-100 text-slate-600 border-slate-300' :
                                        booking.status === 'Pending' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                        'bg-slate-50 text-slate-700 border-slate-200'
                                    }`}>
                                        {booking.status}
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 lg:grid-cols-5 gap-6 mt-6">
                                    <div>
                                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">Guest</p>
                                        <p className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                            {booking.customer}
                                            {booking.isContinue && (
                                                <span className="text-red-600 font-extrabold text-sm ml-1.5 animate-pulse">(Continue)</span>
                                            )}
                                        </p>
                                        {booking.phone && (
                                            <p className="text-xs font-medium text-slate-500 mt-0.5 flex items-center gap-1">
                                                <Phone size={11} className="text-slate-400" />
                                                {booking.phone}
                                            </p>
                                        )}
                                    </div>
                                    <div>
                                         <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">Number of Guests</p>
                                         <p className="text-xl tracking-tight font-black text-slate-800">{booking.guests} adults{booking.kids > 0 && <span className="text-sm font-bold text-blue-600 ml-2">+ {booking.kids} kid{booking.kids > 1 ? 's' : ''}</span>}{booking.pets > 0 && <span className="text-sm font-bold text-purple-600 ml-2">+ {booking.pets} pet{booking.pets > 1 ? 's' : ''}</span>}</p>
                                         {booking.numCottages > 1 && <p className="text-xs font-bold text-indigo-600 mt-1">× {booking.numCottages} cottages</p>}
                                         {(() => {
                                             const propName = ((booking.parentProperty || "") + " " + (booking.property || "")).toLowerCase();
                                             const isAmbroseOrAmstel = propName.includes("ambrose") || propName.includes("amstel");
                                             if (!isAmbroseOrAmstel) return null;

                                             const extraAdultsCount = (booking.extraGuests || []).filter((eg: any) => !eg.guestName?.toLowerCase().includes("pet") && !eg.guestName?.toLowerCase().includes("driver") && !eg.guestName?.toLowerCase().includes("kid") && !eg.guestName?.toLowerCase().includes("child")).length;
                                             const totalAdults = Math.max(1, (booking.guests || 0) + extraAdultsCount);
                                             return (
                                                 <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 bg-cyan-50 text-cyan-800 rounded-lg border border-cyan-200 text-xs font-bold shadow-xs">
                                                     <span>Complimentary Water: <strong className="text-cyan-900">{totalAdults} Free Bottle{totalAdults > 1 ? 's' : ''}</strong></span>
                                                 </div>
                                             );
                                         })()}
                                     </div>
                                    <div>
                                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">Check-in</p>
                                        <p className="text-sm font-bold text-slate-800">{booking.checkInDate}</p>
                                        <p className="text-xs font-medium text-slate-500 mt-0.5"><Clock size={12} className="inline mr-1" />{booking.checkInTime}</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">Check-out</p>
                                        <p className="text-sm font-bold text-slate-800">{booking.checkOutDate}</p>
                                        <p className="text-xs font-medium text-slate-500 mt-0.5"><Clock size={12} className="inline mr-1" />{booking.checkOutTime}</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">Security Deposit</p>
                                        <p className="text-sm font-bold text-slate-800 flex items-center gap-1"><IndianRupee size={14} className="text-emerald-600" /> {booking.depositAmt}</p>
                                    </div>

                                    {booking.extraGuestCharge > 0 && (
                                        <div className="mt-2 col-span-2 sm:col-span-4 bg-purple-50 p-2.5 rounded-lg border border-purple-100 flex items-center justify-between">
                                            <div>
                                                <p className="text-[10px] font-bold text-purple-600 uppercase tracking-widest">Extra Guest Surcharge: Paid</p>
                                            </div>
                                            <p className="text-sm font-bold text-purple-800 flex items-center">
                                                <IndianRupee size={12} className="mr-0.5" />
                                                {booking.extraGuestCharge.toLocaleString('en-IN')}
                                                <span className="text-[9px] bg-purple-200 text-purple-800 px-1 py-0.5 rounded ml-1.5 uppercase">{booking.extraGuestPayment}</span>
                                            </p>
                                        </div>
                                    )}

                                    {booking.addons && Array.isArray(booking.addons) && booking.addons.length > 0 && (
                                        <div className="mt-2 col-span-2 sm:col-span-5 space-y-2">
                                            {booking.addons.filter((a: any) => a.name === 'Celebration Add-on').map((addon: any, i: number) => (
                                                <div key={i} className="bg-amber-50 p-2.5 rounded-lg border border-amber-100 flex items-center justify-between">
                                                    <div>
                                                        <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest">Celebration Add-on</p>
                                                        <p className="text-sm font-bold text-amber-800 mt-0.5">₹{Number(addon.price || 2000).toLocaleString('en-IN')}</p>
                                                    </div>
                                                    <div className="text-right">
                                                        {addon.cakeMessage && <p className="text-xs text-slate-700">Cake: <span className="font-bold">{addon.cakeMessage}</span></p>}
                                                        {addon.occasion && <p className="text-xs text-slate-700">Occasion: <span className="font-bold">{addon.occasion}</span></p>}
                                                    </div>
                                                </div>
                                            ))}
                                            {booking.addons.filter((a: any) => a.name === 'Mud Bath').map((addon: any, i: number) => (
                                                <div key={`mud-${i}`} className="bg-amber-50 p-2.5 rounded-lg border border-amber-200 flex items-center justify-between">
                                                    <div>
                                                        <p className="text-[10px] font-bold text-amber-700 uppercase tracking-widest">Mud Bath Add-on</p>
                                                        <p className="text-sm font-bold text-amber-900 mt-0.5">₹{Number(addon.price || 1500).toLocaleString('en-IN')}</p>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-xs text-slate-700 font-medium">{addon.persons || 1} Person{Number(addon.persons) === 2 ? 's' : ''} · {addon.duration || '1 Hour'}</p>
                                                    </div>
                                                </div>
                                            ))}
                                            {booking.addons.filter((a: any) => a.name === 'Food Preference').map((addon: any, i: number) => (
                                                <div key={`food-${i}`} className="bg-emerald-50 p-2.5 rounded-lg border border-emerald-100 flex items-center gap-2">
                                                    <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">Food:</span>
                                                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${addon.foodType === 'Jain' ? 'bg-orange-100 text-orange-700' : 'bg-emerald-100 text-emerald-700'}`}>{addon.foodType} (Veg){addon.count ? ` × ${addon.count}` : ''}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Food Bills Summary */}
                                {booking.foodBills && booking.foodBills.length > 0 && (
                                    <div className="mt-4 col-span-2 sm:col-span-5">
                                        <div className="bg-amber-50 p-3 rounded-lg border border-amber-100">
                                            <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-1.5">Food Bills</p>
                                            {booking.foodBills.map((fb: any, idx: number) => (
                                                <div key={idx} className="flex items-start justify-between gap-3 text-xs py-1 border-b border-amber-100 last:border-0">
                                                    <span className="font-medium text-amber-800 break-words">{fb.description}</span>
                                                    <span className="font-bold text-amber-800 shrink-0 whitespace-nowrap">₹{fb.amount.toLocaleString('en-IN')} <span className="text-[9px] bg-amber-200 text-amber-800 px-1 py-0.5 rounded ml-1 uppercase">{fb.paymentMethod}</span></span>
                                                </div>
                                            ))}
                                            <div className="flex items-center justify-between text-xs font-black text-amber-900 pt-1.5 mt-1 border-t border-amber-200">
                                                <span>Total</span>
                                                <span>₹{booking.foodBills.reduce((s: number, f: any) => s + f.amount, 0).toLocaleString('en-IN')}</span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Booking Comments Section */}
                                <div className="mt-6 border-t border-slate-100 pt-6">
                                    <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                        <MessageSquare size={14} className="text-slate-400" />
                                        Comments / Notes
                                    </h4>
                                    {(["h&h", "devi", "ranjit", "m&l", "amara"].includes(normalizedUsername) || userRole === "receptionist") ? (
                                        booking.comments ? (
                                            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm font-bold text-red-700 leading-relaxed whitespace-pre-wrap">
                                                {booking.comments}
                                            </div>
                                        ) : null
                                    ) : (
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                defaultValue={booking.comments || ""}
                                                onBlur={(e) => handleUpdateComments(booking.rawId, e.target.value)}
                                                onKeyDown={(e) => { if (e.key === "Enter") { handleUpdateComments(booking.rawId, (e.target as HTMLInputElement).value); (e.target as HTMLInputElement).blur(); } }}
                                                placeholder="Add a comment for receptionist (press Enter or click outside to save)..."
                                                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:bg-white focus:border-indigo-500 transition-all"
                                            />
                                        </div>
                                    )}
                                </div>

                                <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <div className="flex items-center justify-between mb-3">
                                            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2"><Camera size={14} /> ID Proofs</h4>
                                            <label className="cursor-pointer text-[10px] font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2 py-1 rounded-md flex items-center gap-1 transition-colors">
                                                <Upload size={10} /> Upload
                                                <input
                                                    type="file"
                                                    accept="image/*,.pdf"
                                                    className="hidden"
                                                    onChange={async (e) => {
                                                        const file = e.target.files?.[0];
                                                        if (!file) return;
                                                        try {
                                                            const token = localStorage.getItem("galaxia_admin_token") || localStorage.getItem("galaxia_token") || "";
                                                            const formData = new FormData();
                                                            formData.append("file", file);
                                                            formData.append("bookingId", String(booking.rawId));
                                                            const res = await fetch("/api/uploads/guest-id", {
                                                                method: "POST",
                                                                headers: { Authorization: `Bearer ${token}` },
                                                                body: formData,
                                                            });
                                                            if (res.ok) {
                                                                alert("ID uploaded!");
                                                                fetchBookings();
                                                            } else {
                                                                alert("Upload failed");
                                                            }
                                                        } catch { alert("Upload failed"); }
                                                        e.target.value = "";
                                                    }}
                                                />
                                            </label>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {booking.guestIds && booking.guestIds.length > 0 ? (
                                                booking.guestIds.map((gid: any) => (
                                                    <button
                                                        key={gid.id}
                                                        onClick={() => setPreviewGuestId(gid)}
                                                        className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg border border-emerald-200 text-xs font-bold transition-colors cursor-pointer"
                                                    >
                                                        <CheckCircle2 size={14} />
                                                        <span className="truncate max-w-[120px]">{gid.fileName || `ID-${gid.id}`}</span>
                                                    </button>
                                                ))
                                            ) : (
                                                <span className="text-xs text-slate-400 font-medium py-2">No IDs uploaded yet</span>
                                            )}
                                        </div>
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-3">
                                            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2"><ImageIcon size={14} className="text-indigo-600" /> UPI Proofs</h4>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {booking.upiPayments && booking.upiPayments.length > 0 ? (
                                                booking.upiPayments.map((upi: any) => (
                                                    <button
                                                        key={upi.id}
                                                        onClick={() => setPreviewPaymentProof(upi)}
                                                        className="flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg border border-indigo-200 text-xs font-bold transition-colors cursor-pointer"
                                                    >
                                                        <ImageIcon size={14} />
                                                        <span className="truncate max-w-[150px]">{upi.paymentType.toUpperCase()} - ₹{upi.amount}</span>
                                                    </button>
                                                ))
                                            ) : (
                                                <span className="text-xs text-slate-400 font-medium py-2">No UPI proofs found</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Right Col: Actions */}
                            <div className="p-6 md:w-1/3 bg-slate-50/50 flex flex-col justify-center space-y-3">
                                {receptionistMode === "checkin" ? (
                                    booking.status === "Checked Out" ? (
                                        <div className="text-center p-4">
                                            <div className="w-12 h-12 bg-slate-100 text-slate-500 rounded-full flex items-center justify-center mx-auto mb-3 shadow-sm border border-slate-200">
                                                <CheckCircle2 size={20} className="text-slate-400" />
                                            </div>
                                            <h4 className="font-bold text-slate-800">Checkout Completed</h4>
                                            <p className="text-xs font-medium text-slate-500 mt-1">Guest has departed</p>
                                        </div>
                                    ) : booking.status !== "Checked In" ? (
                                        <>
                                            {checkinBlocked ? (
                                                <button
                                                    disabled
                                                    className="w-full bg-slate-300 text-slate-500 font-bold py-3 rounded-xl shadow-sm flex items-center justify-center gap-2 border border-slate-300 cursor-not-allowed">
                                                    <CheckCircle size={18} /> Confirm Check-in (Blocked)
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={isTestViewer ? undefined : () => { setSelectedBooking(booking); setModalType('checkin'); setIsActionModalOpen(true); }}
                                                    disabled={isTestViewer}
                                                    title={isTestViewer ? "Action disabled in test verification mode" : undefined}
                                                    className={`w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 border border-emerald-700 ${isTestViewer ? "opacity-50 cursor-not-allowed" : ""}`}>
                                                    <CheckCircle size={18} /> Confirm Check-in
                                                </button>
                                            )}
                                            <button
                                                onClick={isTestViewer ? undefined : () => { setSelectedBooking(booking); setExtraGuestForm({ guests: 0, kids: 0, pets: 0, driverStay: 0, driverFood: 0, driverStayAndFood: 0, paymentMethod: 'UPI', idFileName: '' }); setIsAddGuestModalOpen(true); }}
                                                disabled={isTestViewer}
                                                title={isTestViewer ? "Action disabled in test verification mode" : undefined}
                                                className={`w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 border border-slate-200 ${isTestViewer ? "opacity-50 cursor-not-allowed" : ""}`}>
                                                <Users size={18} className="text-purple-600" /> Add Extra Guest / Kid / Pet
                                            </button>
                                            {!(isRanjit && (isAmaraPortal || isAmaraBooking(booking))) && (
                                            <button
                                                onClick={isTestViewer ? undefined : () => setCancelModalBooking(booking)}
                                                disabled={isTestViewer}
                                                title={isTestViewer ? "Action disabled in test verification mode" : undefined}
                                                className={`w-full bg-white hover:bg-red-50 text-red-600 font-bold py-3 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 border border-red-200 ${isTestViewer ? "opacity-50 cursor-not-allowed" : ""}`}>
                                                <Ban size={18} /> Cancel Booking
                                            </button>
                                            )}
                                            {(portalName.includes('Ambrose') || portalName.includes('Amstel') || portalName.includes('Amara')) && (
                                            <button
                                                onClick={isTestViewer ? undefined : () => { setFoodBillBooking(booking); setFoodBillForm({ description: '', amount: '', paymentMethod: 'cash' }); setFoodBillUpiProof(null); setIsFoodBillModalOpen(true); }}
                                                disabled={isTestViewer}
                                                title={isTestViewer ? "Action disabled in test verification mode" : undefined}
                                                className={`w-full bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold py-3 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 border border-amber-200 ${isTestViewer ? "opacity-50 cursor-not-allowed" : ""}`}>
                                                <Plus size={18} /> Collect Food Bill
                                            </button>
                                            )}
                                        </>
                                    ) : (
                                        <>
                                            <button
                                                onClick={isTestViewer ? undefined : () => { setSelectedBooking(booking); setExtraGuestForm({ guests: 0, kids: 0, pets: 0, driverStay: 0, driverFood: 0, driverStayAndFood: 0, paymentMethod: 'UPI', idFileName: '' }); setIsAddGuestModalOpen(true); }}
                                                disabled={isTestViewer}
                                                title={isTestViewer ? "Action disabled in test verification mode" : undefined}
                                                className={`w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 border border-slate-200 ${isTestViewer ? "opacity-50 cursor-not-allowed" : ""}`}>
                                                <Users size={18} className="text-purple-600" /> Add Extra Guest / Kid / Pet
                                            </button>
                                            {(portalName.includes('Ambrose') || portalName.includes('Amstel') || portalName.includes('Amara')) && (
                                            <button
                                                onClick={isTestViewer ? undefined : () => { setFoodBillBooking(booking); setFoodBillForm({ description: '', amount: '', paymentMethod: 'cash' }); setFoodBillUpiProof(null); setIsFoodBillModalOpen(true); }}
                                                disabled={isTestViewer}
                                                title={isTestViewer ? "Action disabled in test verification mode" : undefined}
                                                className={`w-full bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold py-3 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 border border-amber-200 ${isTestViewer ? "opacity-50 cursor-not-allowed" : ""}`}>
                                                <Plus size={18} /> Collect Food Bill
                                            </button>
                                            )}
                                        </>
                                    )
                                ) : (
                                    booking.status === "Checked Out" ? (
                                        <div className="text-center p-4">
                                            <div className="w-12 h-12 bg-slate-100 text-slate-500 rounded-full flex items-center justify-center mx-auto mb-3 shadow-sm border border-slate-200">
                                                <CheckCircle size={20} />
                                            </div>
                                            <h4 className="font-bold text-slate-800">Checkout Completed</h4>
                                            <p className="text-xs font-medium text-slate-500 mt-1">Guest has departed</p>
                                        </div>
                                    ) : (booking.isCheckedIn || booking.rawStatus === "checked_in") ? (
                                        <>
                                            <button
                                                onClick={isTestViewer ? undefined : () => handleCheckoutWithFoodBillCheck(booking)}
                                                disabled={checkingFoodBill || isTestViewer}
                                                title={isTestViewer ? "Action disabled in test verification mode" : undefined}
                                                className={`w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 border border-indigo-700 ${isTestViewer ? "opacity-50 cursor-not-allowed" : ""}`}>
                                                {checkingFoodBill ? <Loader2 size={18} className="animate-spin" /> : <RotateCcw size={18} />} Initiate Checkout
                                            </button>
                                            <button
                                                onClick={isTestViewer ? undefined : () => { setSelectedBooking(booking); setExtraGuestForm({ guests: 0, kids: 0, pets: 0, driverStay: 0, driverFood: 0, driverStayAndFood: 0, paymentMethod: 'UPI', idFileName: '' }); setIsAddGuestModalOpen(true); }}
                                                disabled={isTestViewer}
                                                title={isTestViewer ? "Action disabled in test verification mode" : undefined}
                                                className={`w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 border border-slate-200 ${isTestViewer ? "opacity-50 cursor-not-allowed" : ""}`}>
                                                <Users size={18} className="text-purple-600" /> Add Extra Guest / Kid / Pet
                                            </button>
                                            {(portalName.includes('Ambrose') || portalName.includes('Amstel') || portalName.includes('Amara')) && (
                                            <button
                                                onClick={isTestViewer ? undefined : () => { setFoodBillBooking(booking); setFoodBillForm({ description: '', amount: '', paymentMethod: 'cash' }); setFoodBillUpiProof(null); setIsFoodBillModalOpen(true); }}
                                                disabled={isTestViewer}
                                                title={isTestViewer ? "Action disabled in test verification mode" : undefined}
                                                className={`w-full bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold py-3 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 border border-amber-200 ${isTestViewer ? "opacity-50 cursor-not-allowed" : ""}`}>
                                                <Plus size={18} /> Collect Food Bill
                                            </button>
                                            )}
                                        </>
                                    ) : (
                                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-center space-y-2">
                                            <div className="w-10 h-10 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto shadow-xs">
                                                <AlertCircle size={20} />
                                            </div>
                                            <h4 className="font-bold text-amber-900 text-xs uppercase tracking-wide">Check-in Not Completed</h4>
                                            <p className="text-xs font-medium text-amber-700 leading-relaxed">
                                                This guest has not completed check-in yet. Complete check-in first before initiating checkout.
                                            </p>
                                        </div>
                                    )
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Action Modal for Payments & Checkins */}
            {isActionModalOpen && selectedBooking && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm px-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between p-5 border-b border-slate-100">
                            <div>
                                <h3 className="font-bold text-slate-800 text-lg">
                                    {modalType === 'checkin' ? 'Check-in & Collection' : 'Checkout & Refund'}
                                </h3>
                                <p className="text-xs font-medium text-slate-500 mt-0.5">{selectedBooking.id} • {selectedBooking.customer}</p>
                            </div>
                            <button
                                onClick={() => setIsActionModalOpen(false)}
                                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-5 space-y-6">
                            {modalType === 'checkin' ? (
                                <>
                                    {(() => {
                                        const propName = ((selectedBooking.parentProperty || "") + " " + (selectedBooking.property || "")).toLowerCase();
                                        const isAmbroseOrAmstel = propName.includes("ambrose") || propName.includes("amstel");
                                        if (!isAmbroseOrAmstel) return null;

                                        const extraAdultsCount = (selectedBooking.extraGuests || []).filter((eg: any) => !eg.guestName?.toLowerCase().includes("pet") && !eg.guestName?.toLowerCase().includes("driver")).length;
                                        const totalAdults = Math.max(1, (selectedBooking.guests || 0) + extraAdultsCount);
                                        return (
                                            <div className="bg-cyan-50 border border-cyan-200 p-3.5 rounded-xl flex items-center justify-between shadow-xs mb-4">
                                                <div>
                                                    <p className="text-xs font-bold text-cyan-900">Complimentary Room Water Bottles</p>
                                                    <p className="text-[11px] font-medium text-cyan-700">{totalAdults} adult guest{totalAdults > 1 ? 's' : ''} arrived</p>
                                                </div>
                                                <span className="text-xs font-black bg-cyan-600 text-white px-2.5 py-1 rounded-lg shadow-xs">
                                                    {totalAdults} Free Bottle{totalAdults > 1 ? 's' : ''}
                                                </span>
                                            </div>
                                        );
                                    })()}
                                    {((selectedBooking.parentProperty || "").toLowerCase().includes("ambrose")) ? (
                                        <div className="space-y-1.5 mb-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                            <div className="flex items-center justify-between">
                                                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block">Assigned Villa (Auto-Allotted)</label>
                                                <button
                                                    onClick={() => {
                                                        const newVal = !isAmbroseOverriding;
                                                        setIsAmbroseOverriding(newVal);
                                                        if (!newVal) {
                                                            setAssignedUnitInput(selectedBooking.property || "");
                                                        }
                                                    }}
                                                    className="text-[10px] font-bold text-teal-600 hover:text-teal-700 uppercase tracking-wider"
                                                >
                                                    {isAmbroseOverriding ? "Cancel Override" : "Edit / Override"}
                                                </button>
                                            </div>
                                            {isAmbroseOverriding ? (
                                                <select
                                                    value={assignedUnitInput}
                                                    onChange={(e) => setAssignedUnitInput(e.target.value)}
                                                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-semibold text-slate-800 bg-white focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 mt-1"
                                                >
                                                    {getUnitOptions(selectedBooking)
                                                        .filter(opt => !isUnitOccupiedOnDates(opt, selectedBooking, bookings))
                                                        .map((opt) => (
                                                            <option key={opt} value={opt}>
                                                                {opt}
                                                            </option>
                                                        ))}
                                                </select>
                                            ) : (
                                                <div className="text-sm font-extrabold text-slate-800 tracking-wide mt-1">{assignedUnitInput || selectedBooking.property}</div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="space-y-1.5 mb-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                            <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block">
                                                {selectedBooking.numCottages > 1 ? `Assign Cottages (Select ${selectedBooking.numCottages})` : "Assign Cottage / Room / Villa"}
                                            </label>
                                            
                                            {selectedBooking.numCottages > 1 ? (
                                                <div className="space-y-3 mt-2">
                                                    {Array.from({ length: selectedBooking.numCottages }).map((_, idx) => {
                                                        const availableOpts = getUnitOptions(selectedBooking).filter(opt => {
                                                            const isOccupiedByOther = isUnitOccupiedOnDates(opt, selectedBooking, bookings);
                                                            const isSelectedInOtherDropdown = multiAssignedUnits.some((val, valIdx) => valIdx !== idx && val === opt);
                                                            return !isOccupiedByOther && !isSelectedInOtherDropdown;
                                                        });

                                                        return (
                                                            <div key={idx} className="flex items-center gap-2">
                                                                <span className="text-xs font-bold text-slate-400">Unit {idx + 1}:</span>
                                                                <select
                                                                    value={multiAssignedUnits[idx] || ""}
                                                                    onChange={(e) => {
                                                                        const newVal = e.target.value;
                                                                        setMultiAssignedUnits(prev => {
                                                                            const copy = [...prev];
                                                                            copy[idx] = newVal;
                                                                            return copy;
                                                                        });
                                                                    }}
                                                                    className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm font-semibold text-slate-800 bg-white focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                                                                >
                                                                    {multiAssignedUnits[idx] && !availableOpts.includes(multiAssignedUnits[idx]) && (
                                                                        <option value={multiAssignedUnits[idx]}>
                                                                            {multiAssignedUnits[idx]}
                                                                        </option>
                                                                    )}
                                                                    {availableOpts.map((opt) => (
                                                                        <option key={opt} value={opt}>
                                                                            {opt}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <select
                                                    value={assignedUnitInput}
                                                    onChange={(e) => setAssignedUnitInput(e.target.value)}
                                                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-semibold text-slate-800 bg-white focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                                                >
                                                    {getUnitOptions(selectedBooking)
                                                        .filter(opt => !isUnitOccupiedOnDates(opt, selectedBooking, bookings))
                                                        .map((opt) => (
                                                            <option key={opt} value={opt}>
                                                                {opt}
                                                            </option>
                                                        ))}
                                                </select>
                                            )}
                                        </div>
                                    )}

                                    <div className="bg-amber-50 rounded-xl p-4 border border-amber-100">
                                        <div className="flex justify-between items-center mb-2">
                                            <span className="text-sm font-bold text-amber-800">20% Remaining Balance</span>
                                            <span className="text-lg font-black text-amber-700">{selectedBooking.remainingAmt}</span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <span className="text-sm font-bold text-amber-800">Security Deposit</span>
                                            <span className="text-lg font-black text-amber-700">{selectedBooking.depositAmt}</span>
                                        </div>
                                                            <div className="space-y-3">
                                        <div className="space-y-4 pt-4 border-t border-slate-100">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">20% BALANCE</span>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        onClick={() => setCollected20("Cash")}
                                                        className={`px-3 py-1.5 font-bold text-xs rounded-lg transition-colors border outline outline-0 focus:outline ${collected20 === "Cash"
                                                            ? "bg-emerald-600 text-white border-emerald-700"
                                                            : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 outline-emerald-500"
                                                            }`}
                                                    >
                                                        {collected20 === "Cash" ? <><CheckCircle size={12} className="inline mr-1" /> Collected Cash</> : "₹ Collect Cash"}
                                                    </button>
                                                    <button
                                                        onClick={() => setCollected20("UPI")}
                                                        className={`px-3 py-1.5 font-bold text-xs rounded-lg transition-colors shadow-sm outline outline-0 focus:outline ${collected20 === "UPI"
                                                            ? "bg-indigo-700 text-white"
                                                            : "bg-indigo-600 hover:bg-indigo-700 text-white outline-indigo-500"
                                                            }`}
                                                    >
                                                        {collected20 === "UPI" ? <><CheckCircle size={12} className="inline mr-1" /> Collected UPI</> : <><span className="bg-white text-indigo-600 px-1 py-0.5 rounded-sm mr-1">UPI</span> Collect</>}
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            setCollected20("Split");
                                                            const balanceAmt = parseInt(selectedBooking.remainingAmt.replace('₹', '').replace(/,/g, '')) || 0;
                                                            setSplitCashBalance(balanceAmt);
                                                            setSplitUpiBalance(0);
                                                        }}
                                                        className={`px-3 py-1.5 font-bold text-xs rounded-lg transition-colors shadow-sm border outline outline-0 focus:outline ${collected20 === "Split"
                                                            ? "bg-amber-600 text-white border-amber-700"
                                                            : "bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200 outline-amber-500"
                                                            }`}
                                                    >
                                                        {collected20 === "Split" ? <><CheckCircle size={12} className="inline mr-1" /> Custom Split</> : "Split"}
                                                    </button>
                                                </div>
                                            </div>
                                            {collected20 === "Split" && (
                                                <div className="mt-2 p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2 animate-in fade-in slide-in-from-top-1">
                                                    <div className="flex gap-2">
                                                        <div className="flex-1">
                                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Cash Amount</label>
                                                            <input
                                                                type="number"
                                                                value={splitCashBalance || ''}
                                                                onChange={e => {
                                                                    const val = parseInt(e.target.value) || 0;
                                                                    const balanceAmt = parseInt(selectedBooking.remainingAmt.replace('₹', '').replace(/,/g, '')) || 0;
                                                                    setSplitCashBalance(val);
                                                                    setSplitUpiBalance(Math.max(0, balanceAmt - val));
                                                                }}
                                                                className="w-full bg-white border border-slate-200 text-slate-800 rounded px-2 py-1 text-xs font-bold"
                                                            />
                                                        </div>
                                                        <div className="flex-1">
                                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">UPI Amount</label>
                                                            <input
                                                                type="number"
                                                                value={splitUpiBalance || ''}
                                                                onChange={e => {
                                                                    const val = parseInt(e.target.value) || 0;
                                                                    const balanceAmt = parseInt(selectedBooking.remainingAmt.replace('₹', '').replace(/,/g, '')) || 0;
                                                                    setSplitUpiBalance(val);
                                                                    setSplitCashBalance(Math.max(0, balanceAmt - val));
                                                                }}
                                                                className="w-full bg-white border border-slate-200 text-slate-800 rounded px-2 py-1 text-xs font-bold"
                                                            />
                                                        </div>
                                                    </div>
                                                    <p className="text-[10px] font-bold text-slate-500">
                                                        Total: ₹{splitCashBalance + splitUpiBalance} (Required: {selectedBooking.remainingAmt})
                                                    </p>
                                                </div>
                                            )}
                                            {(collected20 === "UPI" || (collected20 === "Split" && splitUpiBalance > 0)) && (
                                                <div className="mt-2 space-y-2">
                                                    {upiProofBalance ? (
                                                        <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg">
                                                            <CheckCircle size={14} className="text-emerald-600" />
                                                            <span className="text-xs font-bold text-emerald-700 truncate max-w-[150px]">{upiProofBalance.name}</span>
                                                            <button type="button" onClick={() => setUpiProofBalance(null)} className="text-xs text-red-500 font-bold ml-auto">Remove</button>
                                                        </div>
                                                    ) : (
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <label className="flex items-center gap-2 px-3 py-2 bg-indigo-50 border border-indigo-200 rounded-lg cursor-pointer hover:bg-indigo-100 transition-colors">
                                                                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { if (e.target.files?.[0]) setUpiProofBalance(e.target.files[0]); e.target.value = ''; }} />
                                                                <Camera size={14} className="text-indigo-600" />
                                                                <span className="text-xs font-bold text-indigo-700">Camera</span>
                                                            </label>
                                                            <label className="flex items-center gap-2 px-3 py-2 bg-indigo-50 border border-indigo-200 rounded-lg cursor-pointer hover:bg-indigo-100 transition-colors">
                                                                <input type="file" accept="image/*" className="hidden" onChange={e => { if (e.target.files?.[0]) setUpiProofBalance(e.target.files[0]); e.target.value = ''; }} />
                                                                <Upload size={14} className="text-indigo-600" />
                                                                <span className="text-xs font-bold text-indigo-700">Gallery</span>
                                                            </label>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
 
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">SECURITY DEPOSIT</span>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        onClick={() => setCollectedSec("Cash")}
                                                        className={`px-3 py-1.5 font-bold text-xs rounded-lg transition-colors border outline outline-0 focus:outline ${collectedSec === "Cash"
                                                            ? "bg-emerald-600 text-white border-emerald-700"
                                                            : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 outline-emerald-500"
                                                            }`}
                                                    >
                                                        {collectedSec === "Cash" ? <><CheckCircle size={12} className="inline mr-1" /> Collected Cash</> : "₹ Collect Cash"}
                                                    </button>
                                                    <button
                                                        onClick={() => setCollectedSec("UPI")}
                                                        className={`px-3 py-1.5 font-bold text-xs rounded-lg transition-colors shadow-sm outline outline-0 focus:outline ${collectedSec === "UPI"
                                                            ? "bg-indigo-700 text-white"
                                                            : "bg-indigo-600 hover:bg-indigo-700 text-white outline-indigo-500"
                                                            }`}
                                                    >
                                                        {collectedSec === "UPI" ? <><CheckCircle size={12} className="inline mr-1" /> Collected UPI</> : <><span className="bg-white text-indigo-600 px-1 py-0.5 rounded-sm mr-1">UPI</span> Collect</>}
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            setCollectedSec("Split");
                                                            const depositAmt = parseInt(selectedBooking.depositAmt.replace('₹', '').replace(/,/g, '')) || 0;
                                                            setSplitCashDeposit(depositAmt);
                                                            setSplitUpiDeposit(0);
                                                        }}
                                                        className={`px-3 py-1.5 font-bold text-xs rounded-lg transition-colors shadow-sm border outline outline-0 focus:outline ${collectedSec === "Split"
                                                            ? "bg-amber-600 text-white border-amber-700"
                                                            : "bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200 outline-amber-500"
                                                            }`}
                                                    >
                                                        {collectedSec === "Split" ? <><CheckCircle size={12} className="inline mr-1" /> Custom Split</> : "Split"}
                                                    </button>
                                                </div>
                                            </div>
                                            {collectedSec === "Split" && (
                                                <div className="mt-2 p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2 animate-in fade-in slide-in-from-top-1">
                                                    <div className="flex gap-2">
                                                        <div className="flex-1">
                                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Cash Amount</label>
                                                            <input
                                                                type="number"
                                                                value={splitCashDeposit || ''}
                                                                onChange={e => {
                                                                    const val = parseInt(e.target.value) || 0;
                                                                    const depositAmt = parseInt(selectedBooking.depositAmt.replace('₹', '').replace(/,/g, '')) || 0;
                                                                    setSplitCashDeposit(val);
                                                                    setSplitUpiDeposit(Math.max(0, depositAmt - val));
                                                                }}
                                                                className="w-full bg-white border border-slate-200 text-slate-800 rounded px-2 py-1 text-xs font-bold"
                                                            />
                                                        </div>
                                                        <div className="flex-1">
                                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">UPI Amount</label>
                                                            <input
                                                                type="number"
                                                                value={splitUpiDeposit || ''}
                                                                onChange={e => {
                                                                    const val = parseInt(e.target.value) || 0;
                                                                    const depositAmt = parseInt(selectedBooking.depositAmt.replace('₹', '').replace(/,/g, '')) || 0;
                                                                    setSplitUpiDeposit(val);
                                                                    setSplitCashDeposit(Math.max(0, depositAmt - val));
                                                                }}
                                                                className="w-full bg-white border border-slate-200 text-slate-800 rounded px-2 py-1 text-xs font-bold"
                                                            />
                                                        </div>
                                                    </div>
                                                    <p className="text-[10px] font-bold text-slate-500">
                                                        Total: ₹{splitCashDeposit + splitUpiDeposit} (Required: {selectedBooking.depositAmt})
                                                    </p>
                                                </div>
                                            )}
                                            {(collectedSec === "UPI" || (collectedSec === "Split" && splitUpiDeposit > 0)) && (
                                                <div className="mt-2 space-y-2">
                                                    {upiProofDeposit ? (
                                                        <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg">
                                                            <CheckCircle size={14} className="text-emerald-600" />
                                                            <span className="text-xs font-bold text-emerald-700 truncate max-w-[150px]">{upiProofDeposit.name}</span>
                                                            <button type="button" onClick={() => setUpiProofDeposit(null)} className="text-xs text-red-500 font-bold ml-auto">Remove</button>
                                                        </div>
                                                    ) : (
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <label className="flex items-center gap-2 px-3 py-2 bg-indigo-50 border border-indigo-200 rounded-lg cursor-pointer hover:bg-indigo-100 transition-colors">
                                                                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { if (e.target.files?.[0]) setUpiProofDeposit(e.target.files[0]); e.target.value = ''; }} />
                                                                <Camera size={14} className="text-indigo-600" />
                                                                <span className="text-xs font-bold text-indigo-700">Camera</span>
                                                            </label>
                                                            <label className="flex items-center gap-2 px-3 py-2 bg-indigo-50 border border-indigo-200 rounded-lg cursor-pointer hover:bg-indigo-100 transition-colors">
                                                                <input type="file" accept="image/*" className="hidden" onChange={e => { if (e.target.files?.[0]) setUpiProofDeposit(e.target.files[0]); e.target.value = ''; }} />
                                                                <Upload size={14} className="text-indigo-600" />
                                                                <span className="text-xs font-bold text-indigo-700">Gallery</span>
                                                            </label>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <div className="pt-2">
                                        {(() => {
                                            const balanceAmt = parseInt(selectedBooking.remainingAmt.replace('₹', '').replace(/,/g, '')) || 0;
                                            const depositAmt = parseInt(selectedBooking.depositAmt.replace('₹', '').replace(/,/g, '')) || 0;
                                            const isBalanceValid = collected20 && (
                                                collected20 === "Cash" ||
                                                (collected20 === "UPI" && upiProofBalance) ||
                                                (collected20 === "Split" && (splitCashBalance + splitUpiBalance === balanceAmt) && (splitUpiBalance === 0 || upiProofBalance))
                                            );
                                            const isDepositValid = collectedSec && (
                                                collectedSec === "Cash" ||
                                                (collectedSec === "UPI" && upiProofDeposit) ||
                                                (collectedSec === "Split" && (splitCashDeposit + splitUpiDeposit === depositAmt) && (splitUpiDeposit === 0 || upiProofDeposit))
                                            );
                                            const isSubmitDisabled = !isBalanceValid || !isDepositValid;
                                            return (
                                                <button
                                                    disabled={isSubmitDisabled}
                                                    onClick={() => {
                                                        handleAction(selectedBooking, "Checked In");
                                                        setIsActionModalOpen(false);
                                                    }}
                                                    className={`w-full font-bold py-3 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 ${isSubmitDisabled
                                                        ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                                                        : "bg-teal-600 hover:bg-teal-700 text-white border border-teal-700"
                                                        }`}
                                                >
                                                    <CheckCircle size={18} /> Confirm Check-in
                                                </button>
                                            );
                                        })()}
                                    </div>                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="bg-indigo-50 rounded-xl p-4 border border-indigo-100">
                                        <div className="flex justify-between items-center">
                                            <span className="text-sm font-bold text-indigo-800">Refund Security Deposit</span>
                                            <span className="text-lg font-black text-indigo-700">{selectedBooking.depositAmt}</span>
                                        </div>
                                        {selectedBooking.depositMethod && (
                                            <div className="mt-2 text-[10px] text-indigo-900 font-bold flex items-center gap-1.5 uppercase border-t border-indigo-200/40 pt-1.5">
                                                <span>Collected in:</span>
                                                <span className={`px-1.5 py-0.5 rounded font-extrabold ${
                                                    selectedBooking.depositMethod.toLowerCase().includes("cash")
                                                        ? "bg-emerald-100 text-emerald-800"
                                                        : "bg-indigo-100 text-indigo-800"
                                                }`}>
                                                    {selectedBooking.depositMethod}
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-3">
                                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Refund Method</h4>

                                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                                            <div className="flex items-center justify-between">
                                                <label className="text-xs font-bold text-slate-600">UPI Refund Proof (Required for UPI)</label>
                                                {upiProofRefund && (
                                                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-extrabold px-1.5 py-0.5 rounded uppercase">
                                                        Selected
                                                    </span>
                                                )}
                                            </div>
                                            <div className="relative">
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    id="refund-file-input"
                                                    onChange={(e) => setUpiProofRefund(e.target.files?.[0] || null)}
                                                    className="hidden"
                                                />
                                                <label
                                                    htmlFor="refund-file-input"
                                                    className="w-full flex items-center justify-center gap-2 border border-dashed border-slate-300 rounded-lg p-3 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer transition-colors"
                                                >
                                                    <Upload size={14} className="text-indigo-600" />
                                                    {upiProofRefund ? upiProofRefund.name : "Choose Proof File"}
                                                </label>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-3 gap-3">
                                            <button
                                                disabled={uploadingRefund}
                                                onClick={async () => {
                                                    try {
                                                        await api.post(`/bookings/staycation/${selectedBooking.rawId}/refund-deposit`, { method: "cash" });
                                                        handleAction(selectedBooking, "Completed");
                                                        setIsActionModalOpen(false);
                                                    } catch (err: any) {
                                                        alert(err.message || "Failed to refund deposit");
                                                    }
                                                }}
                                                className="flex flex-col items-center justify-center gap-1.5 py-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-xl transition-colors border border-emerald-200 col-span-1 disabled:opacity-50"
                                            >
                                                <RotateCcw size={16} /> <span className="text-xs">Cash</span>
                                            </button>
                                            
                                            <button
                                                disabled={uploadingRefund || !upiProofRefund}
                                                onClick={async () => {
                                                    try {
                                                        setUploadingRefund(true);
                                                        let proofUrl = null;
                                                        if (upiProofRefund) {
                                                            const compressed = await compressImage(upiProofRefund);
                                                            const fd = new FormData();
                                                            fd.append("file", compressed);
                                                            const uploadData = await api.upload<{ url: string }>("/uploads/general", fd);
                                                            proofUrl = uploadData.url;
                                                        }

                                                        await api.post(`/bookings/staycation/${selectedBooking.rawId}/refund-deposit`, { 
                                                            method: "upi",
                                                            proofImageUrl: proofUrl,
                                                            proofImageKey: proofUrl
                                                        });
                                                        
                                                        setUpiProofRefund(null);
                                                        handleAction(selectedBooking, "Completed");
                                                        setIsActionModalOpen(false);
                                                    } catch (err: any) {
                                                        alert(err.message || "Failed to refund deposit");
                                                    } finally {
                                                        setUploadingRefund(false);
                                                    }
                                                }}
                                                className="flex flex-col items-center justify-center gap-1.5 py-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-xl transition-colors border border-indigo-200 col-span-1 disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 disabled:border-slate-200"
                                                title={!upiProofRefund ? "Please select a proof file first" : ""}
                                            >
                                                {uploadingRefund ? <Loader2 size={16} className="animate-spin text-indigo-600" /> : <span className={`font-bold text-[10px] px-1 py-0.5 rounded-sm leading-none ${!upiProofRefund ? 'bg-slate-200 text-slate-500' : 'bg-indigo-200 text-indigo-800'}`}>UPI</span>}
                                                <span className="text-xs">UPI</span>
                                            </button>

                                            <button
                                                disabled={uploadingRefund}
                                                onClick={() => {
                                                    handleAction(selectedBooking, "Completed");
                                                    setIsActionModalOpen(false);
                                                }}
                                                className="flex flex-col items-center justify-center gap-1.5 py-3 bg-slate-50 hover:bg-red-50 text-slate-600 hover:text-red-700 font-bold rounded-xl transition-colors border border-slate-200 hover:border-red-200 col-span-1 text-xs disabled:opacity-50"
                                            >
                                                <Ban size={16} /> <span className="text-center px-1">Don't Refund<br />Deposit</span>
                                            </button>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Custom UI Warning Cancel Modal */}
            {cancelModalBooking && !(isRanjit && (isAmaraPortal || isAmaraBooking(cancelModalBooking))) && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm px-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="p-6 text-center">
                            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm border border-red-200">
                                <AlertTriangle size={32} />
                            </div>
                            <h3 className="font-bold text-slate-800 text-xl mb-2">Cancel Booking?</h3>
                            <p className="text-sm text-slate-600 font-medium">Are you sure you want to cancel the booking for <strong className="text-slate-800">{cancelModalBooking.customer}</strong>? This action cannot be reversed.</p>
                            <p className="text-[11px] font-bold text-red-600 uppercase tracking-widest mt-4 bg-red-50 p-2 rounded border border-red-100">Booking ID: {cancelModalBooking.id}</p>
                        </div>
                        <div className="p-3 bg-slate-50 border-t border-slate-100 flex gap-2">
                            <button
                                onClick={() => setCancelModalBooking(null)}
                                className="flex-1 py-2.5 rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-200 transition-colors border border-slate-200 bg-white shadow-sm"
                            >
                                Keep Booking
                            </button>
                            <button
                                onClick={() => {
                                    handleAction(cancelModalBooking, 'Cancelled');
                                    setCancelModalBooking(null);
                                }}
                                className="flex-1 py-2.5 rounded-lg text-sm font-bold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-sm shadow-red-600/20"
                            >
                                Confirm Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add Extra Guest Modal */}
            {isAddGuestModalOpen && selectedBooking && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm px-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50 shrink-0">
                            <div>
                                <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2"><Users className="text-purple-600" size={20} /> Add Extra Guests</h3>
                                <p className="text-xs font-medium text-slate-500 mt-0.5">{selectedBooking.id} • {selectedBooking.property}</p>
                            </div>
                            <button
                                onClick={() => setIsAddGuestModalOpen(false)}
                                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-lg transition-colors bg-white shadow-sm"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-6 space-y-6 overflow-y-auto">
                            <div className="space-y-4">
                                <div className="space-y-1.5 border-b border-slate-100 pb-4">
                                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Number of Extra Guests</label>
                                    <div className="flex items-center gap-3 mt-2">
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, guests: Math.max(0, extraGuestForm.guests - 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >−</button>
                                        <span className="text-lg font-black text-slate-800 w-6 text-center">{extraGuestForm.guests}</span>
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, guests: Math.min(100, extraGuestForm.guests + 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >+</button>
                                    </div>

                                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mt-4">Number of Extra Kids (₹{getGuestPricing(selectedBooking).extraKidPrice.toLocaleString('en-IN')}/kid/night)</label>
                                    <div className="flex items-center gap-3 mt-2">
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, kids: Math.max(0, extraGuestForm.kids - 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >−</button>
                                        <span className="text-lg font-black text-slate-800 w-6 text-center">{extraGuestForm.kids}</span>
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, kids: Math.min(100, extraGuestForm.kids + 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >+</button>
                                    </div>

                                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mt-4">{isAmaraBooking(selectedBooking) ? "Number of Pets (₹500/pet per trip)" : "Number of Pets (₹600/pet/night)"}</label>
                                    <div className="flex items-center gap-3 mt-2 mb-4">
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, pets: Math.max(0, extraGuestForm.pets - 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >−</button>
                                        <span className="text-lg font-black text-slate-800 w-6 text-center">{extraGuestForm.pets}</span>
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, pets: Math.min(10, extraGuestForm.pets + 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >+</button>
                                    </div>

                                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mt-4">Driver Only Stay (₹{driverBasePrices.stay.toLocaleString('en-IN')}/night)</label>
                                    <div className="flex items-center gap-3 mt-2 mb-4">
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, driverStay: Math.max(0, extraGuestForm.driverStay - 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >−</button>
                                        <span className="text-lg font-black text-slate-800 w-6 text-center">{extraGuestForm.driverStay}</span>
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, driverStay: Math.min(10, extraGuestForm.driverStay + 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >+</button>
                                    </div>

                                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mt-4">Driver Only Food (₹{driverBasePrices.food.toLocaleString('en-IN')}/night)</label>
                                    <div className="flex items-center gap-3 mt-2 mb-4">
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, driverFood: Math.max(0, extraGuestForm.driverFood - 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >−</button>
                                        <span className="text-lg font-black text-slate-800 w-6 text-center">{extraGuestForm.driverFood}</span>
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, driverFood: Math.min(10, extraGuestForm.driverFood + 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >+</button>
                                    </div>

                                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mt-4">Driver Stay + Food (₹{driverBasePrices.stay_food.toLocaleString('en-IN')}/night)</label>
                                    <div className="flex items-center gap-3 mt-2 mb-4">
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, driverStayAndFood: Math.max(0, extraGuestForm.driverStayAndFood - 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >−</button>
                                        <span className="text-lg font-black text-slate-800 w-6 text-center">{extraGuestForm.driverStayAndFood}</span>
                                        <button
                                            type="button"
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, driverStayAndFood: Math.min(10, extraGuestForm.driverStayAndFood + 1) })}
                                            className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:border-purple-400 hover:text-purple-600 transition-colors"
                                        >+</button>
                                    </div>

                                    <p className="text-[11px] font-medium text-slate-500 mt-1">Pricing dynamically computed by Property strictly for the booked nights.</p>
                                </div>
                            </div>

                            <div className="bg-purple-50 rounded-xl p-5 border border-purple-100">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                                    <div>
                                        <p className="text-xs font-bold text-purple-600 uppercase tracking-wider mb-1">Additional Cost</p>
                                        <h2 className="text-3xl font-black text-purple-900 flex items-center">
                                            <IndianRupee size={24} className="mr-1" /> {calculateExtraGuestPrice().toLocaleString('en-IN')}
                                        </h2>
                                        {(() => {
                                            if (!selectedBooking) return null;
                                            const start = selectedBooking.rawCheckInDate ? new Date(selectedBooking.rawCheckInDate) : new Date();
                                            const end = selectedBooking.rawCheckOutDate ? new Date(selectedBooking.rawCheckOutDate) : new Date();
                                            const nights = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));
                                            const { extraAdultPrice, extraKidPrice } = getGuestPricing(selectedBooking);
                                            const isAmara = isAmaraBooking(selectedBooking);
                                            return (
                                                <div className="mt-2 space-y-0.5 text-[11px] font-medium text-purple-700">
                                                    {extraGuestForm.guests > 0 && (
                                                        isAmara ? (
                                                            <p>Extra guests: {extraGuestForm.guests} × ₹{extraAdultPrice.toLocaleString('en-IN')}/night ({nights} night{nights > 1 ? 's' : ''}) = ₹{calculateAmaraExtraAdultTotal(selectedBooking, extraGuestForm.guests).toLocaleString('en-IN')}</p>
                                                        ) : (
                                                            <p>Extra guests: {extraGuestForm.guests} × ₹{extraAdultPrice.toLocaleString('en-IN')}/night × {nights} night{nights > 1 ? 's' : ''} = ₹{(extraGuestForm.guests * extraAdultPrice * nights).toLocaleString('en-IN')}</p>
                                                        )
                                                    )}
                                                    {extraGuestForm.kids > 0 && <p>Extra kids: {extraGuestForm.kids} × ₹{extraKidPrice.toLocaleString('en-IN')}/night × {nights} night{nights > 1 ? 's' : ''} = ₹{(extraGuestForm.kids * extraKidPrice * nights).toLocaleString('en-IN')}</p>}
                                                    {extraGuestForm.pets > 0 && (
                                                        isAmara ? (
                                                            <p>Pets: {extraGuestForm.pets} × ₹500/trip = ₹{(extraGuestForm.pets * 500).toLocaleString('en-IN')}</p>
                                                        ) : (
                                                            <p>Pets: {extraGuestForm.pets} × ₹600/night × {nights} night{nights > 1 ? 's' : ''} = ₹{(extraGuestForm.pets * 600 * nights).toLocaleString('en-IN')}</p>
                                                        )
                                                    )}
                                                    {extraGuestForm.driverStay > 0 && <p>Driver (Stay only): {extraGuestForm.driverStay} × ₹{driverBasePrices.stay.toLocaleString('en-IN')}/night × {nights} night{nights > 1 ? 's' : ''} = ₹{(extraGuestForm.driverStay * driverBasePrices.stay * nights).toLocaleString('en-IN')}</p>}
                                                    {extraGuestForm.driverFood > 0 && <p>Driver (Food only): {extraGuestForm.driverFood} × ₹{driverBasePrices.food.toLocaleString('en-IN')}/night × {nights} night{nights > 1 ? 's' : ''} = ₹{(extraGuestForm.driverFood * driverBasePrices.food * nights).toLocaleString('en-IN')}</p>}
                                                    {extraGuestForm.driverStayAndFood > 0 && <p>Driver (Stay + Food): {extraGuestForm.driverStayAndFood} × ₹{driverBasePrices.stay_food.toLocaleString('en-IN')}/night × {nights} night{nights > 1 ? 's' : ''} = ₹{(extraGuestForm.driverStayAndFood * driverBasePrices.stay_food * nights).toLocaleString('en-IN')}</p>}
                                                </div>
                                            );
                                        })()}
                                    </div>

                                    <div className="bg-white p-1 rounded-lg border border-purple-200 flex">
                                        <button
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, paymentMethod: "Cash" })}
                                            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${extraGuestForm.paymentMethod === 'Cash' ? 'bg-purple-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                                        >
                                            Cash
                                        </button>
                                        <button
                                            onClick={() => setExtraGuestForm({ ...extraGuestForm, paymentMethod: "UPI" })}
                                            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${extraGuestForm.paymentMethod === 'UPI' ? 'bg-purple-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                                        >
                                            UPI
                                        </button>
                                    </div>
                                </div>
                                <button
                                    onClick={handleAddExtraGuestSubmit}
                                    className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 rounded-xl shadow-md shadow-purple-600/20 transition-all flex items-center justify-center gap-2"
                                >
                                    <CheckCircle size={18} /> Collect Payment &amp; Update
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <ManualBookingModal
                isOpen={isManualBookingOpen}
                onClose={() => setIsManualBookingOpen(false)}
                onSuccess={fetchBookings}
                properties={properties}
                isPropertyPortal={true}
            />
        </div >

            {previewGuestId && (
                <IdProofModal
                    guestId={previewGuestId}
                    onClose={() => setPreviewGuestId(null)}
                    onDelete={isRanjit && isAmaraPortal ? undefined : async (id) => {
                        const token = localStorage.getItem("galaxia_admin_token") || localStorage.getItem("galaxia_token") || "";
                        const res = await fetch(`/api/uploads/guest-id/${id}`, {
                            method: "DELETE",
                            headers: { Authorization: `Bearer ${token}` },
                        });
                        if (!res.ok) throw new Error("Delete failed");
                        fetchBookings();
                    }}
                />
            )}

            {previewPaymentProof && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-3xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50/50">
                            <div>
                                <h3 className="font-extrabold text-slate-800 text-base uppercase tracking-wide">
                                    UPI Payment Proof Preview
                                </h3>
                                <p className="text-[11px] font-bold text-indigo-600 mt-0.5 uppercase">
                                    {previewPaymentProof.paymentType} Payment • ₹{previewPaymentProof.amount}
                                </p>
                            </div>
                            <button
                                onClick={() => setPreviewPaymentProof(null)}
                                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            >
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-6 flex flex-col items-center justify-center bg-slate-50 min-h-[300px]">
                            {previewPaymentProofLoading ? (
                                <div className="text-center text-slate-400 font-bold space-y-2 flex flex-col items-center">
                                    <Loader2 size={36} className="text-indigo-600 animate-spin" />
                                    <p className="text-xs">Loading image securely...</p>
                                </div>
                            ) : previewPaymentProofUrl ? (
                                <img
                                    src={previewPaymentProofUrl}
                                    alt="UPI Payment Proof"
                                    className="max-h-[450px] max-w-full rounded-2xl shadow-md border border-slate-200 object-contain"
                                    onError={(e) => {
                                        (e.target as HTMLImageElement).src = "";
                                        alert("Failed to load payment proof image.");
                                    }}
                                />
                            ) : (
                                <div className="text-center text-slate-400 font-bold space-y-2">
                                    <FileText size={48} className="mx-auto text-slate-300 animate-pulse" />
                                    <p className="text-xs">No preview available for this payment</p>
                                </div>
                            )}
                        </div>
                        <div className="p-4 border-t border-slate-100 bg-white flex justify-end gap-2">
                            <button
                                onClick={() => setPreviewPaymentProof(null)}
                                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                            >
                                Close Preview
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Food Bill Modal */}
            {isFoodBillModalOpen && foodBillBooking && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50 shrink-0">
                            <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2"><Plus size={18} className="text-amber-600" /> Add Food Bill</h3>
                            <button onClick={() => setIsFoodBillModalOpen(false)} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
                        </div>
                        <div className="p-6 space-y-4 overflow-y-auto flex-1">
                            <div className="bg-slate-50 rounded-lg p-3 border border-slate-100 shrink-0">
                                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Booking</p>
                                <p className="text-sm font-bold text-slate-800 mt-0.5">{foodBillBooking.id} — {foodBillBooking.customer}</p>
                            </div>

                            {/* Items List */}
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Items list</label>
                                {foodBillItems.map((item, index) => (
                                    <div key={item.id} className="flex gap-2 items-center bg-slate-50 p-2 rounded-lg border border-slate-100">
                                        <input
                                            type="text"
                                            value={item.description}
                                            onChange={(e) => {
                                                const updated = [...foodBillItems];
                                                updated[index].description = e.target.value;
                                                setFoodBillItems(updated);
                                            }}
                                            placeholder="Item description"
                                            className="flex-1 min-w-0 bg-white border border-slate-200 text-slate-800 rounded px-2 py-1 text-xs font-medium focus:outline-none focus:border-amber-500"
                                        />
                                        <input
                                             type="number"
                                             value={item.amount || ''}
                                             onChange={(e) => {
                                                 const updated = [...foodBillItems];
                                                 updated[index].amount = parseInt(e.target.value) || 0;
                                                 setFoodBillItems(updated);
                                             }}
                                             disabled={["ranjit", "devi", "devidas"].includes(normalizedUsername)}
                                             placeholder="Price"
                                             className="w-20 bg-white border border-slate-200 text-slate-800 rounded px-2 py-1 text-xs font-bold focus:outline-none focus:border-amber-500 disabled:opacity-75 disabled:cursor-not-allowed"
                                        />
                                        {(userRole === "owner" || userRole === "developer" || userRole === "chef") && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const updated = foodBillItems.filter((_, idx) => idx !== index);
                                                    setFoodBillItems(updated);
                                                }}
                                                className="p-1 text-red-500 hover:bg-red-50 rounded"
                                            >
                                                <X size={14} />
                                            </button>
                                        )}
                                    </div>
                                ))}
                                {foodBillItems.length === 0 && (
                                    <p className="text-xs text-slate-400 italic">No e-menu requests or items added yet.</p>
                                )}
                            </div>

                            {/* Add Item Button */}
                            <button
                                type="button"
                                onClick={() => {
                                    setFoodBillItems([
                                        ...foodBillItems,
                                        { id: `custom-${Date.now()}`, description: '', amount: 0 }
                                    ]);
                                }}
                                className="w-full border border-dashed border-slate-300 hover:border-amber-500 py-2 rounded-lg text-xs font-bold text-slate-500 hover:text-amber-600 transition-colors flex items-center justify-center gap-1.5"
                            >
                                <Plus size={14} /> Add Item Line
                            </button>

                            {/* Final Description Override */}
                            <div>
                                <div className="flex justify-between items-center mb-1">
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Final Description *</label>
                                    {customDescription !== null && (
                                        <button
                                            type="button"
                                            onClick={() => setCustomDescription(null)}
                                            className="text-[10px] text-amber-600 font-bold hover:underline"
                                        >
                                            Reset to auto
                                        </button>
                                    )}
                                </div>
                                <textarea
                                    value={customDescription !== null ? customDescription : foodBillItems.map(item => `${item.description} (₹${item.amount})`).join(", ")}
                                    onChange={(e) => setCustomDescription(e.target.value)}
                                    rows={2}
                                    placeholder="Final food bill description"
                                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-medium text-slate-800 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                />
                            </div>

                            {/* Final Amount Override */}
                            <div>
                                <div className="flex justify-between items-center mb-1">
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Final Amount (₹) *</label>
                                    {!["ranjit", "devi", "devidas"].includes(normalizedUsername) && customTotalAmount !== null && (
                                        <button
                                            type="button"
                                            onClick={() => setCustomTotalAmount(null)}
                                            className="text-[10px] text-amber-600 font-bold hover:underline"
                                        >
                                            Reset to sum (₹{foodBillItems.reduce((sum, item) => sum + (parseInt(item.amount as any) || 0), 0)})
                                        </button>
                                    )}
                                </div>
                                <input
                                    type="number"
                                    value={customTotalAmount !== null ? customTotalAmount : foodBillItems.reduce((sum, item) => sum + (parseInt(item.amount as any) || 0), 0)}
                                    onChange={(e) => setCustomTotalAmount(parseInt(e.target.value) || 0)}
                                    disabled={["ranjit", "devi", "devidas"].includes(normalizedUsername)}
                                    placeholder="Final total amount"
                                    className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm font-bold text-slate-800 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:opacity-75 disabled:cursor-not-allowed"
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Paid via</label>
                                <div className="bg-slate-50 rounded-lg p-1 flex">
                                    <button type="button" onClick={() => setFoodBillForm({ ...foodBillForm, paymentMethod: 'cash' })} className={`flex-1 py-2.5 text-xs font-bold rounded-md transition-all ${foodBillForm.paymentMethod === 'cash' ? 'bg-white shadow text-emerald-700' : 'text-slate-500'}`}>Cash</button>
                                    <button type="button" onClick={() => setFoodBillForm({ ...foodBillForm, paymentMethod: 'upi' })} className={`flex-1 py-2.5 text-xs font-bold rounded-md transition-all ${foodBillForm.paymentMethod === 'upi' ? 'bg-white shadow text-indigo-700' : 'text-slate-500'}`}>UPI</button>
                                </div>
                            </div>
                            {foodBillForm.paymentMethod === 'upi' && (
                                <div>
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">UPI Proof</label>
                                    {foodBillUpiProof ? (
                                        <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg">
                                            <CheckCircle size={14} className="text-emerald-600" />
                                            <span className="text-xs font-bold text-emerald-700 truncate max-w-[200px]">{foodBillUpiProof.name}</span>
                                            <button type="button" onClick={() => setFoodBillUpiProof(null)} className="text-xs text-red-500 font-bold ml-auto">Remove</button>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-2 gap-2">
                                            <label className="flex items-center gap-2 px-3 py-2 bg-indigo-50 border border-indigo-200 rounded-lg cursor-pointer hover:bg-indigo-100 transition-colors">
                                                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { if (e.target.files?.[0]) setFoodBillUpiProof(e.target.files[0]); e.target.value = ''; }} />
                                                <Camera size={14} className="text-indigo-600" />
                                                <span className="text-xs font-bold text-indigo-700">Camera</span>
                                            </label>
                                            <label className="flex items-center gap-2 px-3 py-2 bg-indigo-50 border border-indigo-200 rounded-lg cursor-pointer hover:bg-indigo-100 transition-colors">
                                                <input type="file" accept="image/*" className="hidden" onChange={e => { if (e.target.files?.[0]) setFoodBillUpiProof(e.target.files[0]); e.target.value = ''; }} />
                                                <Upload size={14} className="text-indigo-600" />
                                                <span className="text-xs font-bold text-indigo-700">Gallery</span>
                                            </label>
                                        </div>
                                    )}
                                </div>
                            )}
                            {(() => {
                                const computedSum = foodBillItems.reduce((sum, item) => sum + (parseInt(item.amount as any) || 0), 0);
                                const finalAmt = customTotalAmount !== null ? customTotalAmount : computedSum;
                                const autoDesc = foodBillItems.map(item => `${item.description} (₹${item.amount})`).join(", ");
                                const finalDesc = customDescription !== null ? customDescription : autoDesc;
                                const isSubmitDisabled = foodBillSubmitting || !finalDesc || !finalAmt;
                                return (
                                    <button
                                        onClick={handleFoodBillSubmit}
                                        disabled={isSubmitDisabled}
                                        className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {foodBillSubmitting ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <><Plus size={16} /> Submit Food Bill</>}
                                    </button>
                                );
                            })()}
                        </div>
                    </div>
                </div>
            )}
            {/* Daily Guest Report Modal */}
            {showReportModal && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => !reportLoading && setShowReportModal(false)}>
                    <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md" onClick={e => e.stopPropagation()}>
                        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                            <div>
                                <h3 className="text-lg font-bold text-slate-800">Daily Guest Report</h3>
                                <p className="text-xs text-slate-500 mt-0.5">Download a PDF of all guests staying on a specific date</p>
                            </div>
                            <button onClick={() => setShowReportModal(false)} className="p-2 hover:bg-slate-100 rounded-lg transition-colors" disabled={reportLoading}>
                                <X size={20} className="text-slate-500" />
                            </button>
                        </div>
                        <div className="p-5 space-y-5">
                            {/* Instructions */}
                            <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-3">
                                <p className="text-xs text-indigo-700 font-medium leading-relaxed">
                                    Select a date and property to generate a PDF report of all guests <strong>staying</strong> on that date.
                                    Check-outs on the selected date are <strong>not included</strong> — only guests currently checked in or checking in.
                                </p>
                            </div>

                            {/* Date Picker */}
                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">Report Date</label>
                                <CustomDatePicker
                                    date={reportDate ? new Date(reportDate + 'T00:00:00') : new Date()}
                                    onDateChange={(d) => {
                                        const y = d.getFullYear();
                                        const m = String(d.getMonth() + 1).padStart(2, '0');
                                        const day = String(d.getDate()).padStart(2, '0');
                                        setReportDate(`${y}-${m}-${day}`);
                                    }}
                                    className="w-full"
                                />
                            </div>

                            {/* Property Dropdown */}
                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">Property</label>
                                <div className="relative">
                                    <select
                                        value={reportProperty}
                                        onChange={(e) => setReportProperty(e.target.value as any)}
                                        className="w-full py-2.5 px-3 pr-8 appearance-none border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                                    >
                                        <option value="both">Ambrose + Amstel Nest</option>
                                        <option value="ambrose">Ambrose</option>
                                        <option value="amstel-nest">Amstel Nest</option>
                                    </select>
                                    <ChevronRight className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none rotate-90" size={14} />
                                </div>
                            </div>

                            {/* Download Button */}
                            <button
                                onClick={generateDailyReportPDF}
                                disabled={reportLoading}
                                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-md transition-all flex items-center justify-center gap-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {reportLoading ? (
                                    <>
                                        <Loader2 className="animate-spin" size={16} />
                                        <span>Generating Report...</span>
                                    </>
                                ) : (
                                    <>
                                        <FileText size={16} />
                                        <span>Download Daily Report PDF</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {foodBillWarningBooking && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setFoodBillWarningBooking(null)} />
                    <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl relative overflow-hidden animate-in fade-in zoom-in duration-300">
                        <div className="bg-amber-50 p-6 flex items-center justify-center border-b border-amber-100">
                            <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center shadow-inner">
                                <AlertTriangle size={32} className="text-amber-600" />
                            </div>
                        </div>
                        <div className="p-8 text-center space-y-4">
                            <h3 className="text-2xl font-bold text-slate-800 tracking-tight">Unbilled Food Orders</h3>
                            <p className="text-sm font-medium text-slate-500 leading-relaxed">
                                Food bill has not been collected for this booking ({foodBillWarningBooking.id}). Please collect the food bill before proceeding with checkout.
                            </p>
                            
                            <div className="pt-4 flex flex-col gap-3">
                                <button
                                    onClick={() => {
                                        setFoodBillBooking(foodBillWarningBooking);
                                        setFoodBillForm({ description: '', amount: '', paymentMethod: 'cash' });
                                        setFoodBillUpiProof(null);
                                        setIsFoodBillModalOpen(true);
                                        setFoodBillWarningBooking(null);
                                    }}
                                    className="w-full py-3.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold shadow-md shadow-amber-500/20 transition-all flex items-center justify-center gap-2 text-sm hover:scale-[1.02] active:scale-[0.98]"
                                >
                                    <Plus size={18} /> Collect Food Bill
                                </button>
                                <button
                                    onClick={() => setFoodBillWarningBooking(null)}
                                    className="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold shadow-sm transition-all text-sm"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
