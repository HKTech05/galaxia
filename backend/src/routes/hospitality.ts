import { Router } from "express";
import prisma from "../lib/prisma";
import { authMiddleware, AuthRequest, requireRole } from "../middleware/auth";
import { sendWhatsAppTemplateMessage } from "../lib/whatsappService";
import { decrypt } from "../lib/encryption";
import { sendOrderDeletionNotification } from "../lib/emailService";
import { generateMenuPDF, generateStockPDF } from "../lib/pdfService";
import { getStayDisplayInfo, formatYmdFromInput } from "../lib/stayDisplayHelpers";
import fs from "fs";
import path from "path";
import jwt from "jsonwebtoken";

const router = Router();

const isProduction = process.env.NODE_ENV === "production" || fs.existsSync("/home/ec2-user");
const MENU_FILE_PATH = isProduction
    ? "/home/ec2-user/menu_items.json"
    : path.join(__dirname, "../../../menu_items.json");
const AMARA_MENU_FILE_PATH = isProduction
    ? "/home/ec2-user/amara_menu_items.json"
    : path.join(__dirname, "../../../amara_menu_items.json");

export type InventoryScope = "ambrose" | "amara";

const AMARA_UNIT_NAMES = new Set([
    "couple room 1",
    "couple room 2",
    "family room 1",
    "family room 2",
    "couple room",
    "family room",
]);

export function resolveInventoryScope(raw?: unknown): InventoryScope {
    if (typeof raw === "string") {
        const normalized = raw.trim().toLowerCase();
        if (["amara", "amara-farms", "amara_farms", "amaara"].includes(normalized)) {
            return "amara";
        }
    }
    return "ambrose";
}

function getMenuFilePath(scope: InventoryScope = "ambrose"): string {
    return scope === "amara" ? AMARA_MENU_FILE_PATH : MENU_FILE_PATH;
}

function isAmaraVillaName(villaName?: string | null): boolean {
    const v = (villaName || "").trim().toLowerCase();
    return AMARA_UNIT_NAMES.has(v) || v.includes("amara");
}

function isAmaraRequestRecord(reqRecord: {
    villaName?: string | null;
    booking?: { property?: { slug?: string | null } | null } | null;
}): boolean {
    const slug = reqRecord.booking?.property?.slug;
    if (slug) return slug === "amara-farms";
    return isAmaraVillaName(reqRecord.villaName);
}

function saveMenuItems(menuItems: any[], scope: InventoryScope = "ambrose"): void {
    fs.writeFileSync(getMenuFilePath(scope), JSON.stringify(menuItems, null, 2), "utf8");
}

export const NEW_MENU_CATEGORIES = [
    "Starters & Bar Bites",
    "Quick Bites, Fries & Maggie",
    "Soups, Salads & Raita",
    "Indian Main Course",
    "Rice, Biryani & Khichdi",
    "Breads & Parathas",
    "Pasta & Indo-Chinese",
    "Cold Beverages & Mocktails",
    "Hot Beverages",
    "Desserts & Ice Cream",
    "High Tea Specials",
    "Experiences & Add-ons",
] as const;

const NEW_MENU_CATEGORY_SET = new Set<string>(NEW_MENU_CATEGORIES);

const CHEF_ORDER_CATEGORIES = new Set<string>([
    "Starters & Bar Bites",
    "Quick Bites, Fries & Maggie",
    "Soups, Salads & Raita",
    "Indian Main Course",
    "Rice, Biryani & Khichdi",
    "Breads & Parathas",
    "Pasta & Indo-Chinese",
    "Hot Beverages",
    "Desserts & Ice Cream",
    "High Tea Specials",
    "High Tea",
    "Timepass",
]);

const HOUSEKEEPING_ORDER_CATEGORIES = new Set<string>([
    "Cold Beverages & Mocktails",
    "Experiences & Add-ons",
    "Normal",
    "Add-ons",
]);

const LIME_SPLIT_CATEGORIES = new Set<string>([
    "Cold Beverages & Mocktails",
    "Normal",
]);

const ADDON_ORDER_CATEGORIES = new Set<string>([
    "Experiences & Add-ons",
    "Add-ons",
]);

