const { pool } = require("../db");

const STATIC_PRIME_MONTH_DAYS = new Set(["08-14", "08-15", "10-02", "10-03", "12-25", "12-31", "01-01"]);
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

class DynamicDataService {
  /**
   * UTC-safe check whether a YYYY-MM-DD date is a static festive/prime date or active DB override date.
   */
  isPrimeOrFestiveDate(dateStr, dbOverrideDates = null) {
    if (!dateStr) return false;
    if (dbOverrideDates && dbOverrideDates.has(dateStr)) return true;
    const mmdd = String(dateStr).slice(5, 10);
    if (STATIC_PRIME_MONTH_DAYS.has(mmdd)) return true;
    if (dateStr >= "2026-11-06" && dateStr <= "2026-11-14") return true;
    return false;
  }

  /**
   * Query active DB override dates from property_pricing.
   * When targetDate is provided, returns matching property/sub-property rows for that date;
   * otherwise returns a Set of all distinct YYYY-MM-DD override dates.
   */
  async getActiveOverrideDates(targetDate = null) {
    try {
      if (targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
        const res = await pool.query(
          `SELECT p.slug AS property_slug, sp.slug AS sub_property_slug,
                  TO_CHAR(pp.override_date, 'YYYY-MM-DD') AS override_ymd
           FROM property_pricing pp
           JOIN properties p ON pp.property_id = p.id
           LEFT JOIN sub_properties sp ON pp.sub_property_id = sp.id
           WHERE pp.override_date IS NOT NULL
             AND pp.is_active = true
             AND p.is_active = true
             AND TO_CHAR(pp.override_date, 'YYYY-MM-DD') = $1`,
          [targetDate]
        );
        return res.rows || [];
      }

      const res = await pool.query(
        "SELECT DISTINCT TO_CHAR(override_date, 'YYYY-MM-DD') AS d FROM property_pricing WHERE override_date IS NOT NULL AND is_active = true"
      );
      return new Set((res.rows || []).map(r => r.d).filter(Boolean));
    } catch (err) {
      console.warn("[DynamicDataService] Override date lookup failed:", err.message);
      return targetDate ? [] : new Set();
    }
  }

  /**
   * Fetch active base (non-override) 1-night rates for same-as-1-night 1-Day Stay properties.
   */
  async getLiveOneDaySyncedBaseRates() {
    const defaults = {
      bamboosa: { weekday: 10500, weekend: 11500, extraAdult: 2000, kids: 1000 },
      "heavenly-villa": { weekday: 3950, weekend: 4950, extraAdult: 800, kids: 500 },
      "mount-view": { weekday: 3000, weekend: 4000, extraAdult: 800, kids: 500 },
      "hill-view": { weekday: 2000, weekend: 3000, extraAdult: 600, kids: 400 },
      "amara-farms": {
        coupleWd: 2400, coupleWk: 3600,
        familyWd: 4800, familyWk: 7200,
        adultWd: 1200, adultWk: 1800,
        kids: 800,
      },
    };

    try {
      const res = await pool.query(
        `SELECT p.slug AS prop, sp.slug AS sub, pp.day_type, pp.base_price, pp.extra_adult_price, pp.kids_price
         FROM property_pricing pp
         JOIN properties p ON pp.property_id = p.id
         LEFT JOIN sub_properties sp ON pp.sub_property_id = sp.id
         WHERE pp.override_date IS NULL
           AND pp.is_active = true
           AND p.is_active = true
           AND pp.day_type IN ('weekday', 'weekend')
           AND (
             p.slug IN ('heavenly-villa', 'mount-view', 'hill-view', 'amara-farms')
             OR sp.slug = 'bamboosa'
           )`
      );

      for (const row of res.rows || []) {
        const base = Number(row.base_price);
        const extra = Number(row.extra_adult_price);
        const kids = Number(row.kids_price);
        const isWk = row.day_type === "weekend";

        if (row.sub === "bamboosa") {
          if (base > 0) defaults.bamboosa[isWk ? "weekend" : "weekday"] = base;
          if (extra > 0) defaults.bamboosa.extraAdult = extra;
          if (kids > 0) defaults.bamboosa.kids = kids;
        } else if (defaults[row.prop] && row.prop !== "amara-farms") {
          if (base > 0) defaults[row.prop][isWk ? "weekend" : "weekday"] = base;
          if (extra > 0) defaults[row.prop].extraAdult = extra;
          if (kids > 0) defaults[row.prop].kids = kids;
        } else if (row.prop === "amara-farms") {
          if (row.sub === "amaracouple" && base > 0) {
            defaults["amara-farms"][isWk ? "coupleWk" : "coupleWd"] = base;
          } else if (row.sub === "amarafamily" && base > 0) {
            defaults["amara-farms"][isWk ? "familyWk" : "familyWd"] = base;
          }
          if (extra > 0) {
            defaults["amara-farms"][isWk ? "adultWk" : "adultWd"] = extra;
          }
          if (kids > 0) {
            defaults["amara-farms"].kids = kids;
          }
        }
      }
    } catch (err) {
      console.warn("[DynamicDataService] Live 1-day synced rate lookup failed (using defaults):", err.message);
    }

    return defaults;
  }

