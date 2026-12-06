"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import "../chatbot.css";

/* ═══════════════════════════════════════════════════════
   CHATBOT DASHBOARD — WhatsApp-style chat UI
   Route: /chatbot/dashboard
   
   Connected to the chatbot bot server via REST API.
   The BOT_API_BASE points to the bot server proxied through Vercel.
   Uses fast REST polling (5s) for real-time updates.
   ═══════════════════════════════════════════════════════ */

// Bot server — proxied through Vercel rewrites (/bot/* → EC2:4001/*)
const BOT_API_BASE = "/bot";

interface PhoneNumber { id: string; label: string; icon: string; color: string; iconType: "whatsapp" | "instagram" | "website" | "all" }

const PHONE_NUMBERS: Record<string, PhoneNumber> = {
    digital_diaries: { id: "1117204771469353", label: "Digital Diaries", icon: "🎬", color: "#f59e0b", iconType: "whatsapp" },
    dd_instagram: { id: "instagram", label: "DD Instagram", icon: "📷", color: "#e1306c", iconType: "instagram" },
    wa_amstelnest: { id: "1265812873275552", label: "Amstel Nest WA", icon: "🏡", color: "#06b6d4", iconType: "whatsapp" },
    wa_staycation: { id: "1413924248459417", label: "Staycation WA", icon: "🏡", color: "#8b5cf6", iconType: "whatsapp" },
    website: { id: "website", label: "Website", icon: "🌐", color: "#10b981", iconType: "website" },
    ig_ambrose: { id: "ig_ambrose", label: "Ambrose IG", icon: "📷", color: "#8b5cf6", iconType: "instagram" },
    ig_amstelnest: { id: "ig_amstelnest", label: "Amstelnest IG", icon: "📷", color: "#06b6d4", iconType: "instagram" },
    ig_laparaiso: { id: "ig_laparaiso", label: "La Paraiso IG", icon: "📷", color: "#f97316", iconType: "instagram" },
    ig_mountview: { id: "ig_mountview", label: "Mount View IG", icon: "📷", color: "#84cc16", iconType: "instagram" },
    ig_heavenlyvilla: { id: "ig_heavenlyvilla", label: "Heavenly Villa IG", icon: "📷", color: "#ec4899", iconType: "instagram" },
    ig_hillview: { id: "ig_hillview", label: "Hill View IG", icon: "📷", color: "#14b8a6", iconType: "instagram" },
};

function PlatformIcon({ type, size = 16, color }: { type: string; size?: number; color?: string }) {
    if (type === "whatsapp") return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color || "#25D366"}>
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
        </svg>
    );
    if (type === "instagram") return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color || "#E1306C"}>
            <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
        </svg>
    );
    if (type === "website") return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color || "#10b981"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
        </svg>
    );
    // "all" fallback
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color || "#8696a0"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>
    );
}

// DB session shape from the bot server
interface DbChatSession {
    id: number;
    session_id: string;
    customer_phone: string;
    display_name: string;
    phone_number_id: string;
    bot_type: string;
    platform: string;
    is_human_active: boolean;
    tags: string[];
    unread_count: number;
    last_message: string | null;
    last_message_at: string | null;
    created_at: string;
    updated_at: string;
}

interface DbChatMessage {
    id: number;
    session_id: string;
    role: "user" | "assistant";
    message: string;
    is_human: boolean;
    created_at: string;
}

// Unified session shape used by the UI
interface ChatSession {
    id: string;
    sessionId: string;
    displayName: string;
    phoneNumberKey: string;
    mode: "bot" | "human";
    tags: string[];
    unread: number;
    lastMessage: string;
    lastMessageTime: Date;
    platform: string;
    botType?: string;
    websiteScope?: "digital_diaries" | "staycation";
    // Keep DB session_id for API calls
    dbSessionId?: string;
}

interface Message {
    id?: number;
    role: "user" | "assistant";
    message: string;
    time: Date;
    isHuman: boolean;
}

