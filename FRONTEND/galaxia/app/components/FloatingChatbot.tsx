"use client";

import { usePathname } from "next/navigation";
import { useState, useRef, useEffect, useCallback } from "react";

/* ═══════════════════════════════════════════════
   EMBEDDED FAQ DATA — ported from chatbot server
   ═══════════════════════════════════════════════ */

const fmt = (n: number) => "₹" + n.toLocaleString("en-IN");

interface MenuNode {
    message: string;
    options?: { label: string; value: string; description?: string }[];
    link?: string;
    image?: string;
    carousel?: { title: string; rating: string; location: string; price: string; image: string; actionValue: string }[];
}

const properties = [
    { name: "Hill View", slug: "hill-view", type: "Budget Mountain View Apartment", rating: "4.6 (854 reviews)", location: "Karjat, Maharashtra", checkIn: "1:00 PM", checkOut: "10:00 AM", pricing: { weekday: 2000, weekend: 3000, prime: 3000 }, extraPerson: 800, kidsCharges: 400, foodPolicy: "Food not included. Society restaurant available (Veg & Non-Veg).", securityDeposit: 2000, petsAllowed: true, amenities: ["Mountain Balcony", "Smart TV", "2 AC", "WiFi", "Free Parking", "Society Pool Access"], travelInfo: "Auto/cab available from Karjat station ₹400-500. 30-40 mins.", mapLink: "https://maps.app.goo.gl/yYBcjkewtYMNXPmY9" },
    { name: "Mount View", slug: "mount-view", type: "Bathtub Mountain Apartment", rating: "4.5 (612 reviews)", location: "Karjat, Maharashtra", checkIn: "2:00 PM", checkOut: "10:00 AM", pricing: { weekday: 3000, weekend: 4000, prime: 4000 }, extraPerson: 800, kidsCharges: 500, foodPolicy: "Food not included. Veg & Non-Veg restaurant available.", securityDeposit: 3000, petsAllowed: true, amenities: ["Private Bathtub", "Mountain Balcony", "Smart TV", "Music Player", "WiFi"], travelInfo: "Auto/cab available from Karjat station ₹400-500. 30-40 mins.", mapLink: "https://maps.app.goo.gl/yYBcjkewtYMNXPmY9" },
    { name: "Heavenly Villas", slug: "heavenly-villas", type: "Studio Room Private Indoor Pool Villa", rating: "4.8 (1.1k reviews)", location: "Karjat, Maharashtra", checkIn: "2:00 PM", checkOut: "10:00 AM", pricing: { weekday: 3950, weekend: 4950, prime: null }, extraPerson: 800, kidsCharges: 500, foodPolicy: "Food not included. Restaurant available nearby.", securityDeposit: 3000, petsAllowed: true, amenities: ["Private Indoor Pool", "Swing", "Smart TV", "WiFi"], travelInfo: "Auto/cab available from Karjat station ₹400-500. 30-40 mins.", mapLink: "https://maps.app.goo.gl/yYBcjkewtYMNXPmY9" },
    { name: "La Paraiso", slug: "la-paraiso", type: "Premium Private Pool Villa", rating: "4.9 (2.3k reviews)", location: "Karjat, Maharashtra", checkIn: "2:00 PM", checkOut: "10:00 AM", pricing: { weekday: 4950, weekend: 7500, prime: 8500 }, extraPerson: 1200, kidsCharges: 800, foodPolicy: "Restaurant 10 steps away. Veg allowed inside. Non-veg in restaurant only.", securityDeposit: 3000, petsAllowed: true, amenities: ["Private Pool", "Private Garden", "Gazebo", "Smart TV"], travelInfo: "Auto/cab available from Karjat station ₹400-500. 30-40 mins.", mapLink: "https://maps.app.goo.gl/EsM9k4zGxDTbSufMA" },
    { name: "Amstel Nest", slug: "amstel-nest", type: "Indoor Pool Cottages (Meals Included)", rating: "4.7 (945 reviews)", location: "Karjat, Maharashtra", checkIn: "1:00 PM", checkOut: "10:00 AM", pricing: { weekday: 4950, weekend: 5950, prime: 6950 }, extraPerson: 2000, kidsCharges: 1000, foodPolicy: "Meals Included (Veg Only). Jain available on prior notice.", securityDeposit: 2000, petsAllowed: false, amenities: ["Indoor Pool", "Gaming Zone", "Boating", "WiFi"], travelInfo: "Auto/cab available from Karjat station ₹400-500. 30-40 mins.", mapLink: "https://maps.app.goo.gl/RuZGUE9qZTcz7w3S7" },
    { name: "Ambrose", slug: "ambrose", type: "Themed Private Pool Villas", rating: "4.9 (3.1k reviews)", location: "Karjat, Maharashtra", checkIn: "2:00 PM", checkOut: "10:00 AM", pricing: { weekday: 5500, weekend: 6500, prime: null }, extraPerson: null, kidsCharges: null, foodPolicy: "Meals Included (Veg Only).", securityDeposit: 3000, petsAllowed: true, amenities: ["Private Pool", "Garden Seating", "Smart TV", "2 AC"], travelInfo: "Auto/cab available from Karjat station ₹400-500. 30-40 mins.", mapLink: "https://maps.app.goo.gl/2NEib4Vz9raNqLY5A" },
    { name: "Take-1", slug: "take-1", type: "Film-Inspired Themed Villa", rating: "4.8 (432 reviews)", location: "Karjat, Maharashtra", checkIn: "2:00 PM", checkOut: "10:00 AM", pricing: { weekday: 5500, weekend: 6500, prime: 8500 }, extraPerson: 2000, kidsCharges: 1000, foodPolicy: "Meals Included — Lunch, Dinner & Breakfast. Only Veg.", securityDeposit: 3000, petsAllowed: true, amenities: ["Private Pool", "Indian Cinema Decor", "Smart TV", "AC"], travelInfo: "Auto/cab available from Karjat station ₹400-500. 30-40 mins.", mapLink: "https://maps.app.goo.gl/2NEib4Vz9raNqLY5A" },
    { name: "Alta", slug: "alta", type: "Wooden Countryside Aesthetics Villa", rating: "4.9 (512 reviews)", location: "Karjat, Maharashtra", checkIn: "2:00 PM", checkOut: "10:00 AM", pricing: { weekday: 5500, weekend: 6500, prime: 8500 }, extraPerson: 2000, kidsCharges: 1000, foodPolicy: "Meals Included — Lunch, Dinner & Breakfast. Only Veg.", securityDeposit: 3000, petsAllowed: true, amenities: ["Private Pool", "Earthy Wooden Textures", "Smart TV", "AC"], travelInfo: "Auto/cab available from Karjat station ₹400-500. 30-40 mins.", mapLink: "https://maps.app.goo.gl/2NEib4Vz9raNqLY5A" },
    { name: "Santorini", slug: "santorini", type: "Mediterranean-Style Themed Villa", rating: "4.9 (893 reviews)", location: "Karjat, Maharashtra", checkIn: "2:00 PM", checkOut: "10:00 AM", pricing: { weekday: 5500, weekend: 6500, prime: 8500 }, extraPerson: 2000, kidsCharges: 1000, foodPolicy: "Meals Included — Lunch, Dinner & Breakfast. Only Veg.", securityDeposit: 3000, petsAllowed: true, amenities: ["Private Pool", "White & Blue Interiors", "Smart TV", "AC"], travelInfo: "Auto/cab available from Karjat station ₹400-500. 30-40 mins.", mapLink: "https://maps.app.goo.gl/2NEib4Vz9raNqLY5A" },
    { name: "Bamboosa", slug: "bamboosa", type: "Bali-Inspired 2 King Bedroom Villa", rating: "5.0 (201 reviews)", location: "Karjat, Maharashtra", checkIn: "2:00 PM", checkOut: "10:00 AM", pricing: { weekday: 10500, weekend: 11500, prime: 13000 }, extraPerson: 2000, kidsCharges: 1000, foodPolicy: "Meals Included — Lunch, Dinner & Breakfast. Only Veg.", securityDeposit: 3000, petsAllowed: true, amenities: ["Private Pool", "Spacious Living Room", "Bali-Inspired Interiors", "2 Bedrooms", "AC", "Smart TV"], travelInfo: "Auto/cab available from Karjat station ₹400-500. 30-40 mins.", mapLink: "https://maps.app.goo.gl/2NEib4Vz9raNqLY5A" },
    { name: "Cypress", slug: "cypress", type: "Elevated Treehouse-Style Villa", rating: "4.8 (342 reviews)", location: "Karjat, Maharashtra", checkIn: "2:00 PM", checkOut: "10:00 AM", pricing: { weekday: 5500, weekend: 6500, prime: 6500 }, extraPerson: 2000, kidsCharges: 1000, foodPolicy: "Meals Included — Lunch, Dinner & Breakfast. Only Veg.", securityDeposit: 3000, petsAllowed: true, amenities: ["Glass-Bottom Pool", "Mountain Deck", "Treehouse Style", "Smart TV", "AC"], travelInfo: "Auto/cab available from Karjat station ₹400-500. 30-40 mins.", mapLink: "https://maps.app.goo.gl/2NEib4Vz9raNqLY5A" },
    { name: "Amara Farms", slug: "amara-farms", type: "Pure Veg Farmhouse (Couple & Family Rooms)", rating: "4.9 (New)", location: "Anand Wadi, Next to Kothimbe Village, Karjat", checkIn: "1:00 PM", checkOut: "10:00 AM", pricing: { weekday: 1200, weekend: 1800, prime: null }, extraPerson: 1200, kidsCharges: 800, foodPolicy: "Pure Veg property. All rates without food. Ala carte food available at venue.", securityDeposit: 2000, petsAllowed: true, amenities: ["Common Pool", "Cricket Pitch", "Badminton & Volleyball", "Rain Dance & Sound System", "Swings", "Inverter Backup"], travelInfo: "Auto available from Karjat station ₹450-500 via Ashok (+91 89837 36999).", mapLink: "" },
];