  /**
   * Build authoritative 1-Day Stay (11:00 AM - 8:00 PM) eligibility and pricing context for AI replies.
   */
  async getOneDayStayContext(checkInDate = null, propSlug = null, subPropSlug = null) {
    const cleanDate = checkInDate && /^\d{4}-\d{2}-\d{2}$/.test(String(checkInDate).trim())
      ? String(checkInDate).trim()
      : null;

    let dayName = null;
    let isSaturday = false;
    let isWeekend = false;
    let eligible = true;
    let reason = cleanDate ? "ELIGIBLE" : "NO_DATE_GIVEN";
    let overrideRows = [];

    if (cleanDate) {
      const [y, m, d] = cleanDate.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dow = dt.getUTCDay();
      dayName = WEEKDAY_NAMES[dow];
      isSaturday = dow === 6;
      isWeekend = dow === 0 || dow === 5;
      overrideRows = await this.getActiveOverrideDates(cleanDate);

      if (isSaturday) {
        eligible = false;
        reason = "SATURDAY_BLOCKED";
      } else {
        const isStaticPrime = this.isPrimeOrFestiveDate(cleanDate);
        let hasMatchingOverride = false;
        if (propSlug) {
          hasMatchingOverride = overrideRows.some(r =>
            r.property_slug === propSlug &&
            (!r.sub_property_slug || !subPropSlug || r.sub_property_slug === subPropSlug)
          );
          if (!hasMatchingOverride && propSlug === "ambrose" && !subPropSlug) {
            const ambroseSubs = new Set(overrideRows.filter(r => r.property_slug === "ambrose" && r.sub_property_slug).map(r => r.sub_property_slug));
            hasMatchingOverride = ["take-1", "alta", "santorini", "bamboosa", "cypress"].every(s => ambroseSubs.has(s));
          }
        } else {
          hasMatchingOverride = overrideRows.length > 0;
        }

        if (isStaticPrime || hasMatchingOverride) {
          eligible = false;
          reason = "PRIME_OR_OVERRIDE_DATE";
        }
      }
    }

    const baseCtx = {
      timings: "11:00 AM check-in to 8:00 PM check-out (same date; 1 single day only)",
      nightStayComparison: "Night Stay is 1:00 PM check-in to 10:00 AM next day",
      weekday500DiscountEligible: false,
      weekday500DiscountRule: "Rs 500 Mon-Thu weekday discount applies ONLY to Night Stays (full overnight stays), NOT 1-Day Stay.",
      date: cleanDate,
      dayName,
      dayBucket: !cleanDate ? "Both Mon-Thu and Fri & Sun" : (isSaturday ? "Saturday (Blocked for 1-Day Stay)" : (isWeekend ? "Fri & Sun (Weekend)" : "Mon-Thu (Weekday)")),
      eligible,
      reason,
      taxesAndPayment: "Excl. 5% GST (final total rounded to nearest Rs 10). 80% advance online + 20% balance + refundable security deposit at check-in.",
      addOns: "Celebration Add-on: Rs 2,000 across properties | Mud Bath (Ambrose & Amstel Nest ONLY, NOT Amara Farms): Rs 1,500 (1p) / Rs 2,000 (2p) for 1 hour",
    };

    if (!eligible) {
      return {
        ...baseCtx,
        instruction: reason === "SATURDAY_BLOCKED"
          ? `1-Day Stay is STRICTLY NOT AVAILABLE on Saturdays (${cleanDate}). Do NOT quote 1-Day Stay rates for Saturday — offer Night Stay (1:00 PM - 10:00 AM next day) or another Mon-Fri/Sun date.`
          : `1-Day Stay is STRICTLY NOT AVAILABLE on prime / price-overridden dates (${cleanDate}). Do NOT guarantee 1-Day Stay for this date — offer Night Stay instead or ask guest to check another non-prime Mon-Fri/Sun date.`,
      };
    }

    const live = await this.getLiveOneDaySyncedBaseRates();
    const pickDayRate = (wd, wk) => (cleanDate ? (isWeekend ? wk : wd) : { monThu: wd, friSun: wk });

    const allCatalog = {
      "amstel-nest": {
        propertyName: "Amstel Nest",
        foodChoice: "Yes — With Food (ONLY Lunch [Veg]: Regular or Jain, fixed chef menu, NO dinner/breakfast) [default] OR Without Food",
        petsAllowed: false,
        petsNote: "Pets are STRICTLY NOT allowed at Amstel Nest (suggest Ambrose, La Paraiso, Mount View, Hill View at Rs 600/pet, or Amara Farms at Rs 500/pet)",
        securityDeposit: "Rs 2,000",
        bookingUrls: {
          standard: "https://www.galaxiaresorts.com/staycation/amstel-nest/standard-cottage/book",
          family: "https://www.galaxiaresorts.com/staycation/amstel-nest/family-cottage/book",
        },
        units: {
          "standard-cottage": {
            baseGuests: "2 adults",
            withFoodBase: pickDayRate(4000, 5000),
            withoutFoodBase: pickDayRate(3000, 4000),
            extraAdult: { withFood: 1500, withoutFood: 1200 },
            extraKid5to12: 500,
          },
          "family-cottage": {
            baseGuests: "4 adults",
            withFoodBase: pickDayRate(8000, 9000),
            withoutFoodBase: pickDayRate(6000, 7000),
            extraAdult: { withFood: 1500, withoutFood: 1200 },
            extraKid5to12: 500,
          },
        },
      },
      ambrose: {
        propertyName: "Ambrose Villas",
        petsNote: "Pets allowed — Rs 600 per pet (up to 2 pets online)",
        securityDeposit: "Rs 3,000",
        villas2AdultBase: {
          applicableVillas: ["take-1", "alta", "santorini", "cypress"],
          baseGuestsRule: "IMPORTANT: Always 2 adults base on BOTH Mon-Thu and Fri & Sun (do NOT use Night Stay 4-adult Fri/Sun base)",
          foodChoice: "Yes — With Food (ONLY Lunch [Veg]: Regular or Jain, fixed chef menu, NO dinner/breakfast) [default] OR Without Food",
          withFoodBase: pickDayRate(4500, 5500),
          withoutFoodBase: pickDayRate(3500, 4500),
          extraAdult: { withFood: 1500, withoutFood: 1200 },
          extraKid5to12: 500,
          fourAdultsReference: cleanDate
            ? (isWeekend ? { withFood: 8500, withoutFood: 6900 } : { withFood: 7500, withoutFood: 5900 })
            : { monThu: { withFood: 7500, withoutFood: 5900 }, friSun: { withFood: 8500, withoutFood: 6900 } },
        },
        bamboosa: {
          foodRule: "ONE PRICE ONLY — Lunch (Veg) included ONLY. NO Without Food option or discount, even inside a multi-villa cart.",
          baseGuests: "4 adults",
          baseRate: pickDayRate(live.bamboosa.weekday, live.bamboosa.weekend),
          extraAdult: live.bamboosa.extraAdult,
          extraKid5to12: live.bamboosa.kids,
          bookingUrl: "https://www.galaxiaresorts.com/staycation/ambrose/bamboosa/book",
        },
      },
      "la-paraiso": {
        propertyName: "La Paraiso",
        foodRule: "Without Food ONLY (no With Food option)",
        baseGuestsRule: "IMPORTANT: Always 2 adults base on BOTH Mon-Thu and Fri & Sun (Night Stay's 4p weekend base & Mon-Thu Rs 6,500 4p package do NOT apply)",
        baseRate: pickDayRate(4000, 5500),
        extraAdult: 1000,
        extraKid5to12: 500,
        petsNote: "Pets allowed — Rs 600 per pet",
        securityDeposit: "Rs 3,000",
        bookingUrl: "https://www.galaxiaresorts.com/staycation/la-paraiso/book",
      },
      "heavenly-villa": {
        propertyName: "Heavenly Villa",
        foodRule: "Without Food ONLY (no With Food option)",
        baseGuests: "2 adults",
        baseRate: pickDayRate(live["heavenly-villa"].weekday, live["heavenly-villa"].weekend),
        extraAdult: live["heavenly-villa"].extraAdult,
        extraKid5to12: live["heavenly-villa"].kids,
        petsAllowed: false,
        petsNote: "Pets strictly NOT allowed online",
        securityDeposit: "Rs 3,000",
        bookingUrl: "https://www.galaxiaresorts.com/staycation/heavenly-villa/book",
      },
      "mount-view": {
        propertyName: "Mount View",
        foodRule: "Without Food ONLY (no With Food option)",
        baseGuests: "2 adults",
        baseRate: pickDayRate(live["mount-view"].weekday, live["mount-view"].weekend),
        extraAdult: live["mount-view"].extraAdult,
        extraKid5to12: live["mount-view"].kids,
        petsNote: "Pets allowed — Rs 600 per pet",
        securityDeposit: "Rs 3,000",
        bookingUrl: "https://www.galaxiaresorts.com/staycation/mount-view/book",
      },
      "hill-view": {
        propertyName: "Hill View",
        foodRule: "Without Food ONLY (no With Food option)",
        baseGuests: "2 adults",
        baseRate: pickDayRate(live["hill-view"].weekday, live["hill-view"].weekend),
        extraAdult: live["hill-view"].extraAdult,
        extraKid5to12: live["hill-view"].kids,
        petsNote: "Pets allowed — Rs 600 per pet",
        securityDeposit: "Rs 2,000",
        bookingUrl: "https://www.galaxiaresorts.com/staycation/hill-view/book",
      },
      "amara-farms": {
        propertyName: "Amara Farms",
        foodRule: "ALL rates WITHOUT food — Both Veg & Non-Veg food available via a la carte (Indian & Chinese cuisine) ordered at venue. Orders must be placed at least 3 hours in advance; once placed, orders cannot be cancelled.",
        menuUrl: "https://galaxia-uploads.s3.ap-south-1.amazonaws.com/website-images/amara-farms/menu/Amara_Farms_Menu.pdf",
        perAdultRate: pickDayRate(live["amara-farms"].adultWd, live["amara-farms"].adultWk),
        coupleRoomMinBase2Adults: pickDayRate(live["amara-farms"].coupleWd, live["amara-farms"].coupleWk),
        familyRoomMinBase4Adults: pickDayRate(live["amara-farms"].familyWd, live["amara-farms"].familyWk),
        extraKid5to12: live["amara-farms"].kids,
        unusedSlotNote: "Free kid slots if adults < room minimum (Couple min 2 / max 3A, 4 total; Family min 4 / max 6A, 7 total)",
        petsNote: "Pets allowed — Rs 500 per pet (flat per trip)",
        securityDeposit: "Rs 2,000 per room",
        bookingUrls: {
          couple: "https://www.galaxiaresorts.com/staycation/amara-farms/amaracouple/book",
          family: "https://www.galaxiaresorts.com/staycation/amara-farms/amarafamily/book",
          mixedCart: "https://www.galaxiaresorts.com/staycation/ambrose/book-multi",
        },
      },
    };

    const selectedRates = propSlug && allCatalog[propSlug]
      ? { [propSlug]: allCatalog[propSlug] }
      : allCatalog;

    return {
      ...baseCtx,
      unusedSlotsRule: "Kids under 5 stay free. Unused adult base slots cover accompanying kids (5-12 yrs) BEFORE per-kid charges apply.",
      websiteBookingNote: "On Step 1 of the booking page (or /staycation/ambrose/book-multi for cart), switch the pill toggle from 'Night Stay' to '1 Day Stay', pick a Mon-Fri or Sun date (Saturdays & prime dates are disabled), and choose With Food / Without Food when shown.",
      rates: selectedRates,
    };
  }

