export interface PropertyData {
    id: string;
    name: string;
    subtitle: string;
    type: "standalone" | "resort";
    description: string;
    longDescription: string;
    images: string[];
    checkIn: string;
    checkOut: string;
    pricing: {
        weekday: { price: string; persons: string };
        weekend: { price: string; persons: string };
        saturday?: { price: string; persons: string };
        primeDates?: string;
        dateOverrides?: Record<string, number>;
        extraAdult: string;
        kidsCharge: string;
        special?: { label: string; price: string }[];
    };
    gstPercent: number;
    securityDeposit: string;
    securityRefund: string;
    bookingPolicy: string;
    petsAllowed?: boolean;
    maxPersons: number;
    maxAdults?: number;
    maxKids?: number;
    foodPolicy: {
        included: boolean;
        details: string;
        type: string;
        menuFile?: string;
    };
    amenities: { icon: string; name: string }[];
    configuration: string[];
    facilities: {
        category: string;
        icon: string;
        items: string[];
    }[];
    instagram?: string;
    googleMap?: string;
    googleMapSrc?: string;
    location: string;
    activities?: { title: string; description: string; image: string; icon?: string }[];
    subProperties?: {
        id: string;
        entryDbId?: number;
        name: string;
        theme: string;
        description: string;
        image: string;
        maxPersons?: number;
        maxAdults?: number;
        maxKids?: number;
        configuration?: string[];
        pricing?: {
            weekday: { price: string; persons: string };
            weekday4Ppl?: { price: string; persons: string };
            weekend: { price: string; persons: string };
            weekend4Ppl?: { price: string; persons: string };
            saturday?: { price: string; persons: string };
            primeDates?: string;
            dateOverrides?: Record<string, number>;
        };
    }[];
}