function formatTime(d: Date) {
    const diff = Date.now() - d.getTime();
    if (diff < 60000) return "now";
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function formatMsg(text: string) {
    if (!text || !text.trim()) return '<em style="opacity:0.5">(Empty message)</em>';
    return text.replace(/\*([^*]+)\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
}

// Map DB session → UI session
function dbToUiSession(db: DbChatSession): ChatSession {
    const isInstagram = db.platform === "instagram";
    const isWidget = db.platform === "widget" || db.platform === "website" || db.phone_number_id === "widget_id";
    let phoneNumberKey = "digital_diaries";
    let websiteScope: "digital_diaries" | "staycation" | undefined;

    if (isWidget) {
        phoneNumberKey = "website";
        const isDD =
            db.bot_type === "digital_diaries" ||
            db.bot_type === "celebration" ||
            db.session_id.endsWith("_diaries") ||
            db.session_id.startsWith("web_dd_") ||
            (Array.isArray(db.tags) && db.tags.includes("dd"));
        websiteScope = isDD ? "digital_diaries" : "staycation";
    } else if (isInstagram) {
        // Map IG bot phone_number_ids to their dashboard tab keys
        const igPhoneMap: Record<string, string> = {
            ig_ambrose: "ig_ambrose",
            ig_amstelnest: "ig_amstelnest",
            ig_laparaiso: "ig_laparaiso",
            ig_mountview: "ig_mountview",
            ig_heavenlyvilla: "ig_heavenlyvilla",
            ig_hillview: "ig_hillview",
            instagram: "dd_instagram",
        };
        phoneNumberKey = igPhoneMap[db.phone_number_id] || "dd_instagram";
    } else if (db.phone_number_id === "1265812873275552" || db.bot_type === "amstel_nest") {
        // Amstel Nest WhatsApp
        phoneNumberKey = "wa_amstelnest";
    } else if (db.phone_number_id === "1413924248459417" || db.bot_type === "staycation") {
        // Staycation WhatsApp (Bot 3 - generalized)
        phoneNumberKey = "wa_staycation";
    }

    let displayName = db.display_name || db.customer_phone || db.session_id;
    if (isWidget && displayName.startsWith("web_")) {
        const parts = displayName.split("_");
        const tokenPart = parts[parts.length - 1] || displayName;
        const shortSuffix = tokenPart.slice(-6).toUpperCase();
        displayName = `Web Visitor · ${shortSuffix}`;
    }

    const baseTags = Array.isArray(db.tags) ? db.tags : [];
    const tags = isWidget
        ? Array.from(new Set([...baseTags, "website", websiteScope === "digital_diaries" ? "dd" : "staycation"]))
        : baseTags;

    return {
        id: db.session_id,
        sessionId: db.customer_phone,
        displayName,
        phoneNumberKey,
        mode: db.is_human_active ? "human" : "bot",
        tags,
        unread: db.unread_count || 0,
        lastMessage: db.last_message || "",
        lastMessageTime: db.last_message_at ? new Date(db.last_message_at) : new Date(db.created_at),
        platform: db.platform || "whatsapp",
        botType: db.bot_type,
        websiteScope,
        dbSessionId: db.session_id,
    };
}

function dbToUiMessage(db: DbChatMessage): Message {
    return {
        id: db.id,
        role: db.role,
        message: db.message,
        time: new Date(db.created_at),
        isHuman: db.is_human,
    };
}

function authHeaders(): Record<string, string> {
    const token = typeof window !== "undefined" ? localStorage.getItem("chatbot_token") : null;
    return token ? { 
        Authorization: `Bearer ${token}`,
        "x-auth-token": token,
        "x-chatbot-token": token,
    } : {};
}

function getAccessLabel(role: string, username: string): string {
    const map: Record<string, string> = {
        owner: "All Numbers",
        test: "View Only (All)",
        stay123: "Staycation Chatbots",
        staycation1: "Staycation Chatbots",
        staycation2: "Staycation 2",
        ddadmin: "Digital Diaries",
        igadmin: "All IG Bots",
    };
    return map[username.toLowerCase()] || (role === "owner" ? "All Numbers" : role === "test_viewer" ? "View Only (All)" : "Restricted");
}

function SettingsModal({ onClose }: { onClose: () => void }) {
    const [users, setUsers] = useState<{ origUsername: string; username: string; password: string; displayName: string; role: string; assignedNumbers: string[] }[]>([]);
    const [saved, setSaved] = useState(false);
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        fetch("/api/auth/chatbot-users", {
            headers: authHeaders(),
        })
            .then(async (r) => {
                if (!r.ok) {
                    const d = await r.json().catch(() => ({}));
                    throw new Error(d.error || "Failed to load users");
                }
                return r.json();
            })
            .then((data) => {
                if (Array.isArray(data)) {
                    setUsers(data.map((u: any) => ({
                        origUsername: u.username,
                        username: u.username,
                        password: u.password || "",
                        displayName: u.displayName || "",
                        role: u.role || "chatbot_admin",
                        assignedNumbers: u.assignedNumbers || [],
                    })));
                }
            })
            .catch((err) => {
                console.error("Error loading chatbot users:", err);
                setError(err.message || "Failed to load users");
            })
            .finally(() => {
                setFetching(false);
            });
    }, []);

    const handleSave = async () => {
        setLoading(true);
        setError("");
        try {
            for (const u of users) {
                const body: any = { password: u.password };
                if (u.username.trim().toLowerCase() !== u.origUsername.toLowerCase()) {
                    body.newUsername = u.username.trim();
                }
                const res = await fetch(`/api/auth/chatbot-users/${encodeURIComponent(u.origUsername)}`, {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        ...authHeaders(),
                    },
                    body: JSON.stringify(body),
                });
                if (!res.ok) {
                    const d = await res.json().catch(() => ({}));
                    throw new Error(d.error || `Failed to update ${u.origUsername}`);
                }
            }
            setUsers((prev) => prev.map((u) => ({ ...u, origUsername: u.username.trim().toLowerCase() })));
            setSaved(true);
            setTimeout(() => setSaved(false), 2000);
        } catch (err: any) {
            setError(err.message || "Failed to save changes");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="cb-settings-overlay" onClick={onClose}>
            <div className="cb-settings-modal" onClick={(e) => e.stopPropagation()}>
                <div className="cb-settings-header">
                    <h3>⚙️ Settings</h3>
                    <button className="cb-settings-close" onClick={onClose}>✕</button>
                </div>
                <div className="cb-settings-body">
                    {fetching ? (
                        <div style={{ padding: "20px", textAlign: "center", color: "#667781" }}>Loading accounts...</div>
                    ) : error ? (
                        <div style={{ padding: "12px", background: "#fee2e2", color: "#dc2626", borderRadius: 8, fontSize: 13, marginBottom: 16 }}>
                            {error}
                        </div>
                    ) : (
                        <table className="cb-settings-table">
                            <thead>
                                <tr>
                                    <th>Username</th>
                                    <th>Password</th>
                                    <th>Access</th>
                                </tr>
                            </thead>
                            <tbody>
                                {users.map((u, i) => (
                                    <tr key={u.origUsername}>
                                        <td>
                                            <input
                                                type="text"
                                                value={u.username}
                                                onChange={(e) => {
                                                    const updated = [...users];
                                                    updated[i] = { ...updated[i], username: e.target.value };
                                                    setUsers(updated);
                                                }}
                                                style={{ width: "100%", border: "1px solid #e9edef", borderRadius: 6, padding: "6px 10px", fontSize: 13, fontFamily: "inherit", outline: "none", fontWeight: 600 }}
                                            />
                                        </td>
                                        <td>
                                            <input
                                                type="text"
                                                value={u.password}
                                                onChange={(e) => {
                                                    const updated = [...users];
                                                    updated[i] = { ...updated[i], password: e.target.value };
                                                    setUsers(updated);
                                                }}
                                                style={{ width: "100%", border: "1px solid #e9edef", borderRadius: 6, padding: "6px 10px", fontSize: 13, fontFamily: "inherit", outline: "none" }}
                                            />
                                        </td>
                                        <td style={{ fontSize: 12, color: "#54656f" }}>{getAccessLabel(u.role, u.origUsername)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 12, marginTop: 16 }}>
                        {saved && <span style={{ color: "#00a884", fontSize: 13, fontWeight: 600 }}>✓ Saved</span>}
                        <button
                            onClick={handleSave}
                            disabled={loading || fetching}
                            style={{ background: "#075e54", color: "white", border: "none", borderRadius: 8, padding: "8px 20px", fontWeight: 700, fontSize: 13, cursor: loading || fetching ? "not-allowed" : "pointer", opacity: loading || fetching ? 0.7 : 1, fontFamily: "inherit" }}
                        >
                            {loading ? "Saving..." : "Save Changes"}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function ChatbotDashboard() {
    const router = useRouter();
    const [mounted, setMounted] = useState(false);
    const [session, setSession] = useState<{ role: string; displayName: string; assignedNumbers: string[]; username?: string; isReadOnly?: boolean } | null>(null);
    const isTestViewer = session?.role === "test_viewer" || session?.username === "test" || Boolean(session?.isReadOnly);
    const [sessions, setSessions] = useState<ChatSession[]>([]);
    const [messages, setMessages] = useState<Record<string, Message[]>>({});
    const [tab, setTab] = useState("all");
    const [search, setSearch] = useState("");
    const [msgFilter, setMsgFilter] = useState<"all" | "human" | "collab">("all");
    const [tagFilter, setTagFilter] = useState<"all" | "hot" | "followup" | "resolved">("all");
    const [activeChat, setActiveChat] = useState<string | null>(null);
    const [msgInput, setMsgInput] = useState("");
    const [mobileShowChat, setMobileShowChat] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [connected, setConnected] = useState(false);
    const [sending, setSending] = useState(false);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [chatPage, setChatPage] = useState(1);
    const CHATS_PER_PAGE = 50;
    const dropdownRef = useRef<HTMLDivElement>(null);
    const msgEndRef = useRef<HTMLDivElement>(null);

    // ─── Auth check ───
    useEffect(() => {
        setMounted(true);
        const token = localStorage.getItem("chatbot_token");
        const s = JSON.parse(localStorage.getItem("chatbot_session") || "null");
        if (!s || !token) { router.replace("/chatbot"); return; }
        setSession(s);

        // Auto-select first assigned number if user does not manage Digital Diaries (to avoid empty "All" tab)
        if (s.assignedNumbers && !s.assignedNumbers.includes("digital_diaries") && s.role !== "owner" && s.role !== "developer") {
            setTab((prev) => prev === "all" ? (s.assignedNumbers[0] || "wa_staycation") : prev);
        }

        // Validate token with /api/auth/chatbot-me
        fetch("/api/auth/chatbot-me", {
            headers: authHeaders(),
        })
            .then(async (r) => {
                if (!r.ok) {
                    const data = await r.json().catch(() => ({}));
                    throw new Error(data.error || "Invalid session");
                }
                return r.json();
            })
            .then((fresh) => {
                const updated = {
                    ...s,
                    ...fresh,
                    isReadOnly: fresh.role === "test_viewer",
                };
                localStorage.setItem("chatbot_session", JSON.stringify(updated));
                setSession(updated);
            })
            .catch((err) => {
                console.warn("Session check error:", err.message);
                if (err.message === "Invalid credentials" || err.message === "Invalid session" || err.message === "Invalid or expired token" || err.message === "User not found") {
                    localStorage.removeItem("chatbot_token");
                    localStorage.removeItem("chatbot_session");
                    router.replace("/chatbot");
                }
            });
    }, [router]);

    const locallyReadRef = useRef<Map<string, string | null>>(new Map());
    const sessionsRef = useRef<ChatSession[]>([]);
    sessionsRef.current = sessions;

    // ─── Load chats from bot server ───
    const loadChats = useCallback(async () => {
        try {
            const res = await fetch(`${BOT_API_BASE}/api/chats`);
            if (!res.ok) {
                console.warn("Failed to load chats:", res.status);
                return;
            }
            const data: DbChatSession[] = await res.json();
            if (!Array.isArray(data)) return;

            const dbSessions = data.map(db => {
                const ui = dbToUiSession(db);
                if (locallyReadRef.current.has(ui.id)) {
                    if (ui.unread === 0) {
                        locallyReadRef.current.delete(ui.id);
                    } else {
                        const readTsStr = locallyReadRef.current.get(ui.id);
                        const readTs = readTsStr ? new Date(readTsStr).getTime() : 0;
                        const dbTs = db.last_message_at ? new Date(db.last_message_at).getTime() : 0;
                        if (dbTs > readTs) {
                            locallyReadRef.current.delete(ui.id);
                        } else {
                            ui.unread = 0;
                        }
                    }
                }
                return ui;
            });

            setSessions(dbSessions);
        } catch (err) {
            console.error("Failed to load chats from bot server:", err);
        }
    }, []);

    // ─── Real-time updates via fast REST polling ───
    // (Vercel serverless doesn't support WebSocket, so we poll the REST API)
    const activeChatRef = useRef<string | null>(null);
    activeChatRef.current = activeChat;

    useEffect(() => {
        if (!session) return;

        // Initial load
        loadChats();
        setConnected(true); // Mark connected once we start polling

        // Fast polling for chat list (every 5s)
        const chatPoll = setInterval(() => {
            loadChats();
        }, 5000);

        // Refresh active chat messages (every 5s)
        const msgPoll = setInterval(async () => {
            const chatId = activeChatRef.current;
            if (!chatId) return;
            const chat = sessionsRef.current.find(s => s.id === chatId);
            const dbSessionId = chat?.dbSessionId;
            if (!dbSessionId) return;
            try {
                const res = await fetch(`${BOT_API_BASE}/api/chats/${encodeURIComponent(dbSessionId)}`);
                if (!res.ok) return;
                const data = await res.json();
                const uiMessages = (data.messages || []).map(dbToUiMessage);
                setMessages(prev => {
                    // Only update if message count changed (avoid re-renders)
                    if (prev[chatId]?.length === uiMessages.length) return prev;
                    return { ...prev, [chatId]: uiMessages };
                });
            } catch { /* ignore */ }
        }, 5000);

        return () => {
            clearInterval(chatPoll);
            clearInterval(msgPoll);
        };
    }, [session, loadChats]);

    // ─── Auto-scroll messages ───
    useEffect(() => { msgEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [activeChat, messages]);

    // ─── Close dropdown on click outside ───
    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setDropdownOpen(false);
            }
        }
        if (dropdownOpen) document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [dropdownOpen]);

    const nums = session?.assignedNumbers || [];
    const isOwnerOrGlobal = session?.role === "owner" || session?.role === "developer" || isTestViewer;
    const baseAllowed = isOwnerOrGlobal ? Object.keys(PHONE_NUMBERS) : (session?.assignedNumbers || Object.keys(PHONE_NUMBERS));
    const canIncludeWebsite =
        isOwnerOrGlobal ||
        baseAllowed.includes("website") ||
        baseAllowed.includes("digital_diaries") ||
        baseAllowed.includes("staycation_1") ||
        baseAllowed.includes("staycation_2");
    const allowed = canIncludeWebsite && !baseAllowed.includes("website")
        ? [...baseAllowed, "website"]
        : baseAllowed;

    const canSeeCelebration = isOwnerOrGlobal || nums.includes("digital_diaries");
    const canSeeStaycation = isOwnerOrGlobal || nums.includes("staycation_1") || nums.includes("staycation_2") || nums.includes("wa_staycation") || nums.includes("wa_amstelnest");

    // Memoize filtered sessions for extreme UI speed & low GPU/CPU usage
    const IG_STAYCATION_TABS = new Set(["ig_ambrose", "ig_amstelnest", "ig_laparaiso", "ig_mountview", "ig_heavenlyvilla", "ig_hillview"]);
    const filteredSessions = useCallback((t: string) => {
        const matchesSearch = (s: ChatSession) => {
            if (!search) return true;
            const q = search.toLowerCase();
            const qCompact = q.replace(/\s+/g, "");
            return (
                s.displayName.toLowerCase().includes(q) ||
                s.displayName.replace(/\s+/g, "").toLowerCase().includes(qCompact) ||
                s.sessionId.toLowerCase().includes(q) ||
                s.lastMessage.toLowerCase().includes(q)
            );
        };

        return sessions.filter(s => {
            if (s.id.startsWith("1015208551685641")) return false;
            if (["917355630009", "919867677811", "7355630009", "9867677811"].includes(s.sessionId)) return false;

            if (!allowed.includes(s.phoneNumberKey)) return false;
            if (s.phoneNumberKey === "website") {
                const isDD = s.websiteScope === "digital_diaries";
                if (isDD && !canSeeCelebration) return false;
                if (!isDD && !canSeeStaycation) return false;
            }
            // Hide Instagram/dedicated WA sessions from the "All" tab — they have their own tab
            if (t === "all" && (s.phoneNumberKey === "dd_instagram" || s.phoneNumberKey.startsWith("ig_") || s.phoneNumberKey === "wa_amstelnest" || s.phoneNumberKey === "wa_staycation")) return false;
            if (t !== "all" && s.phoneNumberKey !== t) return false;

            // Lead / status tag filter applies across all tabs & channels
            if (tagFilter !== "all" && !s.tags.includes(tagFilter)) return false;

            // For IG staycation tabs: exclusive pill filters (ALL=bot only unless filtering by tag, HUMAN=human only, COLLAB=collab only)
            const isIgStaycation = IG_STAYCATION_TABS.has(t);
            if (isIgStaycation) {
                let passesFilter = true;
                if (msgFilter === "human") passesFilter = s.mode === "human";
                else if (msgFilter === "collab") passesFilter = s.tags.includes("collab");
                else passesFilter = tagFilter !== "all" || (s.mode !== "human" && !s.tags.includes("collab")); // "all" pill → bot-only unless lead tag filter is active
                if (!passesFilter) return false;
                return matchesSearch(s);
            }

            // Default filter for non-IG tabs
            if (msgFilter === "human" && s.mode !== "human") return false;
            if (msgFilter === "collab" && !s.tags.includes("collab")) return false;
            return matchesSearch(s);
        }).sort((a, b) => {
            // Pin human-mode chats to top
            if (a.mode === "human" && b.mode !== "human") return -1;
            if (a.mode !== "human" && b.mode === "human") return 1;
            return b.lastMessageTime.getTime() - a.lastMessageTime.getTime();
        });
    }, [sessions, allowed, search, msgFilter, tagFilter, canSeeCelebration, canSeeStaycation]);

    // ─── Open chat — load messages from API ───
    const openChat = async (id: string) => {
        setActiveChat(id);
        setMobileShowChat(true);

        const chat = sessions.find(s => s.id === id);
        if (!chat) return;

        // Mark read locally immediately (only for authorized accounts, not test viewer)
        if (!isTestViewer) {
            locallyReadRef.current.set(id, chat.lastMessageTime ? chat.lastMessageTime.toISOString() : null);
            setSessions(prev => prev.map(s => s.id === id ? { ...s, unread: 0 } : s));
        }

        if (chat.dbSessionId) {
            try {
                // Mark read on server in parallel (not sequentially after GET)
                if (!isTestViewer) {
                    fetch(`${BOT_API_BASE}/api/chats/${encodeURIComponent(chat.dbSessionId)}/read`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: "{}",
                    }).catch(err => console.error("Failed to mark read:", err));
                }

                const res = await fetch(`${BOT_API_BASE}/api/chats/${encodeURIComponent(chat.dbSessionId)}`);
                if (res.ok) {
                    const data = await res.json();
                    const uiMessages = (data.messages || []).map(dbToUiMessage);
                    setMessages(prev => ({ ...prev, [id]: uiMessages }));
                }
            } catch (err) {
                console.error("Failed to load chat messages:", err);
            }
        }
    };

    // ─── Mark all visible bot chats as read ───
    const handleMarkAllAsRead = async () => {
        if (isTestViewer) return;
        const visibleSessions = filteredSessions(tab);
        const toMark = visibleSessions.filter(s => s.mode === "bot" && s.unread > 0);
        if (toMark.length === 0) return;

        // Optimistic UI update + record locally so 5s chatPoll never reverts it
        const idsToMark = new Set<string>();
        for (const s of toMark) {
            idsToMark.add(s.id);
            locallyReadRef.current.set(s.id, s.lastMessageTime ? s.lastMessageTime.toISOString() : null);
        }
        setSessions(prev => prev.map(s => idsToMark.has(s.id) ? { ...s, unread: 0 } : s));

        // Background API calls
        await Promise.all(toMark.map(async (chat) => {
            if (chat.dbSessionId) {
                try {
                    await fetch(`${BOT_API_BASE}/api/chats/${encodeURIComponent(chat.dbSessionId)}/read`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: "{}",
                    });
                } catch (e) {
                    console.error("Failed to mark read:", e);
                }
            }
        }));
    };

    // ─── Toggle mode — call bot server API ───
    const toggleMode = async () => {
        if (isTestViewer || !activeChat) return;
        const chat = sessions.find(s => s.id === activeChat);
        if (!chat) return;

        const newMode = chat.mode === "bot" ? "human" : "bot";

        // Optimistic update
        setSessions(prev => prev.map(s => s.id === activeChat ? { ...s, mode: newMode } : s));

        if (chat.dbSessionId) {
            try {
                await fetch(`${BOT_API_BASE}/api/chats/${chat.dbSessionId}/mode`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ is_human_active: newMode === "human" }),
                });
            } catch (err) {
                console.error("Failed to toggle mode:", err);
                // Revert
                setSessions(prev => prev.map(s => s.id === activeChat ? { ...s, mode: chat.mode } : s));
            }
        }
    };

    // ─── Toggle tag — call bot server API ───
    const toggleTag = async (tag: string) => {
        if (isTestViewer || !activeChat) return;
        const chat = sessions.find(s => s.id === activeChat);
        if (!chat) return;

        const newTags = chat.tags.includes(tag) ? chat.tags.filter(t => t !== tag) : [...chat.tags, tag];

        // Optimistic update
        setSessions(prev => prev.map(s => s.id === activeChat ? { ...s, tags: newTags } : s));

        if (chat.dbSessionId) {
            try {
                const res = await fetch(`${BOT_API_BASE}/api/chats/${encodeURIComponent(chat.dbSessionId)}/tags`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ tags: newTags }),
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
            } catch (err) {
                console.error("Failed to update tags:", err);
                setSessions(prev => prev.map(s => s.id === activeChat ? { ...s, tags: chat.tags } : s));
            }
        }
    };

    // ─── Send message — call bot server API (sends to WA/IG or saves for website widget) ───
    const sendMessage = async () => {
        if (isTestViewer || !msgInput.trim() || !activeChat || sending) return;
        const text = msgInput.trim();
        const chat = sessions.find(s => s.id === activeChat);
        if (!chat) return;
        const targetSessionId = chat.dbSessionId || chat.id;

        setMsgInput("");
        setSending(true);

        try {
            const res = await fetch(`${BOT_API_BASE}/api/chats/${encodeURIComponent(targetSessionId)}/send`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: text }),
            });
            if (!res.ok) {
                throw new Error(`Send failed (${res.status})`);
            }
            const saved: DbChatMessage = await res.json();
            const uiMsg = dbToUiMessage(saved);
            setMessages(prev => {
                const existing = prev[activeChat] || [];
                const duplicate = existing.some(
                    m => (uiMsg.id && m.id === uiMsg.id) || (m.role === uiMsg.role && m.message === uiMsg.message && Math.abs(m.time.getTime() - uiMsg.time.getTime()) < 5000)
                );
                if (duplicate) return prev;
                return { ...prev, [activeChat]: [...existing, uiMsg] };
            });
            setSessions(prev => prev.map(s =>
                s.id === activeChat
                    ? { ...s, lastMessage: uiMsg.message, lastMessageTime: uiMsg.time }
                    : s
            ));
            if (locallyReadRef.current.has(activeChat)) {
                locallyReadRef.current.set(activeChat, uiMsg.time.toISOString());
            }
        } catch (err) {
            console.error("Failed to send message:", err);
            setMsgInput(text); // Restore on failure
        } finally {
            setSending(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("chatbot_token");
        localStorage.removeItem("chatbot_session");
        router.push("/chatbot");
    };
    const goBack = () => setMobileShowChat(false);

    if (!mounted || !session) return null;

    const active = sessions.find(s => s.id === activeChat);
    const chatMsgs = activeChat ? (messages[activeChat] || []) : [];

    return (
        <div className="cb-dashboard">
            {/* Top Bar */}
            <header className="cb-topbar">
                <div className="cb-topbar-left">
                    <h1>Galaxia</h1>
                    <span className="cb-role-badge">{session.role === "owner" || session.role === "developer" ? (session.role === "developer" ? "Developer" : "Owner") : isTestViewer ? "Test (View Only)" : session.displayName}</span>
                </div>
                <div className="cb-topbar-right">
                    <div className="cb-conn-status">
                        <div className="cb-conn-dot" style={{ background: connected ? "#00e676" : "#8696a0" }} />
                        <span style={{ color: "rgba(255,255,255,0.7)", fontSize: 11, fontWeight: 600 }}>
                            {connected ? "Connected" : "Connecting…"}
                        </span>
                    </div>
                    {session.role === "owner" && (
                        <button className="cb-btn-settings" onClick={() => setShowSettings(true)} title="Settings">
                            <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.573-1.066z" /><circle cx="12" cy="12" r="3" /></svg>
                        </button>
                    )}
                    <button className="cb-btn-logout" onClick={handleLogout}>Log Out</button>
                </div>
            </header>

            <div className="cb-main">
                {/* Left Panel */}
                <div className={`cb-left ${mobileShowChat ? "hidden" : ""}`}>
                    <div className="cb-tabs" style={{ padding: "8px 12px", position: "relative" }} ref={dropdownRef}>
                        <button
                            onClick={() => setDropdownOpen(!dropdownOpen)}
                            style={{
                                width: "100%",
                                padding: "8px 12px",
                                borderRadius: 8,
                                border: "1px solid var(--cb-border)",
                                background: "var(--cb-bg)",
                                color: "var(--cb-text)",
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: "pointer",
                                outline: "none",
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                justifyContent: "space-between",
                            }}
                        >
                            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <PlatformIcon type={tab === "all" ? "all" : (PHONE_NUMBERS[tab]?.iconType || "all")} size={16} />
                                <span>{tab === "all" ? "All" : PHONE_NUMBERS[tab]?.label || tab}</span>
                                {(() => { const u = filteredSessions(tab).reduce((s, c) => s + c.unread, 0); return u > 0 ? <span style={{ background: "#25D366", color: "#fff", borderRadius: 10, padding: "1px 7px", fontSize: 11, fontWeight: 700, marginLeft: 4 }}>{u}</span> : null; })()}
                            </span>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#8696a0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: dropdownOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}><polyline points="6 9 12 15 18 9"></polyline></svg>
                        </button>
                        {dropdownOpen && (
                            <div style={{
                                position: "absolute", top: "100%", left: 12, right: 12, zIndex: 100,
                                background: "var(--cb-bg)", border: "1px solid var(--cb-border)", borderRadius: 8,
                                boxShadow: "0 4px 16px rgba(0,0,0,0.15)", maxHeight: 320, overflowY: "auto",
                            }}>
                                <button
                                    onClick={() => { setTab("all"); setDropdownOpen(false); setChatPage(1); }}
                                    style={{
                                        width: "100%", padding: "9px 14px", border: "none", cursor: "pointer",
                                        display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: tab === "all" ? 700 : 500,
                                        background: tab === "all" ? "var(--cb-active)" : "transparent", color: "var(--cb-text)",
                                        transition: "background 0.12s",
                                    }}
                                    onMouseEnter={e => (e.currentTarget.style.background = "var(--cb-hover)")}
                                    onMouseLeave={e => (e.currentTarget.style.background = tab === "all" ? "var(--cb-active)" : "transparent")}
                                >
                                    <PlatformIcon type="all" size={16} />
                                    <span style={{ flex: 1, textAlign: "left" }}>All</span>
                                    {(() => { const u = filteredSessions("all").reduce((s, c) => s + c.unread, 0); return u > 0 ? <span style={{ background: "#25D366", color: "#fff", borderRadius: 10, padding: "1px 7px", fontSize: 11, fontWeight: 700 }}>{u}</span> : null; })()}
                                </button>
                                {allowed.map(key => {
                                    const num = PHONE_NUMBERS[key];
                                    if (!num) return null;
                                    const u = filteredSessions(key).reduce((s, c) => s + c.unread, 0);
                                    return (
                                        <button
                                            key={key}
                                            onClick={() => { setTab(key); setDropdownOpen(false); setChatPage(1); }}
                                            style={{
                                                width: "100%", padding: "9px 14px", border: "none", cursor: "pointer",
                                                display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: tab === key ? 700 : 500,
                                                background: tab === key ? "var(--cb-active)" : "transparent", color: "var(--cb-text)",
                                                transition: "background 0.12s",
                                            }}
                                            onMouseEnter={e => (e.currentTarget.style.background = "var(--cb-hover)")}
                                            onMouseLeave={e => (e.currentTarget.style.background = tab === key ? "var(--cb-active)" : "transparent")}
                                        >
                                            <PlatformIcon type={num.iconType} size={16} color={num.color} />
                                            <span style={{ flex: 1, textAlign: "left" }}>{num.label}</span>
                                            {u > 0 && <span style={{ background: "#25D366", color: "#fff", borderRadius: 10, padding: "1px 7px", fontSize: 11, fontWeight: 700 }}>{u}</span>}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    <div className="cb-search">
                        <input placeholder="Search conversations..." value={search} onChange={e => { setSearch(e.target.value); setChatPage(1); }} />
                    </div>
                    <div style={{ display: "flex", gap: 4, padding: "6px 12px", borderBottom: "1px solid var(--cb-border)" }}>
                        {(["all", "human", "collab"] as const).map(f => (
                            <button
                                key={f}
                                onClick={() => { setMsgFilter(f); setChatPage(1); }}
                                style={{
                                    flex: 1, padding: "5px 0", borderRadius: 6, border: "none", cursor: "pointer",
                                    fontSize: 11, fontWeight: 700, letterSpacing: 0.3, textTransform: "uppercase",
                                    transition: "all 0.15s",
                                    background: msgFilter === f
                                        ? f === "human" ? "rgba(220,38,38,0.12)" : f === "collab" ? "rgba(139,92,246,0.12)" : "rgba(0,168,132,0.12)"
                                        : "transparent",
                                    color: msgFilter === f
                                        ? f === "human" ? "#dc2626" : f === "collab" ? "#8b5cf6" : "#00a884"
                                        : "var(--cb-text-dim)",
                                }}
                            >
                                {f === "all" ? "All" : f === "human" ? "👤 Human" : "🤝 Collab"}
                            </button>
                        ))}
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, padding: "5px 10px", borderBottom: "1px solid var(--cb-border)", background: "rgba(0,0,0,0.015)" }}>
                        {(["all", "hot", "followup", "resolved"] as const).map(tf => {
                            const palette: Record<typeof tf, { bg: string; fg: string }> = {
                                all:      { bg: "rgba(0,168,132,0.12)", fg: "#00a884" },
                                hot:      { bg: "rgba(234,0,56,0.12)",  fg: "#ea0038" },
                                followup: { bg: "rgba(245,158,11,0.12)", fg: "#d97706" },
                                resolved: { bg: "rgba(0,168,132,0.12)", fg: "#059669" },
                            };
                            const isSelected = tagFilter === tf;
                            return (
                                <button
                                    key={tf}
                                    onClick={() => {
                                        setTagFilter(tf === tagFilter ? "all" : tf);
                                        setChatPage(1);
                                    }}
                                    style={{
                                        flex: tf === "all" ? "0 0 auto" : 1,
                                        padding: tf === "all" ? "5px 10px" : "5px 4px",
                                        borderRadius: 6, border: "none", cursor: "pointer",
                                        fontSize: 10, fontWeight: 700, letterSpacing: 0.2, textTransform: "uppercase",
                                        whiteSpace: "nowrap", transition: "all 0.15s",
                                        background: isSelected ? palette[tf].bg : "transparent",
                                        color: isSelected ? palette[tf].fg : "var(--cb-text-dim)",
                                    }}
                                >
                                    {tf === "all" ? "All" : tf === "hot" ? "🔥 Hot Leads" : tf === "followup" ? "📌 Follow-up" : "✅ Resolved"}
                                </button>
                            );
                        })}
                    </div>
                    {(() => {
                        if (isTestViewer) return null;
                        const unreadBotCount = filteredSessions(tab).filter(s => s.mode === "bot" && s.unread > 0).length;
                        if (unreadBotCount > 0) {
                            return (
                                <div style={{ padding: "6px 12px", borderBottom: "1px solid var(--cb-border)", display: "flex", justifyContent: "flex-end" }}>
                                    <button
                                        onClick={handleMarkAllAsRead}
                                        style={{
                                            background: "none", border: "none", color: "#00a884", fontSize: 11, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, padding: "4px 8px", borderRadius: 4, transition: "background 0.2s"
                                        }}
                                        onMouseEnter={e => e.currentTarget.style.background = "rgba(0,168,132,0.1)"}
                                        onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                                    >
                                        <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 18l4 4L19 12" style={{opacity: 0.5}} /></svg>
                                        Mark {unreadBotCount} Bot {unreadBotCount === 1 ? "Chat" : "Chats"} as Read
                                    </button>
                                </div>
                            );
                        }
                        return null;
                    })()}
                    <div className="cb-chatlist">
                        {(() => {
                            const list = filteredSessions(tab);
                            if (list.length === 0) {
                                return (
                                    <div style={{ padding: "40px 20px", textAlign: "center", color: "var(--cb-text-dim)" }}>
                                        <p style={{ fontSize: 32, marginBottom: 12 }}>📭</p>
                                        <p style={{ fontSize: 13, fontWeight: 600 }}>No conversations found</p>
                                    </div>
                                );
                            }
                            // When searching, show ALL matching results. When browsing, paginate.
                            const isSearching = search.length > 0;
                            const totalPages = isSearching ? 1 : Math.ceil(list.length / CHATS_PER_PAGE);
                            const safePage = Math.min(chatPage, Math.max(1, totalPages));
                            const pageItems = isSearching ? list : list.slice((safePage - 1) * CHATS_PER_PAGE, safePage * CHATS_PER_PAGE);
                            return (<>{pageItems.map(s => {
                            // Deterministic dark hue per phone number (WhatsApp dark mode style)
                            const AVATAR_PAIRS = [
                                { bg: "#1a3a36", fg: "#00d26a" },
                                { bg: "#1a2d44", fg: "#53bdeb" },
                                { bg: "#3d3524", fg: "#ffd279" },
                                { bg: "#3d302a", fg: "#ffb8a0" },
                                { bg: "#2a1a3d", fg: "#c4a0ff" },
                                { bg: "#1a3636", fg: "#00bfa5" },
                                { bg: "#3d1a2a", fg: "#ff8fa3" },
                                { bg: "#2d3a1a", fg: "#b8e655" },
                            ];
                            const colorIdx = s.sessionId.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_PAIRS.length;
                            const { bg: avatarBg, fg: avatarFg } = AVATAR_PAIRS[colorIdx];
                            return (
                                <div key={s.id} className={`cb-chat-item ${activeChat === s.id ? "active" : ""}`} onClick={() => openChat(s.id)}>
                                    <div className="cb-avatar" style={{ background: avatarBg, border: "none", padding: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                                        <svg width="22" height="22" viewBox="0 0 24 24" fill={avatarFg}><circle cx="12" cy="8" r="4" /><path d="M20 21a8 8 0 0 0-16 0" /></svg>
                                    </div>
                                    <div className="cb-chat-info">
                                        <div className="cb-chat-top">
                                            <span className="cb-chat-name">{s.platform === "instagram" ? "📷 " : ""}{s.displayName}</span>
                                            <span className={`cb-chat-time ${s.unread > 0 ? "unread" : ""}`}>{formatTime(s.lastMessageTime)}</span>
                                        </div>
                                        <div className="cb-chat-bottom">
                                            <span className="cb-chat-preview">{s.lastMessage}</span>
                                            {s.unread > 0 && <span className="cb-unread">{s.unread}</span>}
                                            <span style={{
                                                fontSize: 11, fontWeight: 800, padding: "3px 9px", borderRadius: 4,
                                                textTransform: "uppercase" as const, letterSpacing: 0.5, marginLeft: 6, flexShrink: 0,
                                                background: s.mode === "human" ? "rgba(220,38,38,0.12)" : "rgba(245,158,11,0.12)",
                                                color: s.mode === "human" ? "#dc2626" : "#f59e0b",
                                                animation: s.mode === "human" ? "pulse 2s infinite" : "none"
                                            }}>
                                                {s.mode === "human" ? "HUMAN" : "BOT"}
                                            </span>
                                            {s.tags.includes("booked") && (
                                                <span style={{
                                                    fontSize: 10, fontWeight: 800, padding: "2px 8px", borderRadius: 4,
                                                    textTransform: "uppercase" as const, letterSpacing: 0.5, marginLeft: 4, flexShrink: 0,
                                                    background: "rgba(16,185,129,0.12)", color: "#059669",
                                                }}>
                                                    ✓ BOOKED
                                                </span>
                                            )}
                                        </div>
                                        {s.tags.length > 0 && (
                                            <div className="cb-chat-tags">
                                                {s.tags.map(t => (
                                                    <span key={t} className={`cb-tag cb-tag-${t}`}>
                                                        {t === "hot" ? "🔥 Hot Lead" : t === "followup" ? "📌 Follow-up" : t === "resolved" ? "✅ Resolved" : t === "booked" ? "🎫 Booked" : t === "website" ? "🌐 Website" : t === "dd" ? "🎬 DD" : t === "staycation" ? "🏡 Staycation" : t === "collab" ? "🤝 Collab" : "🆕 New"}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                        {/* Pagination Controls */}
                        {!search && totalPages > 1 && (
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "12px 16px", borderTop: "1px solid var(--cb-border)", background: "var(--cb-sidebar)" }}>
                                <button
                                    disabled={safePage <= 1}
                                    onClick={() => setChatPage(Math.max(1, safePage - 1))}
                                    style={{ background: safePage <= 1 ? "transparent" : "var(--cb-active)", color: safePage <= 1 ? "var(--cb-text-dim)" : "var(--cb-text)", border: "1px solid var(--cb-border)", borderRadius: 6, padding: "6px 14px", fontSize: 12, fontWeight: 700, cursor: safePage <= 1 ? "default" : "pointer", fontFamily: "inherit" }}
                                >
                                    ← Newer
                                </button>
                                <span style={{ fontSize: 12, color: "var(--cb-text-dim)", fontWeight: 600 }}>
                                    Page {safePage} of {totalPages}
                                </span>
                                <button
                                    disabled={safePage >= totalPages}
                                    onClick={() => setChatPage(Math.min(totalPages, safePage + 1))}
                                    style={{ background: safePage >= totalPages ? "transparent" : "var(--cb-active)", color: safePage >= totalPages ? "var(--cb-text-dim)" : "var(--cb-text)", border: "1px solid var(--cb-border)", borderRadius: 6, padding: "6px 14px", fontSize: 12, fontWeight: 700, cursor: safePage >= totalPages ? "default" : "pointer", fontFamily: "inherit" }}
                                >
                                    Older →
                                </button>
                            </div>
                        )}
                        </>);
                    })()}
                    </div>
                </div>

                {/* Right Panel */}
                <div className={`cb-right ${!mobileShowChat ? "cb-right-inactive" : ""}`}>
                    {!active ? (
                        <div className="cb-empty">
                            <div className="cb-empty-icon">💬</div>
                            <h2>Galaxia Chat Dashboard</h2>
                            <p>Select a conversation from the left to view messages. Toggle between bot and human mode for each chat.</p>
                        </div>
                    ) : (
                        <>
                            {/* Chat Header */}
                            <div className="cb-chat-header">
                                <div className="cb-header-left">
                                    <button className="cb-btn-back" onClick={goBack} style={mobileShowChat ? { display: "block" } : undefined}>←</button>
                                    <div className="cb-header-avatar">{active.displayName.charAt(0)}</div>
                                    <div>
                                        <div className="cb-header-name">{active.displayName}</div>
                                        <div className="cb-header-sub">{PHONE_NUMBERS[active.phoneNumberKey]?.icon} {PHONE_NUMBERS[active.phoneNumberKey]?.label} · {active.platform} · {formatTime(active.lastMessageTime)}</div>
                                    </div>
                                </div>
                                <div className="cb-header-right">
                                    <div className="cb-tag-btns">
                                        {["hot", "followup", "resolved", "collab"].map(t => {
                                            const isTagged = active.tags.includes(t);
                                            const label = t === "hot" ? "🔥 Hot" : t === "followup" ? "📌 Follow-up" : t === "resolved" ? "✅ Resolved" : "🤝 Collab";
                                            return (
                                                <button
                                                    key={t}
                                                    className={`cb-tag-btn ${isTagged ? `active-${t}` : ""}`}
                                                    onClick={isTestViewer ? undefined : () => toggleTag(t)}
                                                    style={isTestViewer ? { cursor: "default" } : undefined}
                                                    title={isTestViewer ? "Test account: tags are view-only" : isTagged ? `Click to remove ${t} tag` : `Click to add ${t} tag`}
                                                >
                                                    {label}{!isTestViewer && isTagged ? " ✕" : ""}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <div
                                        className="cb-mode-toggle"
                                        onClick={isTestViewer ? undefined : toggleMode}
                                        style={isTestViewer ? { cursor: "not-allowed", opacity: 0.6 } : undefined}
                                        title={isTestViewer ? "Test account: mode switching disabled" : undefined}
                                    >
                                        <span style={{ fontSize: 11, fontWeight: 800, padding: "3px 9px", borderRadius: 4, textTransform: "uppercase" as const, letterSpacing: 0.5, background: "rgba(245,158,11,0.12)", color: "#f59e0b" }}>BOT</span>
                                        <div className={`cb-toggle-track ${active.mode === "human" ? "human-mode" : "bot-mode"}`}>
                                            <div className="cb-toggle-thumb" />
                                        </div>
                                        <span style={{ fontSize: 11, fontWeight: 800, padding: "3px 9px", borderRadius: 4, textTransform: "uppercase" as const, letterSpacing: 0.5, background: "rgba(220,38,38,0.12)", color: "#dc2626" }}>HUMAN</span>
                                    </div>
                                </div>
                            </div>

                            {/* Messages */}
                            <div className="cb-messages">
                                {chatMsgs.map((msg, i) => {
                                    const showDate = i === 0 || chatMsgs[i - 1].time.toDateString() !== msg.time.toDateString();
                                    const isUser = msg.role === "user";
                                    const rowClass = isUser ? "user" : msg.isHuman ? "admin" : "bot";
                                    const senderLabel = isUser ? "Customer" : msg.isHuman ? "Admin" : "Bot";
                                    const senderClass = isUser ? "user-label" : msg.isHuman ? "human-label" : "bot-label";
                                    return (
                                        <div key={i}>
                                            {showDate && (
                                                <div className="cb-date-divider">
                                                    <span>{msg.time.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</span>
                                                </div>
                                            )}
                                            <div className={`cb-msg-row ${rowClass}`}>
                                                <div className="cb-bubble">
                                                    <div dangerouslySetInnerHTML={{ __html: formatMsg(msg.message) }} />
                                                    <div className="cb-msg-meta">
                                                        <span className={`cb-msg-sender ${senderClass}`}>{senderLabel}</span>
                                                        <span className="cb-msg-time">{msg.time.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                                <div ref={msgEndRef} />
                            </div>

                            {/* Input / Bot Banner */}
                            {active.mode === "human" ? (
                                <div className="cb-input-area">
                                    <input
                                        value={isTestViewer ? "" : msgInput}
                                        onChange={e => { if (!isTestViewer) setMsgInput(e.target.value); }}
                                        onKeyDown={e => { if (!isTestViewer && e.key === "Enter") sendMessage(); }}
                                        placeholder={isTestViewer ? "this is a test account you are unable to send messages." : "Type a message..."}
                                        disabled={isTestViewer || sending}
                                        readOnly={isTestViewer}
                                        style={isTestViewer ? { cursor: "not-allowed", opacity: 0.85 } : undefined}
                                    />
                                    <button
                                        className="cb-btn-send"
                                        onClick={sendMessage}
                                        disabled={isTestViewer || sending}
                                        style={isTestViewer ? { cursor: "not-allowed", opacity: 0.4 } : undefined}
                                    >
                                        ➤
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <div className="cb-bot-banner">
                                        <p>
                                            🤖 Bot is handling this conversation
                                            {!isTestViewer && (
                                                <> · <a onClick={toggleMode}>Switch to Human</a></>
                                            )}
                                        </p>
                                    </div>
                                    {isTestViewer && (
                                        <div className="cb-input-area" style={{ opacity: 0.85 }}>
                                            <input
                                                value=""
                                                readOnly
                                                disabled
                                                placeholder="this is a test account you are unable to send messages."
                                                style={{ cursor: "not-allowed" }}
                                            />
                                            <button
                                                className="cb-btn-send"
                                                disabled
                                                style={{ cursor: "not-allowed", opacity: 0.4 }}
                                            >
                                                ➤
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Settings Modal */}
            {showSettings && session.role === "owner" && (
                <SettingsModal onClose={() => setShowSettings(false)} />
            )}
        </div>
    );
}
