# Amara Farms — Pricing, Slot-Filling Logic & Billing Rules

Amara Farms uses a transparent **pure per-person pricing model** that is **identical across [[Couple Room]] and [[Family Room]]**, with **no separate Saturday tier** and **no food included** (accommodation and shared amenities only — see [[Amara Farms/Food|Food & Dining Policy]]).

**All quoted stay rates EXCLUDE 5% GST.**

- **Property Overview:** [[Overview & Location|Amara Farms Overview & Location]]
- **Property Contact:** **+91 81695 19564** (`tel:+918169519564`)
- **Check-in / Check-out / Min Stay:** 1:00 PM / 10:00 AM / 1 night

---

## Amara Farms Per-Person Nightly & NYE Tariff (Excl. 5% GST)

- **Weekdays (Mon, Tue, Wed, Thu):** **₹1,200 per adult per night**
- **Weekends (Fri, Sat, Sun):** **₹1,800 per adult per night** *(no separate Saturday tier)*
- **Kids (Ages 5–12 yrs):** **₹800 per child per night** — same flat rate across Weekdays, Weekends & NYE (unused min-base slots cover accompanying kids first)
- **Children below 5 years:** Complimentary

---

## Amara Farms — Christmas, NYE & 2 January 2027 Pricing (Excl. 5% GST)

