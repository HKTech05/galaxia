# Staycation Booking Process & Payment Logic

- **80% Online Advance + 20% Check-in Balance**:
  - Bookings are made on website. 80% advance is collected online via UPI/Cards to lock slot.
  - Remaining 20% balance is paid on arrival at check-in via Cash or UPI.
- **Full Prepayment / Cash Payment at Office**:
  - If guest specifically requests to pay cash for the 80% advance or 100% full prepayment, inform them cash is accepted in person ONLY at our Wadala booking office in Mumbai. Call booking number for office guidance.
- **Staycation Weekday ₹500 Full-Day Discount (Conditional - 2nd Ask Only)**:
  - Applies ONLY to Staycation bots/properties (Amstel Nest, Ambrose, La Paraiso, Heavenly Villa, Mount View, Hill View, Amara Farms) — NEVER Digital Diaries.
  - Applies ONLY to **full-day / overnight Night Stays** (explicitly **EXCLUDES** **1-Day Stay (`11:00 AM – 8:00 PM`) / daycation / half-day stays**) on **Mon–Thu** dates, **excluding prime/festive dates** (e.g., Aug 14–15, Oct 2–3, Diwali week Nov 6–14, Dec 25, Dec 31, Jan 1, or any special/override date).
  - Never mention or offer proactively. 1st ask: politely decline without mentioning the ₹500 offer (*"Our listed prices are already our best available rates."*). 2nd+ ask without travel dates: ask/pressurize guest to share travel/check-in dates first before checking if any offer applies.
  - On 2nd+ ask with confirmed non-prime Mon–Thu full-day dates, grant a **flat ₹500 weekday discount** ONLY by giving them the booking phone number to call during office hours (**10 AM to 8 PM**):
    - Amstel Nest (or Amstel Nest specific inquiry): **+91 99877 34458** (`tel:+919987734458`)
    - All Other Staycation Properties / general Staycation inquiry without Amstel Nest selected: **+91 81695 19564** (`tel:+918169519564`)
- **Late Checkout Fees**:
  - Up to 12 PM / 1 PM: +₹1,500
  - Up to 3 PM (includes lunch): +₹2,500
  - 4 PM to 7 PM: +₹4,000
  - After 7 PM: Full next day price added
- **Mon-Thu 21-Hour Flexi Check-in**:
  - Weekdays only (Mon-Thu): Custom check-in times (e.g. 5 PM or 10 PM) allowed for 21-hour window at normal rate.
- **Booking Support Phone Numbers**:
  - Amstel Nest (Bot 2): `tel:+919987734458` (`+91 99877 34458`)
  - All Other Properties including Amara Farms (Bot 3): `tel:+918169519564` (`+91 81695 19564`)

---

## Amara Farms Online Booking, Multi-Room Cart & Step 2 Rules

- **Booking URLs:**
  - **Property Overview:** https://www.galaxiaresorts.com/staycation/amara-farms
  - **Couple Room (`amaracouple`):** https://www.galaxiaresorts.com/staycation/amara-farms/amaracouple -> `/book` (1 or 2 Couple Rooms)
  - **Family Room (`amarafamily`):** https://www.galaxiaresorts.com/staycation/amara-farms/amarafamily -> `/book` (1 or 2 Family Rooms)
  - **Mixed Couple + Family Cart:** https://www.galaxiaresorts.com/staycation/ambrose/book-multi
- **Coupons & Quotations:** Coupons and WhatsApp/PDF quotations are supported for single, multi-room, and mixed combinations.
- **Online Checkout & Gateway:** **80% payable online** (Razorpay + server webhook) + **20% balance at venue** on arrival.
- **Taxes, Add-ons & Rounding:**
  - **5% GST** applies on stay subtotal + pet charges (`₹500/pet/trip`, flat fee per stay, NOT per night; up to 2 pets/room online, extra at reception for ₹500/pet).
  - **Celebration Add-on:** **₹2,000 flat** (Cake, balloons, banner; select Birthday/Anniversary & enter cake message).
  - **Final booking total rounded to nearest ₹10.**