// Deterministic 1-to-1 legacy category migration map for live menu_items.json items
// (preserves live id, name, price, stock, tracked, costPrice, hidden, visible untouched)
const LEGACY_ITEM_CATEGORY_MAP: Record<string, string> = {
    // Cold Beverages & Mocktails
    water: "Cold Beverages & Mocktails",
    fresh_lime_soda: "Cold Beverages & Mocktails",
    fresh_lime_water: "Cold Beverages & Mocktails",
    lemon_ice_tea: "Cold Beverages & Mocktails",
    special_mocktail: "Cold Beverages & Mocktails",
    redbull: "Cold Beverages & Mocktails",
    hell_energy: "Cold Beverages & Mocktails",
    jimys_cocktail: "Cold Beverages & Mocktails",
    cold_coffee: "Cold Beverages & Mocktails",
    cold_coffee_vanilla: "Cold Beverages & Mocktails",
    coca_cola_tin: "Cold Beverages & Mocktails",
    nimboos_soda: "Cold Beverages & Mocktails",
    nimboos_masala_soda: "Cold Beverages & Mocktails",
    sprite: "Cold Beverages & Mocktails",
    sprite_tin: "Cold Beverages & Mocktails",
    thums_up: "Cold Beverages & Mocktails",
    sweet_lassi: "Cold Beverages & Mocktails",
    salted_lassi: "Cold Beverages & Mocktails",
    diet_coke_time: "Cold Beverages & Mocktails",
    mirinda_tin: "Cold Beverages & Mocktails",
    thumps_up_tin: "Cold Beverages & Mocktails",
    fanta: "Cold Beverages & Mocktails",
    pepsi_tin: "Cold Beverages & Mocktails",
    pepsi_zero_sugar_tin: "Cold Beverages & Mocktails",
    appy_fizz_tin: "Cold Beverages & Mocktails",
    natural_coconut_cola_zero_sugar: "Cold Beverages & Mocktails",
    mountain_dew_tin: "Cold Beverages & Mocktails",
    bisleri_soda: "Cold Beverages & Mocktails",
    // Hot Beverages
    tea: "Hot Beverages",
    coffee: "Hot Beverages",
    milk: "Hot Beverages",
    black_coffee: "Hot Beverages",
    // Quick Bites, Fries & Maggie
    plain_maggie: "Quick Bites, Fries & Maggie",
    masala_maggie: "Quick Bites, Fries & Maggie",
    vegetable_masala_maggie: "Quick Bites, Fries & Maggie",
    salty_french_fries: "Quick Bites, Fries & Maggie",
    peri_peri_french_fries: "Quick Bites, Fries & Maggie",
    cheese_french_fries: "Quick Bites, Fries & Maggie",
    veg_toast_sandwich: "Quick Bites, Fries & Maggie",
    cheese_toast_sandwich: "Quick Bites, Fries & Maggie",
    cheese_chilly_toast: "Quick Bites, Fries & Maggie",
    garlic_bread: "Quick Bites, Fries & Maggie",
    italian_cheese_chilly_zig_zag_fries: "Quick Bites, Fries & Maggie",
    bread_butter: "Quick Bites, Fries & Maggie",
    veg_cheese_toast: "Quick Bites, Fries & Maggie",
    masala_pav: "Quick Bites, Fries & Maggie",
    masala_cheese_pav_2_pcs: "Quick Bites, Fries & Maggie",
    // Starters & Bar Bites
    peanut_masala: "Starters & Bar Bites",
    chakna_special: "Starters & Bar Bites",
    paneer_chilly_dry: "Starters & Bar Bites",
    chinese_bhel: "Starters & Bar Bites",
    cheese_chilly_samosa_5_pcs_: "Starters & Bar Bites",
    patato_cheese_shots__10pcs_: "Starters & Bar Bites",
    chilly_garlic_patato_bite__10_pcs_: "Starters & Bar Bites",
    veggie_nuggets__8_pcs_: "Starters & Bar Bites",
    chilly_garlic_potato_shots: "Starters & Bar Bites",
    hara_bhara_kabab: "Starters & Bar Bites",
    sabudana_wada: "Starters & Bar Bites",
    honey_chilly_patato: "Starters & Bar Bites",
    jain_roasted_masala_papad: "Starters & Bar Bites",
    jain_fried_masala_papad: "Starters & Bar Bites",
    masala_papad_roasted: "Starters & Bar Bites",
    masala_papad_fried: "Starters & Bar Bites",
    panner_pakoda_8_pcs: "Starters & Bar Bites",
    khichiya_papad: "Starters & Bar Bites",
    khichiya_fried: "Starters & Bar Bites",
    khichiya_masala_jain: "Starters & Bar Bites",
    khichiya_masala_regular: "Starters & Bar Bites",
    khichiya_cheese_masala: "Starters & Bar Bites",
    makkai_butta: "Starters & Bar Bites",
    // Soups, Salads & Raita
    green_salad: "Soups, Salads & Raita",
    vegetable_raita: "Soups, Salads & Raita",
    manchow_soup: "Soups, Salads & Raita",
    lemon_coriander_soup: "Soups, Salads & Raita",
    // Indian Main Course
    channa_masala_jain: "Indian Main Course",
    channa_masala_regular: "Indian Main Course",
    dal: "Indian Main Course",
    dal_tadka: "Indian Main Course",
    mix_vegetable: "Indian Main Course",
    mix_vegetable_jain: "Indian Main Course",
    aloo_mutter: "Indian Main Course",
    mutter_panner: "Indian Main Course",
    panner_tikka_masala: "Indian Main Course",
    panner_butter_masala: "Indian Main Course",
    chana_masala: "Indian Main Course",
    aloo_gobi: "Indian Main Course",
    jeera_aloo: "Indian Main Course",
    veg_kolhapuri: "Indian Main Course",
    // Rice, Biryani & Khichdi
    dal_khichdi: "Rice, Biryani & Khichdi",
    steam_rice: "Rice, Biryani & Khichdi",
    masala_bhat: "Rice, Biryani & Khichdi",
    panner_tikka_biryani: "Rice, Biryani & Khichdi",
    // Breads & Parathas
    aloo_paratha: "Breads & Parathas",
    cheese_aloo_paratha: "Breads & Parathas",
    chapati: "Breads & Parathas",
    roti_basket_8_pcs: "Breads & Parathas",
    puri_basket_12_pcs: "Breads & Parathas",
    panner_paratha_with_curd: "Breads & Parathas",
    mix_vegetable_paratha: "Breads & Parathas",
    plain_paratha: "Breads & Parathas",
    lacha_paratha_2_pcs: "Breads & Parathas",
    // Pasta & Indo-Chinese
    pink_pasta: "Pasta & Indo-Chinese",
    white_pasta: "Pasta & Indo-Chinese",
    triple_schezwan_fried_rice: "Pasta & Indo-Chinese",
    panner_sechzwan_fried_rice: "Pasta & Indo-Chinese",
    chilly_garlic_fried_rice: "Pasta & Indo-Chinese",
    hakka_noodles: "Pasta & Indo-Chinese",
    veg_fried_rice: "Pasta & Indo-Chinese",
    // Desserts & Ice Cream
    gulab_jamun_2_pcs: "Desserts & Ice Cream",
    chocolate_con_ice_cream: "Desserts & Ice Cream",
    strawberry_ice_cream: "Desserts & Ice Cream",
    vanilla: "Desserts & Ice Cream",
    // High Tea Specials
    kanda_bhaji: "High Tea Specials",
    aloo_bhaji: "High Tea Specials",
    corn_bhaji: "High Tea Specials",
    mix_bhaji: "High Tea Specials",
    curd_rice: "High Tea Specials",
    masala_pav_2_pcs: "High Tea Specials",
    cheese_masala_pav: "High Tea Specials",
    // Experiences & Add-ons
    mud_bath_1: "Experiences & Add-ons",
    mud_bath_2: "Experiences & Add-ons",
    mud_bath_3: "Experiences & Add-ons",
    celebration_decor: "Experiences & Add-ons",
};

function migrateLegacyCategories(items: any[]): { items: any[]; changed: boolean } {
    let changed = false;
    const migrated = items.map((item) => {
        if (!item || typeof item !== "object") return item;
        if (NEW_MENU_CATEGORY_SET.has(item.category)) return item;

        const idKey = String(item.id || "").trim().toLowerCase();
        const nameSlug = String(item.name || "")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, "_")
            .replace(/[^a-z0-9_]/g, "");

        let mappedCategory = LEGACY_ITEM_CATEGORY_MAP[idKey] || LEGACY_ITEM_CATEGORY_MAP[nameSlug];
        if (!mappedCategory) {
            if (item.category === "High Tea") mappedCategory = "High Tea Specials";
            else if (item.category === "Add-ons") mappedCategory = "Experiences & Add-ons";
            else if (item.category === "Timepass") mappedCategory = "Starters & Bar Bites";
            else mappedCategory = "Cold Beverages & Mocktails";
        }
        changed = true;
        return { ...item, category: mappedCategory };
    });
    return { items: migrated, changed };
}

