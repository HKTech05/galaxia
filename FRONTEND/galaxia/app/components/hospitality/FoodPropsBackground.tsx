"use client";

interface FoodPropsBackgroundProps {
  embedded?: boolean;
}

export function FoodPropsBackground({ embedded = false }: FoodPropsBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none ${embedded ? "absolute" : "fixed"} inset-0 z-0 overflow-hidden`}
    >
      {/* Warm layered ambient gradients */}
      <div className="absolute -top-40 -left-40 h-[520px] w-[520px] rounded-full bg-amber-300/25 blur-3xl" />
      <div className="absolute top-1/3 -right-40 h-[540px] w-[540px] rounded-full bg-orange-300/25 blur-3xl" />
      <div className="absolute -bottom-40 left-1/4 h-[480px] w-[480px] rounded-full bg-amber-200/30 blur-3xl" />

      {/* Subtle warm dot/linen texture */}
      <div
        className="absolute inset-0 opacity-[0.25]"
        style={{
          backgroundImage:
            "radial-gradient(rgba(146, 64, 14, 0.18) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      {/* Mobile + Tablet 3D Floating Food Symbols (visible on small screens around edges) */}
      <div className="lg:hidden">
        {/* Top-right 3D Coffee Cup */}
        <svg
          viewBox="0 0 64 64"
          className="absolute top-2 -right-3 h-20 w-20 rotate-12 opacity-30 drop-shadow-md"
          fill="none"
        >
          <defs>
            <linearGradient id="m-cup" x1="16" y1="20" x2="44" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <path d="M14 24h28v13a14 14 0 0 1-28 0V24Z" fill="url(#m-cup)" />
          <path d="M42 28h5a5 5 0 0 1 0 10h-5" stroke="#b45309" strokeWidth="3.5" />
          <ellipse cx="28" cy="24" rx="14" ry="4" fill="#78350f" />
        </svg>

        {/* Mid-left 3D Citrus Slice */}
        <svg
          viewBox="0 0 64 64"
          className="absolute top-[36%] -left-5 h-20 w-20 -rotate-12 opacity-25 drop-shadow-md"
          fill="none"
        >
          <circle cx="32" cy="32" r="24" fill="#f59e0b" />
          <circle cx="32" cy="32" r="19" fill="#fef3c7" />
          <circle cx="32" cy="32" r="15" fill="#fbbf24" />
        </svg>

        {/* Mid-right 3D Botanical Leaf */}
        <svg
          viewBox="0 0 64 64"
          className="absolute top-[60%] -right-4 h-20 w-20 rotate-12 opacity-25 drop-shadow-md"
          fill="none"
        >
          <path d="M12 52C12 26 28 12 52 12c0 24-14 40-40 40Z" fill="#16a34a" />
          <path d="M12 52 44 20" stroke="#dcfce7" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>

      {/* Desktop Left & Right Gutter 3D Shaded Food Props */}
      {!embedded && (
        <div className="hidden lg:block">
          {/* Left Top: 3D Steaming Chai / Coffee Cup */}
          <svg
            viewBox="0 0 120 120"
            className="absolute top-20 left-8 h-32 w-32 -rotate-12 opacity-75 drop-shadow-[0_14px_18px_rgba(120,53,15,0.2)] xl:left-16 xl:h-36 xl:w-36"
            fill="none"
          >
            <defs>
              <linearGradient id="d-cup" x1="28" y1="44" x2="80" y2="96" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fffbeb" />
                <stop offset="55%" stopColor="#fde68a" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
            </defs>
            <path d="M40 28c0-6 6-8 6-14M56 26c0-6 6-8 6-14M72 28c0-6 6-8 6-14" stroke="#b45309" strokeWidth="3.2" strokeLinecap="round" opacity="0.55" />
            <path d="M24 46h60v24a26 26 0 0 1-26 26h-8a26 26 0 0 1-26-26V46Z" fill="url(#d-cup)" />
            <ellipse cx="54" cy="46" rx="30" ry="7" fill="#78350f" />
            <path d="M84 52h10a10 10 0 0 1 0 20H84" stroke="#b45309" strokeWidth="5" strokeLinecap="round" />
            <ellipse cx="54" cy="102" rx="38" ry="6" fill="#d97706" opacity="0.35" />
          </svg>

          {/* Left Middle: 3D Dining Cloche */}
          <svg
            viewBox="0 0 140 120"
            className="absolute top-[42%] left-6 h-36 w-40 rotate-6 opacity-75 drop-shadow-[0_14px_18px_rgba(120,53,15,0.2)] xl:left-14"
            fill="none"
          >
            <defs>
              <linearGradient id="d-cloche" x1="70" y1="30" x2="70" y2="86" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fef3c7" />
                <stop offset="45%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#78350f" />
              </linearGradient>
            </defs>
            <circle cx="70" cy="28" r="7" fill="#fbbf24" />
            <path d="M24 82a46 46 0 0 1 92 0H24Z" fill="url(#d-cloche)" />
            <path d="M36 72c6-16 18-26 32-30" stroke="#fffbeb" strokeWidth="4" strokeLinecap="round" opacity="0.7" />
            <rect x="14" y="84" width="112" height="9" rx="4.5" fill="#92400e" />
          </svg>

          {/* Left Bottom: 3D Botanical Leaf */}
          <svg
            viewBox="0 0 120 120"
            className="absolute bottom-14 left-10 h-28 w-28 -rotate-6 opacity-65 drop-shadow-[0_12px_16px_rgba(21,128,61,0.18)] xl:left-20 xl:h-32 xl:w-32"
            fill="none"
          >
            <defs>
              <linearGradient id="d-leaf" x1="26" y1="24" x2="96" y2="94" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#4ade80" />
                <stop offset="100%" stopColor="#15803d" />
              </linearGradient>
            </defs>
            <path d="M26 94C26 52 54 24 96 24c0 42-28 70-70 70Z" fill="url(#d-leaf)" />
            <path d="M26 94 78 42" stroke="#dcfce7" strokeWidth="3.5" strokeLinecap="round" />
          </svg>

          {/* Right Top: 3D Mocktail Glass */}
          <svg
            viewBox="0 0 120 120"
            className="absolute top-24 right-10 h-32 w-32 rotate-12 opacity-75 drop-shadow-[0_14px_18px_rgba(120,53,15,0.2)] xl:right-16 xl:h-36 xl:w-36"
            fill="none"
          >
            <defs>
              <linearGradient id="d-cocktail" x1="54" y1="34" x2="54" y2="68" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fde047" />
                <stop offset="55%" stopColor="#f97316" />
                <stop offset="100%" stopColor="#dc2626" />
              </linearGradient>
            </defs>
            <circle cx="84" cy="34" r="14" fill="#facc15" />
            <circle cx="84" cy="34" r="10" fill="#fef08a" />
            <path d="M28 32h52L54 68 28 32Z" fill="url(#d-cocktail)" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M54 68v30M38 98h32" stroke="#92400e" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M62 18 50 48" stroke="#16a34a" strokeWidth="4" strokeLinecap="round" />
          </svg>

          {/* Right Middle: 3D Warm Bowl of Noodles / Soup */}
          <svg
            viewBox="0 0 130 120"
            className="absolute top-[45%] right-8 h-32 w-32 -rotate-6 opacity-75 drop-shadow-[0_14px_18px_rgba(120,53,15,0.2)] xl:right-16 xl:h-36 xl:w-36"
            fill="none"
          >
            <defs>
              <linearGradient id="d-bowl" x1="65" y1="54" x2="65" y2="96" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fb923c" />
                <stop offset="100%" stopColor="#9a3412" />
              </linearGradient>
            </defs>
            <ellipse cx="65" cy="54" rx="45" ry="10" fill="#fef08a" />
            <path d="M20 54h90a45 45 0 0 1-90 0Z" fill="url(#d-bowl)" />
            <path d="M36 44l46-18M42 50l48-12" stroke="#78350f" strokeWidth="4" strokeLinecap="round" />
            <path d="M44 98h42" stroke="#78350f" strokeWidth="5" strokeLinecap="round" />
          </svg>

          {/* Right Bottom: 3D Golden Ice Cream Cone */}
          <svg
            viewBox="0 0 120 120"
            className="absolute bottom-14 right-10 h-28 w-28 rotate-12 opacity-70 drop-shadow-[0_12px_16px_rgba(120,53,15,0.2)] xl:right-20 xl:h-32 xl:w-32"
            fill="none"
          >
            <path d="M38 56h44L60 106 38 56Z" fill="#d97706" />
            <circle cx="48" cy="46" r="15" fill="#fb7185" />
            <circle cx="72" cy="46" r="15" fill="#fde68a" />
            <circle cx="60" cy="34" r="15" fill="#92400e" />
          </svg>
        </div>
      )}
    </div>
  );
}
