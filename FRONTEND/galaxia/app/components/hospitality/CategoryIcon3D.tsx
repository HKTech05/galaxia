"use client";

import type { CategoryIconName } from "../../../lib/hospitality";

interface CategoryIcon3DProps {
  name: CategoryIconName;
  size?: "sm" | "md";
}

export function CategoryIcon3D({ name, size = "md" }: CategoryIcon3DProps) {
  const boxClass =
    size === "sm" ? "h-8 w-8 rounded-xl" : "h-10 w-10 rounded-2xl";
  const svgClass = size === "sm" ? "h-5 w-5" : "h-6 w-6";

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center border border-amber-200/80 bg-gradient-to-br from-amber-50 via-orange-50 to-amber-200/80 shadow-[0_6px_12px_-3px_rgba(146,64,14,0.28),inset_0_2px_3px_rgba(255,255,255,0.95)] ${boxClass}`}
    >
      <Icon3DSvg name={name} className={`${svgClass} drop-shadow-[0_2px_2px_rgba(120,53,15,0.25)]`} />
    </div>
  );
}

function Icon3DSvg({
  name,
  className,
}: {
  name: CategoryIconName;
  className: string;
}) {
  switch (name) {
    case "flame":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-flame" x1="16" y1="3" x2="16" y2="29" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="55%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#9a3412" />
            </linearGradient>
          </defs>
          <path
            d="M16.5 3c1.2 4.5-2.5 7-2.5 10.5 0 2 1.4 3.5 3 3.5 1.8 0 3-1.6 3-4.2 3.5 2.4 5.5 5.8 5.5 9.2A9.5 9.5 0 1 1 6.5 22c0-4.6 3.2-8.4 6.5-11.2-.2 2.2.8 3.6 2 3.6-1-3.4-.3-7.6 1.5-11.4Z"
            fill="url(#g-flame)"
          />
          <path
            d="M16 17.5c1.8 1.5 2.8 3.2 2.8 5a2.8 2.8 0 1 1-5.6 0c0-1.8 1.1-3.5 2.8-5Z"
            fill="#fef08a"
          />
        </svg>
      );

    case "sandwich":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-bun" x1="16" y1="5" x2="16" y2="15" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fcd34d" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <path d="M5 14c0-5 5-8 11-8s11 3 11 8H5Z" fill="url(#g-bun)" />
          <ellipse cx="12" cy="10" rx="1" ry="0.6" fill="#fef3c7" />
          <ellipse cx="19" cy="9.5" rx="1" ry="0.6" fill="#fef3c7" />
          <path d="M4.5 15.5c2 1.2 4-1 6 0s4 1 6 0 4-1 6 0 3.5.8 5 0" stroke="#16a34a" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="5" y="17.5" width="22" height="3.2" rx="1.6" fill="#9a3412" />
          <rect x="5.5" y="21.2" width="21" height="4.2" rx="2.1" fill="#d97706" />
        </svg>
      );

    case "soup":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-bowl" x1="16" y1="14" x2="16" y2="27" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fb923c" />
              <stop offset="100%" stopColor="#9a3412" />
            </linearGradient>
          </defs>
          <path d="M11 6c0 2-1.5 2.5-1.5 4M16 5c0 2-1.5 2.5-1.5 4M21 6c0 2-1.5 2.5-1.5 4" stroke="#d97706" strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="16" cy="14.5" rx="11" ry="3" fill="#fde68a" />
          <path d="M5 14.5c0 6.5 4.8 11.5 11 11.5s11-5 11-11.5H5Z" fill="url(#g-bowl)" />
          <path d="M9.5 19.5c1.5 2.2 4 3.5 6.5 3.5" stroke="#fed7aa" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
        </svg>
      );

    case "utensils":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-cloche" x1="16" y1="8" x2="16" y2="23" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="7.5" r="2.2" fill="#f59e0b" />
          <path d="M5 21a11 11 0 0 1 22 0H5Z" fill="url(#g-cloche)" />
          <path d="M9 17c1.5-3.2 4-5 7-5.5" stroke="#fef3c7" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="3.5" y="22" width="25" height="3" rx="1.5" fill="#92400e" />
        </svg>
      );

    case "bowl":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-ricebowl" x1="16" y1="15" x2="16" y2="27" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#7c2d12" />
            </linearGradient>
          </defs>
          <path d="M7 15c0-4 4-6.5 9-6.5s9 2.5 9 6.5H7Z" fill="#fffbeb" stroke="#fde68a" strokeWidth="1" />
          <circle cx="13" cy="12" r="1" fill="#ea580c" />
          <circle cx="18.5" cy="12.5" r="1" fill="#16a34a" />
          <path d="M5 15h22c0 6.2-4.8 11-11 11S5 21.2 5 15Z" fill="url(#g-ricebowl)" />
        </svg>
      );

    case "wheat":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-naan" x1="8" y1="7" x2="24" y2="25" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="60%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
          </defs>
          <path d="M7 22c-2-5 2-12 9-14 5-1.5 10 1 10 6 0 6-6 11-13 11-3 0-5-1-6-3Z" fill="url(#g-naan)" />
          <ellipse cx="14" cy="15" rx="2.2" ry="1.3" transform="rotate(-25 14 15)" fill="#78350f" opacity="0.45" />
          <ellipse cx="19" cy="18" rx="1.8" ry="1" transform="rotate(-20 19 18)" fill="#78350f" opacity="0.45" />
          <circle cx="17" cy="12" r="1.2" fill="#15803d" opacity="0.7" />
        </svg>
      );

    case "noodles":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-noodlebowl" x1="16" y1="15" x2="16" y2="27" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#991b1b" />
            </linearGradient>
          </defs>
          <path d="M10 14c1-3 4-3 5-1s3 2 4 0 3-2 4 1" stroke="#fbbf24" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M18 6l9-2M19 9l8-1" stroke="#78350f" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M5 15h22c0 6.2-4.8 11-11 11S5 21.2 5 15Z" fill="url(#g-noodlebowl)" />
          <path d="M9 19.5c1.5 2 3.8 3 6.5 3" stroke="#fecaca" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case "glass":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-drink" x1="16" y1="10" x2="16" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="50%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
          </defs>
          <circle cx="22.5" cy="9.5" r="3.8" fill="#facc15" stroke="#ca8a04" strokeWidth="1" />
          <path d="M7 9h16l-8 11L7 9Z" fill="url(#g-drink)" stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M15 20v7M11 27h8" stroke="#92400e" strokeWidth="2" strokeLinecap="round" />
          <path d="M17 5l-2.5 7" stroke="#16a34a" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case "coffee":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-cup" x1="14" y1="11" x2="14" y2="25" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#e7d7c1" />
            </linearGradient>
          </defs>
          <path d="M10 6c0 1.8-1.2 2.2-1.2 3.5M15 5c0 1.8-1.2 2.2-1.2 3.5" stroke="#b45309" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M6 12h15v6.5a6.5 6.5 0 0 1-6.5 6.5h-2A6.5 6.5 0 0 1 6 18.5V12Z" fill="url(#g-cup)" stroke="#b45309" strokeWidth="1.3" />
          <ellipse cx="13.5" cy="12" rx="7.5" ry="2" fill="#78350f" />
          <path d="M21 14h2.5a2.5 2.5 0 0 1 0 5H21" stroke="#b45309" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M4.5 26.5h18" stroke="#92400e" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case "icecream":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-cone" x1="16" y1="16" x2="16" y2="29" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <path d="M10 15.5h12L16 28.5 10 15.5Z" fill="url(#g-cone)" />
          <circle cx="13" cy="12.5" r="4.2" fill="#fb7185" />
          <circle cx="19" cy="12.5" r="4.2" fill="#fde68a" />
          <circle cx="16" cy="9" r="4.2" fill="#92400e" />
          <circle cx="14.5" cy="7.5" r="1.2" fill="#fef3c7" opacity="0.75" />
        </svg>
      );

    case "clock":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-clock" x1="16" y1="4" x2="16" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="11" fill="url(#g-clock)" stroke="#9a3412" strokeWidth="1.6" />
          <circle cx="16" cy="16" r="8.2" fill="#fffbeb" />
          <path d="M16 10.5V16l4 2.5" stroke="#9a3412" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case "sparkles":
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <defs>
            <linearGradient id="g-star" x1="16" y1="4" x2="16" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <path
            d="M15 4l2.4 7.6L25 14l-7.6 2.4L15 24l-2.4-7.6L5 14l7.6-2.4L15 4Z"
            fill="url(#g-star)"
          />
          <path
            d="M24 20l1.1 3.4L28.5 24.5l-3.4 1.1L24 29l-1.1-3.4-3.4-1.1 3.4-1.1L24 20Z"
            fill="#f59e0b"
          />
        </svg>
      );
  }
}
