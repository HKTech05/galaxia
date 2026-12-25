"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
    LayoutDashboard,
    CalendarDays,
    Hotel,
    Users,
    MessageSquare,
    Settings,
    LogOut,
    Menu,
    X,
    Film,
    Building,
    ChevronDown,
    Eye,
    Globe,
    BadgeDollarSign,
    Ticket,
    Star,
    ClipboardList,
    Smartphone,
    FileText,
    ScrollText,
    ChefHat,
    UtensilsCrossed,
    Package,
    ShieldCheck,
    UserCheck
} from "lucide-react";
import { useState, useEffect } from "react";
import { api } from "../../lib/api";

const navigationParams = [
    { name: "Dashboard", href: "/admin", icon: LayoutDashboard },
    { name: "Bookings", href: "/admin/bookings", icon: CalendarDays },
    { name: "Properties", href: "/admin/properties", icon: Hotel },
    { name: "Users", href: "/admin/users", icon: Users },
    { name: "Chatbot", href: "/admin/chatbot", icon: MessageSquare },
    { name: "Settings", href: "/admin/settings", icon: Settings },
];

// Admin3 top-level items (owner/dev only)
const admin3TopItems = [
    { name: "Dashboard", href: "/admin3", icon: LayoutDashboard },
    { name: "Bookings", href: "/admin3/stay-bookings", icon: ClipboardList },
    { name: "Quotation", href: "/admin3/quotation", icon: ScrollText },
];

// Admin3 Daily Checkins dropdown items
const admin3DailyCheckinItems = [
    { name: "Properties", href: "/admin3/properties-view-2", icon: Hotel },
    { name: "Digital Diaries", href: "/admin3/dd-view", icon: Film },
];

// Admin3 receptionist desk items — each entry maps to property slugs for filtering
const admin3ReceptionistItems = [
    { name: "Digital Diaries", href: "/admin3/digital-diaries", icon: Film, slugs: ["dd"] },
    { name: "Heavenly Villa & Hill View", href: "/admin3/heavenly-villa", icon: Hotel, slugs: ["heavenly-villa", "hill-view"] },
    { name: "Mount View & La Paraiso", href: "/admin3/views-paraiso", icon: Hotel, slugs: ["mount-view", "la-paraiso"] },
    { name: "Ambrose", href: "/admin3/ambrose", icon: Hotel, slugs: ["ambrose"] },
    { name: "Amstel Nest", href: "/admin3/amstel", icon: Hotel, slugs: ["amstel-nest"] },
    { name: "Amara Farms", href: "/admin3/amara-farms", icon: Hotel, slugs: ["amara-farms"] },
];

const admin3StaycationReceptionistItems = [
    { name: "Heavenly Villa & Hill View", href: "/admin3/heavenly-villa", icon: Hotel },
    { name: "Mount View & La Paraiso", href: "/admin3/views-paraiso", icon: Hotel },
    { name: "Ambrose", href: "/admin3/ambrose", icon: Hotel },
    { name: "Amstel Nest", href: "/admin3/amstel", icon: Hotel },
    { name: "Amara Farms", href: "/admin3/amara-farms", icon: Hotel },
];

// Admin3 bottom items (owner/dev only)
const admin3BottomItems = [
    { name: "Cash Management", href: "/admin3/employees", icon: BadgeDollarSign },
    { name: "UPI Management", href: "/admin3/upi-management", icon: Smartphone },
    { name: "Employees", href: "/admin3/booking-employees", icon: UserCheck, ownerOnly: true },
    { name: "Coupons", href: "/admin3/coupons", icon: Ticket },
    { name: "Properties", href: "/admin3/properties-mgmt", icon: Building },
    { name: "Users", href: "/admin3/users", icon: Users },
    { name: "Reviews", href: "/admin3/reviews", icon: Star },
    { name: "Reports", href: "/admin3/reports", icon: FileText },
    { name: "Photo Manager", href: "/admin3/website-view", icon: Globe },
    { name: "Settings", href: "/admin3/settings", icon: Settings },
];

