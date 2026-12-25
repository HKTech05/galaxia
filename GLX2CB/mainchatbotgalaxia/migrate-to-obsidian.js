const fs = require("fs");
const path = require("path");

const VAULT_PATH = path.resolve(__dirname, "../../GALAXIA1");

// Helper to ensure directories exist
function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

// Helper to write file
function writeFile(subPath, content) {
  const fullPath = path.join(VAULT_PATH, subPath);
  ensureDir(path.dirname(fullPath));
  fs.writeFileSync(fullPath, content.trim() + "\n", "utf8");
  console.log(`Created: ${subPath}`);
}

// ─── 1. DIGITAL DIARIES ASSISTANT KNOWLEDGE ───
const ddPath = "Digital Diaries";

writeFile(`${ddPath}/Pricing.md`, `
# Digital Diaries Private Movie Screening Pricing

We offer private movie screenings on themed screens in Wadala, Mumbai.

## Screens Available
- **Park N Watch** (Car Theme)
- **Cine Love** (Romantic Theme)
- **Sandy Screen** (Beach Theme)
- **Baywatch** (Greece Theme)

## Packages

### 1. Movie Time Only (for 2 people)
Includes private screening and a complimentary snacks hamper (dry snacks, popcorn, juice, chocolates, mineral water).
- **1 Hour:** ₹999
- **2 Hours:** ₹1,500
- **3 Hours:** ₹1,950 (also listed as ₹2,500)
- **Extra Person (above 2):** ₹300 per head

### 2. Celebration Package (for 2 people)
Includes private screening, complimentary hamper, 250g Celebration Cake, LED message tag (Birthday / Anniversary / Proposal / Bride to be / Bachelors / Better Together), Walking on Cloud (fog effect), Heart-lit pathway, and candles setup.
- **2 Hours:** ₹2,950
- **3 Hours (Weekday - Mon-Thu):** ₹3,450
- **3 Hours (Weekend - Fri-Sun):** ₹3,950
- **Extra Person (above 2):** ₹300 per head
`);

writeFile(`${ddPath}/Food.md`, `
# Digital Diaries Food and Beverage Policy

## Included Hamper
Both Movie Time and Celebration packages include a complimentary hamper:
- Dry snacks
- Popcorn
- Juice
- Chocolates
- Mineral water

## Additional Food
We offer a variety of snacks and beverages at the venue.
- **Outside food is NOT allowed.**
- You can download our full food menu here: https://galaxiaresorts.com/menus/DigitalDiariesMenu.pdf
`);

writeFile(`${ddPath}/Activities.md`, `
# Digital Diaries Activities & Celebrations

We curate private experiences for:
- Birthdays
- Anniversaries
- Proposals
- Bride to Be / Bachelors
- Movie screenings / Private escapes
`);

writeFile(`${ddPath}/Booking.md`, `
# Digital Diaries Booking Guidelines

All bookings must be made online through the official website.
- **Movie Time Booking:** https://galaxiaresorts.com/celebration/movie-time
- **Celebration Package Booking:** https://galaxiaresorts.com/celebration/celebration

## Payment and ID Proof
- **Payments:** Must be made securely on the website. No manual transfers or other accounts are valid.
- **ID Verification:** A valid government ID proof is mandatory for all guests upon arrival. Unmarried couples are welcome (must be 18+).
`);

writeFile(`${ddPath}/Cancellation.md`, `
# Digital Diaries Cancellation Policy

All bookings made for Digital Diaries are strictly **non-refundable** and **non-transferable**. Once confirmed, bookings cannot be cancelled or rescheduled.
`);

writeFile(`${ddPath}/Refund.md`, `
# Digital Diaries Refund Policy

No refunds are applicable for cancellations or modifications of Digital Diaries private screenings.
`);

writeFile(`${ddPath}/Decorations.md`, `
# Digital Diaries Celebration Decorations

Our packages include curated romantic and festive decoration setups:
- **LED message tags:** options include "Happy Birthday", "Happy Anniversary", "Will You Marry Me?", "Bride to Be", "Bachelors", "Better Together".
- **Lighting:** Candles setup and a beautiful Heart-lit pathway.
- **Fog Effect:** "Walking on cloud" special fog effect.
- **Optional Add-ons (₹400 each for Movie Time):**
  - Celebration Cake (250g)
  - Balloons Decoration
  - LED Message Tag
`);

writeFile(`${ddPath}/Birthday.md`, `
# Digital Diaries Birthday Celebrations

Celebrate birthdays with private screenings and premium balloon, cake, and light setups. Select the Celebration Package (₹2,950 for 2 Hours, ₹3,450 Weekdays, ₹3,950 Weekends). Includes a 250g cake, LED message tags, candles setup, and a fog effect.
`);

writeFile(`${ddPath}/Anniversary.md`, `
# Digital Diaries Anniversary Celebrations

Special romantic setups for anniversaries including heart-lit pathways, candles, fog effect, cake, and customized LED anniversary tags. Select the Celebration Package (₹2,950 for 2 Hours, ₹3,450 Weekdays, ₹3,950 Weekends).
`);

writeFile(`${ddPath}/Policies.md`, `
# Digital Diaries General Policies

- **CCTV & Privacy:** *Cine Love*, *Sandy Screen*, and *Park N Watch* have CCTV (*Park N Watch* does NOT have CCTV inside the car — CCTV is only in the room where the car is). *Love Nest* does NOT have CCTV (recommended if looking for a screen without CCTV).
- **Parking Policy:** **No parking is available** at Digital Diaries (neither car parking nor bike/two-wheeler parking). Guests **might get parking outside on the road**, with **no surety from our side**. (NEVER promise or assure parking inside or outside.)
- **Age limit:** Guests must be 18+ (valid government ID required).
- **Outside Food:** Strictly prohibited. In-house menu is available.
- **Booking Policy:** All bookings are non-refundable and non-transferable.
`);

writeFile(`${ddPath}/FAQ.md`, `
# Digital Diaries Frequently Asked Questions

### Where is Digital Diaries located?
We are located in Wadala, Mumbai.
Google Maps location link: https://maps.app.goo.gl/ghU28kHARPrpa4a89

### Is there CCTV?
*Cine Love*, *Sandy Screen*, and *Park N Watch* have CCTV, while *Love Nest* does NOT have CCTV. Note that *Park N Watch* does NOT have CCTV inside the car — it is only in the room where the car is. Guests looking for a screen without CCTV should choose *Love Nest*.

### Can we bring outside food?
No, outside food is not allowed. We provide a complimentary hamper and have an in-house food menu.

### Can unmarried couples book?
Yes, unmarried couples are welcome with valid government IDs (18+).

### What is the extra person charge?
₹300 per head above 2 people.

### What about parking? / Is car or bike parking available?
No parking is available at Digital Diaries. Guests might get parking outside on the road, with no surety from our side.
`);


// ─── 2. STAYCATION PROPERTIES ───
const stayPath = "Staycation";