const DEFAULT_MENU_ITEMS = [
    { id: "water", name: "Mineral water ", price: 40, category: "Cold Beverages & Mocktails", stock: 100, tracked: true, costPrice: 10, hidden: false, visible: true },
    { id: "fresh_lime_soda", name: "Fresh lime soda", price: 150, category: "Cold Beverages & Mocktails", stock: 100, tracked: false, costPrice: 30 },
    { id: "fresh_lime_water", name: "Fresh Lime Water", price: 120, category: "Cold Beverages & Mocktails", stock: 100, tracked: false, costPrice: 25 },
    { id: "lemon_ice_tea", name: "Lemon Ice tea", price: 100, category: "Cold Beverages & Mocktails", stock: 100, tracked: false, costPrice: 25 },
    { id: "special_mocktail", name: "Special Mocktail", price: 1500, category: "Cold Beverages & Mocktails", stock: 100, tracked: false, costPrice: 400 },
    { id: "redbull", name: "Red Bull", price: 220, category: "Cold Beverages & Mocktails", stock: 100, tracked: true, costPrice: 100 },
    { id: "hell_energy", name: "Hell Energy", price: 150, category: "Cold Beverages & Mocktails", stock: 100, tracked: true, costPrice: 60 },
    { id: "jimys_cocktail", name: "Jimy's Cocktail", price: 200, category: "Cold Beverages & Mocktails", stock: 100, tracked: true, costPrice: 400 },
    { id: "tea", name: "Tea", price: 50, category: "Hot Beverages", stock: 100, tracked: false, costPrice: 10 },
    { id: "coffee", name: "Coffee", price: 60, category: "Hot Beverages", stock: 100, tracked: false, costPrice: 12 },
    { id: "milk", name: "Milk", price: 50, category: "Hot Beverages", stock: 100, tracked: false, costPrice: 15 },
    { id: "black_coffee", name: "Black coffee", price: 60, category: "Hot Beverages", stock: 100, tracked: false, costPrice: 8 },
    { id: "cold_coffee", name: "Cold Coffee", price: 190, category: "Cold Beverages & Mocktails", stock: 100, tracked: false, costPrice: 25 },
    { id: "cold_coffee_vanilla", name: "Cold Coffee with Vanilla", price: 250, category: "Cold Beverages & Mocktails", stock: 100, tracked: false, costPrice: 50 },
    { id: "plain_maggie", name: "Plain Maggie", price: 190, category: "Quick Bites, Fries & Maggie", stock: 100, tracked: false, costPrice: 40 },
    { id: "masala_maggie", name: "Masala Maggie", price: 220, category: "Quick Bites, Fries & Maggie", stock: 100, tracked: false, costPrice: 50 },
    { id: "vegetable_masala_maggie", name: "Vegetable Masala Maggie", price: 250, category: "Quick Bites, Fries & Maggie", stock: 100, tracked: false, costPrice: 60 },
    { id: "salty_french_fries", name: "Salty French Fries", price: 220, category: "Quick Bites, Fries & Maggie", stock: 100, tracked: false, costPrice: 50 },
    { id: "peri_peri_french_fries", name: "Peri peri French Fries", price: 250, category: "Quick Bites, Fries & Maggie", stock: 100, tracked: false, costPrice: 60 },
    { id: "cheese_french_fries", name: "Cheese French Fries", price: 280, category: "Quick Bites, Fries & Maggie", stock: 100, tracked: false, costPrice: 70 },
    { id: "kanda_bhaji", name: "Kanda Bhaji", price: 210, category: "High Tea Specials", stock: 100, tracked: false, costPrice: 40 },
    { id: "aloo_bhaji", name: "Aloo Bhaji", price: 210, category: "High Tea Specials", stock: 100, tracked: false, costPrice: 50 },
    { id: "corn_bhaji", name: "Corn Bhaji", price: 210, category: "High Tea Specials", stock: 100, tracked: false, costPrice: 45 },
    { id: "mix_bhaji", name: "Mix Bhaji", price: 280, category: "High Tea Specials", stock: 100, tracked: false, costPrice: 70 },
    { id: "veg_toast_sandwich", name: "Veg toast sandwich", price: 210, category: "Quick Bites, Fries & Maggie", stock: 100, tracked: false, costPrice: 50 },
    { id: "cheese_toast_sandwich", name: "Cheese Toast Sandwich", price: 210, category: "Quick Bites, Fries & Maggie", stock: 100, tracked: false, costPrice: 55 },
    { id: "cheese_chilly_toast", name: "Cheese Chilly Toast", price: 260, category: "Quick Bites, Fries & Maggie", stock: 100, tracked: false, costPrice: 65 },
    { id: "garlic_bread", name: "Garlic bread (4pcs)", price: 180, category: "Quick Bites, Fries & Maggie", stock: 100, tracked: false, costPrice: 40 },
    { id: "channa_masala_jain", name: "Channa masala ( jain )", price: 200, category: "Indian Main Course", stock: 100, tracked: false, costPrice: 40 },
    { id: "channa_masala_regular", name: "Channa masala ( Regular )", price: 200, category: "Indian Main Course", stock: 100, tracked: false, costPrice: 40 },
    { id: "peanut_masala", name: "Peanut masala", price: 150, category: "Starters & Bar Bites", stock: 100, tracked: false, costPrice: 35 },
    { id: "chakna_special", name: "Chakna Special", price: 260, category: "Starters & Bar Bites", stock: 100, tracked: false, costPrice: 80 },
    { id: "paneer_chilly_dry", name: "Paneer chilly dry", price: 280, category: "Starters & Bar Bites", stock: 100, tracked: false, costPrice: 90 },
    { id: "mud_bath_1", name: "Mud Bath (1 Person)", price: 1500, category: "Experiences & Add-ons", stock: 100, tracked: false, costPrice: 0, hidden: false, visible: true },
    { id: "mud_bath_2", name: "Mud Bath (2 Persons)", price: 2000, category: "Experiences & Add-ons", stock: 100, tracked: false, costPrice: 0, hidden: false, visible: true },
    { id: "mud_bath_3", name: "Mud Bath (3 Persons)", price: 3000, category: "Experiences & Add-ons", stock: 100, tracked: false, costPrice: 0, hidden: false, visible: true },
    { id: "celebration_decor", name: "Celebration decoration", price: 2000, category: "Experiences & Add-ons", stock: 100, tracked: false, costPrice: 0, hidden: false, visible: true }
];

const REQUIRED_ADDONS = [
    { id: "mud_bath_1", name: "Mud Bath (1 Person)", price: 1500, category: "Experiences & Add-ons", stock: 100, tracked: false, costPrice: 0, hidden: false, visible: true },
    { id: "mud_bath_2", name: "Mud Bath (2 Persons)", price: 2000, category: "Experiences & Add-ons", stock: 100, tracked: false, costPrice: 0, hidden: false, visible: true },
    { id: "mud_bath_3", name: "Mud Bath (3 Persons)", price: 3000, category: "Experiences & Add-ons", stock: 100, tracked: false, costPrice: 0, hidden: false, visible: true },
    { id: "celebration_decor", name: "Celebration decoration", price: 2000, category: "Experiences & Add-ons", stock: 100, tracked: false, costPrice: 0, hidden: false, visible: true }
];

export function getMenuItems(scope: InventoryScope = "ambrose") {
    const targetPath = getMenuFilePath(scope);

    // Amara Farms keeps a completely separate inventory file, initialized blank ([])
    // with zero default items or auto-appended add-ons.
    if (scope === "amara") {
        try {
            if (fs.existsSync(targetPath)) {
                const content = fs.readFileSync(targetPath, "utf8");
                const parsed = JSON.parse(content);
                if (!Array.isArray(parsed)) return [];
                const { items: migrated, changed } = migrateLegacyCategories(parsed);
                if (changed) {
                    saveMenuItems(migrated, "amara");
                }
                return migrated;
            }
            saveMenuItems([], "amara");
            return [];
        } catch (err) {
            console.error("Error reading Amara menu file:", err);
            return [];
        }
    }

    let items: any[] = [];
    try {
        if (fs.existsSync(targetPath)) {
            const content = fs.readFileSync(targetPath, "utf8");
            items = JSON.parse(content);
        } else {
            // Check if local repo copy exists to copy it over
            const localRepoPath = path.join(__dirname, "../../../menu_items.json");
            if (fs.existsSync(localRepoPath)) {
                const content = fs.readFileSync(localRepoPath, "utf8");
                items = JSON.parse(content);
                saveMenuItems(items, "ambrose");
            } else {
                items = JSON.parse(JSON.stringify(DEFAULT_MENU_ITEMS));
                saveMenuItems(items, "ambrose");
            }
        }
    } catch (err) {
        console.error("Error reading menu file:", err);
        items = JSON.parse(JSON.stringify(DEFAULT_MENU_ITEMS));
    }

    let fileChanged = false;
    const migration = migrateLegacyCategories(items);
    items = migration.items;
    if (migration.changed) fileChanged = true;

    // Ensure required add-ons exist in items array
    for (const addon of REQUIRED_ADDONS) {
        if (!items.some((i: any) => i.id === addon.id)) {
            items.push(addon);
            fileChanged = true;
        }
    }
    if (fileChanged) {
        try {
            saveMenuItems(items, "ambrose");
        } catch (err) {
            console.error("Failed to persist migrated menu items:", err);
        }
    }

    return items;
}