  /**
   * Helper to calculate per-night accurate availability for a property / sub-property
   */
  /**
   * UTC-safe helper: add 1 day to a YYYY-MM-DD string without timezone drift.
   */
  _addOneDay(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    return dt.toISOString().split("T")[0];
  }

  async calculateSubPropertyAvailability(propertyId, subPropertyId, capacity, cleanCheckIn, cleanCheckOut) {
    let minAvailable = capacity;
    let maxBooked = 0;
    let maxBlocked = 0;

    // Iterate using pure string-based YYYY-MM-DD dates to avoid timezone drift
    let dStr = cleanCheckIn;
    while (dStr < cleanCheckOut) {

      let bQuery = `
        SELECT COALESCE(SUM(COALESCE(num_cottages, 1)), 0) as cnt
        FROM staycation_bookings
        WHERE property_id = $1
          AND status NOT IN ('cancelled', 'no_show', 'transferred')
          AND (check_in_date + INTERVAL '5 hours 30 minutes')::date <= $2::date
          AND (check_out_date + INTERVAL '5 hours 30 minutes')::date > $2::date
      `;
      let bParams = [propertyId, dStr];
      if (subPropertyId) {
        bQuery += " AND sub_property_id = $3";
        bParams.push(subPropertyId);
      }
      const bRes = await pool.query(bQuery, bParams);
      const booked = parseInt(bRes.rows[0]?.cnt || 0);

      let blkQuery = `
        SELECT COALESCE(SUM(COALESCE(num_units, 1)), 0) as cnt
        FROM blocked_dates
        WHERE property_id = $1
          AND (blocked_date + INTERVAL '5 hours 30 minutes')::date = $2::date
      `;
      let blkParams = [propertyId, dStr];
      if (subPropertyId) {
        blkQuery += " AND sub_property_id = $3";
        blkParams.push(subPropertyId);
      }
      const blkRes = await pool.query(blkQuery, blkParams);
      const blocked = parseInt(blkRes.rows[0]?.cnt || 0);

      const occupied = booked + blocked;
      const avail = Math.max(0, capacity - occupied);

      if (avail < minAvailable) minAvailable = avail;
      if (booked > maxBooked) maxBooked = booked;
      if (blocked > maxBlocked) maxBlocked = blocked;

      dStr = this._addOneDay(dStr);
    }

    return {
      capacity,
      bookedCount: maxBooked,
      blockedCount: maxBlocked,
      availableUnits: minAvailable,
      isAvailable: minAvailable > 0
    };
  }