// 2.1 Amstel Nest
writeFile(`${stayPath}/Amstel Nest/Pricing.md`, `
# Amstel Nest Pricing

Amstel Nest features 13 Standard Cottages and 1 Family Cottage with private indoor pools. Meals are included in the price.

## Rates (Excl. 5% GST)

### Cottage Specifications
- **Standard Cottage / Standard Room:** 1 Bedroom, 1 private pool beside the bed, 2 Washrooms, 1 AC, 1 TV.
- **Family Cottage / Family Room:** 2 Bedrooms, 1 private pool beside the bed, 2 Washrooms, 1 TV, 2 ACs.

### Standard Unit (2 persons with meals)
- **Mon–Thu:** ₹4,950
- **Fri & Sun:** ₹5,950
- **Saturday:** ₹6,950

### Family Unit (4 persons with meals)
- **Mon–Thu:** ₹9,000
- **Fri & Sun:** ₹10,000
- **Saturday:** ₹12,000

### Prime Dates (e.g. 14 & 15 August)
- **14 Aug:** ₹7,950 (Standard) | ₹11,000 (Family)
- **15 Aug:** ₹8,500 (Standard) | ₹13,500 (Family)

### Christmas & New Year Pricing (Excl. 5% GST)
- **25 Dec / 1 Jan:** Standard ₹6,950 (2p) | Family ₹11,000 (4p). Extra Adult ₹2,000, Kids ₹1,000.
- **31 Dec (NYE):** Standard ₹10,000 (2p with meals) | Family ₹20,000 (4p with meals). Extra Adult ₹5,000, Kids ₹3,000.
- **2 Jan 2027 (Sat):** Standard ₹7,950 (2p with meals) | Family ₹13,000 (up to 4p with meals). Extra Adult ₹2,000, Kids ₹1,000.

### Extra Charges
- **Extra Person:** ₹2,000 (Meals included)
- **Child (5-12 yrs):** ₹1,000 (Meals included)

## 1-Day Stay (11:00 AM – 8:00 PM) (Excl. 5% GST)
- **Eligibility:** Same-day stay (**11:00 AM check-in to 8:00 PM check-out**). Strictly **NO Saturdays** and **NO Prime / Price-Overridden Dates**. Pets strictly **NOT allowed** online; Security Deposit **₹2,000**.
- **Meals:** Choice of **With Food (Only Lunch [Veg] included — Regular/Jain fixed chef menu; NO Dinner or Breakfast)** or **Without Food**.
- **Standard Cottage (Base 2 Adults):** Mon–Thu **₹4,000** (With Lunch) / **₹3,000** (Without Food) | Fri & Sun **₹5,000** (With Lunch) / **₹4,000** (Without Food)
- **Family Cottage (Base 4 Adults):** Mon–Thu **₹8,000** (With Lunch) / **₹6,000** (Without Food) | Fri & Sun **₹9,000** (With Lunch) / **₹7,000** (Without Food)
- **Extra Adult:** **₹1,500** (With Food) / **₹1,200** (Without Food) | **Extra Kid (5–12 yrs):** **₹500** (under 5 free; unused adult base slots cover kids first).
- See [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview]] & [[../1-Day Stay/Pricing & Meal Rules|Full 1-Day Stay Chart]].
`);

writeFile(`${stayPath}/Amstel Nest/Amenities.md`, `
# Amstel Nest Amenities

## Cottage Specifications
- **Standard Cottage / Standard Room:** 1 Bedroom, 1 private pool beside the bed, 2 Washrooms, 1 AC, 1 TV.
- **Family Cottage / Family Room:** 2 Bedrooms, 1 private pool beside the bed, 2 Washrooms, 1 TV, 2 ACs.

## Resort Features
- Common Swimming Pool / Boating Canal
- Garden Sitting Area
- Gaming Zone (includes Pool Table, Table Tennis, Table Soccer, Foosball)
- High-speed WiFi
- Boating on the resort grounds
`);

writeFile(`${stayPath}/Amstel Nest/Food.md`, `
# Amstel Nest Food & Dining

- **Included:** Lunch, Dinner, and Breakfast are included in the tariff.
- **Dining Policy:** Vegetarian meals ONLY. Jain food is available upon prior notice.
- **Driver Accommodation & Meals:** ₹1,000 (or ₹1,500) per driver. Includes mattress, basic accommodation in the reception/common area, and meals.
`);

writeFile(`${stayPath}/Amstel Nest/Policies.md`, `
# Amstel Nest Policies

- **Check-in:** 1:00 PM
- **Check-out:** 10:00 AM
- **Security Deposit:** ₹2,000 (refundable at check-out after property inspection).
- **Pets:** Strictly NOT allowed (❌).
- **Booking:** Non-refundable and non-transferable.
- **Location:** https://maps.app.goo.gl/RuZGUE9qZTcz7w3S7
- **Travel Info:** Auto/cab available from Karjat station for ₹400-500. Travel time is 30-40 minutes.
- **1-Day Stay (Daycation — 11:00 AM to 8:00 PM):** Same-day stay available on **Mon–Thu** and **Fri & Sun** (strictly **NO Saturdays** and **NO prime/price-overridden dates**). Choice of **With Food (Only Lunch [Veg] included — Regular Veg or Jain Veg fixed chef menu; NO Dinner or Breakfast)** or **Without Food**: Standard Cottage (2p) **₹4,000/₹3,000** Mon–Thu, **₹5,000/₹4,000** Fri & Sun; Family Cottage (4p) **₹8,000/₹6,000** Mon–Thu, **₹9,000/₹7,000** Fri & Sun; Extra Adult **₹1,500/₹1,200**, Extra Kid (5–12 yrs) **₹500** (excl. 5% GST; ₹2,000 security deposit; pets strictly NOT allowed; ₹500 Mon–Thu weekday discount excluded). See [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview]] & [[../1-Day Stay/Pricing & Meal Rules|1-Day Stay Pricing & Meal Rules]].
`);

writeFile(`${stayPath}/Amstel Nest/FAQ.md`, `
# Amstel Nest FAQs

### Are pets allowed?
No, pets are not allowed at Amstel Nest.

### Is non-veg food allowed?
No, Amstel Nest is a strict vegetarian-only property. Jain food can be served on prior notice.

### What are the check-in and check-out timings?
Check-in is at 1:00 PM and check-out is at 10:00 AM.

### Is day picnic / 1-Day Stay (daycation) available?
Yes! Amstel Nest offers a **1-Day Stay (11:00 AM check-in to 8:00 PM check-out on the same date)** on **Mon–Thu** and **Fri & Sun** (strictly **NO Saturdays** and **NO prime/price-overridden dates**). Choice of **With Food (Only Lunch [Veg] included — Regular Veg or Jain Veg fixed chef menu; NO Dinner or Breakfast)** or **Without Food**: Standard Cottage (2p) **₹4,000/₹3,000** Mon–Thu, **₹5,000/₹4,000** Fri & Sun; Family Cottage (4p) **₹8,000/₹6,000** Mon–Thu, **₹9,000/₹7,000** Fri & Sun; Extra Adult **₹1,500/₹1,200**, Extra Kid (5–12 yrs) **₹500** (excl. 5% GST; ₹500 Mon–Thu weekday discount excluded). See [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview & Eligibility]], [[../1-Day Stay/Pricing & Meal Rules|1-Day Stay Pricing & Meal Rules]], and [[../1-Day Stay/Guardrails & FAQ|1-Day Stay Guardrails & FAQ]].
`);


// 2.2 Hill View
writeFile(`${stayPath}/Hill View/Pricing.md`, `
# Hill View Apartment Pricing

Hill View is a budget-friendly Mountain View Apartment.

## Rates (Excl. 5% GST)
- **Mon–Thu:** ₹2,000 (or ₹2,500) for 2 persons
- **Fri–Sun & Public Holidays:** ₹3,000 (or ₹3,950) for 2 persons
- **Prime Dates:** ₹3,000 (or ₹4,450)
- **2 Jan 2027 (Sat):** ₹4,000 (2 persons, food not included). Extra Adult: ₹600, Kids: ₹400.
- **Extra Adult:** ₹600 (or ₹800) per person
- **Child (5-12 yrs):** ₹400 per child

## 1-Day Stay (11:00 AM – 8:00 PM) (Excl. 5% GST)
- **Eligibility & Meals:** Same-day stay (**11:00 AM check-in to 8:00 PM check-out**), **Without Food only**. Strictly **NO Saturdays** and **NO Prime / Price-Overridden Dates**. Security Deposit **₹2,000**; Pets **₹600/pet**.
- **Base (2 Adults, same as live 1-night rate):** **₹2,000** Mon–Thu | **₹3,000** Fri & Sun (or live DB 1-night rate).
- **Extra Adult:** **₹600** | **Extra Kid (5–12 yrs):** **₹400** (under 5 free).
- See [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview]] & [[../1-Day Stay/Pricing & Meal Rules|Full 1-Day Stay Chart]].
`);

writeFile(`${stayPath}/Hill View/Amenities.md`, `
# Hill View Apartment Amenities

- 1 Living Room
- 1 Bedroom
- Huge Open Balcony with Mountain View
- Small Kitchen with basic utensils
- 2 Washrooms
- 1 Smart TV
- Induction cooktop
- 2 Air Conditioners
- Battery Backup Inverter
- Free WiFi
- Free Parking
- Access to Society Swimming Pool
`);

writeFile(`${stayPath}/Hill View/Food.md`, `
# Hill View Apartment Food Options

- **Meals:** Food is NOT included in the stay package.
- **Options:** A society restaurant is available nearby serving both Veg & Non-Veg options.
`);