export function deductItemStock(itemId: string, quantity: number, scope: InventoryScope = "ambrose"): number {
    try {
        const menu = getMenuItems(scope);
        const menuItem = menu.find((m: any) => m.id === itemId || m.name.toLowerCase() === itemId.toLowerCase());
        if (menuItem && typeof menuItem.stock === "number") {
            menuItem.stock = Math.max(0, menuItem.stock - quantity);
            saveMenuItems(menu, scope);
            console.log(`[Inventory:${scope}] Deducted ${quantity} of ${itemId}. Remaining stock: ${menuItem.stock}`);
            return menuItem.stock;
        }
    } catch (err) {
        console.error(`Failed to deduct inventory stock for ${itemId} (${scope}):`, err);
    }
    return -1;
}

// Public Route: GET /api/hospitality/menu — Fetch all menu items (supports ?property=amara)
router.get("/menu", (req, res) => {
    try {
        const scope = resolveInventoryScope(req.query.property);
        const menu = getMenuItems(scope);
        return res.json(menu);
    } catch (err) {
        return res.status(500).json({ error: "Failed to read menu items" });
    }
});

// Download Menu PDF route (supports ?property=amara)
router.get("/menu/download-pdf", async (req, res) => {
    try {
        const scope = resolveInventoryScope(req.query.property);
        const menuItems = getMenuItems(scope).filter((item: any) => !item.hidden && item.visible !== false);
        const pdfOptions = scope === "amara"
            ? { propertyLabel: "Amara Farms", footerText: "Galaxia Resorts • Amara Farms Hospitality • www.galaxiaresorts.com" }
            : undefined;
        const pdfBuffer = await generateMenuPDF(menuItems, pdfOptions);
        const filename = scope === "amara" ? "Galaxia_Amara_Farms_Menu.pdf" : "Galaxia_Resorts_Menu.pdf";
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        return res.send(pdfBuffer);
    } catch (err: any) {
        console.error("Error generating menu PDF:", err);
        return res.status(500).json({ error: "Failed to generate menu PDF" });
    }
});

// Download Stock PDF route (supports ?property=amara)
router.get("/menu/download-stock-pdf", authMiddleware, async (req: AuthRequest, res) => {
    try {
        const scope = resolveInventoryScope(req.query.property);
        const isRanjit = (req.admin?.username || "").trim().toLowerCase() === "ranjit";
        if (scope === "amara" && req.admin?.role !== "owner" && req.admin?.role !== "developer" && !isRanjit) {
            return res.status(403).json({ error: "Insufficient permissions" });
        }
        const menuItems = getMenuItems(scope);
        const pdfOptions = scope === "amara"
            ? { propertyLabel: "Amara Farms", footerText: "Galaxia Resorts • Amara Farms Inventory Tracking System" }
            : undefined;
        const pdfBuffer = await generateStockPDF(menuItems, pdfOptions);
        const filename = scope === "amara" ? "Galaxia_Amara_Farms_Stock.pdf" : "Galaxia_Resorts_Stock.pdf";
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        return res.send(pdfBuffer);
    } catch (err: any) {
        console.error("Error generating stock PDF:", err);
        return res.status(500).json({ error: "Failed to generate stock PDF" });
    }
});

// Helper: Check if an item is a Chef prepared item (e.g. Fresh Lime Water, Fresh Lime Soda)
const isChefPreparedItem = (item: any) => {
    const name = (item?.name || item?.id || "").toLowerCase();
    return name.includes("lime");
};

// 0. Public Route: GET /api/hospitality/active-villas — Return currently checked-in units scoped by property
router.get("/active-villas", async (req, res) => {
    try {
        const scope = resolveInventoryScope(req.query.property);
        const checkedInBookings = await prisma.staycationBooking.findMany({
            where: {
                status: "checked_in",
                property: {
                    slug: scope === "amara" ? "amara-farms" : { in: ["ambrose", "amstel-nest"] }
                }
            },
            select: {
                id: true,
                customerName: true,
                assignedUnit: true,
                subProperty: { select: { name: true } },
                property: { select: { name: true } }
            }
        });

        const activeUnitsSet = new Set<string>();

        checkedInBookings.forEach(booking => {
            if (booking.assignedUnit) {
                booking.assignedUnit.split(",").forEach(u => {
                    const trimmed = u.trim();
                    if (trimmed) activeUnitsSet.add(trimmed);
                });
            }
            if (booking.subProperty?.name) {
                activeUnitsSet.add(booking.subProperty.name.trim());
            }
        });

        return res.json({
            activeVillas: Array.from(activeUnitsSet)
        });
    } catch (err: any) {
        console.error("Error fetching active villas:", err);
        return res.status(500).json({ error: "Failed to fetch active villas" });
    }
});

