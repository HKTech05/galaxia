"use client";

import { Check, Lock, Minus, Plus } from "lucide-react";
import { formatINR, isJainItem, type MenuItem } from "../../../lib/hospitality";

interface MenuItemCardProps {
  item: MenuItem;
  quantity: number;
  note: string;
  isLocked?: boolean;
  isOwnerMode?: boolean;
  onToggle: (id: string) => void;
  onIncrement: (id: string) => void;
  onDecrement: (id: string) => void;
  onUpdateNote: (id: string, nextNote: string) => void;
}

export function MenuItemCard({
  item,
  quantity,
  note,
  isLocked = false,
  isOwnerMode = false,
  onToggle,
  onIncrement,
  onDecrement,
  onUpdateNote,
}: MenuItemCardProps) {
  const isSoldOut = typeof item.stock === "number" && item.stock <= 0;
  const unavailable = isSoldOut || isLocked;
  const isSelected = quantity > 0 && !unavailable;
  const jain = isJainItem(item);
  const price = item.price ?? 0;

  return (
    <div
      className={`px-4 py-3.5 transition-colors sm:px-5 ${
        unavailable
          ? "bg-stone-50/60 opacity-65 select-none"
          : isSelected
          ? "bg-amber-50/55"
          : "hover:bg-amber-50/30"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        {/* Left: Checkbox + Name + Price */}
        <button
          type="button"
          disabled={unavailable}
          onClick={() => onToggle(item.id)}
          className="flex min-w-0 flex-1 items-center gap-3.5 text-left disabled:cursor-not-allowed cursor-pointer"
        >
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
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
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`text-[15px] leading-snug font-semibold ${
                  unavailable ? "text-stone-400" : "text-stone-800"
                }`}
              >
                {item.name}
              </span>
              {jain && (
                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-emerald-700 uppercase">
                  Jain
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs font-medium text-stone-500 tabular-nums">
              {isOwnerMode ? "Free" : formatINR(price)}
            </p>
          </div>
        </button>

        {/* Right: Sold Out, Locked, or Selected stepper */}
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
            <div className="inline-flex h-8 items-center overflow-hidden rounded-lg border border-amber-700 bg-amber-700 text-white shadow-2xs">
              <button
                type="button"
                onClick={() => onDecrement(item.id)}
                aria-label={`Decrease quantity of ${item.name}`}
                className="flex h-full w-7 items-center justify-center hover:bg-amber-800 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[1.6rem] text-center font-mono text-xs font-bold tabular-nums">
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

      {/* Inline Item Note when selected */}
      {isSelected && (
        <div className="mt-2.5 pl-8.5">
          <input
            type="text"
            value={note}
            onChange={(e) => onUpdateNote(item.id, e.target.value)}
            placeholder="Add notes / item comments (e.g. No Sugar, Extra Spicy)..."
            aria-label={`Notes for ${item.name}`}
            className="w-full rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs text-stone-800 placeholder-stone-400 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-500/15"
          />
        </div>
      )}
    </div>
  );
}