  /**
   * Check if a staycation property (or specific sub-property) is available for a date range.
   */
  async checkStaycationAvailability(propertySlug, checkIn, checkOut, subPropertySlug = null) {
    try {
      console.log("[DynamicDataService] checkStaycationAvailability CALLED WITH:", { propertySlug, checkIn, checkOut, subPropertySlug });
      // 1. Normalize dates (YYYY-MM-DD)
      const cleanCheckIn = String(checkIn).split("T")[0];
      let cleanCheckOut = checkOut ? String(checkOut).split("T")[0] : null;
      if (!cleanCheckOut || cleanCheckOut === cleanCheckIn) {
        cleanCheckOut = this._addOneDay(cleanCheckIn);
      }

      // 2. Find property
      const propRes = await pool.query(
        "SELECT id, name, slug, type FROM properties WHERE (LOWER(slug) = LOWER($1) OR LOWER(name) = LOWER($1)) AND is_active = true",
        [propertySlug]
      );
      if (propRes.rows.length === 0) return { error: `Property '${propertySlug}' not found` };
      const property = propRes.rows[0];

      // If checking for Ambrose, Amstel Nest, or Amara Farms with no subProperty specified, check all sub-properties individually!
      if (!subPropertySlug && (property.slug === "ambrose" || property.slug === "amstel-nest" || property.slug === "amara-farms")) {
        const allSubs = await pool.query(
          "SELECT id, name, slug, unit_count FROM sub_properties WHERE property_id = $1 AND is_active = true ORDER BY id ASC",
          [property.id]
        );

        const subResults = [];
        for (const sub of allSubs.rows) {
          const cap = sub.unit_count || 1;
          const availCalc = await this.calculateSubPropertyAvailability(property.id, sub.id, cap, cleanCheckIn, cleanCheckOut);
          subResults.push({
            subPropertyName: sub.name,
            subPropertySlug: sub.slug,
            capacity: cap,
            bookedCount: availCalc.bookedCount,
            blockedCount: availCalc.blockedCount,
            availableUnits: availCalc.availableUnits,
            isAvailable: availCalc.isAvailable,
            statusText: availCalc.isAvailable ? `${availCalc.availableUnits} of ${cap} available` : "SOLD OUT / BOOKED"
          });
        }

        // Add top-level isAvailable: true if ANY sub-property has available units
        const anyAvailable = subResults.some(s => s.isAvailable);
        const totalAvailableUnits = subResults.reduce((sum, s) => sum + s.availableUnits, 0);

        return {
          propertyName: property.name,
          checkIn: cleanCheckIn,
          checkOut: cleanCheckOut,
          isMultiUnit: true,
          isAvailable: anyAvailable,
          totalAvailableUnits,
          subPropertiesAvailability: subResults
        };
      }

      // Single specific sub-property or single-unit property (La Paraiso, Heavenly Villa, Hill View, Mount View)
      let subProperty = null;
      if (subPropertySlug) {
        const subRes = await pool.query(
          "SELECT id, name, slug, unit_count FROM sub_properties WHERE property_id = $1 AND (LOWER(slug) = LOWER($2) OR LOWER(name) = LOWER($2)) AND is_active = true",
          [property.id, subPropertySlug]
        );
        if (subRes.rows.length > 0) subProperty = subRes.rows[0];
      }

      let capacity = 1;
      if (subProperty) {
        capacity = subProperty.unit_count || 1;
      } else {
        const capRes = await pool.query(
          "SELECT COALESCE(SUM(unit_count), 1) as total FROM sub_properties WHERE property_id = $1 AND is_active = true",
          [property.id]
        );
        capacity = parseInt(capRes.rows[0]?.total || 1);
      }

      const availCalc = await this.calculateSubPropertyAvailability(property.id, subProperty ? subProperty.id : null, capacity, cleanCheckIn, cleanCheckOut);
      console.log("[DynamicDataService] checkStaycationAvailability RESULT:", { cleanCheckIn, cleanCheckOut, capacity, availCalc });

      return {
        propertyName: property.name,
        subPropertyName: subProperty ? subProperty.name : null,
        checkIn: cleanCheckIn,
        checkOut: cleanCheckOut,
        capacity,
        bookedCount: availCalc.bookedCount,
        blockedCount: availCalc.blockedCount,
        availableUnits: availCalc.availableUnits,
        isAvailable: availCalc.isAvailable,
        statusText: availCalc.isAvailable ? `${availCalc.availableUnits} unit(s) available` : "NOT AVAILABLE / FULLY BOOKED"
      };
    } catch (err) {
      console.error("[DynamicDataService] Staycation availability check error:", err.message);
      return { error: "Failed to verify availability" };
    }
  }