writeFile(`${stayPath}/Hill View/Policies.md`, `
# Hill View Apartment Policies

- **Check-in:** 1:00 PM
- **Check-out:** 10:00 AM
- **Security Deposit:** ₹2,000 (Refunded at checkout).
- **Pets:** Allowed (✅) with an extra charge of ₹600 per pet.
- **Booking:** Non-refundable and non-transferable.
- **Location:** https://maps.app.goo.gl/yYBcjkewtYMNXPmY9 (Hill View and Mount View share the same location and map embed link).
- **Travel Info:** Auto/cab available from Karjat station for ₹400-500. Travel time is 30-40 minutes.
`);


// 2.3 Mount View
writeFile(`${stayPath}/Mount View/Pricing.md`, `
# Mount View Apartment Pricing

Mount View is a mountain apartment featuring a private 4-seater bathtub in the balcony.

## Rates (Excl. 5% GST)
- **Mon–Thu:** ₹3,000 (or ₹3,500) for 2 persons
- **Fri–Sun & Public Holidays:** ₹4,000 (or ₹4,950) for 2 persons
- **Prime Dates:** ₹4,000 (or ₹5,950)
- **Special Dates (30 Dec):** ₹5,450
- **Special Dates (31 Dec NYE):** ₹8,000 (2p; Extra Adult: ₹3,000, Kids: ₹1,500)
- **2 Jan 2027 (Sat):** ₹5,000 (2p, food not included; Extra Adult: ₹800, Kids: ₹500)
- **Extra Adult:** ₹800 per person (₹3,000 on 31 Dec)
- **Child (5-12 yrs):** ₹500 per child (₹1,500 on 31 Dec)

## 1-Day Stay (11:00 AM – 8:00 PM) (Excl. 5% GST)
- **Eligibility & Meals:** Same-day stay (**11:00 AM check-in to 8:00 PM check-out**), **Without Food only**. Strictly **NO Saturdays** and **NO Prime / Price-Overridden Dates**. Security Deposit **₹3,000**; Pets **₹600/pet**.
- **Base (2 Adults, same as live 1-night rate):** **₹3,000** Mon–Thu | **₹4,000** Fri & Sun (or live DB 1-night rate).
- **Extra Adult:** **₹800** | **Extra Kid (5–12 yrs):** **₹500** (under 5 free).
- See [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview]] & [[../1-Day Stay/Pricing & Meal Rules|Full 1-Day Stay Chart]].
`);

writeFile(`${stayPath}/Mount View/Amenities.md`, `
# Mount View Apartment Amenities

- 1 Living Room with Sofa Cum Bed
- 1 Bedroom
- 1 Private 4-Seater Bathtub in Balcony
- Huge Mountain View Balcony
- Access to Society Swimming Pool
- Small Kitchen with basic utensils
- 2 Washrooms
- 1 Smart TV
- Music Player
- 2 Air Conditioners (AC)
- Battery Backup Inverter
- Free WiFi
- Free Parking
`);

writeFile(`${stayPath}/Mount View/Food.md`, `
# Mount View Apartment Food Options

- **Meals:** Food is NOT included.
- **Options:** Veg & Non-Veg restaurants are available nearby.
`);

writeFile(`${stayPath}/Mount View/Policies.md`, `
# Mount View Apartment Policies

- **Check-in:** 2:00 PM
- **Check-out:** 10:00 AM
- **Security Deposit:** ₹3,000 (refunded within 24 hours).
- **Pets:** Allowed (✅) with an extra charge of ₹600 per pet.
- **Booking:** Non-refundable and non-transferable.
- **Location:** https://maps.app.goo.gl/yYBcjkewtYMNXPmY9 (Hill View and Mount View share the same location and map embed link).
- **Travel Info:** Auto/cab available from Karjat station for ₹400-500. Travel time is 30-40 minutes.
`);


// 2.4 Heavenly Villa
writeFile(`${stayPath}/Heavenly Villa/Pricing.md`, `
# Heavenly Villa Pricing

Heavenly Villa is a private indoor swimming pool villa.

## Rates (Excl. 5% GST)
- **Mon–Thu:** ₹3,950 for 2 persons
- **Fri–Sun & Public Holidays:** ₹4,950 for 2 persons
- **Extra Adult:** ₹800 per person
- **Child (5-12 yrs):** ₹500 per child
- **31 Dec (NYE):** ₹9,000 (2 persons). Extra Adult: ₹3,000, Kids: ₹1,500.
- **2 Jan 2027 (Sat):** ₹5,950 (2 persons, food not included). Extra Adult: ₹800, Kids: ₹500.

## 1-Day Stay (11:00 AM – 8:00 PM) (Excl. 5% GST)
- **Eligibility & Meals:** Same-day stay (**11:00 AM check-in to 8:00 PM check-out**), **Without Food only**. Strictly **NO Saturdays** and **NO Prime / Price-Overridden Dates**. Security Deposit **₹3,000**; Pets strictly **NOT allowed** online.
- **Base (2 Adults, same as 1-night base):** **₹3,950** Mon–Thu | **₹4,950** Fri & Sun (or live DB 1-night rate).
- **Extra Adult:** **₹800** | **Extra Kid (5–12 yrs):** **₹500** (under 5 free).
- See [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview]] & [[../1-Day Stay/Pricing & Meal Rules|Full 1-Day Stay Chart]].
`);

writeFile(`${stayPath}/Heavenly Villa/Amenities.md`, `
# Heavenly Villa Amenities

- 1 Bedroom
- 1 Washroom
- Private Indoor Swimming Pool
- Swing near the Pool
- Kitchen with basic utensils
- 1 Smart TV
- Music Player
- 1 Air Conditioner (AC)
- Inverter Backup
- Free WiFi
- Free Parking
`);

writeFile(`${stayPath}/Heavenly Villa/Food.md`, `
# Heavenly Villa Food Options

- **Meals:** Food is NOT included in the stay price.
- **Options:** Restaurant available nearby.
`);

writeFile(`${stayPath}/Heavenly Villa/Policies.md`, `
# Heavenly Villa Policies

- **Check-in:** 2:00 PM
- **Check-out:** 10:00 AM
- **Security Deposit:** ₹3,000 (refunded at checkout).
- **Pets:** Allowed (✅) with an extra charge of ₹600 per pet.
- **Booking:** Non-refundable and non-transferable.
- **Location:** https://maps.app.goo.gl/yYBcjkewtYMNXPmY9 (shares location with Hill View and Mount View).
- **Travel Info:** Auto/cab available from Karjat station for ₹400-500. Travel time is 30-40 minutes.
`);


// 2.5 La Paraiso
writeFile(`${stayPath}/La Paraiso/Pricing.md`, `
# La Paraiso Pricing

La Paraiso is a premium private pool villa.

## Rates (Excl. 5% GST)
- **Mon–Thu:**
  - ₹4,950 for 2 persons
  - ₹6,500 for 4 persons
- **Fri & Sun & Public Holidays:** ₹7,500 (up to 4 persons)
- **Saturday / Prime Dates:** ₹8,500 (up to 4 persons)
- **31 Dec (NYE):** ₹17,000 (up to 4 persons). Extra Adult: ₹4,000, Kids: ₹2,000.
- **2 Jan 2027 (Sat):** ₹8,500 (up to 4 persons, food not included). Extra Adult: ₹1,200, Kids: ₹800.
- **Extra Person:** ₹1,200 per person
- **Child (5-12 yrs):** ₹800 per child

## 1-Day Stay (11:00 AM – 8:00 PM) (Excl. 5% GST)
- **Eligibility & Meals:** Same-day stay (**11:00 AM check-in to 8:00 PM check-out**), **Without Food only**. Strictly **NO Saturdays** and **NO Prime / Price-Overridden Dates**. Security Deposit **₹3,000**; Pets **₹600/pet**.
- **Base Guests:** **2 Adults** on **BOTH Mon–Thu and Fri & Sun** (Night Stay's Fri/Sun 4-person base & Mon–Thu 4-person ₹6,500 package do NOT apply).
- **Mon–Thu (2 Adults):** **₹4,000** | **Fri & Sun (2 Adults):** **₹5,500**
- **Extra Adult:** **₹1,000** | **Extra Kid (5–12 yrs):** **₹500** (under 5 free; unused base slots cover kids first).
- See [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview]] & [[../1-Day Stay/Pricing & Meal Rules|Full 1-Day Stay Chart]].
`);

