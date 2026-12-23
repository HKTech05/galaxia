"use client";

import { Check, Lock, Minus, Plus } from "lucide-react";
import { formatINR, type MenuItem } from "../../../lib/hospitality";

interface MudBathCardProps {
  mb1?: MenuItem;
  mb2?: MenuItem;
  mb3?: MenuItem;
  selectedPersons: 1 | 2 | 3;
  isChecked: boolean;
  quantity: number;
  note: string;
  isSoldOut: boolean;
  isLocked: boolean;
  isOwnerMode?: boolean;
  onToggle: () => void;
  onSelectPersons: (persons: 1 | 2 | 3) => void;
  onIncrement: () => void;
  onDecrement: () => void;
  onUpdateNote: (text: string) => void;
}

export function MudBathCard({
  mb1,
  mb2,
  mb3,
  selectedPersons,
  isChecked,
  quantity,
  note,
  isSoldOut,
  isLocked,
  isOwnerMode = false,
  onToggle,
  onSelectPersons,
  onIncrement,
  onDecrement,
  onUpdateNote,
}: MudBathCardProps) {
  const unavailable = isSoldOut || isLocked;
  const activeSelected = isChecked && !unavailable;

  const tiers: Array<{ persons: 1 | 2 | 3; label: string; item?: MenuItem; fallbackPrice: number }> = [
    ...(mb1 ? [{ persons: 1 as const, label: "1 Person", item: mb1, fallbackPrice: 1500 }] : []),
    ...(mb2 ? [{ persons: 2 as const, label: "2 Persons", item: mb2, fallbackPrice: 2000 }] : []),
    ...(mb3 ? [{ persons: 3 as const, label: "3 Persons", item: mb3, fallbackPrice: 3000 }] : []),
  ];

  return (
    <div
      className={`px-4 py-4 transition-colors sm:px-5 ${
        unavailable
          ? "bg-stone-50/60 opacity-65 select-none"
          : activeSelected
          ? "bg-amber-50/55"
          : "hover:bg-amber-50/25"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          disabled={unavailable}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-start gap-3.5 text-left disabled:cursor-not-allowed cursor-pointer"
        >
          <span
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
              unavailable
                ? "border-stone-200 bg-stone-100"
                : activeSelected
                ? "border-amber-700 bg-amber-700 text-white"
                : "border-stone-300 bg-white"
            }`}
          >
            {activeSelected && <Check className="h-3.5 w-3.5 stroke-[2.75]" />}
          </span>

          <div className="min-w-0 flex-1">
            <p className={`text-[15px] font-semibold ${unavailable ? "text-stone-400" : "text-stone-800"}`}>
              Mud Bath
            </p>
            <p className="mt-0.5 text-xs text-stone-500">
              Rejuvenating natural therapeutic mud bath experience.
            </p>
          </div>
        </button>

        <div className="shrink-0">
          {isSoldOut ? (
            <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-bold tracking-wider text-rose-600 uppercase">
              Sold Out
            </span>
          ) : isLocked ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-semibold text-rose-700">
              <Lock className="h-3 w-3" />
              Locked
            </span>
          ) : activeSelected ? (
            <div className="inline-flex h-8 shrink-0 items-center overflow-hidden rounded-lg border border-amber-700 bg-amber-700 text-white shadow-2xs">
              <button
                type="button"
                onClick={onDecrement}
                aria-label="Decrease Mud Bath quantity"
                className="flex h-full w-7 items-center justify-center hover:bg-amber-800 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[1.6rem] text-center font-mono text-xs font-bold">
                {quantity}
              </span>
              <button
                type="button"
                onClick={onIncrement}
                aria-label="Increase Mud Bath quantity"
                className="flex h-full w-7 items-center justify-center hover:bg-amber-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Single-select Tier Pills for Mud Bath (preserves original single-tier behavior) */}
      <div className="mt-3 flex flex-wrap gap-2 pl-8.5">
        {tiers.map((tier) => {
          const isTierSelected = selectedPersons === tier.persons && activeSelected;
          const tierPrice = tier.item?.price ?? tier.fallbackPrice;
          return (
            <button
              key={tier.persons}
              type="button"
              disabled={isLocked}
              onClick={() => onSelectPersons(tier.persons)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors duration-100 disabled:cursor-not-allowed cursor-pointer ${
                isTierSelected
                  ? "border-amber-800 bg-amber-800 text-white shadow-2xs"
                  : "border-stone-200 bg-white text-stone-700 hover:border-amber-600 hover:bg-amber-50"
              }`}
            >
              <span>{tier.label}</span>
              <span className={isTierSelected ? "text-amber-200" : "opacity-50"}>•</span>
              <span className="tabular-nums">
                {isOwnerMode ? "Free" : formatINR(tierPrice)}
              </span>
            </button>
          );
        })}
      </div>

      {activeSelected && (
        <div className="mt-2.5 pl-8.5">
          <input
            type="text"
            value={note}
            onChange={(e) => onUpdateNote(e.target.value)}
            placeholder="Preferred time or notes (e.g. Tomorrow 10:00 AM)..."
            aria-label="Preferred time or notes for Mud Bath"
            className="w-full rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs text-stone-800 placeholder-stone-400 outline-none focus:border-amber-600"
          />
        </div>
      )}
    </div>
  );
}

interface FlatAddonCardProps {
  item: MenuItem;
  quantity: number;
  note: string;
  isLocked?: boolean;
  isOwnerMode?: boolean;
  notePlaceholder?: string;
  onToggle: (id: string) => void;
  onIncrement: (id: string) => void;
  onDecrement: (id: string) => void;
  onUpdateNote: (id: string, nextNote: string) => void;
}

export function FlatAddonCard({
  item,
  quantity,
  note,
  isLocked = false,
  isOwnerMode = false,
  notePlaceholder = "Preferred time or notes (e.g. Tomorrow 10:00 AM)...",
  onToggle,
  onIncrement,
  onDecrement,
  onUpdateNote,
}: FlatAddonCardProps) {
  const isSoldOut = typeof item.stock === "number" && item.stock <= 0;
  const unavailable = isSoldOut || isLocked;
  const isSelected = quantity > 0 && !unavailable;

  return (
    <div
      className={`px-4 py-4 transition-colors sm:px-5 ${
        unavailable
          ? "bg-stone-50/60 opacity-65 select-none"
          : isSelected
          ? "bg-amber-50/55"
          : "hover:bg-amber-50/25"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          disabled={unavailable}
          onClick={() => onToggle(item.id)}
          className="flex min-w-0 flex-1 items-start gap-3.5 text-left disabled:cursor-not-allowed cursor-pointer"
        >
          <span
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
              unavailable
                ? "border-stone-200 bg-stone-100"
                : isSelected
                ? "border-amber-700 bg-amber-700 text-white"
                : "border-stone-300 bg-white"
            }`}
          >
            {isSelected && <Check className="h-3.5 w-3.5 stroke-[2.75]" />}
          </span>

          <div className="min-w-0 flex-1">
            <p className={`text-[15px] font-semibold ${unavailable ? "text-stone-400" : "text-stone-800"}`}>
              {item.name}
            </p>
            <p className="mt-0.5 text-xs font-medium text-stone-500 tabular-nums">
              {isOwnerMode ? "Free" : formatINR(item.price ?? 0)}
            </p>
          </div>
        </button>

        <div className="shrink-0">
          {isSoldOut ? (
            <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-bold tracking-wider text-rose-600 uppercase">
              Sold Out
            </span>
          ) : isLocked ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-semibold text-rose-700">
              <Lock className="h-3 w-3" />
              Locked
            </span>
          ) : isSelected ? (
            <div className="inline-flex h-8 shrink-0 items-center overflow-hidden rounded-lg border border-amber-700 bg-amber-700 text-white shadow-2xs">
              <button
                type="button"
                onClick={() => onDecrement(item.id)}
                aria-label={`Decrease quantity of ${item.name}`}
                className="flex h-full w-7 items-center justify-center hover:bg-amber-800 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[1.6rem] text-center font-mono text-xs font-bold">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => onIncrement(item.id)}
                aria-label={`Increase quantity of ${item.name}`}
                className="flex h-full w-7 items-center justify-center hover:bg-amber-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {isSelected && (
        <div className="mt-2.5 pl-8.5">
          <input
            type="text"
            value={note}
            onChange={(e) => onUpdateNote(item.id, e.target.value)}
            placeholder={notePlaceholder}
            aria-label={`Notes for ${item.name}`}
            className="w-full rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs text-stone-800 placeholder-stone-400 outline-none focus:border-amber-600"
          />
        </div>
      )}
    </div>
  );
}
