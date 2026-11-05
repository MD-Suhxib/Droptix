"use client";

import React, { useState, useEffect, useCallback } from "react";
import { SeatCard } from "./SeatCard";
import { SeatItem, SeatHoldResponse, HeldSeatItem } from "@/app/types";

interface SeatMapProps {
  userId: string;
  bookingMode?: "single" | "multiple";
  onModeChange?: (mode: "single" | "multiple") => void;
  currentHoldSeatId?: number | null;
  currentHoldSeatNumber?: string | null;
  currentSelectedSeats?: HeldSeatItem[];
  onHoldSuccess: (
    holdId: number,
    seatId: number,
    seatNumber: string,
    expiresAt: string
  ) => void;
  onMultiHoldSuccess?: (seats: HeldSeatItem[]) => void;
  onReleaseHold?: (seatId?: number) => void;
  onProceedToCheckout?: () => void;
  onBackToEvent?: () => void;
  refreshTrigger?: number;
}

const INITIAL_SEATS: SeatItem[] = [
  { id: 1, seatNumber: "A-1", status: "AVAILABLE", price: 10 },
  { id: 2, seatNumber: "A-2", status: "AVAILABLE", price: 10 },
  { id: 3, seatNumber: "A-3", status: "AVAILABLE", price: 10 },
  { id: 4, seatNumber: "A-4", status: "AVAILABLE", price: 10 },
  { id: 5, seatNumber: "A-5", status: "AVAILABLE", price: 10 },
  { id: 6, seatNumber: "A-6", status: "AVAILABLE", price: 10 },
  { id: 7, seatNumber: "A-7", status: "AVAILABLE", price: 10 },
  { id: 8, seatNumber: "A-8", status: "AVAILABLE", price: 10 },
  { id: 9, seatNumber: "A-9", status: "AVAILABLE", price: 10 },
  { id: 10, seatNumber: "A-10", status: "AVAILABLE", price: 10 },
];

const EMPTY_HELD_SEATS: HeldSeatItem[] = [];