export default function AdminSidebar({ isAdmin3 = false }: { isAdmin3?: boolean }) {
    const pathname = usePathname();
    const router = useRouter();
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const [receptionistOpen, setReceptionistOpen] = useState(false);
    const [dailyCheckinsOpen, setDailyCheckinsOpen] = useState(false);

    // Admin profile for property-scoped access
    const getInitialAdmin = () => {
        if (typeof window === "undefined") return { role: "", username: "", displayName: "", assignedProperties: null };
        try {
            const stored = localStorage.getItem("galaxia_admin");
            if (stored) return JSON.parse(stored);
        } catch {}
        return { role: "", username: "", displayName: "", assignedProperties: null };
    };

    const [assignedProperties, setAssignedProperties] = useState<string[] | null>(() => getInitialAdmin().assignedProperties || null);
    const [adminRole, setAdminRole] = useState<string>(() => getInitialAdmin().role || "");
    const [adminDisplayName, setAdminDisplayName] = useState<string>(() => getInitialAdmin().displayName || "");
    const [adminUsername, setAdminUsername] = useState<string>(() => getInitialAdmin().username || "");
    const [profileLoaded, setProfileLoaded] = useState(false);

    useEffect(() => {
        if (!isAdmin3) return;
        api.get("/auth/me").then(data => {
            setAdminRole(data?.role || "");
            setAdminDisplayName(data?.displayName || "");
            setAdminUsername(data?.username || "");
            setAssignedProperties(data?.assignedProperties || null);
            setProfileLoaded(true);
        }).catch(() => { setProfileLoaded(true); });
    }, [isAdmin3]);

    useEffect(() => {
        if (!isAdmin3 || !adminUsername) return;
        
        const isTestUser = adminRole === "test_viewer" || adminUsername === "test";
        if (isTestUser) {
            const allowedPaths = [
                "/admin3",
                "/admin3/properties-view-2",
                "/admin3/dd-view",
                "/admin3/heavenly-villa",
                "/admin3/views-paraiso",
                "/admin3/ambrose",
                "/admin3/amstel",
                "/admin3/amara-farms",
                "/admin3/security",
                "/admin3/chef",
                "/admin3/housekeeping",
                "/admin3/booking-employees",
                "/admin3/coupons",
                "/admin3/read-only-inventory"
            ];
            const cleanPath = pathname.split('?')[0].replace(/\/$/, "") || "/admin3";
            const isAllowed = allowedPaths.some(p => cleanPath === p || cleanPath.startsWith(p + "/"));
            if (!isAllowed) {
                router.push("/admin3");
            }
            return;
        }

        const isCallManagerRole = adminRole === "staycation_call_manager" || adminUsername === "stay123";
        if (isCallManagerRole) {
            if (pathname === "/admin3" || pathname === "/admin3/") {
                router.push("/admin3/stay-bookings");
                return;
            }
            const allowedPaths = [
                "/admin3/live-calendar",
                "/admin3/stay-bookings",
                "/admin3/properties-view-2",
                "/admin3/heavenly-villa",
                "/admin3/views-paraiso",
                "/admin3/ambrose",
                "/admin3/amstel",
                "/admin3/amara-farms",
                "/admin3/food-bill-history",
                "/admin3/coupons"
            ];
            const cleanPath = pathname.split('?')[0].replace(/\/$/, "");
            const isAllowed = allowedPaths.some(p => cleanPath === p || cleanPath.startsWith(p + "/"));
            if (!isAllowed) {
                router.push("/admin3/stay-bookings");
            }
            return;
        }

        const isRestrictedPath = pathname.startsWith("/admin3/housekeeping") || pathname.startsWith("/admin3/food-bill-history");
        
        if (adminUsername === "ddadmin") {
            if (isRestrictedPath || pathname === "/admin3" || pathname === "/admin3/") {
                router.push("/admin3/digital-diaries");
            }
        } else if (adminUsername === "srd") {
            if (isRestrictedPath || pathname === "/admin3" || pathname === "/admin3/") {
                router.push("/admin3/heavenly-villa");
            }
        } else if (adminUsername === "M&L") {
            if (isRestrictedPath || pathname === "/admin3" || pathname === "/admin3/") {
                router.push("/admin3/views-paraiso");
            }
        } else if (adminUsername === "amara") {
            const cleanPath = pathname.split('?')[0].replace(/\/$/, "");
            if (cleanPath !== "/admin3/amara-farms") {
                router.push("/admin3/amara-farms");
            }
        }
    }, [isAdmin3, adminUsername, adminRole, pathname, router]);

    const isTestViewer = adminRole === "test_viewer" || adminUsername === "test";
    const isCallManager = adminRole === "staycation_call_manager" || adminUsername === "stay123";

    const normalizedAdminUsername = (adminUsername || "").trim().toLowerCase();
    // Full access = owner or developer ONLY (not sub-admins, test viewer, or call manager)
    const hasFullAccess = !isTestViewer && ((adminRole === "owner" || adminRole === "developer") || (!assignedProperties && !isCallManager && !["housekeeping", "chef", "accountant", "ddadmin", "srd", "M&L", "amara"].includes(adminUsername)));

    // Filter receptionist items by assigned property slugs
    const visibleReceptionistItems = hasFullAccess
        ? admin3ReceptionistItems
        : admin3ReceptionistItems.filter(item =>
            assignedProperties
                ? (
                    item.slugs.some(s => assignedProperties.includes(s)) ||
                    (assignedProperties.includes("ambrose") && item.slugs.includes("amstel-nest")) ||
                    (normalizedAdminUsername === "ranjit" && item.slugs.includes("amara-farms"))
                )
                : true
        );

    const isReceptionistActive = visibleReceptionistItems.some(item => pathname.startsWith(item.href));
    const isDailyCheckinsActive = admin3DailyCheckinItems.some(item => pathname.startsWith(item.href));

    const handleLogout = () => {
        localStorage.removeItem("galaxia_admin_token");
        localStorage.removeItem("galaxia_admin");
        document.cookie = "admin_token=; path=/; max-age=0; samesite=strict";
        router.push("/login");
    };

    const renderNavItem = (item: { name: string; href: string; icon: any }, nested = false) => {
        const isActive = item.href === "/admin3" ? pathname === item.href : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
            <Link
                key={item.name}
                href={item.href}
                onClick={() => setIsMobileOpen(false)}
                className={`flex items-center gap-4 ${nested ? 'px-4 py-2.5 ml-4 border-l-2' : 'px-4 py-3'} rounded-xl transition-all duration-200 group ${isActive
                    ? `bg-purple-50 text-purple-700 shadow-sm shadow-purple-100 ${nested ? 'border-purple-400' : ''}`
                    : `text-slate-500 hover:bg-slate-50 hover:text-slate-900 ${nested ? 'border-slate-200 hover:border-slate-400' : ''}`
                    }`}
            >
                <Icon
                    size={nested ? 16 : 20}
                    className={isActive ? "text-purple-600" : "text-slate-400 group-hover:text-slate-600 transition-colors"}
                />
                <span className={`font-medium ${nested ? 'text-[13px]' : 'text-[15px]'} ${isActive ? "font-semibold" : ""}`}>
                    {item.name}
                </span>
                {isActive && (
                    <div className="ml-auto w-1.5 h-1.5 rounded-full bg-purple-600 shadow-[0_0_8px_rgba(124,58,237,0.8)]" />
                )}
            </Link>
        );
    };

    // Non-admin3 mode
    const navItems = navigationParams;

    return (
        <>
            {/* Mobile Toggle Button */}
            <button
                onClick={() => setIsMobileOpen(!isMobileOpen)}
                className="lg:hidden fixed top-4 left-4 z-50 p-2 bg-white rounded-lg shadow-sm border border-slate-200 text-slate-600 hover:text-purple-600 transition-colors"
            >
                {isMobileOpen ? <X size={24} /> : <Menu size={24} />}
            </button>

            {/* Backdrop for mobile */}
            {isMobileOpen && (
                <div
                    className="lg:hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-40"
                    onClick={() => setIsMobileOpen(false)}
                />
            )}

            {/* Sidebar Container */}
            <aside
                className={`fixed top-0 left-0 z-40 h-screen w-72 bg-white border-r border-slate-200 flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 ${isMobileOpen ? "translate-x-0" : "-translate-x-full"
                    }`}
                style={{ fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif" }}
            >
                {/* Brand Area */}
                <div className="h-20 flex items-center px-8 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                        {!isAdmin3 && (
                            <img src="/logos/digital-diaries.png" alt="Digital Diaries Logo" className="h-10 w-auto object-contain" />
                        )}
                        <div>
                            <h1 className="font-bold text-xl text-slate-800 tracking-tight leading-none">Galaxia</h1>
                            <p className="text-[11px] text-slate-400 font-medium uppercase tracking-widest mt-1">{isTestViewer ? "Test (View Only)" : isAdmin3 ? (hasFullAccess ? "Owner Panel" : "Staff Panel") : "Admin Panel"}</p>
                        </div>
                    </div>
                </div>

                {/* Navigation */}
                <nav className="flex-1 px-4 py-8 overflow-y-auto space-y-1">
                    {isAdmin3 ? (
                        <>
                            {isTestViewer ? (
                                <>
                                    {renderNavItem({ name: "Dashboard", href: "/admin3", icon: LayoutDashboard })}

                                    {/* Daily Checkins Dropdown */}
                                    <button
                                        onClick={() => setDailyCheckinsOpen(!dailyCheckinsOpen)}
                                        className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all duration-200 w-full text-left group ${isDailyCheckinsActive && !dailyCheckinsOpen
                                            ? "bg-purple-50 text-purple-700"
                                            : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                                            }`}
                                    >
                                        <CalendarDays size={20} className={isDailyCheckinsActive ? "text-purple-600" : "text-slate-400 group-hover:text-slate-600 transition-colors"} />
                                        <span className={`font-medium text-[15px] flex-1 ${isDailyCheckinsActive ? "font-semibold" : ""}`}>
                                            Daily Checkins
                                        </span>
                                        <ChevronDown
                                            size={16}
                                            className={`transition-transform duration-200 ${dailyCheckinsOpen ? "rotate-180" : ""} ${isDailyCheckinsActive ? "text-purple-500" : "text-slate-400"}`}
                                        />
                                    </button>
                                    {dailyCheckinsOpen && (
                                        <div className="space-y-1 animate-in fade-in slide-in-from-top-2 duration-200">
                                            {admin3DailyCheckinItems.map(item => renderNavItem(item, true))}
                                        </div>
                                    )}

                                    {/* Receptionist View Dropdown (Staycation Only) */}
                                    <button
                                        onClick={() => setReceptionistOpen(!receptionistOpen)}
                                        className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all duration-200 w-full text-left group ${admin3StaycationReceptionistItems.some(i => pathname.startsWith(i.href)) && !receptionistOpen
                                            ? "bg-purple-50 text-purple-700"
                                            : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                                            }`}
                                    >
                                        <Eye size={20} className={admin3StaycationReceptionistItems.some(i => pathname.startsWith(i.href)) ? "text-purple-600" : "text-slate-400 group-hover:text-slate-600 transition-colors"} />
                                        <span className={`font-medium text-[15px] flex-1 ${admin3StaycationReceptionistItems.some(i => pathname.startsWith(i.href)) ? "font-semibold" : ""}`}>
                                            Receptionist View
                                        </span>
                                        <ChevronDown
                                            size={16}
                                            className={`transition-transform duration-200 ${receptionistOpen ? "rotate-180" : ""} ${admin3StaycationReceptionistItems.some(i => pathname.startsWith(i.href)) ? "text-purple-500" : "text-slate-400"}`}
                                        />
                                    </button>
                                    {receptionistOpen && (
                                        <div className="space-y-1 animate-in fade-in slide-in-from-top-2 duration-200">
                                            {admin3StaycationReceptionistItems.map(item => renderNavItem(item, true))}
                                        </div>
                                    )}

                                    {renderNavItem({ name: "Security", href: "/admin3/security", icon: ShieldCheck })}
                                    {renderNavItem({ name: "Chef", href: "/admin3/chef", icon: ChefHat })}
                                    {renderNavItem({ name: "Housekeeping", href: "/admin3/housekeeping", icon: ClipboardList })}
                                    {renderNavItem({ name: "Employees", href: "/admin3/booking-employees", icon: UserCheck })}
                                    {renderNavItem({ name: "Coupons", href: "/admin3/coupons", icon: Ticket })}
                                    {renderNavItem({ name: "Inventory", href: "/admin3/read-only-inventory", icon: Package })}
                                </>
                            ) : adminRole === "housekeeping" ? (
                                <>
                                    {renderNavItem({ name: "Housekeeping", href: "/admin3/housekeeping", icon: ClipboardList })}
                                    {adminUsername.trim().toLowerCase() === "kittu" && renderNavItem({ name: "Chef", href: "/admin3/chef", icon: ChefHat })}
                                </>
                            ) : adminRole === "chef" ? (
                                <>
                                    {renderNavItem({ name: "Chef", href: "/admin3/chef", icon: ChefHat })}
                                </>
                            ) : adminRole === "accountant" ? (
                                <>
                                    {renderNavItem({ name: "Reports", href: "/admin3/reports", icon: FileText })}
                                </>
                            ) : (adminRole === "staycation_call_manager" || adminUsername === "stay123") ? (
                                <>
                                    {renderNavItem({ name: "Live Calendar", href: "/admin3/live-calendar", icon: LayoutDashboard })}
                                    {renderNavItem({ name: "Bookings", href: "/admin3/stay-bookings", icon: ClipboardList })}
                                    {renderNavItem({ name: "Properties View", href: "/admin3/properties-view-2", icon: Hotel })}
                                    <div className="pt-3 pb-1 px-4 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                                        Receptionist View
                                    </div>
                                    {renderNavItem({ name: "Heavenly Villa & Hill View", href: "/admin3/heavenly-villa", icon: Hotel }, true)}
                                    {renderNavItem({ name: "Mount View & La Paraiso", href: "/admin3/views-paraiso", icon: Hotel }, true)}
                                    {renderNavItem({ name: "Ambrose", href: "/admin3/ambrose", icon: Hotel }, true)}
                                    {renderNavItem({ name: "Amstel Nest", href: "/admin3/amstel", icon: Hotel }, true)}
                                    {renderNavItem({ name: "Amara Farms", href: "/admin3/amara-farms", icon: Hotel }, true)}
                                    <div className="pt-3 pb-1 px-4 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                                        Management
                                    </div>
                                    {renderNavItem({ name: "Food Bill History", href: "/admin3/food-bill-history", icon: UtensilsCrossed })}
                                    {renderNavItem({ name: "Coupons", href: "/admin3/coupons", icon: Ticket })}
                                </>
                            ) : (
                                <>
                                    {/* Owner/Dev only: Dashboard, Bookings, Quotation */}
                                    {hasFullAccess && (
                                        <>
                                            {renderNavItem(admin3TopItems[0])}
                                            {renderNavItem(admin3TopItems[1])}
                                            {renderNavItem(admin3TopItems[2])}
                                        </>
                                    )}

                                    {/* Owner/Dev only: Daily Checkins */}
                                    {hasFullAccess && (
                                        <>
                                            <button
                                                onClick={() => setDailyCheckinsOpen(!dailyCheckinsOpen)}
                                                className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all duration-200 w-full text-left group ${isDailyCheckinsActive && !dailyCheckinsOpen
                                                    ? "bg-purple-50 text-purple-700"
                                                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                                                    }`}
                                            >
                                                <CalendarDays size={20} className={isDailyCheckinsActive ? "text-purple-600" : "text-slate-400 group-hover:text-slate-600 transition-colors"} />
                                                <span className={`font-medium text-[15px] flex-1 ${isDailyCheckinsActive ? "font-semibold" : ""}`}>
                                                    Daily Checkins
                                                </span>
                                                <ChevronDown
                                                    size={16}
                                                    className={`transition-transform duration-200 ${dailyCheckinsOpen ? "rotate-180" : ""} ${isDailyCheckinsActive ? "text-purple-500" : "text-slate-400"}`}
                                                />
                                            </button>
                                            {dailyCheckinsOpen && (
                                                <div className="space-y-1 animate-in fade-in slide-in-from-top-2 duration-200">
                                                    {admin3DailyCheckinItems.map(item => renderNavItem(item, true))}
                                                </div>
                                            )}
                                        </>
                                    )}

                                    {/* Receptionist Section */}
                                    {hasFullAccess ? (
                                        <>
                                            {/* Owner/Dev: collapsible dropdown */}
                                            <button
                                                onClick={() => setReceptionistOpen(!receptionistOpen)}
                                                className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all duration-200 w-full text-left group ${isReceptionistActive && !receptionistOpen
                                                    ? "bg-purple-50 text-purple-700"
                                                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                                                    }`}
                                            >
                                                <Eye size={20} className={isReceptionistActive ? "text-purple-600" : "text-slate-400 group-hover:text-slate-600 transition-colors"} />
                                                <span className={`font-medium text-[15px] flex-1 ${isReceptionistActive ? "font-semibold" : ""}`}>
                                                    Receptionist View
                                                </span>
                                                <ChevronDown
                                                    size={16}
                                                    className={`transition-transform duration-200 ${receptionistOpen ? "rotate-180" : ""} ${isReceptionistActive ? "text-purple-500" : "text-slate-400"}`}
                                                />
                                            </button>
                                            {receptionistOpen && (
                                                <div className="space-y-1 animate-in fade-in slide-in-from-top-2 duration-200">
                                                    {visibleReceptionistItems.map(item => renderNavItem(item, true))}
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        /* Sub-admins (e.g., Amb profile): show assigned receptionist items, Housekeeping, and Food Bill History */
                                        <>
                                            {visibleReceptionistItems.map(item => renderNavItem(item))}
                                            {!["ddadmin", "srd", "M&L", "amara"].includes(adminUsername) && renderNavItem({ name: "Housekeeping", href: "/admin3/housekeeping", icon: ClipboardList })}
                                            {!["ddadmin", "srd", "M&L", "amara"].includes(adminUsername) && renderNavItem({ name: "Food Bill History", href: "/admin3/food-bill-history", icon: UtensilsCrossed })}
                                            {["ranjit", "devi"].includes(normalizedAdminUsername) && renderNavItem({ name: "Inventory", href: "/admin3/read-only-inventory", icon: Package })}
                                            {["ranjit", "devi"].includes(normalizedAdminUsername) && renderNavItem({ name: "Cash Logs", href: "/admin3/employees", icon: ScrollText })}
                                            {/* Security hidden for ranjit for now */}
                                        </>
                                    )}

                                    {/* Owner/Dev only: Security, Chef & Housekeeping Portal Links */}
                                    {hasFullAccess && renderNavItem({ name: "Security", href: "/admin3/security", icon: ShieldCheck })}
                                    {hasFullAccess && renderNavItem({ name: "Chef", href: "/admin3/chef", icon: ChefHat })}
                                    {hasFullAccess && renderNavItem({ name: "Inventory Management", href: "/admin3/inventory", icon: Package })}
                                    {hasFullAccess && renderNavItem({ name: "Amara Inventory", href: "/admin3/amara-inventory", icon: Package })}
                                    {hasFullAccess && renderNavItem({ name: "Food Bill History", href: "/admin3/food-bill-history", icon: UtensilsCrossed })}
                                    {hasFullAccess && renderNavItem({ name: "Housekeeping", href: "/admin3/housekeeping", icon: ClipboardList })}

                                    {/* Owner/Dev only: Bottom items */}
                                    {hasFullAccess && admin3BottomItems.map(item => {
                                        if ((item as any).ownerOnly && adminRole !== "owner" && adminRole !== "developer") return null;
                                        return renderNavItem(item);
                                    })}
                                </>
                            )}
                        </>
                    ) : (
                        navItems.map((item) => {
                            const isActive = pathname === item.href;
                            const Icon = item.icon;
                            return (
                                <Link
                                    key={item.name}
                                    href={item.href}
                                    onClick={() => setIsMobileOpen(false)}
                                    className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all duration-200 group ${isActive
                                        ? "bg-purple-50 text-purple-700 shadow-sm shadow-purple-100"
                                        : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                                        }`}
                                >
                                    <Icon
                                        size={20}
                                        className={isActive ? "text-purple-600" : "text-slate-400 group-hover:text-slate-600 transition-colors"}
                                    />
                                    <span className={`font-medium text-[15px] ${isActive ? "font-semibold" : ""}`}>
                                        {item.name}
                                    </span>
                                    {isActive && (
                                        <div className="ml-auto w-1.5 h-1.5 rounded-full bg-purple-600 shadow-[0_0_8px_rgba(124,58,237,0.8)]" />
                                    )}
                                </Link>
                            );
                        })
                    )}
                </nav>

                {/* Bottom Area (Logout) */}
                <div className="p-4 border-t border-slate-100 flex flex-col gap-2 mb-4">
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-4 px-4 py-3 w-full rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors group"
                    >
                        <LogOut size={20} className="text-slate-400 group-hover:text-red-500 transition-colors" />
                        <span className="font-medium text-[15px]">Log Out</span>
                    </button>
                </div>
            </aside>
        </>
    );
}