const BACK_TO_MENU = { label: "🏠 Main Menu", value: "main" };
const PAYMENT_WARNING = "\n\n⚠️ Booking Notice: Payments can only be made securely through our website.";

function buildPropertyNodes(): Record<string, MenuNode> {
    const nodes: Record<string, MenuNode> = {};
    for (const p of properties) {
        const k = p.slug;
        nodes[`${k}_details`] = {
            message:
                `🏡 ${p.name}\n${p.type}\n\n` +
                `💰 Stay Pricing: (Excl. GST)\n` +
                `  • Mon-Thu: ${fmt(p.pricing.weekday)} + 5% GST\n` +
                (p.pricing.prime && p.pricing.prime !== p.pricing.weekend
                    ? `  • Fri/Sun: ${fmt(p.pricing.weekend)} + 5% GST\n  • Saturday: ${fmt(p.pricing.prime)} + 5% GST\n`
                    : `  • Fri/Sat/Sun: ${fmt(p.pricing.weekend)} + 5% GST\n`) +
                (p.extraPerson ? `  • Extra Adult: ${fmt(p.extraPerson)} + 5% GST\n` : "") +
                (p.kidsCharges ? `  • Kids (5-12 yrs): ${fmt(p.kidsCharges)} + 5% GST\n` : "") +
                `\n🕒 Check-in: ${p.checkIn} | Check-out: ${p.checkOut}\n` +
                `🍽️ Food: ${p.foodPolicy}\n` +
                `🐾 Pets: ${p.petsAllowed ? "Allowed ✅ (₹600 extra)" : "Not Allowed ❌"}\n` +
                `💵 Security Deposit: ${fmt(p.securityDeposit)}\n` +
                `✨ Amenities: ${p.amenities.join(", ")}` +
                PAYMENT_WARNING,
            options: [
                { label: "📅 Check Availability", value: `${k}_book` },
                { label: "👤 Talk to Human", value: "human" },
                BACK_TO_MENU,
            ],
        };
        nodes[`${k}_book`] = {
            message: `📅 Check Availability & Book ${p.name}\n\nYou can check availability and book directly from our Staycation section on this website.\n\nNavigate to: Staycation → ${p.name}` + PAYMENT_WARNING,
            options: [{ label: "📋 Full Details", value: `${k}_details` }, BACK_TO_MENU],
        };
    }
    return nodes;
}