export function SeatMap({
  userId,
  bookingMode = "single",
  onModeChange,
  currentHoldSeatId,
  currentHoldSeatNumber,
  currentSelectedSeats = EMPTY_HELD_SEATS,
  onHoldSuccess,
  onMultiHoldSuccess,
  onReleaseHold,
  onProceedToCheckout,
  onBackToEvent,
  refreshTrigger,
}: SeatMapProps) {
  const [mode, setMode] = useState<"single" | "multiple">(bookingMode);
  const [seats, setSeats] = useState<SeatItem[]>(INITIAL_SEATS);
  const [counts, setCounts] = useState({ total: 10, available: 10, held: 0, sold: 0 });
  const [isFetchingSeats, setIsFetchingSeats] = useState<boolean>(false);
  const [selectedSeatId, setSelectedSeatId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isReleasing, setIsReleasing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Multi-seat cart state
  const [multiSeats, setMultiSeats] = useState<HeldSeatItem[]>(currentSelectedSeats);
  // Multi-seat pending selection (selected with ticks before hold)
  const [selectedSeatIds, setSelectedSeatIds] = useState<number[]>([]);
  const [isHoldingSeats, setIsHoldingSeats] = useState<boolean>(false);

  // Single-seat swap confirmation state
  const [swapTargetSeat, setSwapTargetSeat] = useState<SeatItem | null>(null);
  const [isSwapping, setIsSwapping] = useState<boolean>(false);

  useEffect(() => {
    setMode(bookingMode);
  }, [bookingMode]);

  useEffect(() => {
    setMultiSeats((prev) => {
      const incoming = currentSelectedSeats || EMPTY_HELD_SEATS;
      const prevIds = prev.map((s) => s.seatId).join(",");
      const nextIds = incoming.map((s) => s.seatId).join(",");
      if (prevIds === nextIds) return prev;
      return incoming;
    });
  }, [currentSelectedSeats]);

  const handleSwitchMode = (newMode: "single" | "multiple") => {
    setMode(newMode);
    onModeChange?.(newMode);
    setErrorMessage(null);
    if (newMode === "single") {
      setSelectedSeatIds([]);
      setInfoMessage("Switched to Single Seat mode. Selecting a seat auto-releases your previous one.");
    } else {
      setInfoMessage("Switched to Multi-Seat mode! Select up to 4 seats with ticks, then click Checkout to hold.");
    }
  };

  // Fetch real-time seat availability from PostgreSQL database
  const fetchSeats = useCallback(async () => {
    try {
      setIsFetchingSeats(true);
      const res = await fetch("/api/seats?eventId=1");
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.seats)) {
        setSeats(data.seats);
        if (data.counts) {
          setCounts(data.counts);
        }
      }
    } catch {
      // Keep existing seats if network hiccup
    } finally {
      setIsFetchingSeats(false);
    }
  }, []);

  useEffect(() => {
    fetchSeats();
    const interval = setInterval(() => {
      fetchSeats();
    }, 4000);
    return () => clearInterval(interval);
  }, [fetchSeats, refreshTrigger]);

  // Check if a seat is held by this user
  const isSeatHeldByMe = (seatId: number) => {
    if (mode === "multiple") {
      return multiSeats.some((s) => s.seatId === seatId);
    }
    return currentHoldSeatId === seatId;
  };

  // Check if a seat is selected (pending hold) or active
  const isSeatSelected = (seatId: number) => {
    if (mode === "multiple") {
      return selectedSeatIds.includes(seatId);
    }
    return selectedSeatId === seatId;
  };

  // Seat Click Handler
  const handleSeatClick = async (seatId: number) => {
    const targetSeat = seats.find((s) => s.id === seatId);
    const seatNum = targetSeat?.seatNumber || `A-${seatId}`;

    if (mode === "multiple") {
      // 1. If clicking an already held seat -> release it
      if (isSeatHeldByMe(seatId)) {
        await handleReleaseSingleSeat(seatId, seatNum);
        return;
      }

      // 2. If clicking an already selected seat -> toggle off / unselect tick
      if (selectedSeatIds.includes(seatId)) {
        setSelectedSeatIds((prev) => prev.filter((id) => id !== seatId));
        setErrorMessage(null);
        setInfoMessage(`Deselected seat ${seatNum}.`);
        return;
      }

      // 3. Max 4 seats check (held + pending selection)
      if (multiSeats.length + selectedSeatIds.length >= 4) {
        setErrorMessage("Maximum 4 seats allowed in cart. Deselect a seat to choose another.");
        return;
      }

      // 4. Select seat locally (shows tick ✓)
      setSelectedSeatIds((prev) => [...prev, seatId]);
      setErrorMessage(null);
      setInfoMessage(`Selected seat ${seatNum} (✓). Click Checkout when ready to reserve.`);
      return;
    }

    // Single-seat mode:
    // If user already holds a seat AND clicks a different seat -> prompt for confirmation!
    if (currentHoldSeatId && currentHoldSeatId !== seatId) {
      setSwapTargetSeat(targetSeat || { id: seatId, seatNumber: seatNum, status: "AVAILABLE", price: 10 });
      return;
    }

    // First-time hold in single-seat mode:
    await executeSingleSeatHold(seatId, seatNum);
  };

  // Helper to execute single seat hold / swap
  const executeSingleSeatHold = async (seatId: number, seatNum: string) => {
    setSelectedSeatId(seatId);
    setIsLoading(true);
    setIsSwapping(true);
    setErrorMessage(null);
    setInfoMessage(null);

    const oldSeatId = currentHoldSeatId;

    try {
      const response = await fetch("/api/seats/hold", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          seatId: seatId,
          userId: userId,
          mode: "single",
          previousSeatId: oldSeatId || undefined,
        }),
      });

      const data: SeatHoldResponse = await response.json();

      if (!response.ok || !data.success || !data.hold) {
        if (response.status === 401) {
          setErrorMessage("🔒 Please sign in to reserve seats. Redirecting to login...");
          setTimeout(() => {
            window.location.href = "/login?redirect=/";
          }, 1200);
          return;
        }

        const errorLower = (data.error || "").toLowerCase();

        if (response.status === 409 || errorLower.includes("held") || errorLower.includes("currently held")) {
          setSeats((prev) =>
            prev.map((s) => (s.id === seatId ? { ...s, status: "HELD" } : s))
          );
          setErrorMessage(`⏱️ Seat ${seatNum} was just reserved by another user. Please choose another seat.`);
        } else if (errorLower.includes("sold") || errorLower.includes("already sold")) {
          setSeats((prev) =>
            prev.map((s) => (s.id === seatId ? { ...s, status: "SOLD" } : s))
          );
          setErrorMessage(`❌ Seat ${seatNum} was just purchased by another user. Please choose another seat.`);
        } else if (response.status === 429) {
          setErrorMessage("You're making requests too quickly. Please wait a moment.");
        } else {
          setErrorMessage(data.error || "Failed to reserve seat. Please try again.");
        }
        fetchSeats();
        return;
      }

      const holdObj = data.hold as Record<string, unknown>;
      const actualHoldId =
        (holdObj.id as number) ??
        (holdObj.hold_id as number) ??
        (holdObj.p_hold_id as number) ??
        1;
      const actualExpiresAt =
        (holdObj.expires_at as string) ??
        (holdObj.expiresAt as string) ??
        new Date(Date.now() + 5 * 60 * 1000).toISOString();

      // Immediately optimistically update seats in local state:
      // Old seat becomes AVAILABLE (green), new seat becomes HELD (yellow)
      setSeats((prev) =>
        prev.map((s) => {
          if (oldSeatId && s.id === oldSeatId) {
            return { ...s, status: "AVAILABLE" };
          }
          if (s.id === seatId) {
            return { ...s, status: "HELD" };
          }
          return s;
        })
      );

      const swappedList = data.swappedFrom;
      if ((swappedList && swappedList.length > 0) || oldSeatId) {
        setInfoMessage(
          `Swapped seat: Released previous seat and reserved ${seatNum}! Click "Go to Checkout" when ready.`
        );
      } else {
        setInfoMessage(`Seat ${seatNum} successfully held for 5 minutes! Click "Go to Checkout" when ready.`);
      }

      onHoldSuccess(actualHoldId, seatId, seatNum, actualExpiresAt);
      fetchSeats();
    } catch {
      setErrorMessage("Network error while communicating with backend.");
    } finally {
      setSelectedSeatId(null);
      setIsLoading(false);
      setIsSwapping(false);
      setSwapTargetSeat(null);
    }
  };

  // Multi-seat checkout trigger: holds all selected seats in DB
  const handleMultiSeatCheckout = async () => {
    if (selectedSeatIds.length === 0 && multiSeats.length === 0) {
      setErrorMessage("Please select at least one seat first.");
      return;
    }

    if (selectedSeatIds.length > 0) {
      setIsHoldingSeats(true);
      setErrorMessage(null);

      try {
        const response = await fetch("/api/seats/hold", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            seatIds: selectedSeatIds,
            userId: userId,
            mode: "multiple",
          }),
        });

        const data: SeatHoldResponse = await response.json();

        if (!response.ok || !data.success || !data.holds) {
          if (response.status === 401) {
            setErrorMessage("🔒 Please sign in to reserve seats. Redirecting to login...");
            setIsHoldingSeats(false);
            setTimeout(() => {
              window.location.href = "/login?redirect=/";
            }, 1200);
            return;
          }

          setErrorMessage(
            data.error || "One or more selected seats could not be held. Please try another seat."
          );
          fetchSeats();
          setIsHoldingSeats(false);
          return;
        }

        const newlyHeld: HeldSeatItem[] = data.holds.map((h) => ({
          holdId: h.holdId ?? (h as unknown as { id: number }).id,
          seatId: h.seatId ?? (h as unknown as { seat_id: number }).seat_id,
          seatNumber: h.seatNumber ?? `A-${h.seatId}`,
          expiresAt: h.expiresAt ?? (h as unknown as { expires_at: string }).expires_at,
        }));

        const existingSeatIds = new Set(newlyHeld.map((h) => h.seatId));
        const combined = [
          ...multiSeats.filter((m) => !existingSeatIds.has(m.seatId)),
          ...newlyHeld,
        ];

        setMultiSeats(combined);
        setSelectedSeatIds([]);
        onMultiHoldSuccess?.(combined);
        fetchSeats();
        onProceedToCheckout?.();
      } catch {
        setErrorMessage("Network error while holding seats. Please try again.");
      } finally {
        setIsHoldingSeats(false);
      }
    } else {
      // User already holds seats from previous checkout and didn't add more
      onProceedToCheckout?.();
    }
  };

  // Undo / Release a specific seat
  const handleReleaseSingleSeat = async (seatId: number, seatNum?: string) => {
    setIsReleasing(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/seats/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: userId, seatId }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const remaining = multiSeats.filter((s) => s.seatId !== seatId);
        setMultiSeats(remaining);
        onMultiHoldSuccess?.(remaining);
        onReleaseHold?.(seatId);

        setInfoMessage(
          `Removed seat ${seatNum || `A-${seatId}`} from cart. It is now back in the available pool.`
        );
        fetchSeats();
      } else {
        setErrorMessage(data.error || "Failed to release seat.");
      }
    } catch {
      setErrorMessage("Network error releasing seat.");
    } finally {
      setIsReleasing(false);
    }
  };

  const handleReleaseAllCurrentHolds = async () => {
    setIsReleasing(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/seats/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: userId }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMultiSeats([]);
        onReleaseHold?.();
        setInfoMessage("Released all held seats. They are now available for other users.");
        fetchSeats();
      } else {
        setErrorMessage(data.error || "Failed to release seats.");
      }
    } catch {
      setErrorMessage("Network error releasing seats.");
    } finally {
      setIsReleasing(false);
    }
  };

  const handleUnavailableClick = (seat: SeatItem, reason: "SOLD" | "HELD") => {
    setInfoMessage(null);
    if (reason === "SOLD") {
      setErrorMessage(`❌ Seat ${seat.seatNumber} is sold out.`);
    } else {
      setErrorMessage(`⏱️ Seat ${seat.seatNumber} is held by another user in checkout.`);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto my-6 space-y-4">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 sm:p-8 shadow-2xl space-y-6">
        {/* Header & Mode Switcher */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-950/60 border border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-400 mb-1">
              <span>🎟️</span> Live Seat Selection
            </div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight">
              Select Your Seat{mode === "multiple" ? "s" : ""}
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              {mode === "multiple"
                ? "Click up to 4 available seats. Click a selected seat to undo or swap."
                : "Click any available seat. Selecting another seat auto-releases your previous one."}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Mode Switch Buttons */}
            <div className="flex items-center p-1 bg-zinc-950 border border-zinc-800 rounded-xl shadow-inner">
              <button
                type="button"
                onClick={() => handleSwitchMode("single")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  mode === "single"
                    ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md shadow-indigo-600/30"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <span>⚡</span>
                <span>Select One Seat</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode("multiple")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  mode === "multiple"
                    ? "bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-md shadow-cyan-600/30"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <span>🛒</span>
                <span>Select Multiple Seats</span>
              </button>
            </div>

            {onBackToEvent && (
              <button
                onClick={onBackToEvent}
                className="px-3 py-1.5 rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 text-xs hover:border-zinc-700 hover:text-white transition-all text-center"
              >
                ← Event
              </button>
            )}
          </div>
        </div>

        {/* Live Seat Availability Counter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  counts.available > 0 ? "bg-emerald-400 animate-pulse" : "bg-rose-500"
                }`}
              />
              <span className="text-sm font-extrabold text-white">
                {counts.available} of {counts.total} Seats Available
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-400">
              <span>•</span>
              <span className="text-rose-400 font-semibold">{counts.sold} Sold</span>
              <span>•</span>
              <span className="text-amber-400 font-semibold">{counts.held} Reserved</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {counts.available <= 3 && counts.available > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-amber-950/80 border border-amber-500/40 text-amber-300 text-[11px] font-bold animate-pulse">
                ⚡ High Demand: Only {counts.available} Left!
              </span>
            )}
            {counts.available === 0 && (
              <span className="px-2.5 py-1 rounded-full bg-rose-950/80 border border-rose-500/40 text-rose-300 text-[11px] font-bold">
                🔒 Sold Out
              </span>
            )}
            <button
              type="button"
              onClick={() => fetchSeats()}
              disabled={isFetchingSeats}
              className="px-2.5 py-1 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white text-xs font-medium transition-all flex items-center gap-1.5"
              title="Refresh live seat statuses"
            >
              <span className={isFetchingSeats ? "animate-spin" : ""}>🔄</span>
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* Stage Graphic */}
        <div className="w-full py-2 flex flex-col items-center">
          <div className="w-4/5 sm:w-2/3 h-8 bg-gradient-to-b from-indigo-900/40 via-indigo-600/20 to-transparent border-t-2 border-indigo-500/50 rounded-t-full flex items-center justify-center">
            <span className="text-[11px] font-bold uppercase tracking-widest text-indigo-300">
              STAGE / PERFORMANCE AREA
            </span>
          </div>
        </div>

        {/* Messages */}
        {errorMessage && (
          <div className="p-4 rounded-xl bg-rose-950/80 border border-rose-800 text-rose-200 text-xs flex items-center justify-between shadow-lg animate-shake">
            <div className="flex items-center gap-2.5">
              <span className="text-base">⚠️</span>
              <span className="font-semibold leading-relaxed">{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-rose-400 font-bold text-sm hover:text-rose-200 px-2"
            >
              ✕
            </button>
          </div>
        )}

        {infoMessage && (
          <div className="p-4 rounded-xl bg-emerald-950/80 border border-emerald-800 text-emerald-200 text-xs flex items-center gap-2.5 shadow-lg">
            <span className="text-base">✓</span>
            <span className="font-semibold">{infoMessage}</span>
          </div>
        )}

        {/* Active Hold Banner for Single-Seat Mode */}
        {mode === "single" && currentHoldSeatId && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border border-amber-500/40 bg-amber-950/25 text-amber-200 shadow-md">
            <div className="flex items-center gap-2.5">
              <span className="text-xl">⏱️</span>
              <div>
                <p className="text-xs font-bold text-white">
                  You are currently holding seat {currentHoldSeatNumber || `A-${currentHoldSeatId}`}.
                </p>
                <p className="text-[11px] text-amber-300/80">
                  Selecting another seat will automatically release {currentHoldSeatNumber || `A-${currentHoldSeatId}`} back to the available pool.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              {onReleaseHold && (
                <button
                  type="button"
                  onClick={handleReleaseAllCurrentHolds}
                  disabled={isReleasing}
                  className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 text-xs font-semibold transition-all disabled:opacity-50"
                >
                  {isReleasing ? "Releasing..." : "Release Hold"}
                </button>
              )}
              {onProceedToCheckout && (
                <button
                  type="button"
                  onClick={onProceedToCheckout}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-600 via-indigo-600 to-cyan-500 hover:brightness-110 text-white text-xs font-bold shadow-md transition-all"
                >
                  Go to Checkout →
                </button>
              )}
            </div>
          </div>
        )}

        {/* Active Hold Banner for Multi-Seat Mode (e.g. when returning from checkout) */}
        {mode === "multiple" && multiSeats.length > 0 && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border border-amber-500/40 bg-amber-950/25 text-amber-200 shadow-md">
            <div className="flex items-center gap-2.5">
              <span className="text-xl">⏱️</span>
              <div>
                <p className="text-xs font-bold text-white">
                  You are currently holding {multiSeats.length} seat{multiSeats.length > 1 ? "s" : ""}:{" "}
                  <span className="font-mono text-amber-300 font-extrabold">
                    {multiSeats.map((s) => s.seatNumber).join(", ")}
                  </span>
                </p>
                <p className="text-[11px] text-amber-300/80">
                  Reserved in database for 5 minutes. Click any held seat to release/swap it, or select additional seats below.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={handleReleaseAllCurrentHolds}
                disabled={isReleasing}
                className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 text-xs font-semibold transition-all disabled:opacity-50"
              >
                {isReleasing ? "Releasing..." : "Release All"}
              </button>
              {onProceedToCheckout && (
                <button
                  type="button"
                  onClick={handleMultiSeatCheckout}
                  disabled={isHoldingSeats}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-600 via-indigo-600 to-cyan-500 hover:brightness-110 text-white text-xs font-bold shadow-md transition-all disabled:opacity-50"
                >
                  Go to Checkout →
                </button>
              )}
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-center gap-4 py-2 border-y border-zinc-800/60 text-xs text-zinc-400">
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-emerald-500/20 border border-emerald-500/50" />
            <span>Available</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-indigo-600 border border-indigo-400" />
            <span>Selected</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-amber-500/20 border border-amber-500/50" />
            <span>Held (in Checkout)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-rose-950/60 border border-rose-900/60 text-rose-400" />
            <span>Sold Out</span>
          </div>
        </div>

        {/* Seat Grid A-1 to A-10 */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
          {seats.map((seat) => {
            const heldByMe = isSeatHeldByMe(seat.id);
            const isSelected = isSeatSelected(seat.id);
            return (
              <SeatCard
                key={seat.id}
                seat={seat}
                isSelected={isSelected}
                isHeldByMe={heldByMe}
                bookingMode={mode}
                isLoading={isLoading && selectedSeatId === seat.id}
                onSelect={handleSeatClick}
                onHeldByMeClick={() => {
                  if (mode === "multiple") {
                    handleReleaseSingleSeat(seat.id, seat.seatNumber);
                  } else {
                    setInfoMessage(
                      `Seat ${seat.seatNumber} is currently held by you. Click "Go to Checkout" to complete your purchase, or select another available seat to switch.`
                    );
                  }
                }}
                onUnavailableClick={handleUnavailableClick}
              />
            );
          })}
        </div>
      </div>

      {/* Multi-Seat Cart Drawer Tray */}
      {mode === "multiple" && (multiSeats.length > 0 || selectedSeatIds.length > 0) && (
        <div className="rounded-2xl border border-indigo-500/40 bg-zinc-950/95 p-4 sm:p-5 shadow-2xl backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full sm:w-auto">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-indigo-400 animate-ping" />
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                Cart ({multiSeats.length + selectedSeatIds.length}/4 Seats):
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {/* Already held seats */}
              {multiSeats.map((item) => (
                <span
                  key={`held-${item.seatId}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-950/80 border border-amber-500/50 text-amber-200 text-xs font-mono font-bold shadow-sm"
                  title="Held in database"
                >
                  <span>⏱️ {item.seatNumber}</span>
                  <span className="text-[10px] text-amber-400/80 font-sans font-normal">(Held)</span>
                  <button
                    type="button"
                    onClick={() => handleReleaseSingleSeat(item.seatId, item.seatNumber)}
                    title="Release this held seat"
                    className="text-amber-400 hover:text-rose-400 transition-colors ml-1 font-sans text-sm"
                  >
                    ✕
                  </button>
                </span>
              ))}

              {/* Locally selected seats */}
              {selectedSeatIds.map((id) => {
                const sRow = seats.find((s) => s.id === id);
                const sNum = sRow?.seatNumber || `A-${id}`;
                return (
                  <span
                    key={`selected-${id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-950/80 border border-indigo-400/50 text-indigo-200 text-xs font-mono font-bold shadow-sm"
                    title="Selected (Pending reservation)"
                  >
                    <span>✓ {sNum}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSeatIds((prev) => prev.filter((sid) => sid !== id));
                        setInfoMessage(`Deselected seat ${sNum}.`);
                      }}
                      title="Deselect this seat"
                      className="text-indigo-400 hover:text-rose-400 transition-colors ml-1 font-sans text-sm"
                    >
                      ✕
                    </button>
                  </span>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-5 w-full sm:w-auto border-t sm:border-t-0 border-zinc-800 pt-3 sm:pt-0">
            <div className="text-right">
              <p className="text-[10px] uppercase font-bold text-zinc-400">Total Price</p>
              <p className="text-lg font-black text-emerald-400">
                ₹{((multiSeats.length + selectedSeatIds.length) * 10).toFixed(2)}
              </p>
            </div>

            <button
              type="button"
              onClick={handleMultiSeatCheckout}
              disabled={isHoldingSeats}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-500 hover:brightness-110 active:scale-98 text-white font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {isHoldingSeats ? (
                <span>Reserving Seats...</span>
              ) : (
                <>
                  <span>Checkout ({multiSeats.length + selectedSeatIds.length} Seats)</span>
                  <span>→</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
      {/* Single-Seat Hold Action Tray */}
      {mode === "single" && currentHoldSeatId && (
        <div className="rounded-2xl border border-amber-500/40 bg-zinc-950/95 p-4 sm:p-5 shadow-2xl backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div className="flex items-center gap-3">
            <span className="h-3 w-3 rounded-full bg-amber-400 animate-pulse" />
            <div>
              <p className="text-xs font-bold text-white uppercase tracking-wider">
                Seat Held: <span className="font-mono text-amber-300 font-extrabold text-sm">{currentHoldSeatNumber || `A-${currentHoldSeatId}`}</span>
              </p>
              <p className="text-[11px] text-zinc-400">
                Reserved for 5 minutes • ₹10.00 • Click another seat on the map to swap
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            {onReleaseHold && (
              <button
                type="button"
                onClick={handleReleaseAllCurrentHolds}
                disabled={isReleasing}
                className="px-4 py-2.5 rounded-xl border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 text-xs font-semibold transition-all disabled:opacity-50"
              >
                {isReleasing ? "Releasing..." : "Release Hold"}
              </button>
            )}
            {onProceedToCheckout && (
              <button
                type="button"
                onClick={onProceedToCheckout}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 via-indigo-600 to-cyan-500 hover:brightness-110 active:scale-98 text-white font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-amber-600/30 transition-all flex items-center gap-2"
              >
                <span>Go to Checkout</span>
                <span>→</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Swap Seat Confirmation Dialog for Single-Seat Mode */}
      {swapTargetSeat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-zinc-950 p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 text-2xl border border-amber-500/30 shadow-inner">
                🔄
              </div>
              <div>
                <h3 className="text-base font-bold text-white tracking-tight">
                  Change Reserved Seat
                </h3>
                <p className="text-xs text-zinc-400">
                  Seat swap confirmation
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-300 space-y-2.5">
              <p className="text-sm font-semibold text-white leading-snug">
                Are you sure you want to choose seat{" "}
                <span className="text-emerald-400 font-mono font-black text-base underline underline-offset-4">
                  {swapTargetSeat.seatNumber}
                </span>{" "}
                instead of{" "}
                <span className="text-amber-400 font-mono font-bold">
                  {currentHoldSeatNumber || `A-${currentHoldSeatId}`}
                </span>
                ?
              </p>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Your current hold on seat{" "}
                <span className="text-amber-300 font-mono font-semibold">
                  {currentHoldSeatNumber || `A-${currentHoldSeatId}`}
                </span>{" "}
                will be released back to the available pool, and seat{" "}
                <span className="text-emerald-300 font-mono font-semibold">
                  {swapTargetSeat.seatNumber}
                </span>{" "}
                will be reserved for you.
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setSwapTargetSeat(null)}
                disabled={isSwapping}
                className="px-4 py-2.5 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-semibold transition-all disabled:opacity-50 text-center"
              >
                Cancel (Keep {currentHoldSeatNumber || `A-${currentHoldSeatId}`})
              </button>
              <button
                type="button"
                onClick={() => executeSingleSeatHold(swapTargetSeat.id, swapTargetSeat.seatNumber)}
                disabled={isSwapping}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 via-indigo-600 to-emerald-600 hover:brightness-110 active:scale-98 text-white text-xs font-bold shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSwapping ? (
                  <span>Reserving {swapTargetSeat.seatNumber}...</span>
                ) : (
                  <span>Yes, Change to {swapTargetSeat.seatNumber}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
