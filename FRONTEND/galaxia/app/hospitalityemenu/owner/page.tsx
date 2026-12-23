"use client";

import { Suspense } from "react";
import { RefreshCw } from "lucide-react";
import { EMenuContent } from "../page";

export default function HospitalityEMenuOwnerPage() {
    return (
        <Suspense
            fallback={
                <div className="hospitality-menu-scope flex min-h-screen flex-col items-center justify-center py-20 text-stone-500 gap-3">
                    <RefreshCw size={36} className="animate-spin text-amber-700" />
                    <p className="text-sm font-semibold tracking-wide">Loading menu...</p>
                </div>
            }
        >
            <EMenuContent disableTimers={true} isOwnerMode={true} />
        </Suspense>
    );
}