  /**
   * Check if a Digital Diaries screen (private cinema) is available for a slot or full day.
   */
  async checkDigitalDiariesAvailability(screenSlug, bookingDate, startHour = null, durationHours = 2) {
    try {
      const cleanBookingDate = String(bookingDate).split("T")[0];
      const screenRes = await pool.query(
        "SELECT id, name, slug FROM dd_screens WHERE (LOWER(slug) = LOWER($1) OR LOWER(name) = LOWER($1)) AND is_active = true",
        [screenSlug]
      );
      if (screenRes.rows.length === 0) return { error: `Screen '${screenSlug}' not found` };
      const screen = screenRes.rows[0];

      if (startHour !== null && startHour !== undefined) {
        const numStartHour = Number(startHour);
        const endHour = numStartHour + durationHours;

        // Check DD bookings on this date that overlap hours
        const bookingsRes = await pool.query(
          `SELECT id, booking_ref, start_hour, duration_hours
           FROM dd_bookings
           WHERE screen_id = $1
             AND booking_date = $2
             AND status NOT IN ('cancelled', 'no_show')
             AND start_hour < $4
             AND (start_hour + duration_hours) > $3`,
          [screen.id, cleanBookingDate, numStartHour, endHour]
        );

        // Check blocked slots on this date
        const blockedRes = await pool.query(
          `SELECT id, start_hour, end_hour
           FROM blocked_dates
           WHERE screen_id = $1
             AND blocked_date = $2
             AND (
               (start_hour IS NULL AND end_hour IS NULL) OR
               (start_hour < $4 AND end_hour > $3)
             )`,
          [screen.id, cleanBookingDate, numStartHour, endHour]
        );

        const isAvailable = bookingsRes.rows.length === 0 && blockedRes.rows.length === 0;

        return {
          screenName: screen.name,
          bookingDate: cleanBookingDate,
          requestedStartHour: numStartHour,
          requestedDuration: durationHours,
          isAvailable,
          statusText: isAvailable ? `AVAILABLE for ${numStartHour}:00 (${durationHours} hrs)` : `SLOT BOOKED / OCCUPIED`,
          conflictingBookings: bookingsRes.rows.length,
          conflictingBlocks: blockedRes.rows.length
        };
      }

      // If startHour is NULL, check ALL bookings and blocks for the full day!
      const dayBookings = await pool.query(
        `SELECT start_hour, duration_hours, (start_hour + duration_hours) as end_hour
         FROM dd_bookings
         WHERE screen_id = $1
           AND booking_date = $2
           AND status NOT IN ('cancelled', 'no_show')
         ORDER BY start_hour ASC`,
        [screen.id, cleanBookingDate]
      );

      const dayBlocks = await pool.query(
        `SELECT start_hour, end_hour
         FROM blocked_dates
         WHERE screen_id = $1 AND blocked_date = $2`,
        [screen.id, cleanBookingDate]
      );

      const bookedSlots = dayBookings.rows.map(b => `${b.start_hour}:00 to ${b.end_hour}:00`);
      const blockedSlots = dayBlocks.rows.map(b => (b.start_hour ? `${b.start_hour}:00 to ${b.end_hour}:00` : "FULL DAY BLOCKED"));

      const isFullDayBlocked = dayBlocks.rows.some(b => b.start_hour === null);

      // Calculate available free time ranges between 10:00 (10 AM) and 24:00 (12 AM Midnight - Venue Closes at 12 AM)
      const occupiedHours = new Set();
      dayBookings.rows.forEach(b => {
        const start = Number(b.start_hour);
        const end = Number(b.end_hour);
        for (let h = start; h < end; h++) occupiedHours.add(h);
      });
      dayBlocks.rows.forEach(b => {
        if (b.start_hour !== null && b.end_hour !== null) {
          const start = Number(b.start_hour);
          const end = Number(b.end_hour);
          for (let h = start; h < end; h++) occupiedHours.add(h);
        }
      });

      const freeRanges = [];
      let currentStart = null;
      for (let h = 10; h <= 24; h++) {
        const isOccupied = isFullDayBlocked || occupiedHours.has(h) || h === 24;
        if (!isOccupied && currentStart === null) {
          currentStart = h;
        } else if (isOccupied && currentStart !== null) {
          const fmtHour = (hr) => hr === 0 || hr === 24 ? '12 AM' : hr > 12 ? `${hr - 12} PM` : hr === 12 ? '12 PM' : `${hr} AM`;
          freeRanges.push(`${fmtHour(currentStart)} - ${fmtHour(h)}`);
          currentStart = null;
        }
      }

      const availableSlotsText = isFullDayBlocked
        ? "None (Full Day Blocked)"
        : freeRanges.length > 0
          ? freeRanges.join(", ")
          : "None (All slots fully booked)";

      const isAvailableForSomeSlots = !isFullDayBlocked && (freeRanges.length > 0);

      return {
        screenName: screen.name,
        bookingDate: cleanBookingDate,
        isAvailable: isAvailableForSomeSlots,
        availableTimeSlots: freeRanges,
        bookedTimeSlots: bookedSlots,
        blockedTimeSlots: blockedSlots,
        summaryText: isFullDayBlocked 
          ? `FULL DAY BLOCKED / UNAVAILABLE on ${cleanBookingDate}` 
          : freeRanges.length > 0 
            ? `Available time slots on ${cleanBookingDate} for ${screen.name}: ${availableSlotsText}.${bookedSlots.length > 0 ? ` (Booked: ${bookedSlots.join(", ")})` : ''}` 
            : `All time slots FULLY BOOKED on ${cleanBookingDate} for ${screen.name}.`
      };
    } catch (err) {
      console.error("[DynamicDataService] DD availability check error:", err.message);
      return { error: "Failed to check screen availability" };
    }
  }

