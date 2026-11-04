"use client";

import React, { useState } from "react";
import { Countdown } from "./Countdown";
import { PaymentCreateResponse, HeldSeatItem } from "@/app/types";

interface CheckoutCardProps {
  holdId?: number;
  seatId?: number;
  seatNumber?: string;
  expiresAt?: string;
  seats?: HeldSeatItem[];
  userId: string;
  onPaymentSuccess: (paymentData: PaymentCreateResponse) => void;
  onReturnToSeats: () => void;
}

export function CheckoutCard({
  holdId,
  seatNumber,
  expiresAt,
  seats,
  userId,
  onPaymentSuccess,
  onReturnToSeats,
}: CheckoutCardProps) {
  const [isExpired, setIsExpired] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [loadingStage, setLoadingStage] = useState<string>("Processing payment...");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Multi-seat support
  const isMultiSeat = Boolean(seats && seats.length > 0);
  const seatList = isMultiSeat
    ? seats!
    : [
        {
          holdId: holdId || 1,
          seatId: 1,
          seatNumber: seatNumber || "A-1",
          expiresAt:
            expiresAt || new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        },
      ];

  const totalSeatsCount = seatList.length;
  const totalPriceNumber = totalSeatsCount * 10;
  const totalAmountPaise = totalSeatsCount * 1000;

  // Governed by earliest expiration
  const effectiveExpiresAt = seatList.reduce(
    (earliest, s) => (s.expiresAt < earliest ? s.expiresAt : earliest),
    seatList[0]?.expiresAt || new Date(Date.now() + 5 * 60 * 1000).toISOString()
  );

  const handlePay = async () => {
    if (isExpired || isProcessing) return;

    setIsProcessing(true);
    setErrorMessage(null);
    setLoadingStage("Processing payment with provider...");

    const stageTimeout = setTimeout(() => {
      setLoadingStage("Confirming ticket(s) in database transaction...");
    }, 700);

    try {
      const holdIds = seatList.map((s) => s.holdId);
      const res = await fetch("/api/payments/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          holdId: holdIds[0],
          holdIds: holdIds,
          amount: totalAmountPaise,
        }),
      });

      clearTimeout(stageTimeout);
      const data: PaymentCreateResponse = await res.json();

      if (!res.ok || !data.success || data.paymentStatus === "FAILED") {
        setErrorMessage(data.error || "Payment failed. Your seat(s) have not been purchased.");
        setIsProcessing(false);
        return;
      }

      // Success!
      onPaymentSuccess(data);
    } catch {
      clearTimeout(stageTimeout);
      setErrorMessage("Network error processing payment.");
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full max-w-xl mx-auto my-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 sm:p-8 shadow-2xl space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-indigo-400">
                Secure Checkout
              </span>
              {isMultiSeat && (
                <span className="px-2 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-[10px] font-bold text-cyan-300">
                  🛒 Multi-Seat Order ({totalSeatsCount})
                </span>
              )}
            </div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight">
              {isMultiSeat ? "Your Seats Reserved" : "Your Seat Reserved"}
            </h2>
          </div>
          <span className="h-9 w-9 rounded-xl bg-indigo-950 border border-indigo-500/30 flex items-center justify-center text-lg">
            💳
          </span>
        </div>

        {/* Seat Summary Box */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-zinc-400">Event</p>
              <p className="text-sm font-semibold text-white">DropTix Launch Concert</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-zinc-400">
                {isMultiSeat ? `Selected Seats (${totalSeatsCount})` : "Selected Seat"}
              </p>
              <div className="flex flex-wrap items-center justify-end gap-1.5 mt-0.5">
                {seatList.map((s) => (
                  <span
                    key={s.holdId}
                    className="px-2 py-0.5 rounded-md bg-indigo-950 border border-indigo-500/40 text-sm font-mono font-black text-indigo-300"
                  >
                    {s.seatNumber}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-zinc-800/80 pt-3">
            <div>
              <p className="text-xs text-zinc-400">Total Price</p>
              <p className="text-2xl font-black text-emerald-400">
                ₹{totalPriceNumber.toFixed(2)}
              </p>
              {isMultiSeat && (
                <p className="text-[10px] text-zinc-500">
                  {totalSeatsCount} × ₹10.00 / seat
                </p>
              )}
            </div>
            <div className="text-right text-xs text-zinc-400 space-y-0.5">
              <p>
                User: <span className="font-mono text-zinc-300">{userId}</span>
              </p>
              <p>
                Hold ID(s):{" "}
                <span className="font-mono text-zinc-300">
                  {seatList.map((s) => `#${s.holdId}`).join(", ")}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Hold Expiration Countdown */}
        <div className="rounded-xl border border-amber-500/20 bg-amber-950/20 p-4">
          {isExpired ? (
            <div className="space-y-2 text-center">
              <p className="text-sm font-bold text-rose-400">Your seat hold expired.</p>
              <p className="text-xs text-zinc-400">
                Holds are released after 5 minutes to keep seats fair.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <Countdown
                expiresAt={effectiveExpiresAt}
                onExpire={() => setIsExpired(true)}
              />
              {isMultiSeat && (
                <p className="text-[10px] text-zinc-500 text-center">
                  ⏱️ Cart countdown is governed by your earliest expiring seat hold.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Errors */}
        {errorMessage && (
          <div className="p-4 rounded-xl bg-rose-950/70 border border-rose-800 text-rose-200 text-xs flex items-center justify-between">
            <span className="leading-relaxed">{errorMessage}</span>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-rose-400 font-bold hover:text-rose-200 ml-2"
            >
              ✕
            </button>
          </div>
        )}

        {/* Pay Button / Actions */}
        <div className="space-y-3">
          {isExpired ? (
            <button
              onClick={onReturnToSeats}
              className="w-full py-3.5 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-semibold text-sm transition-all"
            >
              Return to Seat Selection
            </button>
          ) : (
            <>
              <button
                disabled={isProcessing}
                onClick={handlePay}
                className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm text-white shadow-xl transition-all duration-200 ${
                  isProcessing
                    ? "bg-zinc-800 cursor-not-allowed text-zinc-400"
                    : "bg-gradient-to-r from-emerald-600 via-indigo-600 to-cyan-600 hover:brightness-110 active:scale-98 shadow-emerald-900/30 cursor-pointer"
                }`}
              >
                {isProcessing ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>{loadingStage}</span>
                  </span>
                ) : (
                  <span>
                    Pay ₹{totalPriceNumber.toFixed(2)}{" "}
                    {isMultiSeat ? `(${totalSeatsCount} Seats)` : "Now"} →
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onReturnToSeats}
                className="w-full py-2 text-center text-xs text-zinc-400 hover:text-zinc-200 transition-colors flex items-center justify-center gap-1.5"
              >
                <span>←</span>
                <span>Change / Swap Seats</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
