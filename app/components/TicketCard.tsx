"use client";

import React from "react";

interface TicketCardProps {
  ticketId: number;
  ticketIds?: number[];
  seatNumber: string;
  seatNumbers?: string[];
  userId: string;
  providerPaymentId?: string;
  onTicketCancelled?: () => void;
  onBookAnother?: () => void;
}

export function TicketCard({
  ticketId,
  ticketIds = [],
  seatNumber,
  seatNumbers = [],
  userId,
  providerPaymentId = "PAY_DEMO_99823",
  onBookAnother,
}: TicketCardProps) {
  const displaySeatList =
    seatNumbers.length > 0 ? seatNumbers : [seatNumber];
  const allTicketIds =
    ticketIds.length > 0 ? ticketIds : [ticketId];
  const isMulti = displaySeatList.length > 1;

  return (
    <div className="w-full max-w-xl mx-auto my-6 space-y-6">
      {/* Header Banner */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-950/80 border border-emerald-500/40 px-4 py-1.5 text-xs font-bold text-emerald-400">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
          {isMulti
            ? `Order Confirmed (${displaySeatList.length} Tickets)`
            : "Ticket Confirmed"}
        </div>
        <h2 className="text-3xl font-black text-white tracking-tight">
          You&apos;re going to the concert 🎉
        </h2>
        <p className="text-xs text-zinc-400">
          Present this digital ticket stub at the venue entrance.
        </p>
      </div>

      {/* Ticket Card Container */}
      <div className="relative rounded-3xl border border-zinc-800 bg-zinc-900/95 overflow-hidden shadow-2xl">
        {/* Top Header Graphic */}
        <div className="bg-gradient-to-r from-violet-900 via-indigo-950 to-cyan-900 p-6 border-b border-zinc-800 flex justify-between items-start">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-300">
              DropTix Event Ticket
            </span>
            <h3 className="text-xl font-black text-white mt-0.5">
              DropTix Launch Concert
            </h3>
            <p className="text-xs text-zinc-300 mt-1">
              Sat, Oct 24, 2026 • 8:00 PM IST
            </p>
          </div>
          <div className="text-right">
            <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-bold">
              CONFIRMED
            </span>
          </div>
        </div>

        {/* Ticket Details Body */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-b border-zinc-800/80 pb-6">
            <div>
              <p className="text-[11px] text-zinc-400">
                {isMulti ? "Seats Confirmed" : "Seat Number"}
              </p>
              <div className="flex flex-wrap gap-1 mt-1">
                {displaySeatList.map((sn) => (
                  <span
                    key={sn}
                    className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-500/40 text-sm font-mono font-black text-indigo-300"
                  >
                    {sn}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[11px] text-zinc-400">Ticket ID(s)</p>
              <p className="text-sm font-mono font-bold text-white mt-1">
                {allTicketIds.map((id) => `#${id}`).join(", ")}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-400">Payment Status</p>
              <p className="text-sm font-semibold text-emerald-400 mt-1">
                Paid (₹{(displaySeatList.length * 10).toFixed(2)})
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-400">User ID</p>
              <p className="text-xs font-mono text-zinc-300 truncate mt-1">{userId}</p>
            </div>
            <div className="col-span-2 sm:col-span-2">
              <p className="text-[11px] text-zinc-400">Payment Ref</p>
              <p className="text-xs font-mono text-zinc-400 truncate mt-1">{providerPaymentId}</p>
            </div>
          </div>

          {/* Fake Visual QR Code & Barcode Placeholder */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6 p-4 rounded-2xl bg-zinc-950 border border-zinc-800/80">
            <div className="flex items-center gap-4">
              <div className="h-20 w-20 bg-white p-2 rounded-xl flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" className="w-full h-full text-black fill-current">
                  <path d="M2 2h8v8H2V2zm2 2v4h4V4H4zm9-2h8v8h-8V2zm2 2v4h4V4h-4zM2 14h8v8H2v-8zm2 2v4h4v-4H4zm13-2h2v2h-2v-2zm-4 0h2v4h-2v-4zm2 4h2v4h-2v-4zm2-2h2v4h-2v-4zm-4 4h2v2h-2v-2z" />
                </svg>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-mono font-bold text-white tracking-widest">
                  GATE C • ENTRANCE 4
                </p>
                <p className="text-[11px] text-zinc-400">
                  {isMulti
                    ? `Admit ${displaySeatList.length} Persons • Grand Arena Mumbai`
                    : "Admit 1 Person • Grand Arena Mumbai"}
                </p>
                <p className="text-[10px] text-zinc-500 font-mono">
                  BARCODE: DTX-{userId.toUpperCase()}-{allTicketIds[0]}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end justify-center w-full sm:w-auto">
              <span className="text-[10px] uppercase font-bold text-zinc-500 mb-1">
                Anti-Scalper Protection
              </span>
              <span className="px-2.5 py-1 rounded bg-indigo-950/60 border border-indigo-500/30 text-indigo-300 text-[10px] font-mono">
                NON-TRANSFERABLE
              </span>
            </div>
          </div>

          {/* Confirmation Action */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>Verified Digital Ticket • Valid for Venue Admission</span>
            </div>

            {onBookAnother && (
              <button
                onClick={onBookAnother}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-500 hover:brightness-110 active:scale-98 text-white font-extrabold text-xs shadow-lg shadow-indigo-600/30 transition-all text-center"
              >
                Book Another Ticket →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