export const properties: Record<string, PropertyData> = {
    ambrose: {
        id: "ambrose",
        name: "Ambrose",
        subtitle: "Themed Villa Resort",
        type: "resort",
        description: "Five exquisitely themed villas — Bollywood, Rustic, Greek, Bali, and Machan — each with a private pool.",
        longDescription:
            "Ambrose is where imagination meets luxury. This extraordinary resort features five uniquely themed villas, each designed to transport you to a different world. From the dramatic flair of Bollywood's TAKE-1 to the serene whites of Santorini, the earthy charm of Alta, the tropical grandeur of Bamboosa, and the elevated magic of Cypress's machan — every stay is a new story. All villas include private pools, garden seating, and delicious vegetarian meals.",
        images: [],
        checkIn: "1:00 PM",
        checkOut: "10:00 AM",
        pricing: {
            weekday: { price: "5,500", persons: "2 with meals" },
            weekend: { price: "6,500", persons: "2 with meals" },
            extraAdult: "2,000",
            kidsCharge: "1,000 (5–12 yrs)",
        },
        gstPercent: 5,
        securityDeposit: "3,000",
        securityRefund: "Refund within 24 hours",
        bookingPolicy: "80% payable online at booking · 20% payable at the venue",
        petsAllowed: true,
        maxPersons: 8,
        maxAdults: 6,
        maxKids: 4,
        foodPolicy: {
            included: true,
            details: "Meals Included — Lunch, Dinner & Breakfast. Only Veg.",
            type: "Veg Only",
            menuFile: "/menus/ambrose-amstel-menu.jpeg",
        },
        amenities: [
            { icon: "bed", name: "King Bedroom" },
            { icon: "sofa", name: "Sofa Cum Bed Room" },
            { icon: "bath", name: "2 Washrooms" },
            { icon: "swim", name: "Private Pool" },
            { icon: "tree", name: "Garden Seating" },
            { icon: "snowflake", name: "2 AC" },
            { icon: "tv", name: "Smart TV" },
            { icon: "food", name: "Meals Included" },
            { icon: "sparkles", name: "Celebrations Indoor and Outdoor" },
            { icon: "bath", name: "Mud Bath" },
        ],
        configuration: [
            "1 King Bedroom",
            "1 Sofa Cum Bed Room",
            "2 Washrooms",
            "Private Pool",
            "Garden Seating",
            "2 AC",
            "Smart TV",
            "Meals Included",
            "Celebrations Indoor and Outdoor",
            "Mud Bath",
        ],
        facilities: [
            {
                category: "Accommodation",
                icon: "home",
                items: ["5 Themed Villas", "King Size Beds", "Sofa Cum Beds", "2 Washrooms"],
            },
            {
                category: "Dining",
                icon: "food",
                items: ["Breakfast Included", "Lunch Included", "Dinner Included", "Veg Only"],
            },
            {
                category: "Pool & Outdoors",
                icon: "swim",
                items: ["Private Pool per Villa", "Garden Seating", "Mountain Views", "Nature Trails"],
            },
            {
                category: "Comfort",
                icon: "snowflake",
                items: ["2 AC per Villa", "Smart TV", "Themed Interiors", "Premium Bedding"],
            },
        ],
        activities: [
            {
                title: "Themed Villa Experience",
                description: "Each villa transports you to a different world — Bollywood, Greek, Bali, and more.",
                image: "",
            },
            {
                title: "Private Pool Retreat",
                description: "Every villa comes with its own private pool for an exclusive swimming experience.",
                image: "",
            },
            {
                title: "Culinary Journey",
                description: "All meals included — enjoy delicious vegetarian cuisine throughout your stay.",
                image: "",
            },
            {
                title: "Celebrations (Indoor & Outdoor)",
                description: "Make birthdays, anniversaries, and milestones unforgettable with bespoke indoor and outdoor decor setups.",
                image: "",
            },
            {
                title: "Mud Bath Experience",
                description: "Rejuvenate with a therapeutic mud bath session designed to relax and revitalize. ₹1,500 for 1 person, ₹2,000 for 2 people (1 hour).",
                image: "",
            },
        ],
        subProperties: [
            {
                id: "take-1",
                name: "TAKE-1",
                theme: "Bollywood Theme",
                description: "Film-inspired interiors with vibrant dramatic decor that celebrates Indian cinema.",
                image: "",
                configuration: ["1 King Bedroom", "1 Sofa Cum Bed Room", "2 Washrooms", "Private Pool", "Garden Seating", "2 AC", "Smart TV", "Celebrations Indoor and Outdoor", "Mud Bath"],
                maxPersons: 8,
                maxAdults: 6,
                maxKids: 4,
                pricing: {
                    weekday: { price: "5,500", persons: "2 with meals" },
                    weekday4Ppl: { price: "9,500", persons: "4 with meals" },
                    weekend: { price: "10,500", persons: "4 with meals" },
                    saturday: { price: "12,500", persons: "4 with meals" },
                    dateOverrides: { "2026-11-08": 12500, "2026-11-09": 12500, "2026-11-10": 12500, "2026-11-11": 12500, "2026-11-12": 12500, "2026-11-13": 12500, "2026-12-31": 20000 },
                },
            },
            {
                id: "alta",
                name: "ALTA",
                theme: "Rustic Theme",
                description: "Earthy wooden textures with countryside aesthetics for a grounded, cozy escape.",
                image: "",
                configuration: ["2 King Size Beds", "2 Washrooms", "Private Pool", "Garden Seating", "2 AC", "Smart TV", "Celebrations Indoor and Outdoor", "Mud Bath"],
                maxPersons: 8,
                maxAdults: 6,
                maxKids: 4,
                pricing: {
                    weekday: { price: "5,500", persons: "2 with meals" },
                    weekday4Ppl: { price: "9,500", persons: "4 with meals" },
                    weekend: { price: "10,500", persons: "4 with meals" },
                    saturday: { price: "12,500", persons: "4 with meals" },
                    dateOverrides: { "2026-11-08": 12500, "2026-11-09": 12500, "2026-11-10": 12500, "2026-11-11": 12500, "2026-11-12": 12500, "2026-11-13": 12500, "2026-12-31": 20000 },
                },
            },
            {
                id: "santorini",
                name: "SANTORINI",
                theme: "Greek Inspired Theme",
                description: "White & blue Mediterranean-style interiors that bring Santorini to Karjat.",
                image: "",
                configuration: ["1 King Size Bed", "1 Queen Size Bed", "2 Washrooms", "Private Pool", "Garden Seating", "2 AC", "Smart TV", "Celebrations Indoor and Outdoor", "Mud Bath"],
                maxPersons: 8,
                maxAdults: 6,
                maxKids: 4,
                pricing: {
                    weekday: { price: "5,500", persons: "2 with meals" },
                    weekday4Ppl: { price: "9,500", persons: "4 with meals" },
                    weekend: { price: "10,500", persons: "4 with meals" },
                    saturday: { price: "12,500", persons: "4 with meals" },
                    dateOverrides: { "2026-11-08": 12500, "2026-11-09": 12500, "2026-11-10": 12500, "2026-11-11": 12500, "2026-11-12": 12500, "2026-11-13": 12500, "2026-12-31": 20000 },
                },
            },
            {
                id: "bamboosa",
                name: "BAMBOOSA",
                theme: "Bali Theme (Premium)",
                description: "Premium villa with 2 king bedrooms, spacious living room, and tropical Bali-inspired interiors.",
                image: "",
                configuration: ["2 King Bedrooms", "Spacious Living Room", "4 Bathrooms", "4 AC", "Private Pool", "Garden Seating", "Celebrations Indoor and Outdoor", "Mud Bath"],
                maxPersons: 12,
                maxAdults: 10,
                maxKids: 5,
                pricing: {
                    weekday: { price: "10,500", persons: "4 with meals" },
                    weekend: { price: "11,500", persons: "4 with meals" },
                    saturday: { price: "13,000", persons: "4 with meals" },
                    dateOverrides: { "2026-11-08": 13000, "2026-11-09": 13000, "2026-11-10": 13000, "2026-11-11": 13000, "2026-11-12": 13000, "2026-11-13": 13000, "2026-12-31": 26000 },
                },
            },
            {
                id: "cypress",
                name: "CYPRESS",
                theme: "Machan Theme",
                description: "Elevated treehouse-style villa with a glass-bottom pool view and mountain deck.",
                image: "",
                configuration: ["1 Queen Bedroom", "Glass Bottom Pool View", "Private Pool", "Kids Sleeping Area", "Mountain Deck", "Celebrations Indoor and Outdoor", "Mud Bath"],
                maxPersons: 4,
                maxAdults: 3,
                maxKids: 1,
                pricing: {
                    weekday: { price: "5,500", persons: "2 with meals" },
                    weekend: { price: "6,500", persons: "2 with meals" },
                    saturday: { price: "6,500", persons: "2 with meals" },
                    dateOverrides: { "2026-11-08": 6500, "2026-11-09": 6500, "2026-11-10": 6500, "2026-11-11": 6500, "2026-11-12": 6500, "2026-11-13": 6500, "2026-12-31": 13000 },
                },
            },
        ],
        instagram: "https://instagram.com/ambrose_villas",
        googleMapSrc: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d4681.38095862043!2d73.4718958!3d18.992673399999997!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bdd57105ba96147%3A0x164ca3cb8874bed2!2sAmbrose!5e1!3m2!1sen!2sin!4v1774188490076!5m2!1sen!2sin",
        location: "Karjat, Maharashtra, India",
    },
    "amstel-nest": {
        id: "amstel-nest",
        name: "Amstel Nest",
        subtitle: "Mini Amsterdam — Indoor Pool Cottages",
        type: "resort",
        description: "15 unique cottages inspired by Amsterdam, each with a private indoor pool. Meals included.",
        longDescription:
            "Welcome to Amstel Nest — a slice of Amsterdam in the heart of Karjat. This one-of-a-kind resort features 15 charming cottages, each equipped with its own private indoor pool. But the experience goes far beyond just swimming — enjoy the gaming zone with pool tables and table tennis, go boating on the lake, and savor delicious vegetarian meals included in your stay. One special cottage offers extra space with 2 double beds for larger groups.",
        images: [],
        checkIn: "1:00 PM",
        checkOut: "10:00 AM",
        pricing: {
            weekday: { price: "4,950", persons: "2 persons with meals" },
            weekend: { price: "5,950", persons: "2 persons with meals" },
            saturday: { price: "6,950", persons: "2 persons with meals" },
            extraAdult: "2,000",
            kidsCharge: "1,000 (5–12 yrs)",
        },
        gstPercent: 5,
        securityDeposit: "2,000",
        securityRefund: "Refund at checkout",
        bookingPolicy: "80% payable online at booking · 20% payable at the venue",
        petsAllowed: false,
        maxPersons: 4,
        maxAdults: 3,
        maxKids: 1,
        foodPolicy: {
            included: true,
            details: "Meals Included — Lunch, Dinner & Breakfast. Only Veg. Jain food available on prior notice.",
            type: "Veg Only (Jain on request)",
            menuFile: "/menus/ambrose-amstel-menu.jpeg",
        },
        amenities: [
            { icon: "bed", name: "Double Bed" },
            { icon: "tv", name: "Smart TV" },
            { icon: "snowflake", name: "Air Conditioner" },
            { icon: "bath", name: "Washroom" },
            { icon: "swim", name: "Indoor Private Pool" },
            { icon: "tree", name: "Garden Sitting Area" },
            { icon: "game", name: "Gaming Zone" },
            { icon: "wifi", name: "WiFi" },
            { icon: "boat", name: "Boating" },
            { icon: "food", name: "Meals Included" },
            { icon: "sparkles", name: "Celebrations Indoor and Outdoor" },
            { icon: "bath", name: "Mud Bath" },
        ],
        configuration: [
            "Double Bed (1 cottage has 2 double beds)",
            "Smart TV",
            "Air Conditioner",
            "Washroom",
            "Indoor Private Pool",
            "Garden Sitting Area",
            "Celebrations Indoor and Outdoor",
            "Mud Bath",
        ],
        facilities: [
            {
                category: "Accommodation",
                icon: "home",
                items: ["15 Private Cottages", "Double Beds", "Smart TV", "AC & Washroom"],
            },
            {
                category: "Dining",
                icon: "food",
                items: ["Breakfast Included", "Lunch Included", "Dinner Included", "Jain Food on Request"],
            },
            {
                category: "Recreation",
                icon: "game",
                items: ["Pool Table", "Table Tennis", "Table Soccer", "Foosball"],
            },
            {
                category: "Outdoors",
                icon: "swim",
                items: ["Indoor Private Pool", "Boating", "Garden Sitting", "Nature Walk"],
            },
        ],
        activities: [
            {
                title: "Private Pool Experience",
                description: "Each cottage comes with its very own private indoor pool for the ultimate privacy.",
                image: "",
            },
            {
                title: "Gaming Zone",
                description: "Challenge friends to pool, table tennis, foosball, and more in our gaming area.",
                image: "",
            },
            {
                title: "Boating Adventure",
                description: "Take a peaceful boat ride on the lake and enjoy the surrounding natural beauty.",
                image: "",
            },
            {
                title: "Celebrations (Indoor & Outdoor)",
                description: "Celebrate special occasions with custom indoor and outdoor setups, romantic lighting, and decor.",
                image: "",
            },
            {
                title: "Mud Bath Experience",
                description: "Unwind and detox with a natural, therapeutic mud bath. ₹1,500 for 1 person, ₹2,000 for 2 people (1 hour).",
                image: "",
            },
        ],
        subProperties: [
            {
                id: "standard-cottage",
                name: "Standard Cottage",
                theme: "Amsterdam-Inspired · 14 Units",
                description: "Cozy cottage with double bed and private indoor pool — the essence of Amstel Nest. Auto-assigned from 14 available units.",
                image: "",
                configuration: ["Double Bed", "Smart TV", "Air Conditioner", "Washroom", "Indoor Private Pool", "Garden Sitting Area", "Gaming Zone", "WiFi", "Boating", "Celebrations Indoor and Outdoor", "Mud Bath"],
                maxPersons: 4,
                maxAdults: 3,
                maxKids: 3,
                pricing: {
                    weekday: { price: "4,950", persons: "2 persons with meals" },
                    weekend: { price: "5,950", persons: "2 persons with meals" },
                    saturday: { price: "6,950", persons: "2 persons with meals" },
                    dateOverrides: { "2026-08-14": 7950, "2026-08-15": 8500, "2026-10-02": 6950, "2026-10-03": 7950, "2026-12-31": 10000 }
                },
            },
            {
                id: "family-cottage",
                name: "Family Cottage",
                theme: "Amsterdam-Inspired · 1 Unit (Larger)",
                description: "Spacious cottage with 2 double beds — perfect for families or groups of friends.",
                image: "",
                configuration: ["2 Double Beds", "Smart TV", "Air Conditioner", "Washroom", "Indoor Private Pool", "Garden Sitting Area", "Gaming Zone", "WiFi", "Boating", "Celebrations Indoor and Outdoor", "Mud Bath"],
                maxPersons: 8,
                maxAdults: 6,
                maxKids: 4,
                pricing: {
                    weekday: { price: "9,000", persons: "upto 4 with meals" },
                    weekend: { price: "10,000", persons: "upto 4 with meals" },
                    saturday: { price: "12,000", persons: "upto 4 with meals" },
                    dateOverrides: { "2026-08-14": 11000, "2026-08-15": 13500, "2026-10-02": 11000, "2026-10-03": 13000, "2026-12-31": 20000 }
                },
            },
        ],
        googleMapSrc: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d4681.386338290377!2d73.4719264!3d18.9924821!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bdd57a0cdf40eb9%3A0xe1d6da31ef9a0ee6!2sAmstel%20nest!5e1!3m2!1sen!2sin!4v1774188512576!5m2!1sen!2sin",
        location: "Karjat, Maharashtra, India",
    },
    "la-paraiso": {
        id: "la-paraiso",
        name: "La Paraiso",
        subtitle: "Premium Private Pool Villa",
        type: "standalone",
        description: "Luxurious villa with a 25x10 ft private pool, 600 sq ft private garden, and beautiful gazebo.",
        longDescription:
            "La Paraiso is the crown jewel of our collection — a premium villa that redefines luxury. Dive into a sprawling 25x10 ft private pool, lounge in your 600 sq ft private garden, or find serenity under the beautiful gazebo. With a self check-in smart lock, Sony music player, and meticulous attention to detail, this villa delivers an experience that rivals five-star resorts. The nearby restaurant is just 10 steps away for when hunger strikes.",
        images: [],
        checkIn: "1:00 PM",
        checkOut: "10:00 AM",
        pricing: {
            weekday: { price: "4,950", persons: "2 persons" },
            weekend: { price: "7,500", persons: "Up to 4 persons" },
            primeDates: "8,500",
            dateOverrides: { "2026-08-14": 8500, "2026-08-15": 9500, "2026-10-02": 8500, "2026-10-03": 9500, "2026-12-31": 17000 },
            extraAdult: "1,200",
            kidsCharge: "800 (5–12 yrs)",
            special: [
                { label: "Mon–Thu (4 persons)", price: "6,500" },
            ],
        },
        gstPercent: 5,
        securityDeposit: "3,000",
        securityRefund: "Refund at checkout",
        bookingPolicy: "80% payable online at booking · 20% payable at the venue",
        petsAllowed: true,
        maxPersons: 8,
        maxAdults: 6,
        maxKids: 4,
        foodPolicy: {
            included: false,
            details: "Restaurant 10 steps away. Veg allowed inside villa. Non-Veg must be consumed in restaurant.",
            type: "Veg in villa, Non-Veg in restaurant",
            menuFile: "/menus/terracotta-menu.pdf",
        },
        amenities: [
            { icon: "bed", name: "1 Bedroom (Queen Bed)" },
            { icon: "sofa", name: "1 Sofa Cum Bed Room" },
            { icon: "bath", name: "2 Washrooms" },
            { icon: "kitchen", name: "Kitchen" },
            { icon: "tv", name: "Smart TV" },
            { icon: "music", name: "Sony Music Player" },
            { icon: "snowflake", name: "2 AC" },
            { icon: "swim", name: "Private Pool (25x10 ft)" },
            { icon: "tree", name: "600 sq ft Garden" },
            { icon: "star", name: "Private Gazebo" },
            { icon: "lock", name: "Self Check-in Lock" },
            { icon: "battery", name: "Inverter" },
            { icon: "wifi", name: "Free WiFi" },
            { icon: "car", name: "Free Parking" },
        ],
        configuration: [
            "1 Bedroom (Queen Bed)",
            "1 Sofa Cum Bed Room",
            "2 Washrooms",
            "Kitchen",
            "Smart TV",
            "Sony Music Player",
            "2 AC",
            "Private Pool (25x10 ft)",
            "600 sq ft Private Garden",
            "Private Gazebo",
            "Self Check-in Lock",
            "Inverter",
            "Free WiFi",
            "Free Parking",
        ],
        facilities: [
            {
                category: "Accommodation",
                icon: "home",
                items: ["Queen Bedroom", "Sofa Cum Bed Room", "2 Washrooms", "Full Kitchen"],
            },
            {
                category: "Pool & Outdoors",
                icon: "swim",
                items: ["25x10 ft Private Pool", "600 sq ft Garden", "Private Gazebo", "Outdoor Seating"],
            },
            {
                category: "Entertainment",
                icon: "tv",
                items: ["Smart TV", "Sony Music Player", "WiFi", "Garden Activities"],
            },
            {
                category: "Premium Features",
                icon: "star",
                items: ["Self Check-in Lock", "2 AC", "Inverter", "Free Parking"],
            },
        ],
        activities: [
            {
                title: "Pool & Garden Paradise",
                description: "Swim in your massive 25x10 ft private pool and relax in the sprawling garden.",
                image: "",
            },
            {
                title: "Gazebo Evenings",
                description: "Spend magical evenings under the private gazebo with music and starlight.",
                image: "",
            },
            {
                title: "Dining Experience",
                description: "Enjoy delicious meals at the restaurant just 10 steps from your villa.",
                image: "",
            },
        ],
        instagram: "https://instagram.com/la_paraiso001",
        googleMapSrc: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d4681.48728811449!2d73.4832867!3d18.988892!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bdd578f4295d5f7%3A0xb9668f8ece1fd08b!2sLa%20Paraiso!5e1!3m2!1sen!2sin!4v1774188535176!5m2!1sen!2sin",
        location: "Karjat, Maharashtra, India",
    },
    "heavenly-villa": {
        id: "heavenly-villa",
        name: "Heavenly Villa",
        subtitle: "Heavenly Villa — Private Indoor Pool",
        type: "standalone",
        description: "A heavenly studio villa with a private indoor swimming pool and a charming swing near the pool.",
        longDescription:
            "Heavenly Villa is not just a villa — it's a feeling. Step into this heavenly studio retreat featuring a private indoor swimming pool that's exclusively yours. A charming swing by the pool sets the mood for lazy afternoons, while the studio room with its queen bed and smart TV ensures comfort around the clock. Whether you're planning a romantic getaway or a peaceful solo retreat, Heavenly Villa delivers paradise indoors.",
        images: [],
        checkIn: "1:00 PM",
        checkOut: "10:00 AM",
        pricing: {
            weekday: { price: "3,950", persons: "2 persons" },
            weekend: { price: "4,950", persons: "2 persons" },
            dateOverrides: { "2026-08-14": 5950, "2026-08-15": 5950, "2026-10-02": 5950, "2026-10-03": 5950, "2026-12-31": 9000 },
            extraAdult: "800",
            kidsCharge: "500 (5–12 yrs)",
        },
        gstPercent: 5,
        securityDeposit: "3,000",
        securityRefund: "Refund at checkout",
        bookingPolicy: "80% payable online at booking · 20% payable at the venue",
        petsAllowed: false,
        maxPersons: 4,
        maxAdults: 3,
        maxKids: 4,
        foodPolicy: {
            included: false,
            details: "Restaurant available nearby",
            type: "Veg & Non-Veg",
            menuFile: "/menus/terracotta-menu.pdf",
        },
        amenities: [
            { icon: "bed", name: "Queen Bed" },
            { icon: "sofa", name: "Sofa Cum Bed" },
            { icon: "swim", name: "Private Indoor Pool" },
            { icon: "star", name: "Swing Near Pool" },
            { icon: "kitchen", name: "Kitchen (Basic Utensils)" },
            { icon: "tv", name: "Smart TV" },
            { icon: "music", name: "Music Player" },
            { icon: "snowflake", name: "1 AC" },
            { icon: "battery", name: "Inverter" },
            { icon: "wifi", name: "Free WiFi" },
            { icon: "car", name: "Free Parking" },
        ],
        configuration: [
            "Studio Room (Queen Bed)",
            "Sofa Cum Bed",
            "Private Indoor Swimming Pool",
            "Swing Near Pool",
            "Kitchen (Basic Utensils)",
            "Smart TV",
            "Music Player",
            "1 AC",
            "Inverter",
            "Free WiFi",
            "Free Parking",
        ],
        facilities: [
            {
                category: "Accommodation",
                icon: "home",
                items: ["Studio Room", "Queen Bed", "Sofa Cum Bed", "Kitchen"],
            },
            {
                category: "Pool & Recreation",
                icon: "swim",
                items: ["Private Indoor Pool", "Pool Swing", "Garden Area", "Peaceful Setting"],
            },
            {
                category: "Entertainment",
                icon: "tv",
                items: ["Smart TV", "Music Player", "WiFi", "Reading Corner"],
            },
            {
                category: "Comfort",
                icon: "snowflake",
                items: ["Air Conditioner", "Inverter Backup", "Free Parking", "Free WiFi"],
            },
        ],
        activities: [
            {
                title: "Private Pool Bliss",
                description: "Enjoy your own private indoor pool anytime — no sharing, no schedules.",
                image: "",
            },
            {
                title: "Poolside Swing",
                description: "Relax on the charming swing right next to the pool for the perfect lazy afternoon.",
                image: "",
            },
            {
                title: "Explore Karjat",
                description: "Visit local waterfalls, temples, and scenic spots just minutes away.",
                image: "",
            },
        ],
        instagram: "https://www.instagram.com/heavenly_villa01",
        googleMapSrc: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d4681.478223317829!2d73.4821025!3d18.9892144!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bdd57edcee9b063%3A0x886c42c660252443!2sHoliday%20Maiyaan!5e1!3m2!1sen!2sin!4v1774188563792!5m2!1sen!2sin",
        location: "Karjat, Maharashtra, India",
    },
    "mount-view": {
        id: "mount-view",
        name: "Mount View",
        subtitle: "Bathtub Mountain Apartment",
        type: "standalone",
        description: "Premium apartment with a private bathtub and enormous mountain-facing balcony.",
        longDescription:
            "Mount View elevates your staycation with a private bathtub experience set against a stunning mountain backdrop. The spacious apartment features a queen bed, a sofa-cum-bed for extra guests, and a huge balcony that frames the mountains like a living painting. With a music player to set the mood and modern amenities throughout, this is where luxury meets the wild beauty of Karjat.",
        images: [],
        checkIn: "1:00 PM",
        checkOut: "10:00 AM",
        pricing: {
            weekday: { price: "3,000", persons: "2 persons" },
            weekend: { price: "4,000", persons: "2 persons" },
            primeDates: "5,000",
            dateOverrides: { "2026-08-14": 5950, "2026-08-15": 5950, "2026-10-02": 5000, "2026-10-03": 5000, "2026-12-31": 8000 },
            extraAdult: "800",
            kidsCharge: "500 (5–12 yrs)",
            special: [
                { label: "30 Dec", price: "5,450" },
                { label: "31 Dec", price: "8,000" },
                { label: "Extra Person (31st)", price: "2,500" },
            ],
        },
        gstPercent: 5,
        securityDeposit: "3,000",
        securityRefund: "Refund within 24 hours",
        bookingPolicy: "80% payable online at booking · 20% payable at the venue",
        petsAllowed: true,
        maxPersons: 8,
        maxAdults: 6,
        maxKids: 4,
        foodPolicy: {
            included: false,
            details: "Veg & Non-Veg restaurant available nearby",
            type: "Veg & Non-Veg",
            menuFile: "/menus/terracotta-menu.pdf",
        },
        amenities: [
            { icon: "bed", name: "Queen Bed" },
            { icon: "sofa", name: "Sofa Cum Bed" },
            { icon: "bath", name: "Private Bathtub" },
            { icon: "mountain", name: "Mountain Balcony" },
            { icon: "kitchen", name: "Small Kitchen" },
            { icon: "bath", name: "2 Washrooms" },
            { icon: "tv", name: "Smart TV" },
            { icon: "music", name: "Music Player" },
            { icon: "snowflake", name: "2 AC" },
            { icon: "battery", name: "Inverter" },
            { icon: "wifi", name: "WiFi" },
            { icon: "car", name: "Free Parking" },
        ],
        configuration: [
            "1 Bedroom (Queen Bed)",
            "1 Sofa Cum Bed",
            "Private Bathtub",
            "Huge Mountain Balcony",
            "Small Kitchen",
            "2 Washrooms",
            "Smart TV",
            "Music Player",
            "2 AC",
            "Inverter",
            "WiFi",
            "Free Parking",
        ],
        facilities: [
            {
                category: "Accommodation",
                icon: "home",
                items: ["Queen Bed", "Sofa Cum Bed", "Mountain Balcony", "Small Kitchen"],
            },
            {
                category: "Entertainment",
                icon: "tv",
                items: ["Smart TV", "Music Player", "WiFi", "Mountain Views"],
            },
            {
                category: "Wellness",
                icon: "heart",
                items: ["Private Bathtub", "Mountain View", "Peaceful Ambience", "Fresh Air"],
            },
            {
                category: "Comfort",
                icon: "snowflake",
                items: ["2 Air Conditioners", "Inverter Backup", "Free Parking", "2 Washrooms"],
            },
        ],
        activities: [
            {
                title: "Bathtub & Mountain Views",
                description: "Indulge in a luxurious bathtub experience while gazing at the mountains.",
                image: "",
            },
            {
                title: "Sunset Watching",
                description: "Witness spectacular sunsets from your private mountain-facing balcony.",
                image: "",
            },
            {
                title: "Nature Walks",
                description: "Take leisurely walks through the surrounding countryside and villages.",
                image: "",
            },
        ],
        googleMap: "https://maps.app.goo.gl/1v6azy4nLhHe7Hzq6",
        googleMapSrc: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d4681.478223317829!2d73.4821025!3d18.9892144!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bdd57edcee9b063%3A0x886c42c660252443!2sHoliday%20Maiyaan!5e1!3m2!1sen!2sin!4v1774188563792!5m2!1sen!2sin",
        location: "Karjat, Maharashtra, India",
    },
    "hill-view": {
        id: "hill-view",
        name: "Hill View",
        subtitle: "Budget Mountain View Apartment",
        type: "standalone",
        description: "A comfortable apartment with a stunning mountain view balcony — perfect for a peaceful retreat.",
        longDescription:
            "Perched amidst the lush green hills of Karjat, Hill View offers an unmatched mountain panorama from its huge open balcony. This thoughtfully designed apartment blends comfort with nature, featuring a queen-size bedroom, a cozy living room, and a small kitchen — everything you need for a serene getaway. Wake up to birdsong, sip your morning chai with a view, and let the mountains recharge your soul.",
        images: [],
        checkIn: "1:00 PM",
        checkOut: "10:00 AM",
        pricing: {
            weekday: { price: "2,000", persons: "2 persons" },
            weekend: { price: "3,000", persons: "2 persons" },
            primeDates: "4,000",
            dateOverrides: { "2026-08-14": 4950, "2026-08-15": 4950, "2026-10-02": 4000, "2026-10-03": 4000 },
            extraAdult: "600",
            kidsCharge: "400 (5–12 yrs)",
        },
        gstPercent: 5,
        securityDeposit: "2,000",
        securityRefund: "Refunded at checkout",
        bookingPolicy: "80% payable online at booking · 20% payable at the venue",
        petsAllowed: true,
        maxPersons: 8,
        maxAdults: 6,
        maxKids: 4,
        foodPolicy: {
            included: false,
            details: "Society restaurant available (Veg & Non-Veg)",
            type: "Veg & Non-Veg",
            menuFile: "/menus/terracotta-menu.pdf",
        },
        amenities: [
            { icon: "bed", name: "Queen Size Bed" },
            { icon: "sofa", name: "3-Seater Sofa" },
            { icon: "mountain", name: "Mountain View Balcony" },
            { icon: "kitchen", name: "Small Kitchen" },
            { icon: "bath", name: "2 Washrooms" },
            { icon: "tv", name: "Smart TV" },
            { icon: "flame", name: "Induction" },
            { icon: "snowflake", name: "2 Air Conditioners" },
            { icon: "battery", name: "Battery Backup" },
            { icon: "wifi", name: "Free WiFi" },
            { icon: "car", name: "Free Parking" },
            { icon: "swim", name: "Society Pool Access" },
        ],
        configuration: [
            "1 Bedroom with Queen Size Bed",
            "1 Living Room with 3-Seater Sofa",
            "Huge Open Balcony with Mountain View",
            "Small Kitchen with Basic Utensils",
            "2 Washrooms",
            "Smart TV",
            "Induction",
            "2 Air Conditioners",
            "Battery Backup Inverter",
            "Free WiFi",
            "Free Parking",
            "Society Pool Access",
        ],
        facilities: [
            {
                category: "Accommodation",
                icon: "home",
                items: ["Queen Size Bed", "3-Seater Sofa", "Mountain View Balcony", "Kitchen with Utensils"],
            },
            {
                category: "Technology",
                icon: "tv",
                items: ["Smart TV", "Free WiFi", "Induction", "Battery Backup Inverter"],
            },
            {
                category: "Comfort",
                icon: "snowflake",
                items: ["2 Air Conditioners", "2 Washrooms", "Basic Utensils", "Comfortable Bedding"],
            },
            {
                category: "Extras",
                icon: "star",
                items: ["Free Parking", "Society Pool Access", "Restaurant Nearby", "Mountain Trails"],
            },
        ],
        activities: [
            {
                title: "Mountain Trekking",
                description: "Explore scenic trails through lush green mountains and discover hidden waterfalls.",
                image: "",
            },
            {
                title: "Pool & Relaxation",
                description: "Unwind at the society pool and enjoy a refreshing swim amidst nature.",
                image: "",
            },
            {
                title: "Balcony Sunsets",
                description: "Watch breathtaking sunsets behind the mountain ridge from your spacious balcony.",
                image: "",
            },
            {
                title: "Local Cuisine",
                description: "Savor authentic local dishes at the nearby restaurant with veg and non-veg options.",
                image: "",
            },
        ],
        instagram: "https://www.instagram.com/hill_view101",
        googleMapSrc: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d4681.478223317829!2d73.4821025!3d18.9892144!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bdd57edcee9b063%3A0x886c42c660252443!2sHoliday%20Maiyaan!5e1!3m2!1sen!2sin!4v1774188563792!5m2!1sen!2sin",
        location: "Karjat, Maharashtra, India",
    },
    "amara-farms": {
        id: "amara-farms",
        name: "Amara Farms",
        subtitle: "Farmhouse Retreat — Couple & Family Rooms",
        type: "resort",
        description: "A serene farmhouse retreat at Anand Wadi, Karjat featuring Couple & Family Rooms, common swimming pool, cricket pitch, badminton & volleyball courts, rain dance, swings, sound system, inverter power backup, and Veg & Non-Veg à la carte dining.",
        longDescription:
            "Escape to Amara Farms at Anand Wadi, Next to Kothimbe Village, Karjat — a spacious farmhouse sanctuary designed for couples, families, and groups. Enjoy a refreshing dip in our common swimming pool, play a match on the cricket pitch or badminton & volleyball courts, dance under the rain dance with our sound system, unwind on garden swings, and order freshly prepared Veg & Non-Veg Indian and Chinese à la carte meals at your leisure (min. 3 hrs advance order). Supported by reliable inverter power backup (no noisy generators).",
        images: [],
        checkIn: "1:00 PM",
        checkOut: "10:00 AM",
        pricing: {
            weekday: { price: "1,200", persons: "per person (excl. GST)" },
            weekend: { price: "1,800", persons: "per person (excl. GST)" },
            dateOverrides: { "2026-12-31": 5000 },
            extraAdult: "1,200",
            kidsCharge: "800 (5–12 yrs)",
        },
        gstPercent: 5,
        securityDeposit: "2,000",
        securityRefund: "Refund at checkout",
        bookingPolicy: "80% payable online at booking · 20% payable at the venue",
        petsAllowed: true,
        maxPersons: 7,
        maxAdults: 6,
        maxKids: 4,
        foodPolicy: {
            included: false,
            details: "Both Veg and Non-Veg food are available via à la carte (Indian & Chinese cuisine). All stay rates are without food. Orders must be placed at least 3 hours before; once placed, orders cannot be cancelled.",
            type: "Veg & Non-Veg (Ala carte)",
            menuFile: "/menus/amara-farms-menu.pdf",
        },
        amenities: [
            { icon: "swim", name: "Common Pool" },
            { icon: "star", name: "Badminton Court" },
            { icon: "star", name: "Volleyball Court" },
            { icon: "star", name: "Cricket Pitch" },
            { icon: "tree", name: "Swings" },
            { icon: "music", name: "Sound System" },
            { icon: "swim", name: "Rain Dance" },
            { icon: "battery", name: "Inverter Power Backup" },
            { icon: "food", name: "Veg & Non-Veg · Ala Carte" },
            { icon: "sparkles", name: "No Generators (Eco Quiet)" },
        ],
        configuration: [
            "2 Couple Rooms (2–3 Guests · 1 Double Bed, Mirror, Washroom)",
            "2 Family Rooms (4–6 Guests · 2 Double Beds, Washrooms, Mirror)",
            "Common Pool, Rain Dance & Sound System",
            "Cricket Pitch, Badminton & Volleyball Courts",
            "Swings & Open Farmhouse Lawns",
            "Inverter Power Backup (No Generators)",
            "Veg & Non-Veg À La Carte Dining",
        ],
        facilities: [
            {
                category: "Rooms",
                icon: "home",
                items: ["2 Couple Rooms (2–3 Capacity)", "2 Family Rooms (4–6 Capacity)", "Double Beds & Mirrors", "Attached Washrooms"],
            },
            {
                category: "Veg & Non-Veg Dining",
                icon: "food",
                items: ["Both Veg & Non-Veg Available", "Rates Without Food", "À La Carte Indian & Chinese Menu", "Order 3 Hrs in Advance"],
            },
            {
                category: "Sports & Rain Dance",
                icon: "game",
                items: ["Cricket Pitch", "Badminton Court", "Volleyball Court", "Rain Dance & Sound System"],
            },
            {
                category: "Leisure & Utilities",
                icon: "swim",
                items: ["Common Swimming Pool", "Garden Swings", "Inverter Power Backup", "No Diesel Generators"],
            },
        ],
        activities: [
            {
                title: "Common Pool & Rain Dance",
                description: "Cool off in the common swimming pool or groove with friends under the rain dance paired with our sound system.",
                image: "",
            },
            {
                title: "Cricket, Badminton & Volleyball",
                description: "Challenge your group to friendly matches on our dedicated cricket pitch, badminton court, and volleyball court.",
                image: "",
            },
            {
                title: "Farmhouse Lawns & Swings",
                description: "Relax on garden swings surrounded by Karjat greenery with quiet inverter power backup.",
                image: "",
            },
            {
                title: "Veg & Non-Veg Ala Carte Dining",
                description: "Enjoy freshly cooked Veg and Non-Veg Indian & Chinese dishes ordered off our à la carte menu (3 hrs advance notice required).",
                image: "",
            },
        ],
        googleMapSrc: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3772.598922369895!2d73.4596875!3d18.993312499999995!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3be7f9001b0136e3%3A0x6c227399158be3cf!2sHarshal%20Farms%26Resort!5e0!3m2!1sen!2sin!4v1797930476950!5m2!1sen!2sin",
        location: "Amara Farms, Anand Wadi, Next to Kothimbe Village, Karjat, Maharashtra",
        subProperties: [
            {
                id: "amaracouple",
                name: "Couple Room",
                theme: "2 Rooms Available · 2–3 Guests",
                description: "Cozy farmhouse room with 1 double bed, mirror, and attached washroom. Perfect for couples or small groups (2 rooms available).",
                image: "",
                maxPersons: 4,
                maxAdults: 3,
                maxKids: 3,
                configuration: ["1 Double Bed in Room", "Mirror", "Attached Washroom", "1–3 Adults (max 4 w/ kids; min 2 billing)", "Common Pool & All Farm Amenities"],
                pricing: {
                    weekday: { price: "2,400", persons: "min 2 guests (₹1,200 pp)" },
                    weekend: { price: "3,600", persons: "min 2 guests (₹1,800 pp)" },
                    dateOverrides: { "2026-12-31": 5000 },
                },
            },
            {
                id: "amarafamily",
                name: "Family Room",
                theme: "2 Rooms Available · 4–6 Guests",
                description: "Spacious farmhouse room featuring 2 double beds, mirror, and washrooms — ideal for families & groups (2 rooms available).",
                image: "",
                maxPersons: 7,
                maxAdults: 6,
                maxKids: 4,
                configuration: ["2 Double Beds", "Washrooms", "Mirror", "1–6 Adults (max 7 w/ kids; min 4 billing)", "Common Pool & All Farm Amenities"],
                pricing: {
                    weekday: { price: "4,800", persons: "min 4 guests (₹1,200 pp)" },
                    weekend: { price: "7,200", persons: "min 4 guests (₹1,800 pp)" },
                    dateOverrides: { "2026-12-31": 10000 },
                },
            },
        ],
    },
};

