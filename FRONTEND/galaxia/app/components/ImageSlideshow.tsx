"use client";

import Image from "next/image";
import { useState, useEffect, useCallback, useRef, useMemo } from "react";

interface ImageSlideshowProps {
    images: string[];
    alt: string;
    variant?: "staycation" | "celebration";
    containerClassName?: string;
    autoPlay?: boolean;
    showCounter?: boolean;
    showOverlayGradient?: boolean;
}

const SWIPE_LOCK_THRESHOLD_PX = 5;
const SWIPE_DISTANCE_RATIO = 0.18;
const SWIPE_MAX_THRESHOLD_PX = 60;
const SWIPE_VELOCITY_THRESHOLD = 0.3;
const SWIPE_MIN_FLICK_PX = 20;
const CLICK_SUPPRESS_MS = 350;
const MANUAL_PAUSE_MS = 8000;

export default function ImageSlideshow({
    images,
    alt,
    variant = "staycation",
    containerClassName = "w-full h-[40vh] sm:h-[50vh] md:h-[65vh]",
    autoPlay = true,
    showCounter = true,
    showOverlayGradient = true,
}: ImageSlideshowProps) {
    const isCelebration = variant === "celebration";
    const validImages = useMemo(() => images.filter(Boolean), [images]);
    const count = validImages.length;
    const hasImages = count > 0;

    const [current, setCurrent] = useState(0);
    const [isHoverPaused, setIsHoverPaused] = useState(false);
    const [isManualPaused, setIsManualPaused] = useState(false);
    const [lightboxOpen, setLightboxOpen] = useState(false);

    const [dragOffset, setDragOffset] = useState(0);
    const [isSwiping, setIsSwiping] = useState(false);

    const inlineRef = useRef<HTMLDivElement>(null);
    const lightboxRef = useRef<HTMLDivElement>(null);
    const manualPauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastSwipeAtRef = useRef(0);
    const touchRef = useRef<{
        active: boolean;
        startX: number;
        startY: number;
        startTime: number;
        lastDx: number;
        axis: "x" | "y" | null;
        didSwipe: boolean;
    }>({
        active: false,
        startX: 0,
        startY: 0,
        startTime: 0,
        lastDx: 0,
        axis: null,
        didSwipe: false,
    });

    const safeCurrent = count > 0 ? Math.min(current, count - 1) : 0;

    const pauseAutoPlayTemporarily = useCallback(() => {
        setIsManualPaused(true);
        if (manualPauseTimerRef.current) clearTimeout(manualPauseTimerRef.current);
        manualPauseTimerRef.current = setTimeout(() => {
            setIsManualPaused(false);
        }, MANUAL_PAUSE_MS);
    }, []);

    const latestRef = useRef({ count, safeCurrent, lightboxOpen, pauseAutoPlayTemporarily });
    latestRef.current = { count, safeCurrent, lightboxOpen, pauseAutoPlayTemporarily };

    useEffect(() => {
        return () => {
            if (manualPauseTimerRef.current) clearTimeout(manualPauseTimerRef.current);
        };
    }, []);

    const next = useCallback(() => {
        if (count <= 1) return;
        setCurrent((prev) => (prev + 1) % count);
    }, [count]);

    const prev = useCallback(() => {
        if (count <= 1) return;
        setCurrent((prev) => (prev - 1 + count) % count);
    }, [count]);

    useEffect(() => {
        if (!autoPlay || count <= 1 || isHoverPaused || isManualPaused || lightboxOpen) return;
        const timer = setInterval(() => {
            if (!touchRef.current.active) next();
        }, 5000);
        return () => clearInterval(timer);
    }, [autoPlay, count, isHoverPaused, isManualPaused, lightboxOpen, next]);

    const isTapSuppressed = () => Date.now() - lastSwipeAtRef.current < CLICK_SUPPRESS_MS;

    const closeLightbox = useCallback(() => {
        touchRef.current.active = false;
        touchRef.current.axis = null;
        setIsSwiping(false);
        setDragOffset(0);
        setLightboxOpen(false);
    }, []);

    // Keyboard navigation and body scroll lock for lightbox
    useEffect(() => {
        if (!lightboxOpen) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const handleKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") closeLightbox();
            if (e.key === "ArrowRight") next();
            if (e.key === "ArrowLeft") prev();
        };
        window.addEventListener("keydown", handleKey);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener("keydown", handleKey);
        };
    }, [lightboxOpen, closeLightbox, next, prev]);

    // Unified native touch listeners so iOS WebKit & Android Chrome handle horizontal swipes cleanly
    useEffect(() => {
        const inlineEl = inlineRef.current;
        const lightboxEl = lightboxRef.current;
        const targets = [inlineEl, lightboxEl].filter((el): el is HTMLDivElement => Boolean(el));
        if (targets.length === 0) return;

        const onTouchStart = (e: TouchEvent) => {
            const { count: c } = latestRef.current;
            if (c <= 1 || e.touches.length !== 1) return;
            const target = e.target as Element | null;
            if (target?.closest?.("button")) return;

            touchRef.current = {
                active: true,
                startX: e.touches[0].clientX,
                startY: e.touches[0].clientY,
                startTime: Date.now(),
                lastDx: 0,
                axis: null,
                didSwipe: false,
            };
        };

        const onTouchMove = (e: TouchEvent) => {
            const state = touchRef.current;
            if (!state.active) return;

            // Abort swipe cleanly if a second finger joins (e.g. pinch-zoom)
            if (e.touches.length !== 1) {
                state.active = false;
                state.axis = null;
                setIsSwiping(false);
                setDragOffset(0);
                return;
            }

            const dx = e.touches[0].clientX - state.startX;
            const dy = e.touches[0].clientY - state.startY;

            if (state.axis === null) {
                if (Math.hypot(dx, dy) < SWIPE_LOCK_THRESHOLD_PX) return;
                if (Math.abs(dx) >= Math.abs(dy)) {
                    state.axis = "x";
                    state.didSwipe = true;
                    setIsSwiping(true);
                } else {
                    state.axis = "y";
                    return;
                }
            }

            if (state.axis === "x") {
                if (e.cancelable) e.preventDefault();
                const { count: c, safeCurrent: sc } = latestRef.current;
                state.lastDx = dx;
                const atStartEdge = sc === 0 && dx > 0;
                const atEndEdge = sc === c - 1 && dx < 0;
                setDragOffset(atStartEdge || atEndEdge ? dx * 0.25 : dx);
            }
        };

        const finishSwipe = (cancelled: boolean) => {
            const state = touchRef.current;
            if (!state.active) return;

            const { axis, lastDx, startTime, didSwipe } = state;
            state.active = false;
            state.axis = null;
            state.lastDx = 0;
            state.didSwipe = false;

            if (didSwipe) {
                lastSwipeAtRef.current = Date.now();
            }

            setIsSwiping(false);
            setDragOffset(0);

            const { count: c, safeCurrent: sc, lightboxOpen: lbOpen, pauseAutoPlayTemporarily: pause } = latestRef.current;
            if (cancelled || axis !== "x" || c <= 1) return;

            const activeContainer = lbOpen ? lightboxRef.current : inlineRef.current;
            const width = activeContainer?.clientWidth || window.innerWidth || 360;
            const distanceThreshold = Math.min(SWIPE_MAX_THRESHOLD_PX, width * SWIPE_DISTANCE_RATIO);
            const elapsed = Math.max(1, Date.now() - startTime);
            const velocity = Math.abs(lastDx) / elapsed;

            const shouldSwitch =
                Math.abs(lastDx) > distanceThreshold ||
                (velocity > SWIPE_VELOCITY_THRESHOLD && Math.abs(lastDx) > SWIPE_MIN_FLICK_PX);

            if (shouldSwitch) {
                if (lastDx < 0 && sc < c - 1) {
                    setCurrent(sc + 1);
                    pause();
                } else if (lastDx > 0 && sc > 0) {
                    setCurrent(sc - 1);
                    pause();
                }
            }
        };

        const onTouchEnd = () => finishSwipe(false);
        const onTouchCancel = () => finishSwipe(true);

        for (const el of targets) {
            el.addEventListener("touchstart", onTouchStart, { passive: true });
            el.addEventListener("touchmove", onTouchMove, { passive: false });
            el.addEventListener("touchend", onTouchEnd, { passive: true });
            el.addEventListener("touchcancel", onTouchCancel, { passive: true });
        }
        return () => {
            for (const el of targets) {
                el.removeEventListener("touchstart", onTouchStart);
                el.removeEventListener("touchmove", onTouchMove);
                el.removeEventListener("touchend", onTouchEnd);
                el.removeEventListener("touchcancel", onTouchCancel);
            }
        };
    }, [hasImages, lightboxOpen]);

    if (count === 0) {
        return <div className={`relative ${containerClassName} ${isCelebration ? "bg-cel-card" : "bg-soft-gray"} animate-pulse`} />;
    }

    const trackClassName = `flex w-full h-full ${isSwiping ? "" : "transition-transform duration-300 ease-out"}`;
    const trackStyle = { transform: `translate3d(calc(-${safeCurrent * 100}% + ${dragOffset}px), 0, 0)` };

    const renderNavControls = (isLightbox: boolean) => {
        if (count <= 1) return null;
        const arrowBtnClass = isLightbox
            ? "absolute top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/15 backdrop-blur-sm flex items-center justify-center text-white hover:bg-white/25 transition-all"
            : isCelebration
                ? "absolute top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-white hover:bg-rose-dark/60 transition-colors"
                : "absolute top-1/2 -translate-y-1/2 z-10 w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-white/80 backdrop-blur-sm flex items-center justify-center text-text-primary hover:text-antique-gold opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition-all duration-300 hover:scale-110 shadow-lg";
        const arrowLeftClass = !isLightbox && isCelebration ? "left-3" : "left-3 sm:left-6";
        const arrowRightClass = !isLightbox && isCelebration ? "right-3" : "right-3 sm:right-6";
        const iconClass = isLightbox ? "w-6 h-6" : "w-5 h-5";
        const dotsWrapClass = isLightbox
            ? "absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-wrap justify-center items-center gap-1.5 sm:gap-2 max-w-[90vw]"
            : "absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-10 flex flex-wrap justify-center items-center gap-1.5 sm:gap-2 max-w-[calc(100%-2rem)]";

        return (
            <>
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        pauseAutoPlayTemporarily();
                        prev();
                    }}
                    className={`${arrowBtnClass} ${arrowLeftClass}`}
                    aria-label="Previous"
                >
                    <svg className={iconClass} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        pauseAutoPlayTemporarily();
                        next();
                    }}
                    className={`${arrowBtnClass} ${arrowRightClass}`}
                    aria-label="Next"
                >
                    <svg className={iconClass} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </button>
                <div className={dotsWrapClass}>
                    {validImages.map((_, i) => (
                        <button
                            type="button"
                            key={i}
                            onClick={(e) => {
                                e.stopPropagation();
                                pauseAutoPlayTemporarily();
                                setCurrent(i);
                            }}
                            className={`transition-all duration-300 rounded-full ${
                                i === safeCurrent
                                    ? isLightbox ? "w-8 h-2 bg-white" : isCelebration ? "w-5 h-2 bg-rose-medium" : "w-8 h-2 bg-antique-gold"
                                    : isLightbox || isCelebration ? "w-2 h-2 bg-white/40 hover:bg-white/60" : "w-2 h-2 bg-white/60 hover:bg-white/80"
                            }`}
                            aria-label={`Image ${i + 1}`}
                        />
                    ))}
                </div>
            </>
        );
    };

    return (
        <>
            <div
                ref={inlineRef}
                className={`relative ${containerClassName} overflow-hidden group select-none`}
                style={{ touchAction: "pan-y" }}
                onMouseEnter={() => setIsHoverPaused(true)}
                onMouseLeave={() => setIsHoverPaused(false)}
            >
                <div className={trackClassName} style={trackStyle}>
                    {validImages.map((img, i) => (
                        <div
                            key={`${img}-${i}`}
                            onClick={() => {
                                if (isTapSuppressed()) return;
                                setCurrent(i);
                                setLightboxOpen(true);
                            }}
                            className="relative w-full h-full shrink-0 cursor-pointer"
                        >
                            <Image
                                src={img}
                                alt={`${alt} - Image ${i + 1}`}
                                fill
                                className="object-cover select-none"
                                sizes={isCelebration ? "(max-width: 1024px) 100vw, 80vw" : "100vw"}
                                priority={i === 0}
                                loading={i === 0 ? undefined : Math.abs(i - safeCurrent) <= 1 ? "eager" : "lazy"}
                                draggable={false}
                            />
                        </div>
                    ))}
                </div>

                {showOverlayGradient && (
                    <div className="absolute inset-0 bg-gradient-to-t from-cream-white/40 via-transparent to-black/10 pointer-events-none" />
                )}
                {renderNavControls(false)}
                {showCounter && (
                    <div className="absolute top-4 sm:top-6 right-4 sm:right-6 bg-white/80 backdrop-blur-sm rounded-lg px-3 py-1.5 text-xs font-inter text-text-secondary shadow-sm z-10">
                        {safeCurrent + 1} / {count}
                    </div>
                )}
            </div>

            {/* Lightbox Modal */}
            {lightboxOpen && (
                <div
                    ref={lightboxRef}
                    className="fixed inset-0 z-[10000] bg-black/95 flex items-center justify-center select-none overflow-hidden"
                    style={{ touchAction: "none" }}
                    onClick={() => {
                        if (isTapSuppressed()) return;
                        closeLightbox();
                    }}
                >
                    <button
                        type="button"
                        className="absolute top-4 right-4 z-20 w-11 h-11 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white hover:bg-white/30 transition-all"
                        onClick={(e) => {
                            e.stopPropagation();
                            closeLightbox();
                        }}
                        aria-label="Close"
                    >
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>

                    <div className="absolute top-5 left-1/2 -translate-x-1/2 text-white/80 text-sm font-inter z-20 pointer-events-none">
                        {safeCurrent + 1} / {count}
                    </div>

                    <div className={trackClassName} style={trackStyle}>
                        {validImages.map((img, i) => (
                            <div key={`${img}-${i}`} className="w-full h-full shrink-0 flex items-center justify-center">
                                <div className="relative w-[90vw] h-[78vh] sm:h-[85vh]" onClick={(e) => e.stopPropagation()}>
                                    <Image
                                        src={img}
                                        alt={`${alt} - Image ${i + 1}`}
                                        fill
                                        className="object-contain select-none"
                                        sizes="90vw"
                                        loading={Math.abs(i - safeCurrent) <= 1 ? "eager" : "lazy"}
                                        draggable={false}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    {renderNavControls(true)}
                </div>
            )}
        </>
    );
}
