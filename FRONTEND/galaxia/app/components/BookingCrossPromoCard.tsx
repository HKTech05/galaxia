"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Film, Home, Sparkles } from "lucide-react";

interface BookingCrossPromoCardProps {
    /** Which Galaxia experience this card promotes */
    target: "celebration" | "staycation";
}

interface PromoConfig {
    siteImageKey: "landing/celebration" | "landing/staycation";
    fallbackImage: string;
    eyebrow: string;
    title: string;
    description: string;
    highlights: string[];
    ctaLabel: string;
    href: string;
    isDarkSurface: boolean;
}

const PROMO_CONFIG: Record<"celebration" | "staycation", PromoConfig> = {
    celebration: {
        siteImageKey: "landing/celebration",
        fallbackImage: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=800&q=80",
        eyebrow: "Also by Galaxia · Private Experiences",
        title: "Digital Diaries — Private Cinema & Celebrations",
        description:
            "Turn your next date night, birthday, or surprise into a private 4K screening experience with plush seating, themed decor, custom cake, and zero interruptions.",
        highlights: ["4K Private Screens", "Candlelight & Decor", "Hourly Celebration Packages"],
        ctaLabel: "Explore Digital Diaries",
        href: "/celebration",
        isDarkSurface: false,
    },
    staycation: {
        siteImageKey: "landing/staycation",
        fallbackImage: "https://images.unsplash.com/photo-1602002418082-a4443e081dd1?w=800&q=80",
        eyebrow: "Also by Galaxia · Luxury Retreats",
        title: "Galaxia Staycations — Waterfront Cottages & Pool Villas",
        description:
            "Looking to unwind for a weekend or a 1-day retreat? Discover Dutch-inspired canal cottages at Amstel Nest, private plunge-pool villas at Ambrose, and scenic nature stays.",
        highlights: ["7 Signature Destinations", "Private Plunge Pools", "Overnight & 1-Day Stays"],
        ctaLabel: "Explore Staycations",
        href: "/staycation",
        isDarkSurface: true,
    },
};

export default function BookingCrossPromoCard({ target }: BookingCrossPromoCardProps) {
    const cfg = PROMO_CONFIG[target];
    const [imageUrl, setImageUrl] = useState<string>(cfg.fallbackImage);

    useEffect(() => {
        let active = true;
        fetch("/api/site-images")
            .then((r) => (r.ok ? (r.json() as Promise<Record<string, Array<{ url?: string }>>>) : null))
            .then((data) => {
                if (!active || !data) return;
                const url = data[cfg.siteImageKey]?.[0]?.url;
                if (url) setImageUrl(url);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [cfg.siteImageKey]);

    if (cfg.isDarkSurface) {
        return (
            <section
                aria-label={cfg.title}
                className="mt-8 rounded-2xl border border-rose-medium/30 bg-cel-card overflow-hidden shadow-2xl"
            >
                <div className="px-5 py-3 border-b border-cel-border flex items-center justify-between bg-[#141414]">
                    <div className="flex items-center gap-2 text-xs font-inter uppercase tracking-[0.18em] text-[#DACE84]">
                        <Sparkles className="w-3.5 h-3.5 text-[#BA9731]" />
                        <span>{cfg.eyebrow}</span>
                    </div>
                    <span className="text-[11px] font-inter text-cel-text-muted hidden sm:inline">
                        Featured Experience
                    </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12">
                    <div className="md:col-span-5 relative min-h-[220px] md:min-h-[250px] bg-black overflow-hidden">
                        <img
                            src={imageUrl}
                            alt={cfg.title}
                            className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                        />
                        <div className="hidden md:block absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#1A1A1A]/80" />
                    </div>

                    <div className="md:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5">
                        <div>
                            <div className="inline-flex items-center gap-1.5 text-xs font-inter font-medium text-[#DACE84] mb-2">
                                <Home className="w-3.5 h-3.5 text-[#BA9731]" />
                                <span>Curated Escape</span>
                            </div>
                            <h3 className="font-cinzel text-xl sm:text-2xl font-bold text-cel-text leading-snug">
                                {cfg.title}
                            </h3>
                            <p className="mt-2.5 text-sm font-inter text-cel-text-secondary leading-relaxed">
                                {cfg.description}
                            </p>

                            <div className="mt-4 flex flex-wrap gap-2">
                                {cfg.highlights.map((item) => (
                                    <span
                                        key={item}
                                        className="px-2.5 py-1 rounded-full text-[11px] font-inter font-medium bg-[#BA9731]/15 border border-[#BA9731]/30 text-[#DACE84]"
                                    >
                                        {item}
                                    </span>
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-cel-border">
                            <span className="text-xs font-inter text-cel-text-muted">
                                Book online with instant confirmation
                            </span>
                            <Link
                                href={cfg.href}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#BA9731] to-[#8B7225] hover:opacity-95 text-white text-sm font-inter font-semibold shadow-md transition-all"
                            >
                                <span>{cfg.ctaLabel}</span>
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                        </div>
                    </div>
                </div>
            </section>
        );
    }

    return (
        <section
            aria-label={cfg.title}
            className="mt-8 rounded-2xl border border-border-light bg-white overflow-hidden shadow-lg"
        >
            <div className="px-5 py-3 border-b border-border-light flex items-center justify-between bg-[#FAF7F0]">
                <div className="flex items-center gap-2 text-xs font-inter font-semibold uppercase tracking-[0.16em] text-antique-gold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{cfg.eyebrow}</span>
                </div>
                <span className="text-[11px] font-inter text-text-muted hidden sm:inline">
                    Featured Experience
                </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12">
                <div className="md:col-span-5 relative min-h-[220px] md:min-h-[250px] bg-[#141114] overflow-hidden">
                    <img
                        src={imageUrl}
                        alt={cfg.title}
                        className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                    />
                </div>

                <div className="md:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5">
                    <div>
                        <div className="inline-flex items-center gap-1.5 text-xs font-inter font-semibold text-[#9f353a] mb-2">
                            <Film className="w-3.5 h-3.5" />
                            <span>Private Screening Lounge</span>
                        </div>
                        <h3 className="font-cinzel text-xl sm:text-2xl font-bold text-text-primary leading-snug">
                            {cfg.title}
                        </h3>
                        <p className="mt-2.5 text-sm font-inter text-text-secondary leading-relaxed">
                            {cfg.description}
                        </p>

                        <div className="mt-4 flex flex-wrap gap-2">
                            {cfg.highlights.map((item) => (
                                <span
                                    key={item}
                                    className="px-2.5 py-1 rounded-full text-[11px] font-inter font-medium bg-[#FAF7F0] border border-border-light text-dark-gold"
                                >
                                    {item}
                                </span>
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border-light">
                        <span className="text-xs font-inter text-text-muted">
                            Reserve a private theatre slot in minutes
                        </span>
                        <Link
                            href={cfg.href}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#9f353a] to-[#b5484d] hover:opacity-95 text-white text-sm font-inter font-semibold shadow-md transition-all"
                        >
                            <span>{cfg.ctaLabel}</span>
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    );
}
