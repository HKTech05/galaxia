"use client";

import { useState, useEffect } from "react";
import { Package, RefreshCw, Eye, Download } from "lucide-react";
import { api } from "../../../lib/api";
import { MENU_CATEGORY_NAMES } from "../../../lib/hospitality";

interface MenuItem {
    id: string;
    name: string;
    price: number;
    category: string;
    stock: number;
    tracked: boolean;
    costPrice?: number;
}

export default function ReadOnlyInventoryPage() {
    const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [downloadingPdf, setDownloadingPdf] = useState(false);
    const [error, setError] = useState("");
    const [adminUsername, setAdminUsername] = useState<string>("");
    const [propertyScope, setPropertyScope] = useState<"ambrose" | "amara">("ambrose");

    const normalizedAdminUsername = (adminUsername || "").trim().toLowerCase();
    const canViewAmara = normalizedAdminUsername !== "devi" && normalizedAdminUsername !== "devidas";

    const fetchMenu = async (scope: "ambrose" | "amara" = propertyScope) => {
        setLoading(true);
        setError("");
        try {
            const query = scope === "amara" ? "?property=amara" : "";
            const data = await api.get<MenuItem[]>(`/hospitality/menu${query}`);
            setMenuItems(data || []);
        } catch (err: any) {
            console.error("Failed to fetch menu items:", err);
            setError("Failed to load inventory items.");
        } finally {
            setLoading(false);
        }
    };

    const handleDownloadPdf = async () => {
        try {
            setDownloadingPdf(true);
            const token = localStorage.getItem("galaxia_admin_token") || localStorage.getItem("galaxia_token") || "";
            const query = propertyScope === "amara" ? "?property=amara" : "";
            const res = await fetch(`/api/hospitality/menu/download-stock-pdf${query}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (!res.ok) throw new Error("Failed to download stock PDF");
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = propertyScope === "amara" ? "Galaxia_Amara_Farms_Stock.pdf" : "Galaxia_Resorts_Stock.pdf";
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err: any) {
            alert(err.message || "Failed to download stock PDF.");
        } finally {
            setDownloadingPdf(false);
        }
    };

    useEffect(() => {
        fetchMenu(propertyScope);
    }, [propertyScope]);

    useEffect(() => {
        api.get("/auth/me").then(data => {
            setAdminUsername(data?.username || "");
        }).catch(() => {});
    }, []);

    const categories: string[] = MENU_CATEGORY_NAMES;
    const hasTrackedItems = categories.some(category =>
        menuItems.some(i => i.category === category && i.tracked === true)
    );

    return (
        <div className="space-y-8 max-w-4xl mx-auto">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-purple-50 text-purple-600 rounded-2xl border border-purple-100">
                        <Package size={32} />
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">Inventory Stock</h1>
                        <p className="text-sm font-semibold text-slate-500 mt-1 flex items-center gap-1.5">
                            <Eye size={14} className="text-slate-400" />
                            Read-only stock levels view for staff
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                    <button
                        onClick={handleDownloadPdf}
                        disabled={downloadingPdf}
                        className="flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 text-white font-bold px-5 py-3 rounded-2xl transition-all duration-200 text-sm disabled:opacity-50 shadow-xs cursor-pointer"
                    >
                        <Download size={16} className={downloadingPdf ? "animate-bounce" : ""} />
                        Download PDF
                    </button>
                    {normalizedAdminUsername !== "ranjit" && normalizedAdminUsername !== "devidas" && (
                        <button
                            onClick={() => fetchMenu(propertyScope)}
                            disabled={loading}
                            className="flex items-center justify-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold px-5 py-3 rounded-2xl border border-slate-200 transition-all duration-200 text-sm disabled:opacity-50 cursor-pointer"
                        >
                            <RefreshCw size={16} className={loading ? "animate-spin text-purple-600" : ""} />
                            Refresh Stock
                        </button>
                    )}
                </div>
            </div>

            {canViewAmara && (
                <div className="inline-flex bg-white border border-slate-200 rounded-2xl p-1 shadow-xs gap-1">
                    <button
                        type="button"
                        onClick={() => setPropertyScope("ambrose")}
                        className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                            propertyScope === "ambrose"
                                ? "bg-purple-600 text-white shadow-xs"
                                : "text-slate-600 hover:bg-slate-50"
                        }`}
                    >
                        Ambrose &amp; Amstel
                    </button>
                    <button
                        type="button"
                        onClick={() => setPropertyScope("amara")}
                        className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                            propertyScope === "amara"
                                ? "bg-purple-600 text-white shadow-xs"
                                : "text-slate-600 hover:bg-slate-50"
                        }`}
                    >
                        Amara Farms
                    </button>
                </div>
            )}

            {error && (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-sm font-semibold text-red-700">
                    {error}
                </div>
            )}

            {/* Lists by category */}
            {loading && menuItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
                    <RefreshCw size={36} className="animate-spin text-purple-600" />
                    <p className="text-sm font-semibold">Loading stock records...</p>
                </div>
            ) : !hasTrackedItems ? (
                <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center text-slate-500 font-semibold text-sm shadow-xs">
                    No tracked inventory items found for {propertyScope === "amara" ? "Amara Farms" : "Ambrose & Amstel"}.
                </div>
            ) : (
                <div className="space-y-8">
                    {categories.map((category) => {
                        const items = menuItems.filter(i => i.category === category && i.tracked === true);
                        if (items.length === 0) return null;

                        return (
                            <div key={category} className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
                                <div className="border-b border-slate-100 pb-3">
                                    <h2 className="text-lg font-black text-slate-800 tracking-wide uppercase">{category} Category</h2>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="border-b border-slate-100">
                                                <th className="py-3 px-4 text-xs font-bold text-slate-400 uppercase tracking-wider">Item Name</th>
                                                <th className="py-3 px-4 text-xs font-bold text-slate-400 uppercase tracking-wider text-right">Current Stock / Qty</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-50">
                                            {items.map((item) => (
                                                <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="py-3.5 px-4 text-sm font-bold text-slate-700">{item.name}</td>
                                                    <td className="py-3.5 px-4 text-sm text-right">
                                                        <span className={`inline-flex items-center justify-center px-3 py-1 rounded-full font-black text-xs border ${
                                                            item.stock <= 5 
                                                                ? "bg-red-50 text-red-700 border-red-100" 
                                                                : item.stock <= 15 
                                                                    ? "bg-amber-50 text-amber-700 border-amber-100"
                                                                    : "bg-emerald-50 text-emerald-700 border-emerald-100"
                                                        }`}>
                                                            {item.stock} Units
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