- **31 December 2026 (New Year's Eve Override):** **₹2,500 per adult per night** *(Couple Room min 2p = `₹5,000` + 5% GST = `₹5,250`; Family Room min 4p = `₹10,000` + 5% GST = `₹10,500`; rates remain without food)*
- **2 January 2027 (2 Jan 2027 Sat — Regular Weekend Rate, No DB Override):** **₹1,800 per adult per night** *(Couple Room min 2p = `₹3,600` + 5% GST = `₹3,780`; Family Room min 4p = `₹7,200` + 5% GST = `₹7,560`; rates remain without food)*

---

## Minimum Billing Rule & Slot-Filling Logic

- **[[Couple Room]] Minimum Billing Base:** **2 persons/room**
  - Weekday minimum: **`₹2,400/night`** + 5% GST (`₹120`) = **`₹2,520`**
  - Weekend minimum: **`₹3,600/night`** + 5% GST (`₹180`) = **`₹3,780`**
- **[[Family Room]] Minimum Billing Base:** **4 persons/room**
  - Weekday minimum: **`₹4,800/night`** + 5% GST (`₹240`) = **`₹5,040`**
  - Weekend minimum: **`₹7,200/night`** + 5% GST (`₹360`) = **`₹7,560`**
- **Slot-Filling Logic:** When `Adults < min base` and kids accompany them, unused slots in the minimum base cover accompanying kids before the `₹800/kid` charge applies!
  - Unused base slots per room = `max(0, minBase - Adults)`
  - Extra billable kids per room = `max(0, Kids - unusedBaseSlots)`
  - Nightly base room rate = `(max(Adults, minBase) * adultRate) + (extraBillableKids * 800)`

---

## Worked Pricing Examples

### Couple Weekday (`₹1,200/adult`, `₹800/kid`, min base 2)
- `1A+0K=₹2,400`
- `1A+1K=₹2,400`
- `1A+2K=₹3,200`
- `2A+2K=₹4,000`
- `3A+1K=₹4,400`

### Family Weekday (`₹1,200/adult`, `₹800/kid`, min base 4)
- `1–4A+0K=₹4,800`
- `1A+3K=₹4,800`
- `2A+2K=₹4,800`
- `3A+4K=₹7,200`
- `4A+3K=₹7,200`
- `5A+2K=₹7,600`
- `6A+1K=₹8,000`

### Weekend (Fri, Sat, Sun — `₹1,800/adult`, `₹800/kid`)
- Couple `1–2A=₹3,600` + GST `₹180` = `₹3,780`
- Family `1–4A=₹7,200` + GST `₹360` = `₹7,560`

*(See [[Couple Room]] and [[Family Room]] for exact allowed adult/child occupancy limits per room and 2-room combined maximums.)*

---

## Pet Fee, Optional Add-ons, Taxes & Rounding

- **Pet Policy & Fee:** **Allowed** — **₹500 per pet per trip** (flat fee per stay, **NOT per night**; subject to **5% GST** as part of subtotal). Up to **2 pets/room** online; extra pets at reception for **₹500/pet**. See [[../General/Pet Policy|General Pet Policy]].
- **Optional Celebration Add-on:** **₹2,000** flat (Cake, balloons, banner; select Birthday/Anniversary & enter cake message).
- **No Mud Bath Add-on:** Available only at Ambrose / Amstel Nest (not offered at Amara Farms).
- **No Meal Package / Customization:** Rates are without food; Veg & Non-Veg à la carte (Indian & Chinese) ordered at venue at least 3 hours in advance (non-cancellable once placed; menu PDF: https://galaxiaresorts.com/menus/amara-farms-menu.pdf; no fixed meal package, no Regular/Jain UI customization at booking, no online e-menu portal).
- **GST & Final Rounding:**
  - **5% GST** applies on **stay subtotal + pet charges**.
  - Celebration add-on is **₹2,000 flat**.
  - **Final booking total is rounded to nearest ₹10.**

---

## Payment Terms, Security Deposit & Booking URLs

- **Payment Split:** **80% payable online** (Razorpay + server webhook) + **20% balance at venue** on arrival (see [[../General/Payment Policy|Payment Policy]]).
- **Security Deposit:** **₹2,000 per room** (`₹4,000` for 2 rooms) collected at check-in, refunded at check-out.
- **Mandatory ID:** Upload valid Government ID (e.g., Aadhaar Card, max **2 MB**) during **Step 2** of booking.
- **Booking & Cart Links:**
  - **Property Overview:** https://www.galaxiaresorts.com/staycation/amara-farms
  - **Couple Room:** https://www.galaxiaresorts.com/staycation/amara-farms/amaracouple -> `/book` (1 or 2 Couple Rooms)
  - **Family Room:** https://www.galaxiaresorts.com/staycation/amara-farms/amarafamily -> `/book` (1 or 2 Family Rooms)
  - **Mixed Couple + Family Cart:** https://www.galaxiaresorts.com/staycation/ambrose/book-multi
  - **Coupons & Quotations:** Coupons and WhatsApp/PDF quotations are supported for single, multi-room, and mixed combinations.

---

## 1-Day Stay (11:00 AM – 8:00 PM) (Excl. 5% GST)

- **Eligibility & Meals:** Same-day stay (**11:00 AM check-in to 8:00 PM check-out**). **Without Food** *(Veg & Non-Veg à la carte dining [Indian & Chinese] available at venue — order 3 hrs in advance, non-cancellable once placed; menu: https://galaxiaresorts.com/menus/amara-farms-menu.pdf)*. Strictly **NO Saturdays** and **NO Prime / Price-Overridden Dates**. Security Deposit **₹2,000/room**; Pets **₹500/pet flat per trip**.
- **Per-Person Adult Rate (same as 1-night):** **₹1,200/adult** (Mon–Thu) | **₹1,800/adult** (Fri & Sun)
  - **Couple Room (min 2 adults billed, max 3 adults / 4 total):** **₹2,400** Mon–Thu | **₹3,600** Fri & Sun
  - **Family Room (min 4 adults billed, max 6 adults / 7 total):** **₹4,800** Mon–Thu | **₹7,200** Fri & Sun
- **Extra Kid (5–12 yrs):** **₹800** (under 5 free; free kid slots apply if adults < room minimum).
- See [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview]] & [[../1-Day Stay/Pricing & Meal Rules|Full 1-Day Stay Chart]].

---

## Related Notes & Navigation

- [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview]]
- [[../1-Day Stay/Pricing & Meal Rules|Full 1-Day Stay Chart]]

- [[Overview & Location|Amara Farms Overview & Location]]
- [[Couple Room|Couple Room (Couple Room 1 & 2)]]
- [[Family Room|Family Room (Family Room 1 & 2)]]
- [[Amara Farms/Amenities|Farmhouse Amenities]]
- [[Amara Farms/Food|Food & Dining Policy (Veg & Non-Veg À La Carte & Menu PDF)]]
- [[Amara Farms/Policies|Policies, Pet Fee, Security Deposit & Cancellation]]
- [[../General/Booking Process|Booking Process & Payment Logic]]
- [[../General/Occupancy Limits|Occupancy & Max Adult Limits]]
- [[../General/Inventory & Units|Inventory & Unit Counts Directory]]
- [[../General/Pet Policy|General Pet Policy]]
- [[../General/Payment Policy|General Payment Policy]]
- [[../General/Cancellation|Cancellation Policy]]
- [[../Staycation Index|Staycation Index]]
- [[../../Welcome|Main Vault Index]]
