import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";
import { getStayDisplayInfo, formatDateIST, normalizeAddons } from "./stayDisplayHelpers";

// ───────────────────────────────────────────────────────────────
//  Color Palette
// ───────────────────────────────────────────────────────────────
const GOLD = "#C4A265";
const NAVY = "#1a1a2e";
const TEXT_DARK = "#1a1a2e";
const TEXT_MED = "#555555";
const BORDER = "#e8e5dd";
const DD_ROSE = "#e8a0b4";
const DD_BG = "#1e0f18";

const fmtCurrency = (v: number) => `Rs.${(v || 0).toLocaleString("en-IN")}`;

const fmtDate = (d: string | Date) => formatDateIST(d, "long");

const fmtShortDate = (d: string | Date) => formatDateIST(d, "short");

const formatHour = (h: number) => {
    const period = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:00 ${period}`;
};

// ───────────────────────────────────────────────────────────────
//  Shared PDF Helpers
// ───────────────────────────────────────────────────────────────

function drawHeader(doc: PDFKit.PDFDocument, subtitle: string, isDD = false) {
    // Navy header background
    doc.rect(0, 0, doc.page.width, isDD ? 110 : 100).fill(NAVY);

    if (isDD) {
        // DD logo
        try {
            const logoPath = path.join(__dirname, "../../public/logos/digital-diaries.png");
            if (fs.existsSync(logoPath)) {
                doc.image(logoPath, doc.page.width / 2 - 15, 12, { width: 30, height: 30 });
            }
        } catch (_) { /* logo not found, skip */ }

        // DIGITAL DIARIES — large
        doc.fontSize(22).fill(GOLD).font("Helvetica-Bold");
        doc.text("DIGITAL DIARIES", 0, 48, { align: "center", width: doc.page.width, characterSpacing: 2 });

        // Gold divider
        const cx = doc.page.width / 2;
        doc.moveTo(cx - 30, 74).lineTo(cx + 30, 74).strokeColor(GOLD).lineWidth(1).stroke();

        // GALAXIA — small
        doc.fontSize(8).fill(GOLD).font("Helvetica");
        doc.text("GALAXIA", 0, 82, { align: "center", width: doc.page.width, characterSpacing: 3 });
    } else {
        // GALAXIA
        doc.fontSize(28).fill(GOLD).font("Helvetica-Bold");
        doc.text("GALAXIA", 0, 30, { align: "center", width: doc.page.width });

        // Gold divider
        const cx = doc.page.width / 2;
        doc.moveTo(cx - 30, 62).lineTo(cx + 30, 62).strokeColor(GOLD).lineWidth(1).stroke();

        // Subtitle
        doc.fontSize(8).fill(GOLD).font("Helvetica");
        doc.text(subtitle.toUpperCase(), 0, 70, { align: "center", width: doc.page.width, characterSpacing: 3 });
    }
}

function drawRow(doc: PDFKit.PDFDocument, label: string, value: string, y: number, opts?: { bold?: boolean; color?: string }) {
    const leftX = 50;
    const rightX = doc.page.width - 50;
    const valColor = opts?.color || TEXT_DARK;

    doc.fontSize(10).fill(TEXT_MED).font("Helvetica").text(label, leftX, y);
    doc.fontSize(10).fill(valColor).font(opts?.bold ? "Helvetica-Bold" : "Helvetica")
        .text(value, leftX, y, { width: rightX - leftX, align: "right" });

    return y + 18;
}

function drawPaymentRow(doc: PDFKit.PDFDocument, label: string, value: string, y: number, opts?: { bold?: boolean; color?: string }) {
    const pageRight = doc.page.width - 50;
    const labelAreaRight = 420;
    const valueAreaLeft = 425;
    const valColor = opts?.color || TEXT_DARK;

    // Label — right-aligned in left portion
    doc.fontSize(10).fill(TEXT_MED).font(opts?.bold ? "Helvetica-Bold" : "Helvetica")
        .text(label, 50, y, { width: labelAreaRight - 50, align: "right" });
    // Value — right-aligned at far right
    doc.fontSize(10).fill(valColor).font(opts?.bold ? "Helvetica-Bold" : "Helvetica")
        .text(value, valueAreaLeft, y, { width: pageRight - valueAreaLeft, align: "right" });

    return y + 18;
}

function drawSectionTitle(doc: PDFKit.PDFDocument, title: string, y: number, color: string = GOLD) {
    doc.fontSize(8).fill(color).font("Helvetica-Bold")
        .text(title.toUpperCase(), 50, y, { characterSpacing: 2 });
    return y + 18;
}

function drawDivider(doc: PDFKit.PDFDocument, y: number) {
    doc.moveTo(50, y).lineTo(doc.page.width - 50, y).strokeColor(BORDER).lineWidth(0.5).stroke();
    return y + 8;
}

function drawInfoBlock(doc: PDFKit.PDFDocument, title: string, items: string[], y: number, color: string = GOLD) {
    const pageBottom = doc.page.height - 100; // leave room for footer
    
    // Estimate total height accurately using heightOfString
    let estimatedHeight = 16;
    for (const item of items) {
        estimatedHeight += doc.heightOfString(item, { width: doc.page.width - 120 }) + 6;
    }

    if (y + estimatedHeight > pageBottom) {
        doc.addPage();
        y = 50;
    }

    // Section title
    doc.fontSize(8).fill(color).font("Helvetica-Bold")
        .text(title.toUpperCase(), 60, y, { characterSpacing: 2 });
    y += 16;

    for (let i = 0; i < items.length; i++) {
        const itemText = `${i + 1}. ${items[i]}`;
        const itemHeight = doc.heightOfString(itemText, { width: doc.page.width - 120 });
        
        if (y + itemHeight > pageBottom) {
            doc.addPage();
            y = 50;
        }
        
        doc.fontSize(9).fill(TEXT_MED).font("Helvetica")
            .text(itemText, 60, y, { width: doc.page.width - 120 });
        y += itemHeight + 6;
    }
    return y;
}

function drawFooter(doc: PDFKit.PDFDocument, y: number, location: string, isDD = false) {
    // Always place footer at the bottom of the CURRENT page
    const footerY = doc.page.height - 80;
    doc.rect(0, footerY, doc.page.width, 80).fill(NAVY);

    if (isDD) {
        doc.fontSize(12).fill(GOLD).font("Helvetica-Bold")
            .text("DIGITAL DIARIES", 0, footerY + 12, { align: "center", width: doc.page.width, characterSpacing: 2 });

        doc.fontSize(7).fill("#888").font("Helvetica")
            .text("GALAXIA", 0, footerY + 30, { align: "center", width: doc.page.width, characterSpacing: 2 });
    } else {
        doc.fontSize(12).fill(GOLD).font("Helvetica-Bold")
            .text("GALAXIA", 0, footerY + 15, { align: "center", width: doc.page.width, characterSpacing: 3 });
    }

    doc.fontSize(7).fill("#666").font("Helvetica")
        .text(location, 0, footerY + (isDD ? 42 : 35), { align: "center", width: doc.page.width });

    doc.fontSize(7).fill("#666").font("Helvetica")
        .text("www.galaxiaresorts.com | This is an automated booking voucher.", 0, footerY + (isDD ? 55 : 48), { align: "center", width: doc.page.width });
}

// ───────────────────────────────────────────────────────────────
//  DD Booking PDF
// ───────────────────────────────────────────────────────────────
export function generateDDBookingPDF(booking: any): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: "A4", margin: 0 });
        const chunks: Buffer[] = [];
        doc.on("data", (chunk: Buffer) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        const screenName = (booking.screen?.name || "Digital Diaries Screen").replace(/\s*\([^)]*\)/g, "").replace(/Baywatch/gi, "Love Nest").trim();
        const packageName = booking.package?.name || "Experience";
        const bookingDate = fmtDate(booking.bookingDate);
        const bookedOn = fmtShortDate(booking.bookedAt || new Date());
        const startTime = formatHour(booking.startHour);
        const endTime = formatHour(booking.startHour + booking.durationHours);

        // Header
        drawHeader(doc, "Digital Diaries", true);

        // Confirmed badge
        let y = 130;
        doc.fontSize(9).fill(GOLD).font("Helvetica-Bold").text("BOOKING CONFIRMED", 50, y, { characterSpacing: 2 });
        y += 18;
        doc.fontSize(16).fill(TEXT_DARK).font("Helvetica").text(`Dear ${booking.customerName},`, 50, y);
        y += 22;
        doc.fontSize(10).fill(TEXT_MED).font("Helvetica")
            .text("Your private screening experience has been confirmed. Please find your booking details below.", 50, y, { width: doc.page.width - 100 });
        y += 36;

        // Card background
        const cardTop = y;
        // Reservation section
        y = drawSectionTitle(doc, "Reservation Details", y);
        y = drawRow(doc, "Booking Reference", booking.bookingRef || "—", y, { bold: true, color: GOLD });
        y = drawRow(doc, "Booked On", bookedOn, y);
        y = drawDivider(doc, y);

        // Screening details
        y = drawSectionTitle(doc, "Screening Details", y);
        y = drawRow(doc, "Screen", screenName, y, { bold: true });
        y = drawRow(doc, "Package", packageName, y, { bold: true });
        y = drawRow(doc, "Date", bookingDate, y);
        y = drawRow(doc, "Time Slot", `${startTime} — ${endTime}`, y);
        y = drawRow(doc, "Duration", `${booking.durationHours} Hour${booking.durationHours > 1 ? "s" : ""}`, y);
        const guestsLabel = `${booking.numGuests} adult${booking.numGuests > 1 ? "s" : ""}${(booking as any).numKids > 0 ? `, ${(booking as any).numKids} child${(booking as any).numKids > 1 ? "ren" : ""}` : ""}`;
        y = drawRow(doc, "Guests", guestsLabel, y);
        if (booking.occasion) {
            y = drawRow(doc, "Occasion", booking.occasion, y);
        }
        if (booking.cakeMessage) {
            y = drawRow(doc, "Cake Message", `"${booking.cakeMessage}"`, y);
        }
        // Add-ons display (names only, no prices)
        if (booking.addons && Array.isArray(booking.addons) && booking.addons.length > 0) {
            const addonNames: string[] = [];
            for (const a of booking.addons) {
                if (a.addonType === 'balloons') addonNames.push('Balloons');
                else if (a.addonType === 'led_banner' || a.addonType === 'ledBanner') addonNames.push(`LED Banner (${a.addonValue || 'Happy Birthday'})`);
                else if (a.addonType === 'cake') addonNames.push('Cake');
            }
            if (addonNames.length > 0) {
                y = drawRow(doc, "Add-ons", addonNames.join(", "), y);
            }
        }
        y = drawDivider(doc, y);

        // Payment Summary
        y = drawSectionTitle(doc, "Payment Summary", y);
        y = drawPaymentRow(doc, "Base Price", fmtCurrency(booking.basePrice), y);
        if ((booking as any).extraAdultCharge > 0) {
            y = drawPaymentRow(doc, "Extra Adult Charge", fmtCurrency((booking as any).extraAdultCharge), y);
        }
        if ((booking as any).extraKidsCharge > 0) {
            y = drawPaymentRow(doc, "Extra Child Charge", fmtCurrency((booking as any).extraKidsCharge), y);
        }
        if (!(booking as any).extraAdultCharge && !(booking as any).extraKidsCharge && booking.extraPersonCharge > 0) {
            y = drawPaymentRow(doc, "Extra Person Charges", fmtCurrency(booking.extraPersonCharge), y);
        }
        if (booking.gstAmount > 0) {
            y = drawPaymentRow(doc, "GST", fmtCurrency(booking.gstAmount), y);
        }
        if (booking.discountAmount > 0) {
            y = drawPaymentRow(doc, "Coupon Discount", `- ${fmtCurrency(booking.discountAmount)}`, y, { color: "#16a34a" });
        }

        // Gold line before total
        doc.moveTo(250, y).lineTo(doc.page.width - 50, y).strokeColor(GOLD).lineWidth(1.5).stroke();
        y += 6;
        y = drawPaymentRow(doc, "Total Amount", fmtCurrency(booking.totalAmount), y, { bold: true, color: GOLD });
        y = drawDivider(doc, y);

        y = drawPaymentRow(doc, "Advance Paid", booking.amountPaid > 0 ? fmtCurrency(booking.amountPaid) : "Not yet paid", y,
            { color: booking.amountPaid > 0 ? "#16a34a" : TEXT_MED });
        y = drawPaymentRow(doc, "Balance Due at Venue (Pay in Cash Only)", fmtCurrency(booking.amountToCollect || 0), y, { bold: true });
        y += 10;

        // Google Maps link
        doc.fontSize(10).fill(GOLD).font("Helvetica-Bold")
            .text("LOCATION: ", 50, y, { continued: true });
        doc.fontSize(10).fill(TEXT_MED).font("Helvetica")
            .text("Digital Diaries, Wadala, Mumbai", { link: "https://maps.app.goo.gl/VCu71cGbX4SbxqHLA" });
        y += 24;

        // Important Information
        y = drawInfoBlock(doc, "Important Information", [
            "Please carry a valid government-issued photo ID for verification at the venue.",
            "This booking is non-refundable. No cancellations, amendments, or date changes are permitted once confirmed.",
            "Please arrive 10 minutes before your scheduled time slot for a smooth check-in.",
            "The remaining balance must be paid in Cash Only at the venue prior to your screening.",
        ], y);

        // Footer
        drawFooter(doc, y, "Digital Diaries — Wadala, Mumbai, India", true);

        doc.end();
    });
}

// ───────────────────────────────────────────────────────────────
//  Staycation Booking PDF
// ───────────────────────────────────────────────────────────────
export function generateStaycationBookingPDF(booking: any): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: "A4", margin: 0 });
        const chunks: Buffer[] = [];
        doc.on("data", (chunk: Buffer) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        const prop = booking.property || {};
        const sub = booking.subProperty;
        const propertyName = sub ? `${sub.name} — ${prop.name}` : (prop.name || "Galaxia Property");
        const location = prop.location || "Karjat, Maharashtra, India";
        const stayInfo = getStayDisplayInfo(booking);
        const checkInTime = stayInfo.isOneDayStay ? stayInfo.checkInTime : (prop.checkInTime || "1:00 PM");
        const checkOutTime = stayInfo.isOneDayStay ? stayInfo.pdfCheckOutTime : (prop.checkOutTime || "11:00 AM");
        const checkInDate = fmtDate(booking.checkInDate);
        const checkOutDate = fmtDate(stayInfo.isOneDayStay ? stayInfo.effectiveCheckOutDate : booking.checkOutDate);
        const bookedOn = fmtShortDate(booking.bookedAt || new Date());
        const securityDeposit = booking.securityDeposit ? fmtCurrency(booking.securityDeposit) : null;

        // Header
        drawHeader(doc, "Premium Staycation Experience");

        let y = 120;
        doc.fontSize(9).fill(GOLD).font("Helvetica-Bold").text(booking.source === "collab" ? "COLLAB BOOKING CONFIRMED" : "BOOKING CONFIRMED", 50, y, { characterSpacing: 2 });
        y += 18;
        doc.fontSize(16).fill(TEXT_DARK).font("Helvetica").text(`Dear ${booking.customerName},`, 50, y);
        y += 22;
        doc.fontSize(10).fill(TEXT_MED).font("Helvetica")
            .text(booking.source === "collab"
                ? "We are excited to host you for this collaboration. Your collaboration booking is confirmed and we look forward to welcoming you."
                : "Thank you for choosing Galaxia. Your reservation has been confirmed and we look forward to welcoming you.", 50, y, { width: doc.page.width - 100 });
        y += 36;

        // Customer Details
        y = drawSectionTitle(doc, "Customer Details", y);
        y = drawRow(doc, "Name", booking.customerName || "—", y, { bold: true });
        if (booking.customerPhone) y = drawRow(doc, "Phone", booking.customerPhone, y);
        if (booking.customerEmail) y = drawRow(doc, "Email", booking.customerEmail, y);
        // Extract food preference from normalized addons (suppressed for 1-Day Stay without food)
        const normalizedAddons = normalizeAddons(booking.addons);
        const foodPreference = (stayInfo.isOneDayStay && !stayInfo.foodIncluded)
            ? ""
            : (stayInfo.foodPreferenceDisplay || "");
        if (foodPreference) y = drawRow(doc, "Food Preference", foodPreference, y);
        y = drawDivider(doc, y);

        // Reservation
        y = drawSectionTitle(doc, "Reservation Details", y);
        y = drawRow(doc, "Booking Reference", booking.bookingRef || "—", y, { bold: true, color: GOLD });
        y = drawRow(doc, "Booked On", bookedOn, y);
        y = drawDivider(doc, y);

        // Property
        y = drawSectionTitle(doc, "Property", y);
        y = drawRow(doc, "Venue", propertyName, y, { bold: true });
        y = drawRow(doc, "Location", location, y);
        y = drawDivider(doc, y);

        // Stay Details
        y = drawSectionTitle(doc, "Stay Details", y);
        y = drawRow(doc, "Check-in", `${checkInDate}  |  ${checkInTime}`, y);
        y = drawRow(doc, "Check-out", `${checkOutDate}  |  ${checkOutTime}`, y);
        y = drawRow(doc, "Duration", stayInfo.isOneDayStay ? stayInfo.durationLabel : `${booking.numNights} Night${booking.numNights > 1 ? "s" : ""}`, y);
        const totalAdults = booking.numGuests;
        const totalKids = (booking as any).numKids || 0;
        const stayGuestsLabel = `${totalAdults} adult${totalAdults > 1 ? "s" : ""}${totalKids > 0 ? `, ${totalKids} child${totalKids > 1 ? "ren" : ""}` : ""}`;
        y = drawRow(doc, "Guests", stayGuestsLabel, y);
        const propSlugLower = ((booking as any).property?.slug || "").toLowerCase();
        const isAmaraBooking = propSlugLower === "amara-farms";
        if ((booking as any).numCottages > 1 || propSlugLower === 'amstel-nest' || isAmaraBooking) {
            y = drawRow(doc, isAmaraBooking ? "Rooms" : "Cottages", `${(booking as any).numCottages || 1}`, y);
        }
        y = drawDivider(doc, y);

        // Use stored booking values directly (no reconstruction)
        const displayBasePrice = booking.basePrice || 0;

        const extraAdult = booking.extraAdultCharge || 0;
        const extraKids = booking.extraKidsCharge || 0;
        const extraPerson = booking.extraPersonCharge || 0;
        const petCharges = (booking.numPets || 0) * (isAmaraBooking ? 500 : 600);

        let addonsTotal = 0;
        let transferFee = 0;
        const displayAddons: { label: string; price: number }[] = [];
        for (const a of normalizedAddons) {
            if (a && a.transferInfo && a.transferInfo.fee) {
                transferFee = Number(a.transferInfo.fee) || 0;
            } else if (
                a &&
                a.name &&
                a.name !== "Food Preference" &&
                a.name !== "Stay Type" &&
                Number(a.price) > 0
            ) {
                const price = Number(a.price) || 0;
                addonsTotal += price;
                displayAddons.push({
                    label: a.occasion ? `${a.name} (${a.occasion})` : a.persons ? `${a.name} (${a.persons} ${Number(a.persons) === 2 ? 'ppl' : 'person'}, ${a.duration || '1 hr'})` : a.name,
                    price
                });
            }
        }

        const discountAmount = booking.discountAmount || 0;
        const taxes = booking.gstAmount || 0;
        const savedSpecialDiscount = booking.specialDiscount || 0;

        // Use stored booking values directly — no reconstruction or implied discounts
        const displayTotalAmount = booking.totalAmount || ((booking.advanceAmount || 0) + (booking.balanceAmount || 0));
        const displayAdvance = booking.advanceAmount || 0;
        const displayBalance = booking.balanceAmount || 0;

        y = drawSectionTitle(doc, "Payment Summary", y);
        y = drawPaymentRow(doc, "Base Price", fmtCurrency(displayBasePrice), y, { bold: true });

        if (extraAdult > 0) {
            y = drawPaymentRow(doc, "Extra Adult Charge", fmtCurrency(extraAdult), y);
        }
        if (extraKids > 0) {
            y = drawPaymentRow(doc, "Extra Child Charge", fmtCurrency(extraKids), y);
        }
        if (!extraAdult && !extraKids && extraPerson > 0) {
            y = drawPaymentRow(doc, "Extra Person Charges", fmtCurrency(extraPerson), y);
        }
        if (petCharges > 0) {
            y = drawPaymentRow(doc, "Pet Charges", fmtCurrency(petCharges), y);
        }
        for (const addon of displayAddons) {
            y = drawPaymentRow(doc, addon.label, fmtCurrency(addon.price), y);
        }
        if (savedSpecialDiscount > 0) {
            y = drawPaymentRow(doc, "Complimentary Guests Included", `- ${fmtCurrency(savedSpecialDiscount)}`, y, { color: "#16a34a" });
        }
        if (discountAmount > 0) {
            const discountLabel = (booking.couponId || booking.couponCode || booking.coupon) ? "Coupon Applied" : "Discount";
            y = drawPaymentRow(doc, discountLabel, `- ${fmtCurrency(discountAmount)}`, y, { color: "#16a34a" });
        }

        y = drawPaymentRow(doc, "Taxes", fmtCurrency(taxes), y);
        if (transferFee > 0) {
            y = drawPaymentRow(doc, "Transfer Fee", fmtCurrency(transferFee), y);
        }

        doc.moveTo(250, y).lineTo(doc.page.width - 50, y).strokeColor(GOLD).lineWidth(1.5).stroke();
        y += 6;
        y = drawPaymentRow(doc, "Total Amount", fmtCurrency(displayTotalAmount), y, { bold: true, color: GOLD });
        y = drawDivider(doc, y);

        y = drawPaymentRow(doc, "Advance Paid", booking.advancePaid ? fmtCurrency(displayAdvance) : "Not yet paid", y,
            { color: booking.advancePaid ? "#16a34a" : TEXT_MED });
        y = drawPaymentRow(doc, "Balance Due at Venue", fmtCurrency(displayBalance), y, { bold: true });
        if (securityDeposit) {
            y = drawPaymentRow(doc, "Security Deposit - Pay at Venue", securityDeposit, y);
        }
        y += 10;

        // Food section
        if (stayInfo.isOneDayStay && stayInfo.mealsBox) {
            const pageBottomMeals = doc.page.height - 100;
            doc.fontSize(9).font("Helvetica");
            const mealsH = doc.heightOfString(stayInfo.mealsBox.body, { width: doc.page.width - 120 });
            if (y + 14 + Math.max(18, mealsH + 10) > pageBottomMeals) {
                doc.addPage();
                y = 50;
            }
            doc.fontSize(8).fill(GOLD).font("Helvetica-Bold")
                .text(stayInfo.mealsBox.title, 50, y, { characterSpacing: 2 });
            y += 14;
            doc.fontSize(9).fill(TEXT_MED).font("Helvetica")
                .text(stayInfo.mealsBox.body, 60, y, { width: doc.page.width - 120 });
            y += Math.max(18, mealsH + 10);
        } else if (!stayInfo.isOneDayStay && prop.foodIncluded) {
            doc.fontSize(8).fill(GOLD).font("Helvetica-Bold")
                .text("MEALS INCLUDED", 50, y, { characterSpacing: 2 });
            y += 14;
            doc.fontSize(9).fill(TEXT_MED).font("Helvetica")
                .text(prop.foodDetails || "Complimentary meals included.", 60, y, { width: doc.page.width - 120 });
            y += 18;
        }

        // Google Maps
        if (prop.googleMapUrl) {
            const locWidth = doc.page.width - 100;
            doc.fontSize(10).font("Helvetica");
            const locH = doc.heightOfString(`LOCATION: ${location}`, { width: locWidth });
            if (y + Math.max(24, locH + 12) > doc.page.height - 100) {
                doc.addPage();
                y = 50;
            }
            doc.fontSize(10).fill(GOLD).font("Helvetica-Bold")
                .text("LOCATION: ", 50, y, { continued: true, width: locWidth });
            doc.fontSize(10).fill("#2563eb").font("Helvetica")
                .text(location, { link: prop.googleMapUrl, underline: true });
            y += Math.max(24, locH + 12);
        }

        // Local Transportation & Rickshaw
        const rickshawText = isAmaraBooking
            ? "For local auto-rickshaw pre-booking and assistance (approx. Rs. 450 - Rs. 500 from Karjat Station), please contact Ashok at +91 89837 36999."
            : "For local auto-rickshaw pre-booking and assistance, please contact Mahesh at +91 92847 96472.";
        doc.fontSize(8).fill(GOLD).font("Helvetica-Bold")
            .text("LOCAL TRANSPORTATION & RICKSHAW", 50, y, { characterSpacing: 2 });
        y += 14;
        doc.fontSize(9).fill(TEXT_MED).font("Helvetica")
            .text(rickshawText, 60, y, { width: doc.page.width - 120 });
        y += doc.heightOfString(rickshawText, { width: doc.page.width - 120 }) + 18;

        // Resort Booking Terms & Conditions — property-aware text
        const isAmaraTc = isAmaraBooking || (stayInfo.isOneDayStay && stayInfo.isAmara);
        const tcSections: { title: string; items: string[] }[] = isAmaraTc ? [
            {
                title: "Check-in & Check-out",
                items: [
                    stayInfo.isOneDayStay
                        ? stayInfo.tcCheckInOutText
                        : "Standard check-in (1:00 PM) and check-out (10:00 AM) timings apply.",
                    "Early check-in and late check-out are subject to availability and will be chargeable.",
                ],
            },
            {
                title: "Parking",
                items: [
                    "Complimentary parking is available for all in-house guests.",
                ],
            },
            {
                title: "Meals & Dining (Veg & Non-Veg À La Carte)",
                items: [
                    "All stay rates are without food.",
                    "Both Veg and Non-Veg freshly prepared à la carte food can be ordered at the venue (3 hrs advance order required; once placed, orders cannot be cancelled).",
                ],
            },
            {
                title: "Driver Accommodation",
                items: [
                    "Driver accommodation can be coordinated with reception as per availability at the venue.",
                ],
            },
            {
                title: "Common Swimming Pool Guidelines",
                items: [
                    "Please use the common swimming pool responsibly and follow all safety instructions.",
                    "Children must always be accompanied and supervised by an adult.",
                    "Management will not be responsible for any accident, injury, or loss resulting from negligence or failure to follow safety guidelines.",
                ],
            },
            {
                title: "Comfort & Safety",
                items: [
                    "To avoid insects entering the rooms, guests are requested to keep doors and windows closed during evening hours.",
                ],
            },
            {
                title: "Electricity & Utilities (Inverter Backup)",
                items: [
                    "Amara Farms provides inverter power backup (no diesel generators). Occasional local area voltage or supply fluctuations may occur.",
                ],
            },
            {
                title: "Property Care",
                items: [
                    "Guests are requested to maintain cleanliness and proper decorum throughout their stay.",
                    "Shifting or moving any furniture, appliances, or property items without prior permission is strictly prohibited.",
                ],
            },
            {
                title: "Damages",
                items: [
                    "Any damage caused to the property, furniture, appliances, fixtures, or amenities during the stay will be chargeable to the guest.",
                ],
            },
            {
                title: "Cancellation Policy",
                items: [
                    "21 days or more before check-in: 10% deduction from the booking amount.",
                    "11–20 days before check-in: 50% of the booking amount will be retained.",
                    "Within 10 days of check-in: No refund will be applicable.",
                    "Bookings made for festival dates, long weekends, and peak season periods are strictly non-refundable.",
                ],
            },
            {
                title: "Management Rights",
                items: [
                    "The management reserves the right to refuse admission or cancel bookings in cases involving: Misconduct, Public nuisance, Illegal activities, Violation of resort rules, Damage to property.",
                ],
            },
        ] : [
            {
                title: "Check-in & Check-out",
                items: [
                    stayInfo.isOneDayStay
                        ? stayInfo.tcCheckInOutText
                        : "Standard check-in and check-out timings apply.",
                    "Early check-in and late check-out are subject to availability and will be chargeable.",
                ],
            },
            {
                title: "Parking",
                items: [
                    "Complimentary parking is available for all in-house guests.",
                ],
            },
            {
                title: "Meals & Dining",
                items: stayInfo.isOneDayStay
                    ? stayInfo.tcMealsItems
                    : [
                        "Freshly prepared meals will be served during your stay.",
                        "On the final day of your stay, the menu will be decided by our chef based on the availability of fresh ingredients.",
                    ],
            },
            {
                title: "Driver Accommodation",
                items: [
                    "Driver accommodation will be provided in the reception/common area.",
                    "Charges: Rs. 1,500 per driver, which includes: Mattress, Meals, Basic accommodation.",
                ],
            },
            {
                title: "Swimming Pool Guidelines",
                items: [
                    "Please use the indoor swimming pool responsibly and follow all safety instructions.",
                    "Children must always be accompanied and supervised by an adult.",
                    "As this is an indoor swimming pool, your safety is in your own hands. Please exercise caution while using the pool.",
                    "Management will not be responsible for any accident, injury, or loss resulting from negligence or failure to follow safety guidelines.",
                ],
            },
            {
                title: "Comfort & Safety",
                items: [
                    "To avoid insects entering the villa, guests are requested to keep all doors and windows closed between 5:00 PM and 7:00 PM.",
                ],
            },
            {
                title: "Electricity & Utilities",
                items: [
                    "Due to local area conditions, occasional and unpredictable power interruptions may occur.",
                ],
            },
            {
                title: "Property Care",
                items: [
                    "Guests are requested to maintain cleanliness and proper decorum throughout their stay.",
                    "Shifting or moving any furniture, appliances, or property items without prior permission is strictly prohibited.",
                ],
            },
            {
                title: "Damages",
                items: [
                    "Any damage caused to the property, furniture, appliances, fixtures, or amenities during the stay will be chargeable to the guest.",
                ],
            },
            {
                title: "Cancellation Policy",
                items: [
                    "21 days or more before check-in: 10% deduction from the booking amount.",
                    "11–20 days before check-in: 50% of the booking amount will be retained.",
                    "Within 10 days of check-in: No refund will be applicable.",
                    "Bookings made for festival dates, long weekends, and peak season periods are strictly non-refundable.",
                ],
            },
            {
                title: "Management Rights",
                items: [
                    "The management reserves the right to refuse admission or cancel bookings in cases involving: Misconduct, Public nuisance, Illegal activities, Violation of resort rules, Damage to property.",
                ],
            },
        ];

        // Render T&C block
        const pageBottom = doc.page.height - 100;
        // Estimate total height
        const totalTcItems = tcSections.reduce((sum, s) => sum + s.items.length + 1, 0);
        const estimatedHeight = 20 + totalTcItems * 14 + tcSections.length * 8;
        if (y + estimatedHeight > pageBottom) {
            doc.addPage();
            y = 50;
        }

        // Main title
        doc.fontSize(8).fill(GOLD).font("Helvetica-Bold")
            .text("RESORT BOOKING TERMS & CONDITIONS", 60, y, { characterSpacing: 2 });
        y += 18;

        for (const section of tcSections) {
            // Check page break
            doc.fontSize(8.5).font("Helvetica");
            const sectionItemsH = section.items.reduce(
                (sum, item) => sum + doc.heightOfString(`•  ${item}`, { width: doc.page.width - 136 }) + 3,
                0
            );
            if (y + 14 + sectionItemsH > pageBottom) {
                doc.addPage();
                y = 50;
            }
            // Section header
            doc.fontSize(9).fill(GOLD).font("Helvetica-Bold")
                .text(section.title, 60, y);
            y += 14;
            // Section items
            for (const item of section.items) {
                const bulletText = `•  ${item}`;
                doc.fontSize(8.5).font("Helvetica");
                const itemH = doc.heightOfString(bulletText, { width: doc.page.width - 136 });
                if (y + itemH + 3 > pageBottom) {
                    doc.addPage();
                    y = 50;
                }
                doc.fontSize(8.5).fill(TEXT_MED).font("Helvetica")
                    .text(bulletText, 68, y, { width: doc.page.width - 136 });
                y += itemH + 3;
            }
            y += 4;
        }

        // Footer
        drawFooter(doc, y, location);

        doc.end();
    });
}

// ───────────────────────────────────────────────────────────────
//  Staycation Quotation PDF
// ───────────────────────────────────────────────────────────────
export function generateQuotationPDF(data: {
    quoteId: string;
    customerName: string;
    customerPhone?: string;
    customerEmail?: string;
    propertyName: string;
    villaName?: string;
    checkIn: string;
    checkOut: string;
    adults: number;
    kids: number;
    pets: number;
    regularCount?: number;
    jainCount?: number;
    decoration?: boolean;
    foodType?: string;
    villaQuantities?: any;
    stayType?: "night" | "one_day";
    mealPlan?: "with_lunch" | "without_food";
    mudBath?: boolean;
    mudBathPersons?: number;
    manualDiscount?: number;
}, pricing: {
    nights: number;
    roomTotal: number;
    extraAdultCharge: number;
    extraKidsCharge: number;
    decorationCharge: number;
    mudBathCharge?: number;
    mudBathPersons?: number;
    manualDiscount?: number;
    subtotal: number;
    specialDiscount?: number;
    gstAmount: number;
    petCharge: number;
    totalAmount: number;
    nightlyRoomRate: number;
    stayType?: "night" | "one_day";
    mealPlan?: "with_lunch" | "without_food";
    oneDayMealsIncluded?: boolean;
}): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: "A4", margin: 0 });
        const chunks: Buffer[] = [];
        doc.on("data", (chunk: Buffer) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        const propertyName = data.villaName
            ? `${data.villaName} — ${data.propertyName}`
            : data.propertyName;

        const checkInDate = fmtDate(data.checkIn + "T00:00:00");
        const checkOutDate = fmtDate(data.checkOut + "T00:00:00");
        const quoteDate = fmtShortDate(new Date());

        const isOneDay = data.stayType === "one_day" || pricing.stayType === "one_day";
        const effectiveMealPlan = data.mealPlan || pricing.mealPlan || "with_lunch";
        const isAmaraQuote = propertyName.toLowerCase().includes("amara") && !propertyName.includes("+");
        const isAmstelOrAmbrose = propertyName.includes("Amstel") || propertyName.includes("Ambrose");
        const hasBamboosa = propertyName.toLowerCase().includes("bamboosa")
            || (data.villaQuantities && typeof data.villaQuantities === "object"
                && Object.entries(data.villaQuantities).some(([k, q]) => (Number(q) || 0) > 0 && k.toLowerCase().includes("bamboosa")));
        const effectiveMealsIncluded = isOneDay
            ? (Boolean(pricing.oneDayMealsIncluded) || (isAmstelOrAmbrose && (hasBamboosa || effectiveMealPlan !== "without_food")))
            : isAmstelOrAmbrose;

        // Header
        drawHeader(doc, isOneDay ? "1-Day Stay Quotation" : "Staycation Quotation");

        let y = 120;
        doc.fontSize(9).fill(GOLD).font("Helvetica-Bold").text("QUOTATION", 50, y, { characterSpacing: 2 });
        y += 18;
        doc.fontSize(16).fill(TEXT_DARK).font("Helvetica").text(`Dear ${data.customerName},`, 50, y);
        y += 22;
        doc.fontSize(10).fill(TEXT_MED).font("Helvetica")
            .text("Thank you for your interest in Galaxia. Please find your personalised quotation below.", 50, y, { width: doc.page.width - 100 });
        y += 36;

        // Quotation Details
        y = drawSectionTitle(doc, "Quotation Details", y);
        y = drawRow(doc, "Quote Reference", data.quoteId, y, { bold: true, color: GOLD });
        y = drawRow(doc, "Quote Date", quoteDate, y);
        if (isOneDay) {
            y = drawRow(doc, "Stay Type", "1-Day Stay (11:00 AM – 8:00 PM)", y, { bold: true });
        }
        y = drawDivider(doc, y);

        // Customer Details
        y = drawSectionTitle(doc, "Customer Details", y);
        y = drawRow(doc, "Name", data.customerName, y, { bold: true });
        if (data.customerPhone) y = drawRow(doc, "Phone", data.customerPhone, y);
        if (data.customerEmail) y = drawRow(doc, "Email", data.customerEmail, y);
        if (effectiveMealsIncluded) {
            const regularCount = data.regularCount !== undefined ? data.regularCount : (data.foodType === "Jain" ? 0 : ((data.adults || 2) + (data.kids || 0)));
            const jainCount = data.jainCount !== undefined ? data.jainCount : (data.foodType === "Jain" ? ((data.adults || 2) + (data.kids || 0)) : 0);
            let foodPreference = "";
            if (regularCount > 0 && jainCount > 0) {
                foodPreference = `Veg (${regularCount} Regular, ${jainCount} Jain)`;
            } else if (jainCount > 0) {
                foodPreference = `Veg (${jainCount} Jain)`;
            } else if (regularCount > 0) {
                foodPreference = `Veg (${regularCount} Regular)`;
            }
            if (foodPreference) {
                y = drawRow(doc, "Food Preference", foodPreference, y);
            }
        }
        y = drawDivider(doc, y);

        // Property
        const quoteLocation = isAmaraQuote ? "Anand Wadi, Next to Kothimbe Village, Karjat" : "Karjat, Maharashtra, India";
        y = drawSectionTitle(doc, "Property", y);
        y = drawRow(doc, "Venue", propertyName, y, { bold: true });
        y = drawRow(doc, "Location", quoteLocation, y);
        y = drawDivider(doc, y);

        // Stay Details
        y = drawSectionTitle(doc, "Stay Details", y);
        if (isOneDay) {
            y = drawRow(doc, "Check-in", `${checkInDate}  |  11:00 AM`, y);
            y = drawRow(doc, "Check-out", `${checkInDate}  |  8:00 PM (Same Day)`, y);
            y = drawRow(doc, "Duration", "1 Day Stay", y);
        } else {
            y = drawRow(doc, "Check-in", `${checkInDate}  |  1:00 PM`, y);
            y = drawRow(doc, "Check-out", `${checkOutDate}  |  ${isAmaraQuote ? "10:00 AM" : "11:00 AM"}`, y);
            y = drawRow(doc, "Duration", `${pricing.nights} Night${pricing.nights > 1 ? "s" : ""}`, y);
        }
        const totalAdults = data.adults;
        const totalKids = data.kids || 0;
        const guestsLabel = `${totalAdults} adult${totalAdults > 1 ? "s" : ""}${totalKids > 0 ? `, ${totalKids} child${totalKids > 1 ? "ren" : ""}` : ""}`;
        y = drawRow(doc, "Guests", guestsLabel, y);
        if (data.pets > 0) y = drawRow(doc, "Pets", `${data.pets}`, y);
        // Multi-villa display
        if ((data as any).villaQuantities) {
            const vq = (data as any).villaQuantities;
            if (typeof vq === "object") {
                for (const [name, qty] of Object.entries(vq)) {
                    if ((qty as number) > 0) {
                        y = drawRow(doc, name, `× ${qty}`, y);
                    }
                }
            }
        }
        if (isOneDay) {
            const mealsDesc = effectiveMealsIncluded
                ? (hasBamboosa && effectiveMealPlan === "without_food"
                    ? "Only Lunch Included (Veg — Bamboosa)"
                    : "Only Lunch Included (Veg)")
                : (isAmaraQuote ? "Without Food (Veg & Non-Veg à la carte at venue)" : "Without Food");
            y = drawRow(doc, "Meals", mealsDesc, y);
        }
        if (effectiveMealsIncluded) {
            if (data.jainCount && data.jainCount > 0) y = drawRow(doc, "Jain Meals", `${data.jainCount}`, y);
            if (data.regularCount && data.regularCount > 0) y = drawRow(doc, "Regular Meals", `${data.regularCount}`, y);
        }
        y = drawDivider(doc, y);

        // Payment Summary
        y = drawSectionTitle(doc, "Payment Summary", y);
        y = drawPaymentRow(doc, "Base Price", fmtCurrency(pricing.roomTotal + pricing.gstAmount), y, { bold: true });
        if (pricing.extraAdultCharge > 0) {
            y = drawPaymentRow(doc, "Extra Adult Charge", fmtCurrency(pricing.extraAdultCharge), y);
        }
        if (pricing.extraKidsCharge > 0) {
            y = drawPaymentRow(doc, "Extra Child Charge", fmtCurrency(pricing.extraKidsCharge), y);
        }
        if (pricing.specialDiscount && pricing.specialDiscount > 0) {
            y = drawPaymentRow(doc, "Special Discount", `-${fmtCurrency(pricing.specialDiscount)}`, y, { color: "#16a34a" });
        }
        if (pricing.decorationCharge > 0) {
            y = drawPaymentRow(doc, "Celebration Add-on", fmtCurrency(pricing.decorationCharge), y);
        }
        if (pricing.mudBathCharge && pricing.mudBathCharge > 0) {
            const mbPersons = (pricing.mudBathPersons || data.mudBathPersons) === 2 ? 2 : 1;
            y = drawPaymentRow(doc, `Mud Bath (${mbPersons} ${mbPersons === 2 ? "ppl" : "person"}, 1 hr)`, fmtCurrency(pricing.mudBathCharge), y);
        }
        if (pricing.petCharge > 0) {
            y = drawPaymentRow(doc, "Pet Charges", fmtCurrency(pricing.petCharge), y);
        }
        const effectiveManualDiscount = Number(pricing.manualDiscount ?? data.manualDiscount ?? 0);
        if (effectiveManualDiscount > 0) {
            y = drawPaymentRow(doc, "Discount", `-${fmtCurrency(effectiveManualDiscount)}`, y, { color: "#16a34a" });
        }

        // Gold line before total
        doc.moveTo(250, y).lineTo(doc.page.width - 50, y).strokeColor(GOLD).lineWidth(1.5).stroke();
        y += 6;
        y = drawPaymentRow(doc, "Total Amount", fmtCurrency(pricing.totalAmount), y, { bold: true, color: GOLD });
        y += 10;

        // Important Information
        const tcItems = isOneDay
            ? [
                "This quotation is valid for 7 days from the date of issue.",
                "Prices are subject to change based on availability.",
                isAmaraQuote
                    ? "Dining: All stay rates are without food. Both Veg and Non-Veg à la carte food can be ordered at the venue (3 hrs advance order required)."
                    : effectiveMealsIncluded
                        ? "Meals Included: Only Lunch (Veg) is included in this 1-Day Stay (no dinner or breakfast)."
                        : "Meals: Without Food — no meals are included with this 1-Day Stay quotation.",
                ...(isAmaraQuote ? ["Amenities include Common Pool, Cricket Pitch, Badminton & Volleyball Courts, Swings, Sound System, Rain Dance, and Inverter Power Backup (no generators)."] : []),
                "Cancellation Policy:\n    • 21+ days before check-in: 10% deduction from the booking amount.\n    • 11–20 days before check-in: 50% of the booking amount will be retained.\n    • Cancellation within 10 days of check-in: No refund applicable.\n    • Festival dates, long weekends, and peak season bookings are strictly non-refundable.",
                "80% payable online at booking. 20% payable at the venue.",
                "1-Day Stay Timings: Check-in 11:00 AM | Check-out 8:00 PM (Same Day). Unavailable on Saturdays & prime dates.",
                isAmaraQuote
                    ? "Security deposit (Rs. 2,000 per room) is collected at venue and refunded at checkout."
                    : "Security deposit is collected at venue and refunded at checkout.",
            ]
            : isAmaraQuote
                ? [
                    "This quotation is valid for 7 days from the date of issue.",
                    "Prices are subject to change based on availability.",
                    "Dining: All stay rates are without food. Both Veg and Non-Veg à la carte food can be ordered at the venue (3 hrs advance order required).",
                    "Amenities include Common Pool, Cricket Pitch, Badminton & Volleyball Courts, Swings, Sound System, Rain Dance, and Inverter Power Backup (no generators).",
                    "Cancellation Policy:\n    • 21+ days before check-in: 10% deduction from the booking amount.\n    • 11–20 days before check-in: 50% of the booking amount will be retained.\n    • Cancellation within 10 days of check-in: No refund applicable.\n    • Festival dates, long weekends, and peak season bookings are strictly non-refundable.",
                    "80% payable online at booking. 20% payable at the venue.",
                    "Check-in: 1:00 PM | Check-out: 10:00 AM",
                    "Security deposit (Rs. 2,000 per room) is collected at venue and refunded at checkout.",
                ]
                : [
                    "This quotation is valid for 7 days from the date of issue.",
                    "Prices are subject to change based on availability.",
                    "Cancellation Policy:\n    • 21+ days before check-in: 10% deduction from the booking amount.\n    • 11–20 days before check-in: 50% of the booking amount will be retained.\n    • Cancellation within 10 days of check-in: No refund applicable.\n    • Festival dates, long weekends, and peak season bookings are strictly non-refundable.",
                    "80% payable online at booking. 20% payable at the venue.",
                    "Check-in: 1:00 PM | Check-out: 11:00 AM",
                    "Security deposit is collected at venue and refunded at checkout.",
                ];

        y = drawInfoBlock(doc, "Terms & Conditions", tcItems, y);

        // Footer
        drawFooter(doc, y, quoteLocation);

        doc.end();
    });
}

export function generateChefIngredientsPDF(
    ingredients: { nameEn: string; nameHi: string; quantity: string }[],
    date: Date,
    category?: string
): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: "A4", margin: 0 });
        const chunks: Buffer[] = [];
        doc.on("data", (chunk: Buffer) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        const dateStr = fmtDate(date);
        const generatedOn = fmtShortDate(new Date());

        // Header
        drawHeader(doc, category ? `Chef Portal - ${category}` : "Chef Portal", false);

        let y = 130;
        doc.fontSize(10).fill(GOLD).font("Helvetica-Bold").text(
            category ? `DAILY INGREDIENTS REQUIREMENTS - ${category.toUpperCase()}` : "DAILY INGREDIENTS REQUIREMENTS",
            50,
            y,
            { characterSpacing: 1.5 }
        );
        y += 20;

        doc.fontSize(14).fill(TEXT_DARK).font("Helvetica-Bold").text(`Date: ${dateStr}`, 50, y);
        y += 22; // Prevent overlapping Date and Generated on
        doc.fontSize(8).fill(TEXT_MED).font("Helvetica").text(`Generated on: ${generatedOn}`, 50, y);
        y += 25;

        // Table Header
        doc.rect(50, y, doc.page.width - 100, 22).fill(NAVY);
        doc.fontSize(9).fill(GOLD).font("Helvetica-Bold").text("SR.", 60, y + 6);
        doc.text("INGREDIENT NAME", 100, y + 6);
        doc.text("QUANTITY", doc.page.width - 200, y + 6, { width: 140, align: "right" });
        y += 28;

        // Table Rows
        let index = 1;
        for (const ing of ingredients) {
            // Check page height limit
            if (y > 700) {
                drawFooter(doc, y, "Galaxia Resorts Chef Portal", false);
                doc.addPage();
                y = 50;
                // Draw Table Header on new page
                doc.rect(50, y, doc.page.width - 100, 22).fill(NAVY);
                doc.fontSize(9).fill(GOLD).font("Helvetica-Bold").text("SR.", 60, y + 6);
                doc.text("INGREDIENT NAME", 100, y + 6);
                doc.text("QUANTITY", doc.page.width - 200, y + 6, { width: 140, align: "right" });
                y += 28;
            }

            doc.fontSize(10).fill(TEXT_DARK).font("Helvetica").text(`${index}.`, 60, y);
            
            // Render English name in PDF
            doc.text(ing.nameEn, 100, y);
            
            doc.font("Helvetica-Bold").text(ing.quantity, doc.page.width - 200, y, { width: 140, align: "right" });
            
            y = drawDivider(doc, y + 14);
            index++;
        }

        y += 10;
        drawFooter(doc, y, "Galaxia Resorts Chef Portal", false);

        doc.end();
    });
}

/**
 * Generate a luxury resort Menu PDF grouped by category with prices.
 */
export async function generateMenuPDF(
    menuItems: any[],
    opts?: { propertyLabel?: string; footerText?: string }
): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ margin: 40, size: "A4" });
        const buffers: Buffer[] = [];

        doc.on("data", (chunk) => buffers.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(buffers)));
        doc.on("error", (err) => reject(err));

        const pageWidth = doc.page.width;
        const pageHeight = doc.page.height;
        const margin = 40;

        // Background / Decorative Border
        doc.rect(15, 15, pageWidth - 30, pageHeight - 30).lineWidth(1.5).stroke(GOLD);
        doc.rect(18, 18, pageWidth - 36, pageHeight - 36).lineWidth(0.5).stroke(NAVY);

        // Header Section
        doc.rect(18, 18, pageWidth - 36, 110).fill(NAVY);

        const headerTitle = opts?.propertyLabel
            ? `GALAXIA RESORTS — ${opts.propertyLabel.toUpperCase()}`
            : "GALAXIA RESORTS";
        doc.fontSize(opts?.propertyLabel ? 17 : 24).fill(GOLD).font("Helvetica-Bold");
        doc.text(headerTitle, 0, opts?.propertyLabel ? 42 : 38, { align: "center", width: pageWidth, characterSpacing: opts?.propertyLabel ? 2 : 3 });

        doc.fontSize(12).fill("#FFFFFF").font("Helvetica");
        doc.text("EXECUTIVE ROOM SERVICE & DINING MENU", 0, 70, { align: "center", width: pageWidth, characterSpacing: 2 });

        doc.moveTo(margin + 60, 94).lineTo(pageWidth - margin - 60, 94).lineWidth(1).stroke(GOLD);

        let y = 145;

        // Group menu items by the 12 hospitality categories in display order
        const categories: Record<string, any[]> = {
            "Starters & Bar Bites": [],
            "Quick Bites, Fries & Maggie": [],
            "Soups, Salads & Raita": [],
            "Indian Main Course": [],
            "Rice, Biryani & Khichdi": [],
            "Breads & Parathas": [],
            "Pasta & Indo-Chinese": [],
            "Cold Beverages & Mocktails": [],
            "Hot Beverages": [],
            "Desserts & Ice Cream": [],
            "High Tea Specials": [],
            "Experiences & Add-ons": [],
        };

        for (const item of menuItems) {
            if (item.hidden === true || item.visible === false) continue;
            const cat = item.category || "Cold Beverages & Mocktails";
            if (!categories[cat]) categories[cat] = [];
            categories[cat].push(item);
        }

        const categoryTitles: Record<string, { label: string; icon: string }> = {
            "Starters & Bar Bites": { label: "STARTERS & BAR BITES", icon: "STARTERS" },
            "Quick Bites, Fries & Maggie": { label: "QUICK BITES, FRIES & MAGGIE", icon: "QUICK BITES" },
            "Soups, Salads & Raita": { label: "SOUPS, SALADS & RAITA", icon: "SOUPS" },
            "Indian Main Course": { label: "INDIAN MAIN COURSE", icon: "MAINS" },
            "Rice, Biryani & Khichdi": { label: "RICE, BIRYANI & KHICHDI", icon: "RICE" },
            "Breads & Parathas": { label: "BREADS & PARATHAS", icon: "BREADS" },
            "Pasta & Indo-Chinese": { label: "PASTA & INDO-CHINESE", icon: "PASTA" },
            "Cold Beverages & Mocktails": { label: "COLD BEVERAGES & MOCKTAILS", icon: "COLD DRINKS" },
            "Hot Beverages": { label: "HOT BEVERAGES", icon: "HOT DRINKS" },
            "Desserts & Ice Cream": { label: "DESSERTS & ICE CREAM", icon: "DESSERTS" },
            "High Tea Specials": { label: "HIGH TEA SPECIALS", icon: "HIGH TEA" },
            "Experiences & Add-ons": { label: "EXPERIENCES & ADD-ONS", icon: "EXPERIENCES" },
        };

        const categoryKeys = Object.keys(categories).filter(c => categories[c].length > 0);

        if (categoryKeys.length === 0) {
            doc.fontSize(11).fill(TEXT_MED).font("Helvetica");
            doc.text("No visible menu items added yet.", 0, y + 40, { align: "center", width: pageWidth });
            y += 80;
        }

        for (const catKey of categoryKeys) {
            const catInfo = categoryTitles[catKey] || { label: catKey.toUpperCase(), icon: "MENU" };
            const items = categories[catKey];

            // Check if room for category header + at least 2 items
            if (y > pageHeight - 120) {
                doc.addPage();
                doc.rect(15, 15, pageWidth - 30, pageHeight - 30).lineWidth(1.5).stroke(GOLD);
                doc.rect(18, 18, pageWidth - 36, pageHeight - 36).lineWidth(0.5).stroke(NAVY);
                y = 45;
            }

            // Category Header Box
            doc.rect(margin, y, pageWidth - (margin * 2), 26).fill(GOLD);
            doc.fontSize(11).fill(NAVY).font("Helvetica-Bold");
            doc.text(`${catInfo.label}`, margin + 15, y + 7, { characterSpacing: 1.5 });
            y += 34;

            for (const item of items) {
                if (y > pageHeight - 65) {
                    doc.addPage();
                    doc.rect(15, 15, pageWidth - 30, pageHeight - 30).lineWidth(1.5).stroke(GOLD);
                    doc.rect(18, 18, pageWidth - 36, pageHeight - 36).lineWidth(0.5).stroke(NAVY);
                    y = 45;
                }

                const itemName = item.name || "Item";
                const itemPrice = `Rs. ${item.price ?? 0}`;

                doc.fontSize(10).fill(TEXT_DARK).font("Helvetica-Bold");
                doc.text(itemName, margin + 15, y);

                doc.fontSize(10).fill(GOLD).font("Helvetica-Bold");
                doc.text(itemPrice, pageWidth - margin - 120, y, { width: 105, align: "right" });

                y += 18;
                doc.moveTo(margin + 15, y - 4).lineTo(pageWidth - margin - 15, y - 4).lineWidth(0.3).stroke(BORDER);
                y += 4;
            }

            y += 12;
        }

        // Footer
        if (y > pageHeight - 45) {
            doc.addPage();
            doc.rect(15, 15, pageWidth - 30, pageHeight - 30).lineWidth(1.5).stroke(GOLD);
            doc.rect(18, 18, pageWidth - 36, pageHeight - 36).lineWidth(0.5).stroke(NAVY);
            y = pageHeight - 45;
        } else {
            y = Math.max(y, pageHeight - 45);
        }

        doc.fontSize(8).fill(TEXT_MED).font("Helvetica");
        doc.text(
            opts?.footerText || "Galaxia Resorts • Premium Villa & Resort Hospitality • www.galaxiaresorts.com",
            0,
            y,
            { align: "center", width: pageWidth }
        );

        doc.end();
    });
}

export async function generateStockPDF(
    menuItems: any[],
    opts?: { propertyLabel?: string; footerText?: string }
): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ margin: 40, size: "A4" });
        const buffers: Buffer[] = [];

        doc.on("data", (chunk) => buffers.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(buffers)));
        doc.on("error", (err) => reject(err));

        const pageWidth = doc.page.width;
        const pageHeight = doc.page.height;
        const margin = 40;

        // Border
        doc.rect(15, 15, pageWidth - 30, pageHeight - 30).lineWidth(1.5).stroke(GOLD);
        doc.rect(18, 18, pageWidth - 36, pageHeight - 36).lineWidth(0.5).stroke(NAVY);

        // Header
        doc.rect(18, 18, pageWidth - 36, 95).fill(NAVY);
        const headerTitle = opts?.propertyLabel
            ? `GALAXIA RESORTS — ${opts.propertyLabel.toUpperCase()}`
            : "GALAXIA RESORTS";
        doc.fontSize(opts?.propertyLabel ? 16 : 22).fill(GOLD).font("Helvetica-Bold");
        doc.text(headerTitle, 0, opts?.propertyLabel ? 35 : 32, { align: "center", width: pageWidth, characterSpacing: opts?.propertyLabel ? 1.5 : 2 });
        doc.fontSize(11).fill("#FFFFFF").font("Helvetica-Bold");
        doc.text("INVENTORY STOCK LEVEL REPORT", 0, 60, { align: "center", width: pageWidth, characterSpacing: 1.5 });
        
        const timestamp = new Date().toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
        doc.fontSize(8).fill("#D0CFCF").font("Helvetica");
        doc.text(`Generated on: ${timestamp} IST`, 0, 80, { align: "center", width: pageWidth });

        let y = 130;

        // Table Header
        doc.rect(margin, y, pageWidth - (margin * 2), 24).fill(GOLD);
        doc.fontSize(9).fill(NAVY).font("Helvetica-Bold");
        doc.text("ITEM NAME", margin + 15, y + 7);
        doc.text("CATEGORY", margin + 220, y + 7);
        doc.text("STOCK LEVEL", pageWidth - margin - 150, y + 7, { width: 130, align: "right" });
        y += 30;

        // Rows
        const trackedItems = menuItems.filter((i: any) => i.tracked === true);
        if (trackedItems.length === 0) {
            doc.fontSize(10).fill(TEXT_MED).font("Helvetica");
            doc.text("No tracked inventory items yet.", 0, y + 20, { align: "center", width: pageWidth });
            y += 50;
        }
        for (const item of trackedItems) {
            if (y > pageHeight - 65) {
                doc.addPage();
                doc.rect(15, 15, pageWidth - 30, pageHeight - 30).lineWidth(1.5).stroke(GOLD);
                doc.rect(18, 18, pageWidth - 36, pageHeight - 36).lineWidth(0.5).stroke(NAVY);
                y = 45;
            }

            const itemName = item.name || "Unknown Item";
            const category = item.category || "Cold Beverages & Mocktails";
            const stock = item.stock ?? 0;
            const stockStr = `${stock} Units`;

            // Draw text
            doc.fontSize(9).fill(TEXT_DARK).font("Helvetica-Bold");
            doc.text(itemName, margin + 15, y, { width: 195 });

            doc.fontSize(9).fill(TEXT_MED).font("Helvetica");
            doc.text(category, margin + 220, y, { width: 150 });

            // Color-code stock
            let stockColor = "#0f766e"; // Teal (In Stock)
            if (stock <= 5) {
                stockColor = "#be123c"; // Red (Out of Stock)
            } else if (stock <= 15) {
                stockColor = "#b45309"; // Amber (Low Stock)
            }

            doc.fontSize(9).fill(stockColor).font("Helvetica-Bold");
            doc.text(stockStr, pageWidth - margin - 150, y, { width: 130, align: "right" });

            y += 18;
            doc.moveTo(margin + 15, y - 4).lineTo(pageWidth - margin - 15, y - 4).lineWidth(0.3).stroke(BORDER);
            y += 4;
        }

        doc.fontSize(8).fill(TEXT_MED).font("Helvetica");
        doc.text(
            opts?.footerText || "Galaxia Resorts • Inventory Tracking System",
            0,
            y,
            { align: "center", width: pageWidth }
        );

        doc.end();
    });
}

export async function generateAttendanceReportPDF(startDateStr: string, endDateStr: string, staffData: any[]): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ margin: 40, size: "A4" });
        const buffers: Buffer[] = [];

        doc.on("data", (chunk) => buffers.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(buffers)));
        doc.on("error", (err) => reject(err));

        const pageWidth = doc.page.width;
        const pageHeight = doc.page.height;
        const margin = 40;

        const isLate = (inTimeVal: Date | string | null, dutyTimeStr: string | null) => {
            if (!inTimeVal || !dutyTimeStr) return false;
            const inTime = new Date(inTimeVal);
            const [dHours, dMinutes] = dutyTimeStr.split(":").map(Number);
            const local = new Date(inTime.getTime() + (5.5 * 60 * 60 * 1000));
            const inHours = local.getUTCHours();
            const inMinutes = local.getUTCMinutes();
            if (inHours > dHours) return true;
            if (inHours === dHours && inMinutes > dMinutes) return true;
            return false;
        };

        const formatTime = (timeVal: Date | string | null) => {
            if (!timeVal) return "—";
            const d = new Date(timeVal);
            const local = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
            let hours = local.getUTCHours();
            const minutes = String(local.getUTCMinutes()).padStart(2, "0");
            const period = hours >= 12 ? "PM" : "AM";
            hours = hours % 12;
            hours = hours ? hours : 12;
            return `${hours}:${minutes} ${period}`;
        };

        const formatShortDate = (dStr: string) => {
            const parts = dStr.split("-");
            if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
            return dStr;
        };

        staffData.forEach((staff, staffIdx) => {
            if (staffIdx > 0) {
                doc.addPage();
            }

            // Border
            doc.rect(15, 15, pageWidth - 30, pageHeight - 30).lineWidth(1.5).stroke(GOLD);
            doc.rect(18, 18, pageWidth - 36, pageHeight - 36).lineWidth(0.5).stroke(NAVY);

            // Header
            doc.rect(18, 18, pageWidth - 36, 85).fill(NAVY);
            doc.fontSize(20).fill(GOLD).font("Helvetica-Bold");
            doc.text("GALAXIA RESORTS", 0, 32, { align: "center", width: pageWidth, characterSpacing: 2 });
            doc.fontSize(10).fill("#FFFFFF").font("Helvetica-Bold");
            doc.text(`STAFF ATTENDANCE & SALARY REPORT`, 0, 56, { align: "center", width: pageWidth, characterSpacing: 1.5 });
            doc.fontSize(8).fill("#D0CFCF").font("Helvetica");
            doc.text(`Period: ${formatShortDate(startDateStr)} to ${formatShortDate(endDateStr)}`, 0, 72, { align: "center", width: pageWidth });

            let y = 120;

            // Profile info block
            doc.fontSize(12).fill(NAVY).font("Helvetica-Bold");
            doc.text(staff.name.toUpperCase(), margin + 10, y);
            if (staff.role) {
                doc.fontSize(9).fill(TEXT_MED).font("Helvetica-Bold");
                doc.text(staff.role, margin + 10, y + 15);
            }
            
            // Draw configuration details at right
            doc.fontSize(8).fill(TEXT_MED).font("Helvetica");
            doc.text(`Monthly Salary: Rs.${(staff.monthlySalary || 0).toLocaleString("en-IN")}`, pageWidth - margin - 220, y, { align: "right", width: 210 });
            doc.text(`Duty: ${staff.dutyTime || "—"} to ${staff.dutyEndTime || "—"}`, pageWidth - margin - 220, y + 10, { align: "right", width: 210 });
            doc.text(`Allowed Holidays: ${staff.allowedHolidays || 0} days`, pageWidth - margin - 220, y + 20, { align: "right", width: 210 });
            doc.text(`Absent Reduction: Rs.${(staff.salaryReduction || 0).toLocaleString("en-IN")}/day`, pageWidth - margin - 220, y + 30, { align: "right", width: 210 });

            y += 48;

            // Calculate metrics
            const attendances = staff.attendances || [];
            const presentCount = attendances.filter((a: any) => a.status === "present").length;
            const absentCount = attendances.filter((a: any) => a.status === "absent").length;
            const lateCount = attendances.filter((a: any) => a.status === "present" && isLate(a.inTime, staff.dutyTime)).length;

            const allowed = staff.allowedHolidays || 0;
            const excessAbsents = Math.max(0, absentCount - allowed);
            const reductionAmt = excessAbsents * (staff.salaryReduction || 0);
            const baseSalary = staff.monthlySalary || 0;
            const finalSalary = Math.max(0, baseSalary - reductionAmt);

            // Metrics Cards row
            const cardW = (pageWidth - margin * 2 - 20) / 4;
            const cardH = 38;

            const drawMetricCard = (x: number, label: string, val: string, color: string, labelColor = TEXT_MED) => {
                doc.roundedRect(x, y, cardW, cardH, 4).fill("#F8FAFC");
                doc.roundedRect(x, y, cardW, cardH, 4).lineWidth(0.5).stroke(BORDER);
                doc.fontSize(7).fillColor(labelColor).font("Helvetica-Bold");
                doc.text(label.toUpperCase(), x, y + 10, { align: "center", width: cardW });
                doc.fontSize(12).fillColor(color).font("Helvetica-Bold");
                doc.text(val, x, y + 22, { align: "center", width: cardW });
            };

            drawMetricCard(margin, "Days Present", String(presentCount), "#0f766e");
            drawMetricCard(margin + cardW + 6, "Days Absent", String(absentCount), absentCount > allowed ? "#be123c" : "#b45309");
            drawMetricCard(margin + (cardW + 6) * 2, "Times Late", String(lateCount), lateCount > 0 ? "#b45309" : "#0f766e");
            drawMetricCard(margin + (cardW + 6) * 3, "Final Salary", `Rs.${finalSalary.toLocaleString("en-IN")}`, NAVY);

            y += cardH + 20;

            // Attendance list table
            doc.rect(margin, y, pageWidth - (margin * 2), 20).fill(GOLD);
            doc.fontSize(8).fill(NAVY).font("Helvetica-Bold");
            doc.text("DATE", margin + 15, y + 6);
            doc.text("STATUS", margin + 120, y + 6);
            doc.text("IN TIME", margin + 220, y + 6);
            doc.text("OUT TIME", margin + 320, y + 6);
            doc.text("REMARKS / LATE?", pageWidth - margin - 150, y + 6, { width: 135, align: "right" });
            y += 24;

            attendances.forEach((att: any) => {
                if (y > pageHeight - 50) {
                    doc.addPage();
                    doc.rect(15, 15, pageWidth - 30, pageHeight - 30).lineWidth(1.5).stroke(GOLD);
                    doc.rect(18, 18, pageWidth - 36, pageHeight - 36).lineWidth(0.5).stroke(NAVY);
                    y = 45;
                }

                const dateText = formatShortDate(att.date);
                const statusText = att.status.toUpperCase();
                const inTimeText = formatTime(att.inTime);
                const outTimeText = formatTime(att.outTime);
                
                const late = isLate(att.inTime, staff.dutyTime);
                let remark = "—";
                if (att.status === "present") {
                    remark = late ? "Late Checked-In" : "On Time";
                }

                doc.fontSize(8).fill(TEXT_DARK).font("Helvetica-Bold");
                doc.text(dateText, margin + 15, y);

                const statusColor = att.status === "present" ? "#0f766e" : "#be123c";
                doc.fontSize(8).fill(statusColor).font("Helvetica-Bold");
                doc.text(statusText, margin + 120, y);

                doc.fontSize(8).fill(TEXT_MED).font("Helvetica");
                doc.text(inTimeText, margin + 220, y);
                doc.text(outTimeText, margin + 320, y);

                const remarkColor = late ? "#be123c" : TEXT_MED;
                doc.fontSize(8).fill(remarkColor).font(late ? "Helvetica-Bold" : "Helvetica");
                doc.text(remark, pageWidth - margin - 150, y, { width: 135, align: "right" });

                y += 16;
                doc.moveTo(margin + 15, y - 3).lineTo(pageWidth - margin - 15, y - 3).lineWidth(0.2).stroke(BORDER);
                y += 3;
            });

            // Footer / Bottom details
            if (y > pageHeight - 50) {
                doc.addPage();
                doc.rect(15, 15, pageWidth - 30, pageHeight - 30).lineWidth(1.5).stroke(GOLD);
                doc.rect(18, 18, pageWidth - 36, pageHeight - 36).lineWidth(0.5).stroke(NAVY);
                y = pageHeight - 50;
            } else {
                y = Math.max(y, pageHeight - 50);
            }

            doc.fontSize(8).fill(TEXT_MED).font("Helvetica");
            doc.text(`Page ${staffIdx + 1} of ${staffData.length} • Galaxia Resorts Attendance System`, 0, y, { align: "center", width: pageWidth });
        });

        doc.end();
    });
}