writeFile(`${stayPath}/La Paraiso/Amenities.md`, `
# La Paraiso Amenities

- 1 Living Room with Sofa Cum Bed
- 1 Bedroom
- 2 Washrooms
- Kitchen
- 1 Smart TV
- Sony Music Player
- 2 Air Conditioners (AC)
- Private Swimming Pool (25x10 ft)
- 600 sq ft Private Lawn
- Private Gazebo
- Self Check-in Lock
- Inverter Backup
- Free WiFi
- Free Parking
`);

writeFile(`${stayPath}/La Paraiso/Food.md`, `
# La Paraiso Food Options

- **Meals:** Not included.
- **Options:** Restaurant is located just 10 steps away.
- **Food consumption rules:** Vegetarian food is allowed inside the villa. Non-Vegetarian food must be consumed in the restaurant only.
`);

writeFile(`${stayPath}/La Paraiso/Policies.md`, `
# La Paraiso Policies

- **Check-in:** 2:00 PM
- **Check-out:** 10:00 AM
- **Security Deposit:** ₹3,000 (refunded at checkout).
- **Pets:** Allowed (✅) with an extra charge of ₹600 per pet.
- **Booking:** Non-refundable and non-transferable.
- **Location:** https://maps.app.goo.gl/EsM9k4zGxDTbSufMA
- **Travel Info:** Auto/cab available from Karjat station for ₹400-500. Travel time is 30-40 minutes.
`);


// 2.6 Ambrose Themed Villas
writeFile(`${stayPath}/Ambrose/Pricing.md`, `
# Ambrose Villas Pricing

Ambrose is a themed private pool villa resort containing:
- **Take-1** (Bollywood Theme)
- **Alta** (Rustic Countryside Theme — 2 Bedrooms, No living room)
- **Santorini** (Greek Theme — 2 Bedrooms, No living room)
- **Bamboosa** (Bali Premium Theme)
- **Cypress** (Machan Theme)

Meals (Breakfast, Lunch, Dinner - Veg Only) are included in all Ambrose bookings.

## Standard Theme Villa Rates (Take-1 / Alta / Santorini)
- **Mon–Thu:**
  - ₹5,500 (2 persons with meals)
  - ₹9,500 (4 persons with meals)
- **Fri & Sun:**
  - ₹6,500 (2 persons with meals)
  - ₹10,500 (4 persons with meals)
- **Saturday:** ₹12,000 (up to 4 persons with meals)
- **Prime Dates:** ₹8,500 (standard theme) or ₹12,000
- **31 Dec (NYE) — Take-1 / Alta / Santorini:** ₹20,000 (up to 4 persons with meals) | Extra Adult: ₹5,000, Kids: ₹3,000
- **31 Dec (NYE) — Cypress:** ₹13,000 (2 persons with meals) | Extra Adult: ₹5,000, Kids: ₹3,000
- **2 Jan 2027 (Sat) — Take-1 / Alta / Santorini:** ₹13,500 (4 persons with meals) | Extra Adult: ₹2,000, Kids: ₹1,000
- **2 Jan 2027 (Sat) — Cypress:** ₹7,500 (2 persons with meals) | Extra Adult: ₹2,000, Kids: ₹1,000
- **Extra Person:** ₹2,000
- **Child (5-12 yrs):** ₹1,000

## Bamboosa Rates (Premium Bali 2 Bedrooms)
- **Mon–Thu:** ₹10,500 (4 persons with meals)
- **Fri & Sun:** ₹11,500 (4 persons with meals)
- **Saturday:** ₹13,000 (4 persons with meals)
- **31 Dec (NYE):** ₹26,000 (up to 4 persons with meals) | Extra Adult: ₹5,000, Kids: ₹3,000
- **2 Jan 2027 (Sat):** ₹14,000 (4 persons with meals) | Extra Adult: ₹2,000, Kids: ₹1,000
- **Extra Person:** ₹2,000
- **Child (5-12 yrs):** ₹1,000

## Cypress Rates (Machan Theme)
- **Mon–Thu:** ₹5,500 (2 persons with meals)
- **Fri–Sun:** ₹6,500 (2 persons with meals)

## 1-Day Stay (11:00 AM – 8:00 PM) (Excl. 5% GST)
- **Eligibility:** Same-day stay (**11:00 AM check-in to 8:00 PM check-out**). Strictly **NO Saturdays** and **NO Prime / Price-Overridden Dates**. Security Deposit **₹3,000**; Pets **₹600/pet** (up to 2 online).
- **Take-1, Alta, Santorini & Cypress (2-Adult Base on BOTH Mon–Thu and Fri & Sun):**
  - Choice of **With Food (Only Lunch [Veg] included — Regular/Jain fixed chef menu; NO Dinner or Breakfast)** or **Without Food**:
  - **Mon–Thu (2 Adults):** **₹4,500** (With Lunch) / **₹3,500** (Without Food)
  - **Fri & Sun (2 Adults):** **₹5,500** (With Lunch) / **₹4,500** (Without Food)
  - **Extra Adult:** **₹1,500** (With Food) / **₹1,200** (Without Food) | **Extra Kid (5–12 yrs):** **₹500** (under 5 free; unused base slots cover kids first)
  - 4-Adult Quick Reference: Mon–Thu **₹7,500** (With Food) / **₹5,900** (Without Food) | Fri & Sun **₹8,500** (With Lunch) / **₹6,900** (Without Food)
- **Bamboosa (Lunch [Veg] ONLY — NO Without Food option, even in multi-villa cart):**
  - **Base (4 Adults):** Same as 1-Night Stay price (excl. Saturday) — **₹10,500** Mon–Thu | **₹11,500** Fri & Sun (or current live 1-night DB rate)
  - **Extra Adult:** **₹2,000** | **Extra Kid (5–12 yrs):** **₹1,000** (under 5 free; unused base slots cover kids first)
- See [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview]] & [[../1-Day Stay/Pricing & Meal Rules|Full 1-Day Stay Chart]].
`);

writeFile(`${stayPath}/Ambrose/Amenities.md`, `
# Ambrose Villas Amenities

## *TAKE-1* (Bollywood Theme) Configuration
- 1 Living Room with Sofa Cum Bed
- 1 Bedroom (with King Size Bed)
- 1 SMART TV
- 2 Air Conditioners
- 2 Washrooms
- 1 Private pool
- 1 Garden sitting area

## *ALTA* (Rustic Theme) & *SANTORINI* (Greek-inspired) Configuration
- 2 Bedrooms (No living room)
- 1 SMART TV
- 2 Air Conditioners
- 2 Washrooms
- 1 Private pool
- 1 Garden sitting area

## Bamboosa (Bali Theme) Configuration
- 1 Big Living Room
- 2 Bedrooms
- 1 SMART TV
- 4 Air Conditioners (AC)
- 3 Washrooms
- 1 Private Pool
- 1 Garden Sitting Area

## Cypress (Machan Theme) Configuration
- 1 Bedroom
- Balcony
- 1 SMART TV
- 2 Air Conditioners (AC)
- 1 Washroom
- 1 Private Swimming Pool
`);

writeFile(`${stayPath}/Ambrose/Food.md`, `
# Ambrose Villas Food & Dining

- **Included:** Breakfast, Lunch, and Dinner are included in the booking tariff.
- **Dining Policy:** Vegetarian ONLY (Veg).
- **Driver Accommodation & Meals:** ₹1,000 (or ₹1,500) per driver. Includes mattress, basic accommodation in the reception/common area, and meals.
`);

writeFile(`${stayPath}/Ambrose/Policies.md`, `
# Ambrose Villas Policies

- **Check-in:** 2:00 PM
- **Check-out:** 10:00 AM
- **Security Deposit:** ₹3,000 (refunded within 24 hours).
- **Pets:** Allowed (✅) with an extra charge of ₹600 per pet.
- **Booking:** Non-refundable and non-transferable.
- **Location:** https://maps.app.goo.gl/2NEib4Vz9raNqLY5A
- **Travel Info:** Auto/cab available from Karjat station for ₹400-500. Travel time is 30-40 minutes.
`);