  /**
   * Get booking voucher details by booking reference.
   */
  async getBookingStatus(bookingRef) {
    const refUpper = bookingRef.toUpperCase().trim();
    try {
      // 1. Check staycation
      const stayRes = await pool.query(
        `SELECT sb.*, p.name as property_name, sp.name as sub_property_name
         FROM staycation_bookings sb
         JOIN properties p ON sb.property_id = p.id
         LEFT JOIN sub_properties sp ON sb.sub_property_id = sp.id
         WHERE sb.booking_ref = $1`,
        [refUpper]
      );

      if (stayRes.rows.length > 0) {
        const booking = stayRes.rows[0];
        return {
          type: "Staycation",
          bookingRef: booking.booking_ref,
          customerName: booking.customer_name,
          customerPhone: booking.customer_phone,
          propertyName: booking.property_name,
          subPropertyName: booking.sub_property_name,
          checkInDate: booking.check_in_date.toISOString().split("T")[0],
          checkOutDate: booking.check_out_date.toISOString().split("T")[0],
          status: booking.status,
          paymentStatus: booking.advance_paid ? "Paid" : "Pending",
          totalAmount: booking.total_amount,
          balanceAmount: booking.balance_amount,
          securityDeposit: booking.security_deposit,
          numGuests: booking.num_guests,
          numKids: booking.num_kids,
          numPets: booking.num_pets
        };
      }

      // 2. Check digital diaries
      const ddRes = await pool.query(
        `SELECT db.*, s.name as screen_name, pkg.name as package_name
         FROM dd_bookings db
         JOIN dd_screens s ON db.screen_id = s.id
         JOIN dd_packages pkg ON db.package_id = pkg.id
         WHERE db.booking_ref = $1`,
        [refUpper]
      );

      if (ddRes.rows.length > 0) {
        const booking = ddRes.rows[0];
        return {
          type: "Digital Diaries",
          bookingRef: booking.booking_ref,
          customerName: booking.customer_name,
          customerPhone: booking.customer_phone,
          screenName: booking.screen_name,
          packageName: booking.package_name,
          bookingDate: booking.booking_date.toISOString().split("T")[0],
          startHour: booking.start_hour,
          durationHours: booking.duration_hours,
          status: booking.status,
          paymentStatus: booking.payment_status,
          totalAmount: booking.total_amount,
          amountPaid: booking.amount_paid,
          amountToCollect: booking.amount_to_collect,
          numGuests: booking.num_guests,
          occasion: booking.occasion
        };
      }

      return null; // Not found
    } catch (err) {
      console.error("[DynamicDataService] Get booking status error:", err.message);
      return { error: "Failed to fetch booking details" };
    }
  }