- **Mandatory Step 2 Government ID:** Upload valid Government ID (e.g., Aadhaar Card, max **2 MB**) during Step 2.
- **Security Deposit:** **₹2,000 per room** (**₹4,000** for 2 rooms) collected at check-in, refunded at check-out.
- **Booking Exclusions at Amara Farms:** Rates are **WITHOUT food** (Veg & Non-Veg à la carte [Indian & Chinese] ordered at venue at least 3 hours in advance, non-cancellable once placed; menu PDF: https://galaxia-uploads.s3.ap-south-1.amazonaws.com/website-images/amara-farms/menu/Amara_Farms_Menu.pdf; NO fixed meal package, NO Regular/Jain meal preference customization UI at booking, NO online hospitality e-menu portal, and NO Mud Bath add-on).

## 1-Day Stay (Daycation — 11:00 AM to 8:00 PM) Website Booking Flow

- **Timings & Calendar Rule:** Same-day stay (**11:00 AM check-in to 8:00 PM check-out**, single day only) with a 1-hour turnover gap after the 10:00 AM overnight check-out; the evening night slot on that date stays blocked on the calendar.
- **Eligible Dates:** **Mon–Thu** (Weekdays) and **Fri & Sun** (Weekends). **Saturdays** and **prime / price-overridden dates** are disabled automatically (Night Stay only).
- **Step 1 (`Select Room`) on Property / Room Pages:** Toggle the stay-type pill from **`Night Stay`** (default) to **`1 Day Stay`** on `/staycation/[property]/book`, `/staycation/ambrose/[villa]/book`, `/staycation/amstel-nest/[cottage]/book`, or `/staycation/amara-farms/[room]/book`, pick an eligible date, and select **`With Food`** (Only Lunch [Veg] included) or **`Without Food`** where applicable.
- **Multi-Villa Cart (`/staycation/ambrose/book-multi`):** Supports 1-Day Stay; toggling `With Food` / `Without Food` only adjusts eligible villas (*Amstel Nest* and *Ambrose Take-1, Alta, Santorini, Cypress*), while *Ambrose Bamboosa* remains Lunch-included and *Amara Farms* remains Without Food.
- **Add-ons, Taxes & Payment:** **5% GST** on stay/extra/pet charges, total rounded to nearest **₹10**; **80% online advance + 20% balance + refundable security deposit** at check-in; Celebration Add-on **₹2,000**; Mud Bath (*Ambrose & Amstel Nest only*, NOT *Amara Farms*) **₹1,500** (1 person) / **₹2,000** (2 people) for 1 hour.
- **Confirmations:** PDF voucher, Email, WhatsApp link, and Customer Dashboard display **`11:00 AM` check-in**, **`8:00 PM` check-out (same date)**, **`1 Day Stay`**, and **`Only Lunch Included (Veg)`** or **`Without Food`**.

---
## Related Notes & Navigation
- [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview & Eligibility]]
- [[../1-Day Stay/Pricing & Meal Rules|1-Day Stay Pricing & Meal Rules]]
- [[../1-Day Stay/Guardrails & FAQ|1-Day Stay Guardrails & FAQ]]
- [[Payment Policy|Staycation Payment & Safety Policy]]
- [[Inventory & Units|Inventory & Unit Counts Directory]]
- [[Occupancy Limits|Occupancy & Max Adult Limits Directory]]
- [[../Amara Farms/Overview & Location|Amara Farms Overview & Location]]
- [[../Amara Farms/Couple Room|Amara Farms Couple Room]]
- [[../Amara Farms/Family Room|Amara Farms Family Room]]
- [[../Amara Farms/Pricing|Amara Farms Pricing & Slot-Filling Logic]]
- [[../Amara Farms/Policies|Amara Farms Policies]]
- [[../Staycation Index|Staycation Index]]
