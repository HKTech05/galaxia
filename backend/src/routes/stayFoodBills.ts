import { Router } from "express";
import prisma from "../lib/prisma";
import { authMiddleware, AuthRequest } from "../middleware/auth";

const router = Router();

// POST /api/stay-food-bills — Create a staycation food bill
router.post("/", authMiddleware, async (req: AuthRequest, res) => {
    try {
        const { bookingId, description, amount, paymentMethod, upiProofUrl, upiProofKey, splitCash, splitUpi } = req.body;

        const trimmedDescription = typeof description === "string" ? description.trim() : "";
        const normalizedMethod = typeof paymentMethod === "string" ? paymentMethod.trim().toLowerCase() : "";

        if (!bookingId || !trimmedDescription || amount === undefined || amount === null || !normalizedMethod) {
            return res.status(400).json({ error: "bookingId, description, amount, paymentMethod required" });
        }

        const parsedBookingId = parseInt(String(bookingId), 10);
        const parsedAmount = parseInt(String(amount), 10);
        if (isNaN(parsedBookingId) || isNaN(parsedAmount) || parsedAmount <= 0) {
            return res.status(400).json({ error: "Invalid bookingId or amount" });
        }

        if (!["cash", "upi", "split"].includes(normalizedMethod)) {
            return res.status(400).json({ error: "Invalid paymentMethod. Must be cash, upi, or split" });
        }

        const parsedSplitCash = parseInt(String(splitCash ?? 0), 10) || 0;
        const parsedSplitUpi = parseInt(String(splitUpi ?? 0), 10) || 0;
        if (normalizedMethod === "split") {
            if (parsedSplitCash < 0 || parsedSplitUpi < 0 || parsedSplitCash + parsedSplitUpi !== parsedAmount) {
                return res.status(400).json({ error: "Split cash and UPI amounts must be non-negative and sum to total amount" });
            }
        }

        // Verify booking exists
        const booking = await prisma.staycationBooking.findUnique({
            where: { id: parsedBookingId },
            include: { property: true },
        });
        if (!booking) return res.status(404).json({ error: "Booking not found" });

        // Ensure createdBy references an existing AdminAccount (guards against stale/non-admin tokens)
        let creatorId: number | null = null;
        if (req.admin?.id) {
            const adminRecord = await prisma.adminAccount.findUnique({
                where: { id: req.admin.id },
                select: { id: true },
            });
            creatorId = adminRecord?.id ?? null;
        }

        const safeProofUrl = upiProofUrl ? String(upiProofUrl) : null;
        const safeProofKey = upiProofKey ? String(upiProofKey).slice(0, 500) : null;

        // Create food bill and linked cash/UPI ledger records atomically
        const foodBill = await prisma.$transaction(async (tx) => {
            const createdBill = await tx.staycationFoodBill.create({
                data: {
                    bookingId: parsedBookingId,
                    description: trimmedDescription,
                    amount: parsedAmount,
                    paymentMethod: normalizedMethod,
                    upiProofUrl: safeProofUrl,
                    upiProofKey: safeProofKey,
                    createdBy: creatorId,
                },
            });

            // Track cash/UPI in the property's employee management
            const employee = await tx.employee.findFirst({
                where: { propertyId: booking.propertyId, isActive: true },
            });

            if (employee) {
                const propertyLabel = booking.property?.name || "Property";
                const recordCash = async (cashAmount: number, suffix: string) => {
                    if (cashAmount <= 0) return;
                    await tx.cashTransaction.create({
                        data: {
                            employeeId: employee.id,
                            bookingRef: booking.bookingRef,
                            guestName: booking.customerName,
                            amount: cashAmount,
                            transactionType: "food_collection",
                            note: `Food bill: ${trimmedDescription}${suffix} — ${propertyLabel}`,
                        },
                    });
                    await tx.employee.update({
                        where: { id: employee.id },
                        data: {
                            cashCollected: { increment: cashAmount },
                            rentCollected: { increment: cashAmount },
                        },
                    });
                };

                const recordUpi = async (upiAmount: number, suffix: string) => {
                    if (upiAmount <= 0) return;
                    await tx.upiPayment.create({
                        data: {
                            employeeId: employee.id,
                            bookingRef: booking.bookingRef,
                            guestName: booking.customerName,
                            amount: upiAmount,
                            paymentType: "food_collection",
                            proofImageUrl: safeProofUrl,
                            proofImageKey: safeProofKey,
                            note: `Food bill: ${trimmedDescription}${suffix} — ${propertyLabel}`,
                        },
                    });
                };

                if (normalizedMethod === "cash") {
                    await recordCash(parsedAmount, "");
                } else if (normalizedMethod === "upi") {
                    await recordUpi(parsedAmount, "");
                } else if (normalizedMethod === "split") {
                    await recordCash(parsedSplitCash, " (Split Cash)");
                    await recordUpi(parsedSplitUpi, " (Split UPI)");
                }
            }

            return createdBill;
        });

        return res.status(201).json(foodBill);
    } catch (error) {
        console.error("Create stay food bill error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// GET /api/stay-food-bills?bookingId=X — Get food bills for a booking
router.get("/", authMiddleware, async (req: AuthRequest, res) => {
    try {
        const { bookingId } = req.query;
        const where: any = {};
        if (bookingId) {
            const parsed = parseInt(String(bookingId));
            if (!isNaN(parsed)) where.bookingId = parsed;
        }

        const bills = await prisma.staycationFoodBill.findMany({
            where,
            orderBy: { createdAt: "desc" },
            include: { 
                creator: { select: { displayName: true } },
                booking: { select: { customerName: true, assignedUnit: true, bookingRef: true, checkInDate: true, checkOutDate: true, property: { select: { id: true, name: true, slug: true } }, subProperty: { select: { name: true } } } }
            },
        });

        // Fetch matching upi payments for food collections
        const upiPayments = await prisma.upiPayment.findMany({
            where: { paymentType: "food_collection" }
        });

        const mappedBills = bills.map(bill => {
            const match = upiPayments.find(upi => {
                if (!upi.bookingRef || !bill.booking?.bookingRef) return false;
                const uRef = upi.bookingRef.toLowerCase().replace(/[^a-z0-9]/g, "");
                const bRef = bill.booking.bookingRef.toLowerCase().replace(/[^a-z0-9]/g, "");
                return uRef === bRef && Math.abs(upi.amount - bill.amount) < 0.01;
            });
            return {
                ...bill,
                upiPaymentId: match?.id || null
            };
        });

        return res.json(mappedBills);
    } catch (error) {
        console.error("List stay food bills error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// DELETE /api/stay-food-bills/:id — Delete and reverse cash/UPI
router.delete("/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
        const id = parseInt(String(req.params.id));
        if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

        const bill = await prisma.staycationFoodBill.findUnique({
            where: { id },
            include: { booking: { include: { property: true } } },
        });
        if (!bill) return res.status(404).json({ error: "Food bill not found" });

        const isRanjit = (req.admin?.username || "").trim().toLowerCase() === "ranjit";
        if (isRanjit && bill.booking?.property?.slug === "amara-farms") {
            return res.status(403).json({ error: "Ranjit profile is not permitted to delete Amara Farms food bills." });
        }

        const employee = await prisma.employee.findFirst({
            where: { propertyId: bill.booking.propertyId, isActive: true },
        });

        if (employee) {
            if (bill.paymentMethod === "cash") {
                await prisma.cashTransaction.deleteMany({
                    where: {
                        employeeId: employee.id,
                        bookingRef: bill.booking.bookingRef,
                        transactionType: "food_collection",
                        amount: bill.amount,
                        note: { contains: bill.description },
                    },
                });
                await prisma.employee.update({
                    where: { id: employee.id },
                    data: { 
                        cashCollected: { decrement: bill.amount },
                        rentCollected: { decrement: bill.amount }
                    },
                });
            }

            if (bill.paymentMethod === "upi") {
                await prisma.upiPayment.deleteMany({
                    where: {
                        employeeId: employee.id,
                        bookingRef: bill.booking.bookingRef,
                        paymentType: "food_collection",
                        amount: bill.amount,
                    },
                });
            }

            if (bill.paymentMethod === "split") {
                // Find cash transactions to get the cash amount
                const cashTx = await prisma.cashTransaction.findFirst({
                    where: {
                        employeeId: employee.id,
                        bookingRef: bill.booking.bookingRef,
                        transactionType: "food_collection",
                        note: { contains: "(Split Cash)" }
                    }
                });
                if (cashTx) {
                    await prisma.cashTransaction.delete({ where: { id: cashTx.id } });
                    await prisma.employee.update({
                        where: { id: employee.id },
                        data: {
                            cashCollected: { decrement: cashTx.amount },
                            rentCollected: { decrement: cashTx.amount }
                        }
                    });
                }
                // Delete UPI payment
                await prisma.upiPayment.deleteMany({
                    where: {
                        employeeId: employee.id,
                        bookingRef: bill.booking.bookingRef,
                        paymentType: "food_collection",
                        note: { contains: "(Split UPI)" }
                    }
                });
            }
        }

        await prisma.staycationFoodBill.delete({ where: { id } });
        return res.json({ success: true });
    } catch (error) {
        console.error("Delete stay food bill error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

export default router;