// 2.7 Amara Farms (Farmhouse Retreat — Veg & Non-Veg À La Carte)
writeFile(`${stayPath}/Amara Farms/Overview & Location.md`, `
# Amara Farms — Overview & Location

- **Official Property Page:** https://www.galaxiaresorts.com/staycation/amara-farms
- **Food Menu PDF Link:** https://galaxiaresorts.com/menus/amara-farms-menu.pdf
- **Property Type:** Farmhouse Retreat with private rooms and shared farm amenities (rates WITHOUT food; Veg & Non-Veg Indian & Chinese à la carte at venue — 3 hrs advance order required, non-cancellable once placed)
- **Total Inventory:** 4 Rooms total — Couple Room 1, Couple Room 2 (2 Couple Rooms) + Family Room 1, Family Room 2 (2 Family Rooms)
- **Property Contact:** +91 81695 19564 (tel:+918169519564)
- **Check-in:** 1:00 PM | **Check-out:** 10:00 AM | **Minimum Stay:** 1 night
- **Address:** Amara Farms, Anand Wadi, Next to Kothimbe Village, Karjat, Maharashtra, India
- **Nearest Station:** Karjat Railway Station (~30–40 minutes by auto-rickshaw or cab)
- **Trusted Local Auto-Rickshaw Contact:** Ashok — +91 89837 36999 (tel:+918983736999) | Approx. Fare: ₹450 – ₹500
- **Google Maps / Embedded Location:** Displayed on the Amara Farms property & room pages (exact updated embed link pending from owner if replaced later).
- **Booking Links:**
  - Couple Room: https://www.galaxiaresorts.com/staycation/amara-farms/amaracouple -> /book (1 or 2 Couple Rooms)
  - Family Room: https://www.galaxiaresorts.com/staycation/amara-farms/amarafamily -> /book (1 or 2 Family Rooms)
  - Mixed Couple + Family Cart: https://www.galaxiaresorts.com/staycation/ambrose/book-multi
  - Coupons & WhatsApp/PDF quotations supported for single, multi-room, and mixed combinations.

Related: [[Couple Room]] | [[Family Room]] | [[Amara Farms/Pricing|Pricing]] | [[Amara Farms/Amenities|Amenities]] | [[Amara Farms/Food|Food]] | [[Amara Farms/Policies|Policies]] | [[../Staycation Index|Staycation Index]]
`);

writeFile(`${stayPath}/Amara Farms/Couple Room.md`, `
# Amara Farms — Couple Room (Couple Room 1 & Couple Room 2)

- **Units:** 2 rooms (Couple Room 1, Couple Room 2) | **Slug:** amaracouple
- **Booking URL:** https://www.galaxiaresorts.com/staycation/amara-farms/amaracouple -> /book (1 or 2 Couple Rooms)
- **Mixed Cart:** https://www.galaxiaresorts.com/staycation/ambrose/book-multi
- **Furnishings:** 1 Double Bed, Mirror, Attached Washroom
- **Capacity per Room:** Adults min 1, max 3 (2–3 standard; 1 can book); Kids (5–12 yrs) up to 3; Total max 4 guests
- **Exact Allowed Combos per Room:** 1A+0K, 1A+1K, 1A+2K, 1A+3K, 2A+0K, 2A+1K, 2A+2K, 3A+0K, 3A+1K
- **2 Couple Rooms Combined:** 1–6 adults, max 6 kids, max 8 total guests
- **Minimum Billing Base:** 2 persons/room (Weekday ₹2,400/night + 5% GST = ₹2,520; Weekend ₹3,600/night + 5% GST = ₹3,780)

Related: [[Overview & Location]] | [[Family Room]] | [[Amara Farms/Pricing|Pricing]] | [[Amara Farms/Amenities|Amenities]] | [[Amara Farms/Food|Food]] | [[Amara Farms/Policies|Policies]]
`);

writeFile(`${stayPath}/Amara Farms/Family Room.md`, `
# Amara Farms — Family Room (Family Room 1 & Family Room 2)

- **Units:** 2 rooms (Family Room 1, Family Room 2) | **Slug:** amarafamily
- **Booking URL:** https://www.galaxiaresorts.com/staycation/amara-farms/amarafamily -> /book (1 or 2 Family Rooms)
- **Mixed Cart:** https://www.galaxiaresorts.com/staycation/ambrose/book-multi
- **Furnishings:** 2 Double Beds, Washrooms, Mirror
- **Capacity per Room:** Adults min 1, max 6 (4–6 standard; 1–3 can book); Kids (5–12 yrs) up to 4; Total max 7 guests (1 <= Adults <= 6, 0 <= Kids <= 4, Adults + Kids <= 7, e.g., 6A+1K, 5A+2K, 4A+3K, 3A+4K, or 1A–4A)
- **2 Family Rooms Combined:** 1–12 adults, max 8 kids, max 14 total guests
- **Minimum Billing Base:** 4 persons/room (Weekday ₹4,800/night + 5% GST = ₹5,040; Weekend ₹7,200/night + 5% GST = ₹7,560)

Related: [[Overview & Location]] | [[Couple Room]] | [[Amara Farms/Pricing|Pricing]] | [[Amara Farms/Amenities|Amenities]] | [[Amara Farms/Food|Food]] | [[Amara Farms/Policies|Policies]]
`);

writeFile(`${stayPath}/Amara Farms/Pricing.md`, `
# Amara Farms Pricing (Excl. 5% GST, Without Food)

Pure per-person rate identical across [[Couple Room]] and [[Family Room]]; no separate Saturday tier; no food included.

- **Weekdays (Mon, Tue, Wed, Thu):** ₹1,200 per adult per night
- **Weekends (Fri, Sat, Sun):** ₹1,800 per adult per night
- **31 Dec (NYE):** ₹2,500 per adult per night (Couple Room min 2p = ₹5,000; Family Room min 4p = ₹10,000; without food)
- **2 Jan 2027 (Sat):** Regular weekend rate ₹1,800 per adult per night (Couple Room min 2p = ₹3,600; Family Room min 4p = ₹7,200; without food — no Jan 2 override)
- **Kids (Ages 5–12 yrs):** ₹800 per child per night (same flat rate across Weekdays, Weekends & NYE; unused min-base slots cover kids first)
- **Children below 5 years:** Complimentary
- **Minimum Billing & Slot-Filling Logic:**
  - Couple Room minimum billing base: 2 persons/room (₹2,400/night weekday + 5% GST = ₹2,520; ₹3,600/night weekend + 5% GST = ₹3,780)
  - Family Room minimum billing base: 4 persons/room (₹4,800/night weekday + 5% GST = ₹5,040; ₹7,200/night weekend + 5% GST = ₹7,560)
  - When Adults < min base and kids accompany them, unused slots in the minimum base cover accompanying kids before the ₹800/kid charge applies!
  - Couple Weekday examples: 1A+0K=₹2,400, 1A+1K=₹2,400, 1A+2K=₹3,200, 2A+2K=₹4,000, 3A+1K=₹4,400
  - Family Weekday examples: 1–4A+0K=₹4,800, 1A+3K=₹4,800, 2A+2K=₹4,800, 3A+4K=₹7,200, 4A+3K=₹7,200, 5A+2K=₹7,600, 6A+1K=₹8,000
  - Weekend examples: Couple 1–2A=₹3,600 + GST ₹180 = ₹3,780; Family 1–4A=₹7,200 + GST ₹360 = ₹7,560
- **Pet Fee:** ₹500 per pet per trip (flat fee per stay, NOT per night; subject to 5% GST as part of subtotal; up to 2 pets/room online, extra at reception for ₹500/pet).
- **Celebration Add-on:** ₹2,000 flat (Cake, balloons, banner; select Birthday/Anniversary & enter cake message).
- **GST & Rounding:** 5% GST on stay subtotal + pet charges (celebration add-on ₹2,000 flat; final booking total rounded to nearest ₹10).
- **Payment & Deposit:** 80% payable online (Razorpay + server webhook) + 20% balance at venue on arrival. Security deposit ₹2,000 per room (₹4,000 for 2 rooms) collected at check-in, refunded at check-out.

## 1-Day Stay (11:00 AM – 8:00 PM) (Excl. 5% GST)
- **Eligibility & Meals:** Same-day stay (**11:00 AM check-in to 8:00 PM check-out**). **Without Food** (Veg & Non-Veg à la carte dining [Indian & Chinese] available at venue — order 3 hrs in advance, non-cancellable; menu PDF: https://galaxiaresorts.com/menus/amara-farms-menu.pdf). Strictly **NO Saturdays** and **NO Prime / Price-Overridden Dates**. Security Deposit **₹2,000/room**; Pets **₹500/pet flat per trip**.
- **Per-Person Adult Rate (same as 1-night):** **₹1,200/adult** (Mon–Thu) | **₹1,800/adult** (Fri & Sun)
  - **Couple Room (min 2 adults billed, max 3 adults / 4 total):** **₹2,400** Mon–Thu | **₹3,600** Fri & Sun
  - **Family Room (min 4 adults billed, max 6 adults / 7 total):** **₹4,800** Mon–Thu | **₹7,200** Fri & Sun
- **Extra Kid (5–12 yrs):** **₹800** (under 5 free; free kid slots apply if adults < room minimum).
- See [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview]] & [[../1-Day Stay/Pricing & Meal Rules|Full 1-Day Stay Chart]].

Related: [[Overview & Location]] | [[Couple Room]] | [[Family Room]] | [[Amara Farms/Amenities|Amenities]] | [[Amara Farms/Food|Food]] | [[Amara Farms/Policies|Policies]] | [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview]] | [[../1-Day Stay/Pricing & Meal Rules|Full 1-Day Stay Chart]]
`);