const menuTree: Record<string, MenuNode> = {
    /* ── STAYCATION BOT ── */
    staycation_main: {
        message: "👋 Welcome to Galaxia Staycations!\n\nExplore our luxury villas in Karjat. Choose a category below:",
        options: [
            { label: "💰 Budget Stays", value: "budget_properties" },
            { label: "✨ Premium Stays", value: "premium_properties" },
            { label: "ℹ️ More Info & FAQs", value: "staycation_more_info" },
        ],
    },
    staycation_more_info: {
        message: "ℹ️ More Information\n\nChoose a topic below:",
        options: [
            { label: "❓ Common Questions", value: "faqs_staycation" },
            { label: "📍 Location & Travel", value: "staycation_location" },
            { label: "📜 Resort Policies", value: "policies" },
            { label: "👤 Talk to a Human", value: "human" },
            BACK_TO_MENU,
        ],
    },
    budget_properties: {
        message: "💰 Budget-Friendly Properties (Under ₹5k)",
        options: [
            { label: "🌿 Amara Farms", value: "amara-farms_details", description: "₹1,200 pp · Pure Veg Farmhouse" },
            { label: "⛰️ Hill View", value: "hill-view_details", description: "1BHK Apt | Common Pool" },
            { label: "🛁 Mount View", value: "mount-view_details", description: "Bathtub in Balcony" },
            { label: "✨ Heavenly Villas", value: "heavenly-villas_details", description: "Studio | Private Indoor Pool" },
            BACK_TO_MENU,
        ],
    },
    premium_properties: {
        message: "✨ Premium Collection (₹5k+ / Themed Villas)",
        options: [
            { label: "🌴 La Paraiso", value: "la-paraiso_details", description: "Premium Private Pool Villa" },
            { label: "🏘️ Amstel Nest", value: "amstel-nest_details", description: "Indoor Pool Cottage (Meals Inc.)" },
            { label: "🎬 Take-1", value: "take-1_details", description: "Bollywood Cinema Theme" },
            { label: "🪵 Alta", value: "alta_details", description: "Rustic Countryside Theme" },
            { label: "🏛️ Santorini", value: "santorini_details", description: "Greece / Mediterranean Theme" },
            { label: "🌴 Bamboosa", value: "bamboosa_details", description: "Bali Inspired 2 BHK Villa" },
            { label: "🌲 Cypress", value: "cypress_details", description: "Machan / Treehouse Theme" },
            BACK_TO_MENU,
        ],
    },
    faqs_staycation: {
        message: "❓ Common Questions\n\nChoose a topic:",
        options: [
            { label: "🍽️ Food Options", value: "faq_food" },
            { label: "⏰ Check-in/out", value: "faq_timings" },
            { label: "🚗 Driver/Staff", value: "faq_staff" },
            { label: "🎵 Music & Parties", value: "faq_party" },
            { label: "🍺 Alcohol Policy", value: "faq_alcohol" },
            { label: "💳 Booking & Payment", value: "faq_booking" },
            { label: "👤 Talk to a Human", value: "human" },
            BACK_TO_MENU,
        ],
    },
    faq_food: { message: "🍽️ Is food available or included?\n\n• Premium Villas: Most themed villas include Breakfast, Lunch & Dinner (Veg Only).\n• Budget Apartments: Not included; society restaurant is 10 steps away.\n• Driver Food: ₹1,000 extra for all meals (Lunch, Dinner & Breakfast).", options: [{ label: "🏡 View Properties", value: "staycation_main" }, BACK_TO_MENU] },
    faq_staff: { message: "🚗 Can our Driver or Staff stay?\n\n• We do not have separate staff quarters inside the villas.\n• Drivers can stay in their cars within the parking area.\n• Food will be provided for them at ₹1,000 per person (includes Lunch, Dinner, and Breakfast).", options: [{ label: "👤 Talk to Human", value: "human" }, BACK_TO_MENU] },
    faq_timings: { message: "⏰ Check-in & Check-out\n\n• Standard Check-in: 1:00 PM / 2:00 PM\n• Standard Check-out: 10:00 AM", options: [BACK_TO_MENU] },
    faq_party: { message: "🎵 Music Policy\n\n• Moderate volume allowed during the day.\n• Loud music after 10 PM must be avoided to respect other guests and neighbors.", options: [BACK_TO_MENU] },
    faq_alcohol: { message: "🍺 Alcohol Policy\n\nAllowed inside private villas. Please maintain a peaceful environment.", options: [BACK_TO_MENU] },
    faq_booking: { message: "💳 How to Book & Pay\n\nAll bookings must be made through galaxiaresorts.com.\n\n⚠️ Payments only via official website.", options: [BACK_TO_MENU] },
    staycation_location: { message: "📍 How to Reach Galaxia Resorts\n\n📌 Google Map Links:\n• Ambrose Villas: maps.app.goo.gl/2NEib4Vz9raNqLY5A\n• Amstel Nest: maps.app.goo.gl/RuZGUE9qZTcz7w3S7\n• La Paraiso: maps.app.goo.gl/EsM9k4zGxDTbSufMA\n• Hill View/Mount View: maps.app.goo.gl/yYBcjkewtYMNXPmY9\n\n🚂 Nearest Station: Karjat (30-40 mins via auto/cab).\n🚗 From Mumbai: ~2 hours via Mumbai-Pune Expressway.", options: [BACK_TO_MENU] },
    policies: { message: "📜 Resort Policies", options: [{ label: "❌ Cancellation", value: "policy_cancellation" }, { label: "❤️ Couples Policy", value: "policy_couples" }, { label: "🐾 Pet Policy", value: "policy_pets" }, { label: "👤 Talk to Human", value: "human" }, BACK_TO_MENU] },
    policy_cancellation: { message: "❌ Cancellation & Refund\n\nAll bookings are Non-Refundable and Non-Transferable.", options: [BACK_TO_MENU] },
    policy_pets: { message: "🐾 Pets Policy\n\n✅ Pets Allowed: Hill View, Mount View, Heavenly Villas, La Paraiso, Ambrose villas.\n💰 Cost: ₹600 extra per pet.\n❌ Not Allowed: Amstel Nest.", options: [BACK_TO_MENU] },
    policy_couples: { message: "❤️ Couples Policy\n\nUnmarried couples welcome with valid gov ID (18+).", options: [BACK_TO_MENU] },


    /* ── CELEBRATION / DIGITAL DIARIES BOT ── */
    celebration_main: {
        message: "🎬 Welcome to Digital Diaries!\n\nPremium private cinema screenings in Wadala.",
        options: [
            { label: "🎥 Movie Time", value: "movie_time" },
            { label: "🎉 Celebration Packs", value: "deco_screens" },
            { label: "❓ FAQs & Support", value: "faqs_celebration" },
        ],
    },
    movie_time: {
        message: "🎥 Movie Time – Private Screening\n\nChoose from our unique themed screens:",
        options: [
            { label: "🏖️ Sandy Screen", value: "screen_sandy", description: "Beach theme" },
            { label: "💕 Cine Love", value: "screen_cinelove", description: "Romantic theme" },
            { label: "🚗 Park N Watch", value: "screen_parknwatch", description: "Car theme" },
            { label: "🏛️ Love Nest", value: "screen_baywatch", description: "Greece theme" },
            BACK_TO_MENU,
        ],
    },
    screen_sandy: { message: "🎭 Sandy Screen (Beach Theme)\n\n💰 Movie Time Only (for 2 people):\n• 1 Hour: ₹999\n• 2 Hours: ₹1,500\n• 3 Hours: ₹2,500\n\n✨ Includes:\n• Private Screening\n• Dry Snacks & Popcorn\n• Juice, Chocolates & Water\n\n➕ Optional Add-ons (₹400 each):\n• Cake (250g)\n• Balloons Decoration\n• LED Message Tag\n\n🚻 Extra Person: ₹300\n🔒 No CCTV | 🆔 ID Proof Mandatory.", options: [{ label: "📅 Book Now", value: "book_movietime" }, BACK_TO_MENU] },
    screen_cinelove: { message: "🎭 Cine Love (Romantic Theme)\n\n💰 Movie Time Only (for 2 people):\n• 1 Hour: ₹999\n• 2 Hours: ₹1,500\n• 3 Hours: ₹2,500\n\n✨ Includes:\n• Private Screening\n• Dry Snacks & Popcorn\n• Juice, Chocolates & Water\n\n➕ Optional Add-ons (₹400 each):\n• Cake (250g)\n• Balloons Decoration\n• LED Message Tag\n\n🚻 Extra Person: ₹300\n🔒 No CCTV | 🆔 ID Proof Mandatory.", options: [{ label: "📅 Book Now", value: "book_movietime" }, BACK_TO_MENU] },
    screen_parknwatch: { message: "🎭 Park N Watch (Car Theme)\n\n💰 Movie Time Only (for 2 people):\n• 1 Hour: ₹999\n• 2 Hours: ₹1,500\n• 3 Hours: ₹2,500\n\n✨ Includes:\n• Private Screening\n• Dry Snacks & Popcorn\n• Juice, Chocolates & Water\n\n➕ Optional Add-ons (₹400 each):\n• Cake (250g)\n• Balloons Decoration\n• LED Message Tag\n\n🚻 Extra Person: ₹300\n🔒 No CCTV | 🆔 ID Proof Mandatory.", options: [{ label: "📅 Book Now", value: "book_movietime" }, BACK_TO_MENU] },
    screen_baywatch: { message: "🎭 Love Nest (Greece Theme)\n\n💰 Movie Time Only (for 2 people):\n• 1 Hour: ₹999\n• 2 Hours: ₹1,500\n• 3 Hours: ₹2,500\n\n✨ Includes:\n• Private Screening\n• Dry Snacks & Popcorn\n• Juice, Chocolates & Water\n\n➕ Optional Add-ons (₹400 each):\n• Cake (250g)\n• Balloons Decoration\n• LED Message Tag\n\n🚻 Extra Person: ₹300\n🔒 No CCTV | 🆔 ID Proof Mandatory.", options: [{ label: "📅 Book Now", value: "book_movietime" }, BACK_TO_MENU] },
    deco_screens: {
        message: "🎉 Celebration Packs\n\nChoose a screen for your special occasion:",
        options: [
            { label: "💕 Cine Love", value: "deco_cinelove", description: "Romantic theme" },
            { label: "🏖️ Sandy Screen", value: "deco_sandy", description: "Beach theme" },
            { label: "🚗 Park N Watch", value: "deco_parknwatch", description: "Car theme" },
            { label: "🏛️ Love Nest", value: "deco_baywatch", description: "Greece theme" },
            BACK_TO_MENU,
        ],
    },
    deco_cinelove: { message: "🎉 Cine Love (Romantic Theme)\nBirthday/Anniversary Celebration Package\n\n💰 Price: ₹2,950 (for 2 people)\n\n✨ Includes:\n• Private Screening (2 Hours)\n• Cake (250g)\n• LED Message Tag\n• Heart-lit Pathway\n• Fog & Candle Effect\n• Dry Snacks, Popcorn, Juice & Water\n\n🔒 No CCTV | 🆔 ID Proof Mandatory.", options: [{ label: "📅 Book Now", value: "book_deco" }, BACK_TO_MENU] },
    deco_sandy: { message: "🎉 Sandy Screen (Beach Theme)\nBirthday/Anniversary Celebration Package\n\n💰 Price: ₹2,950 (for 2 people)\n\n✨ Includes:\n• Private Screening (2 Hours)\n• Cake (250g)\n• LED Message Tag\n• Heart-lit Pathway\n• Fog & Candle Effect\n• Dry Snacks, Popcorn, Juice & Water\n\n🔒 No CCTV | 🆔 ID Proof Mandatory.", options: [{ label: "📅 Book Now", value: "book_deco" }, BACK_TO_MENU] },
    deco_parknwatch: { message: "🎉 Park N Watch (Car Theme)\nBirthday/Anniversary Celebration Package\n\n💰 Price: ₹2,950 (for 2 people)\n\n✨ Includes:\n• Private Screening (2 Hours)\n• Cake (250g)\n• LED Message Tag\n• Heart-lit Pathway\n• Fog & Candle Effect\n• Dry Snacks, Popcorn, Juice & Water\n\n🔒 No CCTV | 🆔 ID Proof Mandatory.", options: [{ label: "📅 Book Now", value: "book_deco" }, BACK_TO_MENU] },
    deco_baywatch: { message: "🎉 Love Nest (Greece Theme)\nBirthday/Anniversary Celebration Package\n\n💰 Price: ₹2,950 (for 2 people)\n\n✨ Includes:\n• Private Screening (2 Hours)\n• Cake (250g)\n• LED Message Tag\n• Heart-lit Pathway\n• Fog & Candle Effect\n• Dry Snacks, Popcorn, Juice & Water\n\n🔒 No CCTV | 🆔 ID Proof Mandatory.", options: [{ label: "📅 Book Now", value: "book_deco" }, BACK_TO_MENU] },
    book_movietime: { message: "📅 Book Movie Time Only\n\nYou can book directly from our Celebration section on this website.\n\nNavigate to: Celebration → Movie Time" + PAYMENT_WARNING, options: [BACK_TO_MENU] },
    book_deco: { message: "📅 Book Celebration Pack\n\nYou can book directly from our Celebration section on this website.\n\nNavigate to: Celebration → Celebration Pack" + PAYMENT_WARNING, options: [BACK_TO_MENU] },
    faqs_celebration: { message: "❓ Frequently Asked Questions", options: [{ label: "🥣 Add-ons & People", value: "faq_cel_food" }, { label: "🔒 Privacy & CCTV", value: "faq_cel_privacy" }, { label: "⏰ Timings & Rules", value: "faq_cel_rules" }, { label: "👤 Talk to a Human", value: "human" }, BACK_TO_MENU] },
    faq_cel_food: { message: "🍽️ Add-ons & Extra People\n\n• Optional Add-ons (₹400 each): Extra Cake (250g), Balloons Decoration, or LED Message Tag.\n• Note: Add-ons are specifically for 'Movie Time Only' bookings.\n• Extra Person: ₹300 per head.", options: [BACK_TO_MENU] },
    faq_cel_privacy: { message: "🔒 Privacy & Safety\n\n• Your privacy is our priority.\n• Strictly No CCTV inside any screening rooms.\n• You have complete privacy for your event.", options: [BACK_TO_MENU] },
    faq_cel_rules: { message: "⏰ Timings & Rules\n\n• Slots are fixed as per your booking.\n• ID Proof is Mandatory for all guests.\n• Valid government ID (18+) required.", options: [BACK_TO_MENU] },
    human: { message: "👤 Talk to a Human\n\nPlease share your phone number and our team will connect with you shortly.", options: [] },
    ...buildPropertyNodes(),
};