  /**
   * Search bookings by customer name (partial match, case-insensitive).
   * Returns up to 5 recent bookings matching the name.
   */
  async searchBookingsByName(customerName) {
    const nameLike = `%${customerName.trim()}%`;
    try {
      // Search staycation bookings by name
      const stayRes = await pool.query(
        `SELECT sb.booking_ref, sb.customer_name, sb.customer_phone, 
                p.name as property_name, sp.name as sub_property_name,
                sb.check_in_date, sb.check_out_date, sb.status, sb.total_amount,
                sb.num_guests, sb.num_kids
         FROM staycation_bookings sb
         JOIN properties p ON sb.property_id = p.id
         LEFT JOIN sub_properties sp ON sb.sub_property_id = sp.id
         WHERE sb.customer_name ILIKE $1
         ORDER BY sb.created_at DESC
         LIMIT 5`,
        [nameLike]
      );

      if (stayRes.rows.length > 0) {
        return stayRes.rows.map(b => ({
          type: "Staycation",
          bookingRef: b.booking_ref,
          customerName: b.customer_name,
          customerPhone: b.customer_phone,
          propertyName: b.property_name,
          subPropertyName: b.sub_property_name,
          checkInDate: b.check_in_date?.toISOString().split("T")[0],
          checkOutDate: b.check_out_date?.toISOString().split("T")[0],
          status: b.status,
          totalAmount: b.total_amount,
          numGuests: b.num_guests,
          numKids: b.num_kids
        }));
      }

      // Check digital diaries bookings too
      const ddRes = await pool.query(
        `SELECT db.booking_ref, db.customer_name, db.customer_phone,
                s.name as screen_name, pkg.name as package_name,
                db.booking_date, db.status, db.total_amount
         FROM dd_bookings db
         JOIN dd_screens s ON db.screen_id = s.id
         JOIN dd_packages pkg ON db.package_id = pkg.id
         WHERE db.customer_name ILIKE $1
         ORDER BY db.created_at DESC
         LIMIT 5`,
        [nameLike]
      );

      if (ddRes.rows.length > 0) {
        return ddRes.rows.map(b => ({
          type: "Digital Diaries",
          bookingRef: b.booking_ref,
          customerName: b.customer_name,
          customerPhone: b.customer_phone,
          screenName: b.screen_name,
          packageName: b.package_name,
          bookingDate: b.booking_date?.toISOString().split("T")[0],
          status: b.status,
          totalAmount: b.total_amount
        }));
      }

      return []; // No bookings found
    } catch (err) {
      console.error("[DynamicDataService] Search bookings by name error:", err.message);
      return [];
    }
  }