writeFile(`${stayPath}/Amara Farms/Amenities.md`, `
# Amara Farms Amenities

- **Shared Across All 4 Rooms (Couple Room 1 & 2, Family Room 1 & 2):**
  - Common Swimming Pool
  - Badminton Court, Volleyball Court, Cricket Pitch
  - Swings & Open Farmhouse Lawns
  - Sound System, Rain Dance
- **Power Backup:** Inverter power backup ONLY — NO noisy diesel generators (eco-quiet environment).
- **Room Furnishings:** Couple Room (1 Double Bed, Mirror, Attached Washroom); Family Room (2 Double Beds, Washrooms, Mirror).
- **Exclusions:** NO Mud Bath add-on (available only at Ambrose / Amstel Nest); Celebration Add-on ₹2,000 flat available.

Related: [[Overview & Location]] | [[Couple Room]] | [[Family Room]] | [[Amara Farms/Pricing|Pricing]] | [[Amara Farms/Food|Food]] | [[Amara Farms/Policies|Policies]]
`);

writeFile(`${stayPath}/Amara Farms/Food.md`, `
# Amara Farms Food & Dining Policy (Veg & Non-Veg À La Carte)

- **Both Veg & Non-Veg Available:** Guests can order both Veg and Non-Veg food via à la carte (Indian & Chinese cuisine) directly at the venue during stay (bills settled at venue via food billing).
- **Rates WITHOUT Food:** Quoted room rates cover accommodation and amenities only.
- **Advance Order & Non-Cancellable Rule:** Orders must be placed at least 3 hours in advance; once placed, orders cannot be cancelled.
- **Food Menu PDF:** https://galaxiaresorts.com/menus/amara-farms-menu.pdf
- **Exclusions:** NO fixed meal package, NO Regular/Jain meal preference customization UI at booking, NO online hospitality e-menu portal, NO Mud Bath add-on.

Related: [[Overview & Location]] | [[Amara Farms/Pricing|Pricing]] | [[Amara Farms/Amenities|Amenities]] | [[Amara Farms/Policies|Policies]]
`);

writeFile(`${stayPath}/Amara Farms/Policies.md`, `
# Amara Farms Policies

- **Check-in:** 1:00 PM | **Check-out:** 10:00 AM | **Minimum Stay:** 1 night
- **Property Contact:** +91 81695 19564 (tel:+918169519564)
- **Pets:** Allowed — ₹500 per pet per trip (flat fee per stay, NOT per night; subject to 5% GST). Up to 2 pets/room online; extra at reception for ₹500/pet.
- **Payment & Taxes:** 5% GST on stay subtotal + pet charges; Celebration Add-on ₹2,000 flat; final booking total rounded to nearest ₹10; 80% payable online (Razorpay + server webhook) + 20% balance at venue on arrival.
- **Security Deposit:** ₹2,000 per room (₹4,000 for 2 rooms) collected at check-in, refunded at check-out.
- **Mandatory ID:** Upload valid Government ID (e.g., Aadhaar Card, max 2 MB) during Step 2.
- **Cancellation:** 21+ days: 10% deduction | 11–20 days: 50% retained | Within 10 days: No refund | Festival dates, long weekends & peak season: strictly non-refundable.

Related: [[Overview & Location]] | [[Couple Room]] | [[Family Room]] | [[Amara Farms/Pricing|Pricing]] | [[Amara Farms/Amenities|Amenities]] | [[Amara Farms/Food|Food]]
`);


// 2.8 1-Day Stay (Daycation — 11:00 AM to 8:00 PM)
writeFile(`${stayPath}/1-Day Stay/Overview & Eligibility.md`, `
# 1-Day Stay (Daycation) — Overview, Timings & Eligibility

**1-Day Stay** (also referred to as *Daycation* or *Day Picnic*) is Galaxia Staycation's same-day private stay option across all Karjat staycation properties, featuring a dedicated **11:00 AM to 8:00 PM** schedule on the same calendar date.

## 1. Timings & Operational Turnover
- **1-Day Stay Check-in / Check-out:** **11:00 AM check-in** to **8:00 PM check-out** on the **same date**.
- **Comparison vs Night Stay (Default):** Standard Night Stay has a default **1:00 PM check-in** (*2:00 PM* at Ambrose, La Paraiso, Mount View, and Heavenly Villa) to **10:00 AM check-out next day**.
- **Duration Scope:** **Single day only** — multi-day durations are not supported under 1-Day Stay.
- **Operational Turnover:** There is a **1-hour turnover gap** from **10:00 AM** overnight check-out to **11:00 AM** 1-Day Stay check-in.
- **Calendar Blocking:** When a 1-Day Stay is booked on a date, the **evening / night slot for that date stays blocked** on the calendar.

## 2. Short-Stay & Day-Trip Phrasing Triggers
- *day picnic*, *daycation*, *day trip*, *day visit*, *half-day*, *few hours*, *spending less time*, *morning-to-evening* / *subah-se-shaam*, *11 AM–8 PM*, *same-day return*, *not staying overnight*.

## 3. Blocked Dates & Eligibility Rules (CRITICAL)
1. **NO Saturdays (All Properties):** Saturdays are strictly blocked for 1-Day Stay at every property. Guests requesting a Saturday must book **Night Stay**.
2. **NO Prime / Price-Overridden Dates:** Any date with an admin price override, festival, holiday, or NYE rate is **NOT available** for 1-Day Stay — only **Night Stay** is offered on those dates.
3. **Day-Type Pricing Buckets:** Weekdays = **Mon–Thu** | Weekends = **Fri & Sun** (Saturdays blocked).

## 4. Meal Selection Availability by Property
- **Choice of With Food (Lunch [Veg] only) [default] OR Without Food:** [[../Amstel Nest/Pricing|Amstel Nest]] (Standard & Family Cottages) and [[../Ambrose/Pricing|Ambrose — Take-1, Alta, Santorini, Cypress]].
- **Mandatory Lunch (Veg) only (NO Without Food option):** [[../Ambrose/Pricing|Ambrose — Bamboosa]] — single rate ONLY including Lunch (Veg) only (even inside a multi-villa cart alongside Without Food villas).
- **Strictly Without Food (NO With Food package):** [[../La Paraiso/Pricing|La Paraiso]], [[../Heavenly Villa/Pricing|Heavenly Villa]], [[../Mount View/Pricing|Mount View]], [[../Hill View/Pricing|Hill View]], and [[../Amara Farms/Pricing|Amara Farms]] (all rates without food; Veg & Non-Veg à la carte dining [Indian & Chinese] available at venue — order 3 hrs in advance, non-cancellable; menu: https://galaxiaresorts.com/menus/amara-farms-menu.pdf — see [[../Amara Farms/Food|Amara Farms Food Policy]]).

## 5. Website Booking Flow, Multi-Villa Cart & Confirmations
- **Step 1 (Select Room):** On property/room pages (/staycation/[property]/book, /staycation/ambrose/[villa]/book, /staycation/amstel-nest/[cottage]/book, /staycation/amara-farms/[room]/book), toggle the pill from Night Stay (default) to 1 Day Stay, pick an eligible Mon–Fri/Sun date (Saturdays & prime dates disabled automatically), and choose With Food or Without Food where applicable.
- **Multi-Villa Cart (/staycation/ambrose/book-multi):** Supports 1-Day Stay; toggling With Food / Without Food only adjusts eligible villas while Ambrose Bamboosa remains Lunch-included and Amara Farms remains Without Food.
- **Confirmations (PDF Voucher, Email, WhatsApp Link & Customer Dashboard):** Display 11:00 AM check-in, 8:00 PM check-out (same date), 1 Day Stay, and Only Lunch Included (Veg) or Without Food.
- **Payment, GST & Discount Rule:** 5% GST on stay/extra/pet charges, total rounded to nearest ₹10; 80% advance online + 20% balance + refundable security deposit at check-in. The ₹500 Weekday Mon–Thu discount applies ONLY to Night Stays, NEVER to 1-Day Stay.

Related: [[Pricing & Meal Rules|1-Day Stay Pricing & Meal Rules]] | [[Guardrails & FAQ|1-Day Stay AI Guardrails & FAQ]] | [[../General/Payment Policy|Payment Policy]] | [[../General/Pet Policy|Pet Policy]] | [[../General/Resort Rules|Resort Rules]] | [[../General/Cancellation|Cancellation]] | [[../Staycation Index|Staycation Index]] | [[../../Welcome|Main Vault Index]]
`);