// 1. Public Route: POST /api/hospitality/requests — Submit request from a guest villa e-menu or staff
router.post("/requests", async (req, res) => {
    try {
        const { villaName, itemCategory, items, isOwnerMode, createdBy: bodyCreatedBy, property: bodyProperty } = req.body;

        if (!villaName || !itemCategory || !items || !Array.isArray(items)) {
            return res.status(400).json({ error: "villaName, itemCategory, and items array are required" });
        }

        const explicitProperty = bodyProperty ?? req.query.property;
        const scope: InventoryScope = explicitProperty
            ? resolveInventoryScope(explicitProperty)
            : (isAmaraVillaName(villaName) ? "amara" : "ambrose");

        const now = new Date();

        // Determine creator/puncher identity
        let createdBy = "Direct";
        let decodedRole = "";
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith("Bearer ")) {
            try {
                const token = authHeader.split(" ")[1];
                const decoded = jwt.verify(token, process.env.JWT_SECRET || "fallback-secret") as any;
                decodedRole = decoded?.role || "";
                if (decoded?.username) {
                    const u = decoded.username.toLowerCase();
                    if (u === "chef") createdBy = "Chef";
                    else if (u === "ranjit") createdBy = "Ranjit";
                    else if (u === "devi" || u === "devidas") createdBy = "Devidas";
                    else createdBy = decoded.displayName || decoded.username;
                }
            } catch {
                // Ignore token errors for public guest submissions
            }
        }

        if (scope === "amara" && isOwnerMode && decodedRole !== "owner" && decodedRole !== "developer") {
            return res.status(403).json({ error: "Insufficient permissions for Amara owner mode order" });
        }

        if (bodyCreatedBy && typeof bodyCreatedBy === "string" && bodyCreatedBy.trim()) {
            const raw = bodyCreatedBy.trim();
            const u = raw.toLowerCase();
            if (u === "chef") createdBy = "Chef";
            else if (u === "ranjit") createdBy = "Ranjit";
            else if (u === "devi" || u === "devidas") createdBy = "Devidas";
            else createdBy = raw;
        }

        // Find active checked-in booking for this villa/room within the target property scope
        // (Amara public links still succeed without an active check-in, while linking when checked in)
        let activeBooking: any = null;
        if (!isOwnerMode) {
            const activeBookings = await prisma.staycationBooking.findMany({
                where: {
                    status: "checked_in",
                    property: {
                        slug: scope === "amara" ? "amara-farms" : { in: ["ambrose", "amstel-nest"] }
                    }
                },
                include: {
                    subProperty: true
                }
            });

            activeBooking = activeBookings.find(booking => {
                if (booking.assignedUnit) {
                    const units = booking.assignedUnit.split(",").map(u => u.trim().toLowerCase());
                    if (units.includes(villaName.toLowerCase())) return true;
                }
                if (scope !== "amara" && booking.subProperty?.name.toLowerCase() === villaName.toLowerCase()) return true;
                return false;
            });

            // Strict enforcement for Ambrose / Amstel Nest: Direct guest orders MUST have an active checked-in booking
            if (scope !== "amara" && createdBy === "Direct" && !activeBooking) {
                return res.status(403).json({
                    error: "This villa does not have an active check-in. Complete your check-in in order to view this page and place orders."
                });
            }
        }

        // Auto-decrement stock for each ordered item in the scoped inventory file
        try {
            const menu = getMenuItems(scope);
            let menuChanged = false;
            
            for (const orderedItem of items) {
                // Find matching item in menu (by matching name or id)
                const menuItem = menu.find((m: any) => 
                    m.id === orderedItem.id || 
                    m.name.toLowerCase() === orderedItem.name.toLowerCase()
                );
                
                if (menuItem && typeof menuItem.stock === "number") {
                    menuItem.stock = Math.max(0, menuItem.stock - (orderedItem.quantity || 1));
                    menuChanged = true;
                }
            }
            
            if (menuChanged) {
                saveMenuItems(menu, scope);
            }
        } catch (stockErr) {
            console.error(`Failed to auto-decrement stock (${scope}):`, stockErr);
        }

        // If this is an Owner Mode order, return early so no request record is created in DB and no WhatsApp messages are sent
        if (isOwnerMode) {
            return res.status(201).json({
                success: true,
                isOwnerOrder: true,
                message: "Owner order processed — stock updated without routing to staff."
            });
        }

        // Attach bookedBy attribute to all items in Json array
        const itemsWithAttribution = items.map((item: any) => ({
            ...item,
            bookedBy: item.bookedBy || createdBy
        }));

        const request = await prisma.hospitalityRequest.create({
            data: {
                villaName,
                itemCategory,
                items: itemsWithAttribution,
                status: "pending",
                isBilled: false,
                bookingId: activeBooking ? activeBooking.id : null
            }
        });

        // Send WhatsApp notification to hospitality staff & managers (Ambrose / Amstel Nest only)
        if (scope !== "amara") {
            try {
                // Build items summary string joined by commas (Meta templates reject newlines)
                const itemsSummary = items.map((i: any) => {
                    const commentText = i.comment && i.comment.trim() ? ` (${i.comment.trim().replace(/\s+/g, " ")})` : '';
                    return `${i.quantity}x ${i.name}${commentText}`;
                }).join(", ");
                // Calculate total
                const total = items.reduce((sum: number, i: any) => sum + (i.price * i.quantity), 0);
                // Format timestamp in IST
                const orderTime = now.toLocaleString("en-IN", {
                    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
                    hour12: true, timeZone: "Asia/Kolkata"
                });

                const isAddOns = ADDON_ORDER_CATEGORIES.has(itemCategory);
                const hasChefItem = items.some((i: any) => isChefPreparedItem(i));
                const isChefOrder = !isAddOns && (CHEF_ORDER_CATEGORIES.has(itemCategory) || hasChefItem);

                const templateName = isChefOrder
                    ? "hospitality_hightea_order"
                    : "hospitality_housekeeping_order";

                // Manager 1 (Ranjit): 7355630009, Manager 2 (Devidas): 9923500208, Mangesh: 8446564227, Rishab: 9296410050, Rishu: 7488785199, Chottu: 7307829276
                // Chef phone removed — all food/beverage orders go to all non-chef food staff; Add-ons go to Ranjit & Devidas.
                const foodRecipientPhones = ["7355630009", "9923500208", "8446564227", "9296410050", "7488785199", "7307829276"];
                const recipientPhones = isAddOns
                    ? ["7355630009", "9923500208"]
                    : foodRecipientPhones;

                for (const recipientPhone of recipientPhones) {
                    try {
                        await sendWhatsAppTemplateMessage(
                            "otp",
                            recipientPhone,
                            templateName,
                            [villaName, itemsSummary, String(total), orderTime]
                        );
                    } catch (sendErr: any) {
                        console.error(`Hospitality WhatsApp failed for ${recipientPhone}:`, sendErr.message);
                    }
                }
            } catch (waErr: any) {
                console.error("Hospitality WhatsApp notification failed:", waErr.message);
                // Don't fail the request if WhatsApp fails
            }
        }

        return res.status(201).json({
            success: true,
            request,
            linkedBooking: activeBooking ? { id: activeBooking.id, guestName: activeBooking.customerName } : null
        });
    } catch (error) {
        console.error("Error creating hospitality request:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// ───────────────────────────────────────────────────────────────
// Authenticated Routes below
// ───────────────────────────────────────────────────────────────
router.use(authMiddleware);

// 2. GET /api/hospitality/requests — Fetch hospitality requests (supports portal=housekeeping|chef, category, status, foodDeliveries)
router.get("/requests", async (req: AuthRequest, res) => {
    try {
        const { category, portal, status, bookingId, isBilled, date, chefOnly, excludeChefItems, foodDeliveries } = req.query;
        const where: any = {};

        const portalStr = portal ? String(portal).trim().toLowerCase() : "";

        if (foodDeliveries === "true") {
            // Housekeeping food delivery section fetches requests marked as "prepared" by chef
            where.status = "prepared";
        } else {
            if (portalStr === "housekeeping") {
                where.itemCategory = { in: Array.from(HOUSEKEEPING_ORDER_CATEGORIES) };
            } else if (portalStr === "chef") {
                where.itemCategory = { in: [...CHEF_ORDER_CATEGORIES, ...LIME_SPLIT_CATEGORIES] };
            } else if (category) {
                const catStr = String(category);
                if (NEW_MENU_CATEGORY_SET.has(catStr)) {
                    where.itemCategory = catStr;
                } else if (catStr.includes("|")) {
                    where.itemCategory = { in: catStr.split("|").map(c => c.trim()).filter(Boolean) };
                } else if (catStr.includes(",")) {
                    where.itemCategory = { in: catStr.split(",").map(c => c.trim()).filter(Boolean) };
                } else {
                    where.itemCategory = catStr;
                }
            }
            if (status) {
                where.status = String(status);
            }
        }

        if (bookingId) {
            const parsed = parseInt(String(bookingId));
            if (!isNaN(parsed)) where.bookingId = parsed;
        }
        if (isBilled !== undefined) {
            where.isBilled = isBilled === "true";
        }
        if (date) {
            const dateStr = String(date); // YYYY-MM-DD
            const start = new Date(`${dateStr}T00:00:00`);
            const end = new Date(`${dateStr}T23:59:59.999`);
            where.createdAt = { gte: start, lte: end };
        }

        const requests = await prisma.hospitalityRequest.findMany({
            where,
            orderBy: { createdAt: "desc" },
            include: {
                booking: {
                    select: {
                        id: true,
                        customerName: true,
                        bookingRef: true,
                        propertyId: true,
                        property: { select: { name: true, slug: true } },
                        subProperty: { select: { name: true } }
                    }
                }
            }
        });

        // Parse items — handle both old stringified and new array format
        let parsedRequests = requests.map(req => {
            let parsedItems = req.items;
            if (typeof parsedItems === "string") {
                try { parsedItems = JSON.parse(parsedItems); } catch { parsedItems = []; }
            }
            const bookedBy = Array.isArray(parsedItems) && (parsedItems[0] as any)?.bookedBy 
                ? (parsedItems[0] as any).bookedBy 
                : ((parsedItems as any)?.bookedBy || "Direct");
            return { ...req, items: parsedItems, bookedBy };
        });

        // Additional Chef vs Housekeeping item filtering & segregation on Cold Beverages & legacy Normal orders
        const wantChefOnly = portalStr === "chef" || chefOnly === "true";
        const wantExcludeChef = portalStr === "housekeeping" || excludeChefItems === "true";

        if (wantChefOnly) {
            parsedRequests = parsedRequests
                .map(r => {
                    if (!LIME_SPLIT_CATEGORIES.has(r.itemCategory)) return r;
                    return {
                        ...r,
                        items: Array.isArray(r.items) ? r.items.filter((i: any) => isChefPreparedItem(i)) : []
                    };
                })
                .filter(r => Array.isArray(r.items) && r.items.length > 0);
        } else if (wantExcludeChef) {
            parsedRequests = parsedRequests
                .map(r => {
                    if (!LIME_SPLIT_CATEGORIES.has(r.itemCategory)) return r;
                    return {
                        ...r,
                        items: Array.isArray(r.items) ? r.items.filter((i: any) => !isChefPreparedItem(i)) : []
                    };
                })
                .filter(r => Array.isArray(r.items) && r.items.length > 0);
        }

        if (req.query.property !== undefined) {
            const reqScope = resolveInventoryScope(req.query.property);
            parsedRequests = parsedRequests.filter(r =>
                reqScope === "amara" ? isAmaraRequestRecord(r) : !isAmaraRequestRecord(r)
            );
        }

        return res.json(parsedRequests);
    } catch (error) {
        console.error("Error fetching hospitality requests:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// 3. PUT /api/hospitality/requests/:id — Update request (status, villa, items)
router.put("/requests/:id", async (req: AuthRequest, res) => {
    try {
        const id = parseInt(req.params.id as string);
        const { status, villaName, itemCategory, items } = req.body;

        if (isNaN(id)) {
            return res.status(400).json({ error: "Invalid request ID" });
        }

        const existing = await prisma.hospitalityRequest.findUnique({
            where: { id },
            include: {
                booking: { select: { property: { select: { slug: true } } } }
            }
        });

        if (!existing) {
            return res.status(404).json({ error: "Hospitality request not found" });
        }

        const userRole = req.admin?.role || "";
        const cat = itemCategory || existing.itemCategory;
        const username = req.admin?.username || "";
        const isRanjit = username.trim().toLowerCase() === "ranjit";
        const isAmaraReq = isAmaraRequestRecord(existing);

        if (isRanjit && isAmaraReq && (villaName !== undefined || itemCategory !== undefined || items !== undefined)) {
            return res.status(403).json({ error: "Ranjit profile is not permitted to edit Amara Farms hospitality orders." });
        }
        
        // Restriction: Ranjit and Devi/Devidas cannot edit housekeeping or Add-ons orders (except status updates)
        if (["ranjit", "devi", "devidas"].includes(username.toLowerCase()) && (HOUSEKEEPING_ORDER_CATEGORIES.has(existing.itemCategory) || HOUSEKEEPING_ORDER_CATEGORIES.has(cat))) {
            if (villaName !== undefined || itemCategory !== undefined || items !== undefined) {
                return res.status(403).json({ error: "Ranjit and Devidas profiles are not permitted to edit housekeeping or add-on orders." });
            }
        }
        
        // Restriction: Only chef/owner/dev (and Kittu) can edit/modify items in active Chef requests
        if (CHEF_ORDER_CATEGORIES.has(cat) && status !== "fulfilled") {
            const isKittu = username.trim().toLowerCase() === "kittu";
            if (userRole !== "chef" && userRole !== "owner" && userRole !== "developer" && !isKittu) {
                return res.status(403).json({ error: "Only chef profile can modify active kitchen/high-tea requests." });
            }
        }

        const data: any = {};
        if (status !== undefined) data.status = status;
        if (villaName !== undefined) data.villaName = villaName;
        if (itemCategory !== undefined) data.itemCategory = itemCategory;
        if (items !== undefined) {
            let existingItems: any[] = [];
            if (typeof existing.items === "string") {
                try { existingItems = JSON.parse(existing.items); } catch {}
            } else if (Array.isArray(existing.items)) {
                existingItems = existing.items as any[];
            }
            const existingBookedBy = existingItems[0]?.bookedBy || "Direct";
            data.items = items.map((i: any) => ({
                ...i,
                bookedBy: i.bookedBy || existingBookedBy
            }));
            
            // Send email if items were removed or reduced
            try {
                let existingItems: any[] = [];
                let newItemsList: any[] = items;
                if (typeof existing.items === "string") {
                    existingItems = JSON.parse(existing.items);
                } else if (Array.isArray(existing.items)) {
                    existingItems = existing.items as any[];
                }
                
                const removedDetails: string[] = [];
                existingItems.forEach((oldItem: any) => {
                    const matched = newItemsList.find((newItem: any) => newItem.name === oldItem.name);
                    if (!matched) {
                        removedDetails.push(`Removed item: ${oldItem.name} (Qty: ${oldItem.quantity})`);
                    } else if (matched.quantity < oldItem.quantity) {
                        removedDetails.push(`Reduced item: ${oldItem.name} from ${oldItem.quantity} to ${matched.quantity}`);
                    }
                });

                if (removedDetails.length > 0) {
                    sendOrderDeletionNotification({
                        performedBy: req.admin?.username || "Staff",
                        role: userRole,
                        actionType: "modification",
                        villaName: villaName || existing.villaName,
                        category: cat,
                        details: removedDetails.join("\n")
                    });

                    // Log to database chefLogs
                    await prisma.chefLog.create({
                        data: {
                            adminId: req.admin?.id,
                            actionType: "modify_request",
                            details: `Villa ${villaName || existing.villaName} (${cat}): ${removedDetails.join("\n")}`
                        }
                    });
                }
            } catch (err) {
                console.error("Error parsing items for email alert:", err);
            }

            // Re-calculate bookingId based on target villa
            const targetVilla = villaName || existing.villaName;
            const now = new Date();
            const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

            const activeBookings = await prisma.staycationBooking.findMany({
                where: {
                    status: { in: ["confirmed", "checked_in"] },
                    checkInDate: { lte: todayStart },
                    checkOutDate: { gte: todayStart }
                },
                include: {
                    subProperty: true
                }
            });

            const activeBooking = activeBookings.find(booking => {
                if (booking.assignedUnit) {
                    const units = booking.assignedUnit.split(",").map(u => u.trim().toLowerCase());
                    if (units.includes(targetVilla.toLowerCase())) return true;
                }
                if (booking.subProperty?.name.toLowerCase() === targetVilla.toLowerCase()) return true;
                return false;
            });
            data.bookingId = activeBooking ? activeBooking.id : null;
        }

        const updated = await prisma.hospitalityRequest.update({
            where: { id },
            data
        });

        return res.json({ success: true, request: updated });
    } catch (error) {
        console.error("Error updating hospitality request:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// 4. PUT /api/hospitality/requests/bill/:bookingId — Mark all pending requests for a booking as billed
router.put("/requests/bill/:bookingId", async (req: AuthRequest, res) => {
    try {
        const bookingId = parseInt(req.params.bookingId as string);
        if (isNaN(bookingId)) {
            return res.status(400).json({ error: "Invalid booking ID" });
        }

        await prisma.hospitalityRequest.updateMany({
            where: {
                bookingId,
                status: "fulfilled",
                isBilled: false
            },
            data: {
                isBilled: true
            }
        });

        return res.json({ success: true });
    } catch (error) {
        console.error("Error marking requests as billed:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// 5. GET /api/hospitality/allocations — Fetch active allocations (checked in with allotted villa) for a given date
router.get("/allocations", async (req: AuthRequest, res) => {
    try {
        const dateStr = req.query.date as string;
        const filterDate = dateStr ? new Date(dateStr) : new Date();
        const startOfDay = new Date(filterDate.getFullYear(), filterDate.getMonth(), filterDate.getDate());
        const endOfDay = new Date(filterDate.getFullYear(), filterDate.getMonth(), filterDate.getDate(), 23, 59, 59, 999);

        // Only show allocations for Ambrose, Amstel Nest, and Amara Farms where checkin is complete and unit is allotted
        const bookings = await prisma.staycationBooking.findMany({
            where: {
                status: "checked_in",
                checkInDate: { lte: endOfDay },
                checkOutDate: { gte: startOfDay },
                property: {
                    slug: { in: ["ambrose", "amstel-nest", "amara-farms"] }
                },
                assignedUnit: { not: null }
            },
            include: {
                subProperty: true,
                property: { select: { id: true, slug: true, name: true } }
            }
        });

        const targetDateStr =
            (dateStr && formatYmdFromInput(dateStr)) ||
            new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

        const result = bookings
            .filter(b => b.assignedUnit && b.assignedUnit.trim() !== "" && b.assignedUnit !== "Standard Cottage")
            .map(b => ({ b, stayInfo: getStayDisplayInfo(b) }))
            .filter(({ b, stayInfo }) => {
                if (!stayInfo.isOneDayStay) return true;
                const checkInStr = formatYmdFromInput(b.checkInDate);
                return checkInStr === targetDateStr;
            })
            .map(({ b, stayInfo }) => ({
                bookingId: b.id,
                bookingRef: b.bookingRef,
                guestName: b.customerName,
                villaName: b.assignedUnit!,
                checkInDate: b.checkInDate,
                checkOutDate: b.checkOutDate,
                status: b.status,
                addons: b.addons || null,
                subProperty: b.subProperty
                    ? { id: b.subProperty.id, slug: b.subProperty.slug, name: b.subProperty.name }
                    : null,
                assignedUnit: b.assignedUnit || null,
                propertySlug: b.property?.slug || null,
                propertyName: b.property?.name || null,
                stayDisplay: stayInfo
            }));

        return res.json(result);
    } catch (error) {
        console.error("Error fetching hospitality allocations:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// 6. DELETE /api/hospitality/requests/:id — Delete a hospitality request
router.delete("/requests/:id", async (req: AuthRequest, res) => {
    try {
        const id = parseInt(req.params.id as string);
        if (isNaN(id)) {
            return res.status(400).json({ error: "Invalid request ID" });
        }

        const existing = await prisma.hospitalityRequest.findUnique({
            where: { id },
            include: {
                booking: { select: { property: { select: { slug: true } } } }
            }
        });

        if (!existing) {
            return res.status(404).json({ error: "Hospitality request not found" });
        }

        const userRole = req.admin?.role || "";
        const username = req.admin?.username || "";

        if (username.trim().toLowerCase() === "ranjit" && isAmaraRequestRecord(existing)) {
            return res.status(403).json({ error: "Ranjit profile is not permitted to delete Amara Farms hospitality orders." });
        }
        
        // Restriction: Ranjit and Devi/Devidas cannot delete housekeeping or Add-ons orders
        if (HOUSEKEEPING_ORDER_CATEGORIES.has(existing.itemCategory) && ["ranjit", "devi", "devidas"].includes(username.toLowerCase())) {
            return res.status(403).json({ error: "Ranjit and Devidas profiles are not permitted to delete housekeeping or add-on orders." });
        }
        
        if (CHEF_ORDER_CATEGORIES.has(existing.itemCategory) && existing.status !== "fulfilled") {
            const isKittu = username.trim().toLowerCase() === "kittu";
            if (userRole !== "chef" && userRole !== "owner" && userRole !== "developer" && !isKittu) {
                return res.status(403).json({ error: "Only chef profile can cancel/delete active kitchen/high-tea requests." });
            }
        }

        // Send email alert on order deletion
        try {
            let itemDesc = "";
            if (typeof existing.items === "string") {
                const parsed = JSON.parse(existing.items);
                itemDesc = parsed.map((i: any) => `${i.name} (Qty: ${i.quantity})`).join(", ");
            } else if (Array.isArray(existing.items)) {
                itemDesc = (existing.items as any[]).map((i: any) => `${i.name} (Qty: ${i.quantity})`).join(", ");
            }
            sendOrderDeletionNotification({
                performedBy: req.admin?.username || "Staff",
                role: userRole,
                actionType: "deletion",
                villaName: existing.villaName,
                category: existing.itemCategory,
                details: `Entire order deleted. Items included: ${itemDesc}`
            });

            // Log to database chefLogs
            await prisma.chefLog.create({
                data: {
                    adminId: req.admin?.id,
                    actionType: "delete_request",
                    details: `Villa ${existing.villaName} (${existing.itemCategory}): Entire order deleted. Items included: ${itemDesc}`
                }
            });
        } catch (err) {
            console.error("Error constructing deletion email details:", err);
        }

        await prisma.hospitalityRequest.delete({
            where: { id }
        });

        return res.json({ success: true });
    } catch (error) {
        console.error("Error deleting hospitality request:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// 7. PUT /api/hospitality/menu — Update menu items list (supports ?property=amara)
router.put("/menu", async (req: AuthRequest, res) => {
    try {
        const scope = resolveInventoryScope(req.query.property || req.body?.property);
        if (scope === "amara" && req.admin?.role !== "owner" && req.admin?.role !== "developer") {
            return res.status(403).json({ error: "Insufficient permissions" });
        }
        const { menuItems } = req.body;
        if (!menuItems || !Array.isArray(menuItems)) {
            return res.status(400).json({ error: "menuItems array is required" });
        }
        saveMenuItems(menuItems, scope);
        return res.json({ success: true, menuItems });
    } catch (err) {
        console.error("Error saving menu file:", err);
        return res.status(500).json({ error: "Failed to save menu items" });
    }
});

// 8. GET /api/hospitality/insights — Aggregated item order analytics (supports ?property=amara)
router.get("/insights", async (req: AuthRequest, res) => {
    try {
        const scope = resolveInventoryScope(req.query.property);
        if (scope === "amara" && req.admin?.role !== "owner" && req.admin?.role !== "developer") {
            return res.status(403).json({ error: "Insufficient permissions" });
        }
        const { startDate, endDate } = req.query;
        const whereClause: any = { status: "fulfilled" };
        if (startDate || endDate) {
            whereClause.createdAt = {};
            if (startDate) {
                const s = new Date((startDate as string) + "T00:00:00");
                if (!isNaN(s.getTime())) whereClause.createdAt.gte = s;
            }
            if (endDate) {
                const e = new Date((endDate as string) + "T23:59:59.999");
                if (!isNaN(e.getTime())) whereClause.createdAt.lte = e;
            }
        }

        const rawRequests = await prisma.hospitalityRequest.findMany({
            where: whereClause,
            select: {
                items: true,
                itemCategory: true,
                createdAt: true,
                villaName: true,
                booking: { select: { property: { select: { slug: true } } } }
            }
        });
        const allRequests = rawRequests.filter(r =>
            scope === "amara" ? isAmaraRequestRecord(r) : !isAmaraRequestRecord(r)
        );

        const menu = getMenuItems(scope);

        // Build per-item stats with costPrice from menu
        const itemStats: Record<string, {
            id: string; name: string; price: number; category: string;
            totalOrdered: number; totalRevenue: number; estimatedCost: number;
            orderDates: string[]; costPrice: number;
        }> = {};

        // Initialize from menu
        menu.forEach((item: any) => {
            itemStats[item.id] = {
                id: item.id, name: item.name, price: item.price, category: item.category,
                totalOrdered: 0, totalRevenue: 0, estimatedCost: 0, orderDates: [],
                costPrice: item.costPrice || 0
            };
        });

        // Aggregate from fulfilled requests
        let totalOrders = 0;
        let totalRevenue = 0;
        const categoryStats: Record<string, { orders: number; revenue: number; cost: number }> = {};
        for (const catName of NEW_MENU_CATEGORIES) {
            categoryStats[catName] = { orders: 0, revenue: 0, cost: 0 };
        }

        for (const req of allRequests) {
            let parsedItems = req.items as any;
            // Handle double-stringified items from old data
            if (typeof parsedItems === "string") {
                try { parsedItems = JSON.parse(parsedItems); } catch { continue; }
            }
            if (!Array.isArray(parsedItems)) continue;
            totalOrders++;
            const dateStr = req.createdAt.toISOString().split("T")[0];

            for (const item of parsedItems) {
                const qty = item.quantity || 1;
                const itemId = item.id || item.name?.toLowerCase().replace(/\s+/g, "_");
                const price = item.price || 0;
                const revenue = price * qty;
                const menuCostPrice = itemStats[itemId]?.costPrice || 0;
                const cost = menuCostPrice * qty;

                if (!itemStats[itemId]) {
                    itemStats[itemId] = {
                        id: itemId, name: item.name || itemId, price, category: item.category || req.itemCategory || "Cold Beverages & Mocktails",
                        totalOrdered: 0, totalRevenue: 0, estimatedCost: 0, orderDates: [], costPrice: 0
                    };
                }

                itemStats[itemId].totalOrdered += qty;
                itemStats[itemId].totalRevenue += revenue;
                itemStats[itemId].estimatedCost += cost;
                if (!itemStats[itemId].orderDates.includes(dateStr)) {
                    itemStats[itemId].orderDates.push(dateStr);
                }

                totalRevenue += revenue;
                const cat = req.itemCategory || "Cold Beverages & Mocktails";
                if (!categoryStats[cat]) {
                    categoryStats[cat] = { orders: 0, revenue: 0, cost: 0 };
                }
                categoryStats[cat].orders += qty;
                categoryStats[cat].revenue += revenue;
                categoryStats[cat].cost += cost;
            }
        }

        const itemList = Object.values(itemStats)
            .filter(i => i.totalOrdered > 0)
            .sort((a, b) => b.totalOrdered - a.totalOrdered);

        const totalEstimatedCost = itemList.reduce((s, i) => s + i.estimatedCost, 0);

        return res.json({
            totalOrders,
            totalRevenue,
            totalEstimatedCost,
            totalProfit: totalRevenue - totalEstimatedCost,
            categoryStats,
            items: itemList,
            mostOrdered: itemList.slice(0, 5),
            leastOrdered: [...itemList].sort((a, b) => a.totalOrdered - b.totalOrdered).slice(0, 5),
        });
    } catch (error) {
        console.error("Error generating insights:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// 9. PATCH /api/hospitality/allocations/:bookingId — Re-allot cottage & re-send WhatsApp notification (owner, developer, ranjit, devidas)
router.patch("/allocations/:bookingId", async (req: AuthRequest, res) => {
    try {
        const role = req.admin?.role;
        const username = (req.admin?.username || "").toLowerCase();
        const isAllowed = role === "owner" || role === "developer" || ["ranjit", "devi", "devidas"].includes(username);
        if (!isAllowed) {
            return res.status(403).json({ error: "Insufficient permissions to edit villa allotments" });
        }

        const bookingId = parseInt(req.params.bookingId as string);
        const { assignedUnit } = req.body;

        if (isNaN(bookingId)) {
            return res.status(400).json({ error: "Invalid booking ID" });
        }
        if (!assignedUnit || typeof assignedUnit !== "string" || !assignedUnit.trim()) {
            return res.status(400).json({ error: "assignedUnit is required" });
        }

        const existing = await prisma.staycationBooking.findUnique({
            where: { id: bookingId },
            include: { property: true }
        });
        if (!existing) {
            return res.status(404).json({ error: "Booking not found" });
        }

        // Update the assigned unit
        const updated = await prisma.staycationBooking.update({
            where: { id: bookingId },
            data: { assignedUnit: assignedUnit.trim() },
            include: { property: true, subProperty: true }
        });

        // Re-send the check-in WhatsApp notification with the new unit (Ambrose / Amstel Nest only)
        let whatsappSent = false;
        if (updated.property?.slug !== "amara-farms") {
            try {
                const guestPhone = decrypt(updated.customerPhone);
                const firstUnit = assignedUnit.trim().split(",")[0].trim();
                const slugifiedUnit = firstUnit.toLowerCase().replace(/\s+/g, "-");
                const menuUrl = `galaxiaresorts.com/hospitalityemenu/${slugifiedUnit}`;

                whatsappSent = await sendWhatsAppTemplateMessage(
                    "otp",
                    guestPhone,
                    "hospitality_checkin_notification",
                    [assignedUnit.trim(), menuUrl]
                );
            } catch (waErr: any) {
                console.error("Re-allotment WhatsApp notification failed:", waErr.message);
            }
        }

        return res.json({
            success: true,
            booking: {
                bookingId: updated.id,
                bookingRef: updated.bookingRef,
                guestName: updated.customerName,
                villaName: updated.assignedUnit || updated.subProperty?.name || "Unassigned",
                checkInDate: updated.checkInDate,
                checkOutDate: updated.checkOutDate,
                status: updated.status
            },
            whatsappSent
        });
    } catch (error) {
        console.error("Error re-allotting cottage:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

export default router;