  /**
   * Validate a coupon code.
   */
  async validateCoupon(code) {
    const codeUpper = code.toUpperCase().trim();
    try {
      const res = await pool.query(
        `SELECT * FROM coupons WHERE code = $1 AND is_active = true`,
        [codeUpper]
      );

      if (res.rows.length === 0) {
        return { valid: false, error: "Coupon not found or inactive" };
      }

      const coupon = res.rows[0];
      const now = new Date();

      if (coupon.current_uses >= coupon.max_uses) {
        return { valid: false, error: "Coupon usage limit reached" };
      }

      if (coupon.expiry_hours) {
        const expiresAt = new Date(coupon.created_at.getTime() + coupon.expiry_hours * 3600000);
        if (expiresAt <= now) return { valid: false, error: "Coupon has expired" };
      } else if (new Date(coupon.expiry_date) < now) {
        return { valid: false, error: "Coupon has expired" };
      }

      return {
        valid: true,
        code: coupon.code,
        discountType: coupon.discount_type,
        discountValue: parseFloat(coupon.discount_value),
        maxUses: coupon.max_uses,
        currentUses: coupon.current_uses
      };
    } catch (err) {
      console.error("[DynamicDataService] Coupon validation error:", err.message);
      return { valid: false, error: "Failed to validate coupon" };
    }
  }

  /**
   * Query the latest active offers/coupons.
   */
  async getActiveOffers() {
    try {
      const now = new Date();
      const res = await pool.query(
        `SELECT code, discount_type, discount_value, expiry_date 
         FROM coupons 
         WHERE is_active = true 
           AND current_uses < max_uses 
           AND expiry_date >= $1
         LIMIT 5`,
        [now]
      );
      return res.rows.map(r => ({
        code: r.code,
        type: r.discount_type,
        value: parseFloat(r.discount_value),
        expiry: r.expiry_date.toISOString().split("T")[0]
      }));
    } catch (err) {
      console.error("[DynamicDataService] Fetch active offers error:", err.message);
      return [];
    }
  }
}

module.exports = new DynamicDataService();