writeFile(`${stayPath}/1-Day Stay/Pricing & Meal Rules.md`, `
# 1-Day Stay (Daycation) — Pricing Chart & Meal Rules

All **1-Day Stay (11:00 AM check-in to 8:00 PM check-out, same date)** rates below **EXCLUDE 5% GST**. Final totals rounded to nearest **₹10**.

## 1. Meal Rules (With Food vs Without Food)
- **When Food is Included (With Food):** **ONLY Lunch (Veg) is included** (Regular Veg or Jain Veg — fixed chef menu, no customizations; NO Dinner, NO next-day Breakfast).
- **With Food (Lunch only) [default] or Without Food Choice:** [[../Amstel Nest/Pricing|Amstel Nest]] (Standard & Family) and [[../Ambrose/Pricing|Ambrose — Take-1, Alta, Santorini, Cypress]].
- **Mandatory Lunch (Veg) only (NO Without Food option):** [[../Ambrose/Pricing|Ambrose — Bamboosa]] (even inside a multi-villa cart alongside Without Food villas).
- **Strictly Without Food:** [[../La Paraiso/Pricing|La Paraiso]], [[../Heavenly Villa/Pricing|Heavenly Villa]], [[../Mount View/Pricing|Mount View]], [[../Hill View/Pricing|Hill View]], [[../Amara Farms/Pricing|Amara Farms]] (Veg & Non-Veg à la carte [Indian & Chinese] at venue; 3 hrs advance order, non-cancellable; menu: https://galaxiaresorts.com/menus/amara-farms-menu.pdf).

## 2. Complete 1-Day Stay Pricing Chart (Excl. 5% GST)
- **Amstel Nest** (Pets strictly NOT allowed online; Security Deposit ₹2,000):
  - Standard Cottage (base 2 adults): Mon–Thu **₹4,000** (With Lunch) / **₹3,000** (Without Food) | Fri & Sun **₹5,000** (With Lunch) / **₹4,000** (Without Food)
  - Family Cottage (base 4 adults): Mon–Thu **₹8,000** (With Lunch) / **₹6,000** (Without Food) | Fri & Sun **₹9,000** (With Lunch) / **₹7,000** (Without Food)
  - Extra Adult: **₹1,500** (With Food) / **₹1,200** (Without Food) | Extra Kid (5–12 yrs): **₹500** (under 5 free; unused adult base slots cover kids first)
- **Ambrose — Take-1, Alta, Santorini, Cypress** (Pets ₹600/pet up to 2 online; Security Deposit ₹3,000):
  - Base Guests: **2 adults** on BOTH Mon–Thu and Fri & Sun
  - Mon–Thu: **₹4,500** (With Lunch) / **₹3,500** (Without Food) | Fri & Sun: **₹5,500** (With Lunch) / **₹4,500** (Without Food)
  - Extra Adult: **₹1,500** (With Food) / **₹1,200** (Without Food) | Extra Kid (5–12 yrs): **₹500** (under 5 free; unused base slots cover kids first)
  - Quick Reference (4 Adults): Mon–Thu **₹7,500** (With Food) / **₹5,900** (Without Food) | Fri & Sun **₹8,500** (With Lunch) / **₹6,900** (Without Food)
- **Ambrose — Bamboosa** (Pets ₹600/pet; Security Deposit ₹3,000; Lunch [Veg] only — NO Without Food option):
  - Base (4 adults): Same as 1-Night Stay price (excl. Saturday) — **₹10,500** Mon–Thu | **₹11,500** Fri & Sun (or current live 1-night DB rate)
  - Extra Adult **₹2,000** | Extra Kid (5–12 yrs) **₹1,000**
- **La Paraiso** (Without Food only; Pets ₹600/pet; Security Deposit ₹3,000):
  - Base Guests: **2 adults** on BOTH Mon–Thu and Fri & Sun (Night Stay Fri/Sun 4p base & Mon–Thu 4p ₹6,500 package do NOT apply)
  - Base (2 adults): **₹4,000** Mon–Thu | **₹5,500** Fri & Sun | Extra Adult **₹1,000** | Extra Kid (5–12 yrs) **₹500** (unused base slots cover kids first)
- **Heavenly Villa** (Without Food only; Pets strictly NOT allowed online; Security Deposit ₹3,000):
  - Base (2 adults, same as 1-night base): **₹3,950** Mon–Thu | **₹4,950** Fri & Sun (or live DB 1-night rate) | Extra Adult **₹800** | Extra Kid (5–12 yrs) **₹500**
- **Mount View** (Without Food only; Pets ₹600/pet; Security Deposit ₹3,000):
  - Base (2 adults, same as live 1-night rate): **₹3,000** Mon–Thu | **₹4,000** Fri & Sun | Extra Adult **₹800** | Extra Kid (5–12 yrs) **₹500**
- **Hill View** (Without Food only; Pets ₹600/pet; Security Deposit ₹2,000):
  - Base (2 adults, same as live 1-night rate): **₹2,000** Mon–Thu | **₹3,000** Fri & Sun | Extra Adult **₹600** | Extra Kid (5–12 yrs) **₹400**
- **Amara Farms** (Without Food — Veg & Non-Veg à la carte [Indian & Chinese] at venue, 3 hrs advance order, non-cancellable; menu: https://galaxiaresorts.com/menus/amara-farms-menu.pdf; Security Deposit ₹2,000/room; Pets ₹500/pet flat per trip):
  - Couple Room (min 2 adults billed, max 3 adults / 4 total): **₹2,400** Mon–Thu | **₹3,600** Fri & Sun
  - Family Room (min 4 adults billed, max 6 adults / 7 total): **₹4,800** Mon–Thu | **₹7,200** Fri & Sun
  - Per-Person Adult Rate (same as 1-night): **₹1,200/adult** (Mon–Thu) | **₹1,800/adult** (Fri & Sun) | Extra Kid (5–12 yrs) **₹800** (free kid slots if adults < room minimum)

## 3. Taxes, Add-ons, Payment & Discount Exclusion
- **5% GST** on stay/extra/pet charges, rounded to nearest **₹10**; **80% online advance + 20% balance + refundable security deposit** at check-in.
- **Celebration Add-on:** **₹2,000** across properties; **Mud Bath** (Ambrose & Amstel Nest only, NOT Amara Farms): **₹1,500** (1 person) / **₹2,000** (2 people) for 1 hour.
- **₹500 Weekday Mon–Thu Discount:** Applies ONLY to Night Stays (full overnight stays), NEVER to 1-Day Stay / daycation / half-day stays.

Related: [[Overview & Eligibility|1-Day Stay Overview & Eligibility]] | [[Guardrails & FAQ|1-Day Stay AI Guardrails & FAQ]] | [[../General/Payment Policy|Payment Policy]] | [[../General/Pet Policy|Pet Policy]] | [[../Staycation Index|Staycation Index]]
`);