/* ═══════════════════════════════════════════════
   CHATBOT COMPONENT
   ═══════════════════════════════════════════════ */

const CELEBRATION_WELCOME =
    "🎬 Welcome to Digital Diaries!\n\nPremium private cinema screenings in Wadala. Ask me about packages, screen slots, availability, add-ons, or bookings!";
const STAYCATION_WELCOME =
    "👋 Welcome to Galaxia Staycations!\n\nI can help with Villa details, live availability, pricing across all Karjat properties, policies & bookings. Ask me anything!";

const CELEBRATION_STARTER_OPTIONS = [
    { label: "🎥 Movie Time", value: "movie_time" },
    { label: "🎉 Celebration Packs", value: "deco_screens" },
    { label: "❓ FAQs & Support", value: "faqs_celebration" },
    { label: "👤 Talk to a Human", value: "human" },
];

const STAYCATION_STARTER_OPTIONS: { label: string; value: string; description?: string }[] = [];

function getVisitorSessionInfo(celebration: boolean) {
    const storageKey = celebration ? "dd_web_chat_session" : "stay_web_chat_session";
    const prefix = celebration ? "web_dd_" : "web_stay_";
    const suffix = celebration ? "_diaries" : "_staycation";
    let sid = typeof window !== "undefined" ? sessionStorage.getItem(storageKey) : null;
    if (!sid) {
        sid = prefix + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
        if (typeof window !== "undefined") {
            sessionStorage.setItem(storageKey, sid);
        }
    }
    const serverId = sid.endsWith(suffix) ? sid : `${sid}${suffix}`;
    return { sid, serverId };
}