export function getProperty(slug: string): PropertyData | undefined {
    return properties[slug];
}

export function getAllPropertySlugs(): string[] {
    return Object.keys(properties);
}

export function getAmbroseVilla(villaSlug: string) {
    const ambrose = properties["ambrose"];
    if (!ambrose || !ambrose.subProperties) return undefined;
    const sub = ambrose.subProperties.find(s => s.id === villaSlug);
    if (!sub) return undefined;
    // Build a PropertyData-like object from the sub-property + parent
    return {
        parent: ambrose,
        villa: sub,
    };
}

export function getAllAmbroseVillaSlugs(): string[] {
    const ambrose = properties["ambrose"];
    if (!ambrose || !ambrose.subProperties) return [];
    return ambrose.subProperties.map(s => s.id);
}

export function getAmstelNestCottage(cottageSlug: string) {
    const amstel = properties["amstel-nest"];
    if (!amstel || !amstel.subProperties) return undefined;
    const sub = amstel.subProperties.find(s => s.id === cottageSlug);
    if (!sub) return undefined;
    return {
        parent: amstel,
        cottage: sub,
    };
}

export function getAllAmstelNestCottageSlugs(): string[] {
    const amstel = properties["amstel-nest"];
    if (!amstel || !amstel.subProperties) return [];
    return amstel.subProperties.map(s => s.id);
}

export function getAmaraFarmsRoom(roomSlug: string) {
    const amara = properties["amara-farms"];
    if (!amara || !amara.subProperties) return undefined;
    const sub = amara.subProperties.find(s => s.id === roomSlug);
    if (!sub) return undefined;
    return {
        parent: amara,
        room: sub,
    };
}

export function getAllAmaraFarmsRoomSlugs(): string[] {
    const amara = properties["amara-farms"];
    if (!amara || !amara.subProperties) return [];
    return amara.subProperties.map(s => s.id);
}