writeFile(`${stayPath}/1-Day Stay/Guardrails & FAQ.md`, `
# 1-Day Stay (Daycation) — AI Guardrails & Guest FAQ

## 1. Strict AI Guardrails (6 Non-Negotiable Rules)
1. **NEVER quote Saturdays** for 1-Day Stay — direct Saturday guests to Night Stay only.
2. **NEVER guarantee Prime / Overridden Dates** without a live website availability check (only Night Stay offered).
3. **NEVER promise Dinner or Breakfast** on 1-Day Stay — when food is included, ONLY Lunch (Veg) is included (Regular Veg or Jain Veg fixed chef menu, no customizations).
4. **NEVER offer Without Food discount on Ambrose Bamboosa OR With Food package on La Paraiso / Heavenly Villa / Mount View / Hill View / Amara Farms** (Bamboosa is Lunch-included only even in multi-villa cart; the 5 listed properties are strictly Without Food).
5. **NEVER say pets are allowed at Amstel Nest or Heavenly Villa** (strictly NOT allowed online).
6. **NEVER use Night Stay's 4-person Fri/Sun base rules for Take-1 / Alta / Santorini / Cypress or La Paraiso** (1-Day Stay base is always 2 adults; La Paraiso Mon–Thu 4p ₹6,500 package does not apply).

> Conditional ₹500 Weekday Mon–Thu discount applies ONLY to full overnight Night Stays, NEVER to 1-Day Stay / daycation / half-day stays.

## 2. Guest Q&A Snippets
- **Timings:** 11:00 AM check-in to 8:00 PM check-out (same date); 1-hr turnover from 10:00 AM overnight check-out; evening night slot stays blocked.
- **Eligible Days:** Mon–Thu (Weekdays) and Fri & Sun (Weekends). Saturdays and prime/price-overridden dates are blocked.
- **Meals:** Only Lunch (Veg) included where With Food applies; Without Food properties offer no meal package (Amara Farms offers Veg & Non-Veg à la carte [Indian & Chinese] at venue — 3 hrs advance order, non-cancellable; menu: https://galaxiaresorts.com/menus/amara-farms-menu.pdf).
- **Pets:** Allowed at Ambrose, La Paraiso, Mount View, Hill View (₹600/pet up to 2 online) and Amara Farms (₹500/pet flat per trip); strictly NOT allowed online at Amstel Nest or Heavenly Villa.
- **Booking & Confirmations:** Step 1 toggle pill from Night Stay to 1 Day Stay on property/room page or /staycation/ambrose/book-multi; PDF voucher, email, WhatsApp link & Customer Dashboard show 11:00 AM, 8:00 PM (same date), 1 Day Stay, and Only Lunch Included (Veg) or Without Food.

Related: [[Overview & Eligibility|1-Day Stay Overview & Eligibility]] | [[Pricing & Meal Rules|1-Day Stay Pricing & Meal Rules]] | [[../General/Bot Operational Rules|Bot Operational Rules]] | [[../General/Pet Policy|Pet Policy]] | [[../General/Payment Policy|Payment Policy]] | [[../Amstel Nest/FAQ|Amstel Nest FAQ]] | [[../Amstel Nest/Policies|Amstel Nest Policies]] | [[../Staycation Index|Staycation Index]]
`);


// 2.9 General Policies
const genPath = `${stayPath}/General`;

writeFile(`${genPath}/Refund Policy.md`, `
# Staycation Refund Policy

All bookings made for staycation villas are strictly **non-refundable**. Once a booking is confirmed, no cancellations, refunds, or credits will be issued under any circumstances.
`);

writeFile(`${genPath}/Cancellation.md`, `
# Staycation Cancellation Policy

- Bookings are strictly non-transferable and non-refundable.
- For website bookings, cancellations are not eligible for a refund.
- High-season, festival dates, and long weekends are 100% non-refundable and cannot be modified.
- (Standard legacy cancellation, if applicable: 21+ days before: 10% deduction; 11-20 days: 50% retained; within 10 days: no refund. However, all bookings are currently sold as non-refundable and non-transferable, which is the primary policy to communicate).
`);

writeFile(`${genPath}/Payment Policy.md`, `
# Staycation Payment & Safety Policy

- **Official Booking:** All reservations and payments must be processed directly on the official website: https://galaxiaresorts.com
- **Booking Notice:** Payments can only be made securely through our website. We do not accept direct transfers to unverified accounts.
- **Payment Split & Gateway (including Amara Farms):** 80% payable online (via Razorpay + server webhook) + 20% balance at venue on arrival.
- **Taxes, Add-ons & Rounding (Amara Farms):** 5% GST applies on stay subtotal + pet charges (₹500/pet/trip); optional Celebration Add-on is ₹2,000 flat; final booking total is rounded to nearest ₹10.
- **Mandatory ID Upload (Step 2):** Guests must upload a valid Government ID (e.g., Aadhaar Card, max 2 MB) during Step 2 of booking.
- **Security Deposit:** A refundable security deposit is mandatory at check-in (₹2,000 for Hill View and Amstel Nest; ₹2,000 per room / ₹4,000 for 2 rooms at Amara Farms; ₹3,000 for Mount View, Heavenly Villa, La Paraiso, and Ambrose), refunded at check-out.

## 1-Day Stay (11:00 AM – 8:00 PM) Billing, Add-ons & Discount Rules
- **Payment Split & Deposit:** Same 80% online advance + 20% balance + refundable security deposit at check-in across all properties.
- **GST & Rounding:** 5% GST on stay, extra guest, and pet charges; final total rounded to the nearest ₹10.
- **Optional Add-ons:** Celebration Add-on ₹2,000 across properties; Mud Bath (Ambrose & Amstel Nest only, NOT Amara Farms) ₹1,500 (1 person) / ₹2,000 (2 people) for 1 hour.
- **₹500 Weekday Discount Exclusion:** Conditional ₹500 Mon–Thu weekday discount applies ONLY to full overnight Night Stays, NEVER to 1-Day Stay / daycation / half-day stays.

Related: [[../1-Day Stay/Overview & Eligibility|1-Day Stay Overview & Eligibility]] | [[../1-Day Stay/Pricing & Meal Rules|1-Day Stay Pricing & Meal Rules]] | [[../1-Day Stay/Guardrails & FAQ|1-Day Stay Guardrails & FAQ]]
`);

writeFile(`${genPath}/Resort Rules.md`, `
# General Resort Rules & Information

- **Check-in/out Timings:** Standard check-in is 1:00 PM or 2:00 PM (varies by property). Check-out is strictly at 10:00 AM. Early check-in or late check-out is subject to availability and chargeable.
- **Parking:** Complimentary parking is available for all in-house guests.
- **Government ID:** A valid government ID card is required for all guests checking in.
- **Power Backup:** Inverters are available at our properties. Due to local area conditions, occasional and unpredictable power interruptions may occur.
- **Property Care:** Guests must maintain cleanliness. Shifting furniture or appliances is prohibited. Any damage will be charged.
- **Music & Parties:** Moderate volume is allowed during the day. Loud music after 10:00 PM must be avoided.
- **Alcohol:** Allowed inside private villas. Please maintain a peaceful environment.
- **Insects & Comfort:** Keep doors and windows closed between 5:00 PM and 7:00 PM to avoid insects entering the villa.
`);

writeFile(`${genPath}/Nearby Attractions.md`, `
# Nearby Attractions & Sightseeing in Karjat

Discover the beauty and adventure around Karjat:
- **Kondana Caves & Fort:** 28.4 km (58 mins drive). Historic 1st Century BC Buddhist caves.
- **Kothaligad (Peth Fort):** 11.4 km (25 mins drive). Scenic views and cave temple at 3,100 ft.
- **Solanpada Waterfalls:** 12.4 km (26 mins drive). Popular monsoon retreat.
- **Matheran:** 25 km (40 mins drive to Neral). Vehicle-free hill station.
- **ND Studio:** 29.2 km (58 mins drive). Famous Bollywood movie sets.
- **Shri Bal Digambar Ganesh Mandir:** 9 km (15 mins drive). Large Ganesha idol carved from a single marble.
`);

console.log("Migration complete!");