export default function FloatingChatbot() {
    const pathname = usePathname();
    const [isOpen, setIsOpen] = useState(false);
    const [mounted, setMounted] = useState(false);
    const [messages, setMessages] = useState<{ role: "bot" | "user"; text: string; link?: string }[]>([]);
    const [currentOptions, setCurrentOptions] = useState<{ label: string; value: string; description?: string }[]>([]);
    const [isTyping, setIsTyping] = useState(false);
    const [hasInit, setHasInit] = useState(false);
    const [waitingForPhone, setWaitingForPhone] = useState(false);
    const [phoneInput, setPhoneInput] = useState("");
    const [phoneSubmitting, setPhoneSubmitting] = useState(false);
    const [webSessionId, setWebSessionId] = useState<string>("");
    const [serverSessionId, setServerSessionId] = useState<string>("");
    const [userInputText, setUserInputText] = useState<string>("");

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const lastSyncedCountRef = useRef<number>(0);
    const inFlightRef = useRef<boolean>(false);
    const initializingRef = useRef<boolean>(false);
    const sessionEpochRef = useRef<number>(0);

    useEffect(() => setMounted(true), []);
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, currentOptions, isTyping]);

    // Determine botType + visibility from pathname
    const isCelebration = pathname?.startsWith("/celebration");
    const isStaycation = pathname?.startsWith("/staycation");
    const isAdmin = pathname?.startsWith("/admin") || pathname?.startsWith("/login");
    const shouldShow = (isCelebration || isStaycation) && !isAdmin;
    const botType = isCelebration ? "celebration" : "staycation";
    const aiBotType = isCelebration ? "digital_diaries" : "staycation";

    // Reset chat & re-bind sessionStorage key when switching between celebration/staycation
    useEffect(() => {
        if (!shouldShow) return;
        sessionEpochRef.current += 1;
        setMessages([]);
        setCurrentOptions([]);
        setHasInit(false);
        setIsOpen(false);
        setWaitingForPhone(false);
        setPhoneInput("");
        setUserInputText("");
        setIsTyping(false);
        lastSyncedCountRef.current = 0;
        inFlightRef.current = false;
        initializingRef.current = false;
        if (typeof window !== "undefined") {
            const { sid, serverId } = getVisitorSessionInfo(!!isCelebration);
            setWebSessionId(sid);
            setServerSessionId(serverId);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [botType, shouldShow]);

    const showWelcome = useCallback((celebration: boolean) => {
        setMessages([{ role: "bot", text: celebration ? CELEBRATION_WELCOME : STAYCATION_WELCOME }]);
        setCurrentOptions(celebration ? CELEBRATION_STARTER_OPTIONS : STAYCATION_STARTER_OPTIONS);
    }, []);

    const hydrateOrInit = useCallback(async () => {
        if (initializingRef.current) return;
        initializingRef.current = true;
        const epoch = sessionEpochRef.current;
        const celebration = !!isCelebration;
        const { sid, serverId } = getVisitorSessionInfo(celebration);
        setWebSessionId(sid);
        setServerSessionId(serverId);
        setIsTyping(true);

        try {
            const res = await fetch(`/bot/api/chats/${encodeURIComponent(serverId)}`);
            if (epoch !== sessionEpochRef.current) return;
            if (res.ok) {
                const data = await res.json();
                if (epoch !== sessionEpochRef.current) return;
                const dbMsgs = Array.isArray(data?.messages) ? data.messages : [];
                if (dbMsgs.length > 0) {
                    lastSyncedCountRef.current = dbMsgs.length;
                    setMessages(
                        dbMsgs.map((m: { role: string; message: string }) => ({
                            role: m.role === "user" ? "user" : "bot",
                            text: m.message,
                        }))
                    );
                    const isHumanActive = !!data.session?.is_human_active;
                    setCurrentOptions(
                        celebration
                            ? isHumanActive
                                ? [BACK_TO_MENU]
                                : CELEBRATION_STARTER_OPTIONS
                            : STAYCATION_STARTER_OPTIONS
                    );
                    return;
                }
            }
            lastSyncedCountRef.current = 0;
            showWelcome(celebration);
        } catch {
            if (epoch !== sessionEpochRef.current) return;
            lastSyncedCountRef.current = 0;
            showWelcome(celebration);
        } finally {
            if (epoch === sessionEpochRef.current) {
                setIsTyping(false);
                initializingRef.current = false;
                setHasInit(true);
            }
        }
    }, [isCelebration, showWelcome]);

    // Live 4-second polling while popup is open so human replies from dashboard appear live
    useEffect(() => {
        if (!isOpen || !hasInit || !serverSessionId || !shouldShow) return;
        const epoch = sessionEpochRef.current;

        const pollMessages = async () => {
            if (initializingRef.current || inFlightRef.current) return;
            try {
                const res = await fetch(`/bot/api/chats/${encodeURIComponent(serverSessionId)}`);
                if (!res.ok || epoch !== sessionEpochRef.current) return;
                const data = await res.json();
                if (epoch !== sessionEpochRef.current) return;
                const dbMsgs = Array.isArray(data?.messages) ? data.messages : [];
                if (dbMsgs.length > lastSyncedCountRef.current) {
                    const newMsgs = dbMsgs
                        .slice(lastSyncedCountRef.current)
                        .map((m: { role: string; message: string }) => ({
                            role: (m.role === "user" ? "user" : "bot") as "user" | "bot",
                            text: m.message,
                        }));
                    lastSyncedCountRef.current = dbMsgs.length;
                    if (newMsgs.length > 0) {
                        setMessages(prev => [...prev, ...newMsgs]);
                    }
                }
            } catch {
                /* silently fail on poll */
            }
        };

        pollMessages();
        const interval = setInterval(pollMessages, 4000);
        return () => clearInterval(interval);
    }, [isOpen, hasInit, serverSessionId, shouldShow]);

    const handleToggle = () => {
        const opening = !isOpen;
        setIsOpen(opening);
        if (opening && !hasInit) {
            hydrateOrInit();
        }
    };

    const sendAiMessage = async (text: string) => {
        if (!text.trim() || isTyping) return;
        const userText = text.trim();
        const epoch = sessionEpochRef.current;
        const celebration = !!isCelebration;
        const activeInfo = webSessionId
            ? { sid: webSessionId, serverId: serverSessionId || `${webSessionId}${celebration ? "_diaries" : "_staycation"}` }
            : getVisitorSessionInfo(celebration);

        if (!webSessionId) setWebSessionId(activeInfo.sid);
        if (!serverSessionId) setServerSessionId(activeInfo.serverId);

        setUserInputText("");
        setMessages(prev => [...prev, { role: "user", text: userText }]);
        setCurrentOptions([]);
        setIsTyping(true);
        inFlightRef.current = true;

        try {
            const res = await fetch("/bot/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    user: activeInfo.sid,
                    message: userText,
                    botType: aiBotType,
                }),
            });

            if (epoch !== sessionEpochRef.current) return;

            if (res.ok) {
                const data = await res.json();
                if (epoch !== sessionEpochRef.current) return;
                if (data.sessionId && data.sessionId !== serverSessionId) {
                    setServerSessionId(data.sessionId);
                }
                setIsTyping(false);

                if (data.humanModeSkipped) {
                    // Human mode is active — user message was saved on server; admin will reply live
                    lastSyncedCountRef.current += 1;
                    setCurrentOptions([]);
                } else {
                    const replyText = data.message || "Thank you for reaching out!";
                    lastSyncedCountRef.current += 2;
                    setMessages(prev => [...prev, { role: "bot", text: replyText }]);

                    if (celebration) {
                        if (replyText.includes("Human mode") || replyText.includes("connect with you shortly")) {
                            setCurrentOptions([BACK_TO_MENU]);
                        } else {
                            setCurrentOptions(CELEBRATION_STARTER_OPTIONS);
                        }
                    } else {
                        setCurrentOptions([]);
                    }
                }
            } else {
                setIsTyping(false);
                setMessages(prev => [...prev, { role: "bot", text: "Something went wrong. Please try again." }]);
            }
        } catch (err) {
            if (epoch !== sessionEpochRef.current) return;
            console.error("Failed to send AI message:", err);
            setIsTyping(false);
            setMessages(prev => [...prev, { role: "bot", text: "Connection error. Please check your internet connection." }]);
        } finally {
            if (epoch === sessionEpochRef.current) {
                inFlightRef.current = false;
            }
        }
    };

    const handleOptionClick = (opt: { label: string; value: string }) => {
        if (opt.value === "human") {
            setWaitingForPhone(true);
            setMessages(prev => [
                ...prev,
                { role: "user", text: opt.label },
                { role: "bot", text: "👤 Talk to a Human\n\nPlease share your phone number and our team will connect with you shortly." },
            ]);
            setCurrentOptions([]);
            return;
        }

        if (opt.value === "main") {
            setWaitingForPhone(false);
            setMessages(prev => [
                ...prev,
                { role: "user", text: opt.label },
                { role: "bot", text: isCelebration ? CELEBRATION_WELCOME : STAYCATION_WELCOME },
            ]);
            setCurrentOptions(isCelebration ? CELEBRATION_STARTER_OPTIONS : STAYCATION_STARTER_OPTIONS);
            return;
        }

        sendAiMessage(opt.label);
    };

    const handlePhoneSubmit = async () => {
        const cleaned = phoneInput.replace(/\s+/g, "");
        if (cleaned.length < 10 || phoneSubmitting) return;

        const epoch = sessionEpochRef.current;
        const celebration = !!isCelebration;
        const activeInfo = webSessionId
            ? { sid: webSessionId, serverId: serverSessionId || `${webSessionId}${celebration ? "_diaries" : "_staycation"}` }
            : getVisitorSessionInfo(celebration);

        if (!webSessionId) setWebSessionId(activeInfo.sid);
        if (!serverSessionId) setServerSessionId(activeInfo.serverId);

        setPhoneSubmitting(true);
        setMessages(prev => [...prev, { role: "user", text: cleaned }]);
        setWaitingForPhone(false);
        setPhoneInput("");
        setIsTyping(true);
        inFlightRef.current = true;

        let confirmText = "✅ Thank you! Our team will connect with you shortly.";
        try {
            const res = await fetch("/bot/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    user: activeInfo.sid,
                    message: cleaned,
                    botType: aiBotType,
                    action: "human_escalate",
                    phone: cleaned,
                }),
            });
            if (res.ok && epoch === sessionEpochRef.current) {
                const data = await res.json();
                if (data.sessionId && data.sessionId !== serverSessionId) {
                    setServerSessionId(data.sessionId);
                }
                if (data.message) confirmText = data.message;
                lastSyncedCountRef.current += 2;
            }
        } catch {
            /* keep optimistic confirmation */
        } finally {
            if (epoch === sessionEpochRef.current) {
                inFlightRef.current = false;
                setPhoneSubmitting(false);
                setIsTyping(false);
                setMessages(prev => [...prev, { role: "bot", text: confirmText }]);
                setCurrentOptions(celebration ? [BACK_TO_MENU] : []);
            }
        }
    };

    if (!shouldShow || !mounted) return null;

    const headerTitle = isCelebration ? "Digital Diaries" : "Galaxia Staycations";
    const headerSubtitle = "Always online";

    return (
        <>
            {/* Chat window */}
            {isOpen && (
                <div className="fixed bottom-24 right-4 sm:right-6 z-[70] w-[min(380px,calc(100vw-2rem))] max-h-[75dvh] rounded-2xl shadow-2xl border border-[#2a2a2a] flex flex-col overflow-hidden bg-[#f5f7f9]"
                    style={{ animation: "chatFadeIn 0.25s ease-out" }}>
                    {/* Header */}
                    <div className="bg-[#1A1A1A] px-5 py-4 flex items-center justify-between shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-[#d4af37] flex items-center justify-center text-[#1A1A1A] font-bold text-lg">G</div>
                            <div>
                                <p className="text-white font-semibold text-[15px] leading-tight">{headerTitle}</p>
                                <p className="text-[#888] text-[11px]">{headerSubtitle}</p>
                            </div>
                        </div>
                        <button onClick={() => setIsOpen(false)} className="text-white/60 hover:text-white transition-colors p-1">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                    </div>

                    {/* Messages area */}
                    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[#E5DDD5]" style={{ minHeight: isStaycation ? 260 : 200, maxHeight: isStaycation ? "58dvh" : "50dvh" }}>
                        {messages.map((msg, i) => (
                            <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                                <div className={`relative max-w-[85%] px-3.5 py-2 text-[13.5px] leading-[1.4] shadow-sm whitespace-pre-wrap
                                    ${msg.role === "user"
                                        ? "bg-[#dcf8c6] text-[#111b21] rounded-xl rounded-tr-none"
                                        : "bg-white text-[#111b21] rounded-xl rounded-tl-none"}`}
                                >
                                    {msg.text}
                                </div>
                            </div>
                        ))}
                        {isTyping && (
                            <div className="flex justify-start">
                                <div className="bg-white px-4 py-3 rounded-xl rounded-tl-none shadow-sm flex gap-1">
                                    <span className="w-1.5 h-1.5 bg-[#aaa] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                                    <span className="w-1.5 h-1.5 bg-[#aaa] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                                    <span className="w-1.5 h-1.5 bg-[#aaa] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* Options buttons (Celebration only — Staycation is pure conversational AI) */}
                    {isCelebration && currentOptions.length > 0 && !waitingForPhone && (
                        <div className="bg-white border-t border-[#eaeaea] px-4 py-3 flex flex-col gap-2 max-h-[40%] overflow-y-auto shrink-0">
                            {currentOptions.map((opt, i) => (
                                <button
                                    key={i}
                                    onClick={() => handleOptionClick(opt)}
                                    className="w-full text-left bg-[#f8f9fa] border border-[#e0e0e0] rounded-lg px-4 py-3 text-sm font-medium text-[#222] hover:bg-[#f0f0f0] hover:border-[#d4af37] transition-all active:scale-[0.98]"
                                >
                                    <span className="font-semibold">{opt.label}</span>
                                    {opt.description && (
                                        <span className="block text-xs text-[#666] mt-0.5">{opt.description}</span>
                                    )}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Text input for AI Chat on Digital Diaries & Staycation */}
                    {(isCelebration || isStaycation) && !waitingForPhone && (
                        <div className="bg-white border-t border-[#eaeaea] px-3 py-2.5 shrink-0 flex items-center gap-2">
                            <input
                                type="text"
                                value={userInputText}
                                onChange={e => setUserInputText(e.target.value)}
                                onKeyDown={e => e.key === "Enter" && sendAiMessage(userInputText)}
                                placeholder="Type a message or question..."
                                className="flex-1 border border-[#e0e0e0] rounded-xl px-3.5 py-2 text-xs text-[#222] outline-none focus:border-[#d4af37] transition-colors"
                            />
                            <button
                                onClick={() => sendAiMessage(userInputText)}
                                disabled={!userInputText.trim() || isTyping}
                                className="bg-[#d4af37] text-white p-2 rounded-xl text-xs font-semibold disabled:opacity-40 hover:bg-[#c29f30] transition-colors shrink-0 flex items-center justify-center"
                                title="Send Message"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
                            </button>
                        </div>
                    )}

                    {/* Phone input for Talk to Human */}
                    {waitingForPhone && (
                        <div className="bg-white border-t border-[#eaeaea] px-4 py-3 shrink-0">
                            <div className="flex gap-2">
                                <input
                                    type="tel"
                                    value={phoneInput}
                                    onChange={e => setPhoneInput(e.target.value)}
                                    onKeyDown={e => e.key === "Enter" && handlePhoneSubmit()}
                                    placeholder="Enter your phone number"
                                    className="flex-1 border border-[#e0e0e0] rounded-lg px-3 py-2.5 text-sm text-[#222] outline-none focus:border-[#d4af37] transition-colors"
                                    disabled={phoneSubmitting}
                                    autoFocus
                                />
                                <button
                                    onClick={handlePhoneSubmit}
                                    disabled={phoneInput.replace(/\s+/g, "").length < 10 || phoneSubmitting}
                                    className="bg-[#d4af37] text-white px-4 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-40 hover:bg-[#c29f30] transition-colors"
                                >
                                    {phoneSubmitting ? "..." : "Send"}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Floating support button */}
            <button
                onClick={handleToggle}
                className={`fixed bottom-6 right-4 sm:right-6 z-[70] w-14 h-14 rounded-full shadow-lg flex items-center justify-center transition-all duration-300 ${isOpen
                    ? "bg-[#333] text-white"
                    : "bg-gradient-to-br from-[#1A1A1A] to-[#333] text-white hover:shadow-[0_8px_25px_rgba(0,0,0,0.3)] hover:scale-105"
                }`}
            >
                {isOpen ? (
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                ) : (
                    /* Support / Chat bubble icon */
                    <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/></svg>
                )}
            </button>

            <style jsx global>{`
                @keyframes chatFadeIn {
                    from { opacity: 0; transform: translateY(16px); }
                    to { opacity: 1; transform: translateY(0); }
                }
            `}</style>
        </>
    );
}
