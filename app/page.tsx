"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Header } from "./components/Header";
import { HowItWorks } from "./components/HowItWorks";
import { SeatMap } from "./components/SeatMap";
import { CheckoutCard } from "./components/CheckoutCard";
import { TicketCard } from "./components/TicketCard";
import { ProgressStepper } from "./components/ProgressStepper";
import { AdminModal } from "./components/AdminModal";
import { createClient } from "@/lib/supabase/client";

import {
  Step,
  BookingState,
  JoinQueueResponse,
  PaymentCreateResponse,
  HeldSeatItem,
} from "./types";
import {
  getOrCreateUserId,
  setCustomUserId,
  getStoredBookingState,
  saveBookingState,
  clearBookingState,
} from "./lib/storage";

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    email?: string;
    full_name?: string;
  } | null>(null);
  const [userId, setUserId] = useState<string>("user-demo-001");
  const [step, setStep] = useState<Step>("landing");
  const [isJoiningQueue, setIsJoiningQueue] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [stepWarning, setStepWarning] = useState<string | null>(null);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [seatsVersion, setSeatsVersion] = useState(0);

  // Booking State
  const [booking, setBooking] = useState<BookingState>({
    userId: "user-demo-001",
    eventId: 1,
  });

  // Hydration setup & Supabase auth listener
  useEffect(() => {
    const supabase = createClient();

    // Check active session on mount
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        const fullName =
          user.user_metadata?.full_name || user.email?.split("@")[0];
        setCurrentUser({
          id: user.id,
          email: user.email,
          full_name: fullName,
        });
        setUserId(user.id);
        setBooking((prev) => ({ ...prev, userId: user.id }));
      } else {
        const id = getOrCreateUserId();
        setUserId(id);
      }
    });

    // Listen for auth state changes (login, logout)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        const u = session.user;
        const fullName =
          u.user_metadata?.full_name || u.email?.split("@")[0];
        setCurrentUser({
          id: u.id,
          email: u.email,
          full_name: fullName,
        });
        setUserId(u.id);
        setBooking((prev) => ({ ...prev, userId: u.id }));
      } else {
        setCurrentUser(null);
      }
    });

    const saved = getStoredBookingState();
    if (saved) {
      setBooking((prev) => ({ ...prev, ...saved }));
    }
    setMounted(true);

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const handleUpdateUserId = (newId: string) => {
    const updated = setCustomUserId(newId);
    setUserId(updated);
    setBooking((prev) => {
      const next = { ...prev, userId: updated };
      saveBookingState(next);
      return next;
    });
  };

  const handleResetDemo = () => {
    clearBookingState();
    const newId = setCustomUserId("");
    setUserId(newId);
    setBooking({
      userId: newId,
      eventId: 1,
    });
    setStep("landing");
    setQueueError(null);
  };

  const handleSeatsReset = () => {
    setSeatsVersion((v) => v + 1);
    clearBookingState();
    setBooking({
      userId: userId,
      eventId: 1,
      selectedSeats: [],
    });
    setQueueError(null);
    setStepWarning(null);
  };

  const handleReleaseHold = async (seatId?: number) => {
    try {
      await fetch("/api/seats/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: userId, seatId }),
      });
      setBooking((prev) => {
        if (seatId && prev.selectedSeats) {
          const remaining = prev.selectedSeats.filter((s) => s.seatId !== seatId);
          const next = {
            ...prev,
            selectedSeats: remaining,
            holdId: remaining[0]?.holdId,
            selectedSeatId: remaining[0]?.seatId,
            selectedSeatNumber: remaining.map((s) => s.seatNumber).join(", "),
            expiresAt: remaining[0]?.expiresAt,
          };
          saveBookingState(next);
          return next;
        }

        const next = {
          ...prev,
          holdId: undefined,
          selectedSeatId: undefined,
          selectedSeatNumber: undefined,
          selectedSeats: [],
          expiresAt: undefined,
        };
        saveBookingState(next);
        return next;
      });
      setSeatsVersion((v) => v + 1);
    } catch {
      // quiet fail
    }
  };

  // Step 1 -> Step 2: Join Waiting Room
  const handleJoinQueue = async () => {
    setIsJoiningQueue(true);
    setQueueError(null);

    try {
      const res = await fetch("/api/queue/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: 1,
          userId: userId,
        }),
      });

      const data: JoinQueueResponse = await res.json();

      if (!res.ok || !data.success) {
        setQueueError(data.error || "Failed to join queue.");
        setIsJoiningQueue(false);
        return;
      }

      // Update state & navigate
      const newPos = data.queue?.position;
      setBooking((prev) => {
        const next = { ...prev, queuePosition: newPos };
        saveBookingState(next);
        return next;
      });

      setStep("queue");
    } catch {
      setQueueError("Network error joining queue.");
    } finally {
      setIsJoiningQueue(false);
    }
  };

  // Step 3 Success -> Step 4
  const handleHoldSuccess = (
    holdId: number,
    seatId: number,
    seatNumber: string,
    expiresAt: string
  ) => {
    const validExpiresAt =
      expiresAt || new Date(Date.now() + 5 * 60 * 1000).toISOString();

    setBooking((prev) => {
      const next = {
        ...prev,
        bookingMode: "single" as const,
        holdId,
        selectedSeatId: seatId,
        selectedSeatNumber: seatNumber,
        selectedSeats: [
          {
            holdId,
            seatId,
            seatNumber,
            expiresAt: validExpiresAt,
          },
        ],
        expiresAt: validExpiresAt,
      };
      saveBookingState(next);
      return next;
    });
    setStep("checkout");
  };

  const handleMultiHoldSuccess = (seats: HeldSeatItem[]) => {
    setBooking((prev) => {
      const next = {
        ...prev,
        bookingMode: "multiple" as const,
        selectedSeats: seats,
        holdId: seats[0]?.holdId,
        selectedSeatId: seats[0]?.seatId,
        selectedSeatNumber: seats.map((s) => s.seatNumber).join(", "),
        expiresAt: seats[0]?.expiresAt,
      };
      saveBookingState(next);
      return next;
    });
  };

  // Step 4 Success -> Step 5
  const handlePaymentSuccess = (paymentResp: PaymentCreateResponse) => {
    const paymentObj = (paymentResp.webhook?.payment as Record<string, unknown>) || {};
    const tId =
      (paymentObj.ticket_id as number) ??
      (paymentObj.ticketId as number) ??
      (paymentObj.id as number) ??
      ((paymentResp.webhook as Record<string, unknown>)?.ticket_id as number) ??
      1;

    const rawTicketIds =
      (paymentObj.ticket_ids as number[]) ??
      ((paymentResp.webhook?.payment as Record<string, unknown>)?.ticket_ids as number[]) ??
      [tId];

    const pId =
      paymentResp.providerPaymentId ||
      (paymentObj.provider_payment_id as string) ||
      "PAY_DEMO_100";

    setBooking((prev) => {
      const next = {
        ...prev,
        ticketId: tId,
        ticketIds: rawTicketIds,
        providerPaymentId: pId,
      };
      saveBookingState(next);
      return next;
    });
    setStep("confirmation");
  };

  const handleProgressNavigation = (targetStep: Step) => {
    setStepWarning(null);

    if (targetStep === "landing") {
      setStep("landing");
      return;
    }

    if (targetStep === "queue") {
      setStep("queue");
      return;
    }

    if (targetStep === "seats") {
      setStep("seats");
      return;
    }

    if (targetStep === "checkout") {
      const hasHold =
        Boolean(booking.holdId) ||
        Boolean(booking.selectedSeats && booking.selectedSeats.length > 0);
      if (!hasHold) {
        setStepWarning("Please select and hold available seat(s) first before going to checkout.");
        return;
      }
      setStep("checkout");
      return;
    }

    if (targetStep === "confirmation") {
      if (!booking.ticketId) {
        setStepWarning("Please complete checkout and payment first to view your confirmed ticket.");
        return;
      }
      setStep("confirmation");
      return;
    }
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  if (!mounted) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-zinc-400">
        <div className="flex items-center gap-2 text-sm font-mono">
          <span className="h-4 w-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span>Loading DropTix...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100 font-sans selection:bg-indigo-500 selection:text-white">
      {/* Header */}
      <Header
        userId={userId}
        user={currentUser}
        onUpdateUserId={handleUpdateUserId}
        onNavigateTab={scrollToSection}
        onResetDemo={handleResetDemo}
        onOpenAdmin={() => setIsAdminOpen(true)}
        currentStep={step}
        onGoHome={() => setStep("landing")}
      />

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-8 sm:px-6">
        {/* Stepper Navigation & Progress Bar */}
        <ProgressStepper
          currentStep={step}
          booking={booking}
          onNavigate={handleProgressNavigation}
          warning={stepWarning}
          onClearWarning={() => setStepWarning(null)}
        />

        {/* Dynamic View Switcher */}
        {step === "landing" && (
          <div id="event-details" className="space-y-12 my-4">
            {/* Event Hero Card */}
            <div className="relative rounded-3xl border border-zinc-800 bg-gradient-to-b from-zinc-900 via-zinc-900/90 to-zinc-950 p-6 sm:p-10 shadow-2xl overflow-hidden">
              <div className="absolute top-0 right-0 -mr-16 -mt-16 w-80 h-80 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-8 space-y-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-emerald-950/80 text-emerald-400 border border-emerald-500/30 text-xs font-bold tracking-wide">
                      ● SALE LIVE NOW
                    </span>
                    <span className="px-3 py-1 rounded-full bg-amber-950/80 text-amber-400 border border-amber-500/30 text-xs font-semibold">
                      ⚡ Limited Tickets Available
                    </span>
                  </div>

                  <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight">
                    DropTix Launch Concert
                  </h1>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-zinc-300 font-medium">
                    <div className="flex items-center gap-2">
                      <span className="text-indigo-400 text-base">📅</span>
                      <span>Saturday, Oct 24, 2026 • 8:00 PM IST</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-indigo-400 text-base">📍</span>
                      <span>Grand Arena Stadium, Mumbai</span>
                    </div>
                  </div>

                  <p className="text-sm text-zinc-400 leading-relaxed max-w-2xl">
                    Experience the ultimate flash-sale ticket drop. Select your seats in real time, reserve with a guaranteed 5-minute hold, and checkout instantly.
                  </p>

                  <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                    <button
                      onClick={() => setStep("seats")}
                      className="px-8 py-4 rounded-2xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-500 text-white font-extrabold text-base shadow-xl shadow-indigo-600/25 hover:brightness-110 active:scale-98 transition-all flex items-center justify-center gap-2"
                    >
                      <span>Select Seats</span>
                      <span className="text-xl">→</span>
                    </button>

                    <div className="text-xs text-zinc-400 self-center">
                      Tickets at <strong className="text-white text-sm font-bold">₹10.00</strong> / seat
                    </div>
                  </div>

                  {queueError && (
                    <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-800 text-rose-300 text-xs">
                      {queueError}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-zinc-800 pt-6 lg:pt-0 lg:pl-8 flex flex-col justify-center space-y-4">
                  <div className="rounded-2xl bg-zinc-950/80 p-5 border border-zinc-800/80 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-400">
                      Event Highlights
                    </h3>
                    <ul className="space-y-2.5 text-xs text-zinc-300">
                      <li className="flex items-center gap-2">
                        <span className="text-emerald-400">✓</span>
                        <span>Live Musical Performance</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="text-emerald-400">✓</span>
                        <span>Interactive Visual Seat Selection</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="text-emerald-400">✓</span>
                        <span>Guaranteed 5-Minute Hold</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="text-emerald-400">✓</span>
                        <span>Instant Digital Admission Ticket</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Feature Highlights Banner */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
                <div className="text-2xl mb-2">⚡</div>
                <h3 className="text-sm font-bold text-white mb-1">Instant Reservation</h3>
                <p className="text-xs text-zinc-400">Select your favorite seats and lock them down in real time.</p>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
                <div className="text-2xl mb-2">⚖️</div>
                <h3 className="text-sm font-bold text-white mb-1">Clean & Transparent</h3>
                <p className="text-xs text-zinc-400">Zero hidden fees with real-time seat availability updates.</p>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
                <div className="text-2xl mb-2">🛡️</div>
                <h3 className="text-sm font-bold text-white mb-1">Verified Digital Tickets</h3>
                <p className="text-xs text-zinc-400">Instant digital pass generation with secure verification codes.</p>
              </div>
            </div>

            {/* How It Works */}
            <HowItWorks />
          </div>
        )}

        {step === "seats" && (
          <div className="space-y-4">
            {!currentUser && (
              <div className="p-4 rounded-2xl bg-indigo-950/70 border border-indigo-500/40 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3 text-xs sm:text-sm text-indigo-200">
                  <span className="text-xl">🔒</span>
                  <span>
                    You are browsing live seats. <strong>Sign in</strong> or <strong>register</strong> to reserve seats and checkout.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href="/login?redirect=/"
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register?redirect=/"
                    className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs transition-all"
                  >
                    Register
                  </Link>
                </div>
              </div>
            )}

            <SeatMap
              userId={userId}
              bookingMode={booking.bookingMode || "single"}
              onModeChange={(newMode) => {
                setBooking((prev) => {
                  const next = { ...prev, bookingMode: newMode };
                  saveBookingState(next);
                  return next;
                });
              }}
              currentHoldSeatId={booking.selectedSeatId}
              currentHoldSeatNumber={booking.selectedSeatNumber}
              currentSelectedSeats={booking.selectedSeats}
              onHoldSuccess={handleHoldSuccess}
              onMultiHoldSuccess={handleMultiHoldSuccess}
              onReleaseHold={handleReleaseHold}
              onProceedToCheckout={() => setStep("checkout")}
              onBackToEvent={() => setStep("landing")}
              refreshTrigger={seatsVersion}
            />
          </div>
        )}

        {step === "checkout" && (
          (booking.holdId || (booking.selectedSeats && booking.selectedSeats.length > 0)) ? (
            <CheckoutCard
              holdId={booking.holdId}
              seatId={booking.selectedSeatId || 1}
              seatNumber={booking.selectedSeatNumber || "A-1"}
              expiresAt={booking.expiresAt || new Date(Date.now() + 5 * 60 * 1000).toISOString()}
              seats={booking.selectedSeats}
              userId={userId}
              onPaymentSuccess={handlePaymentSuccess}
              onReturnToSeats={() => setStep("seats")}
            />
          ) : (
            <div className="w-full max-w-xl mx-auto my-12 text-center p-8 rounded-2xl border border-zinc-800 bg-zinc-900/90 shadow-2xl space-y-4">
              <div className="text-4xl">🎟️</div>
              <h3 className="text-xl font-bold text-white">No Active Seat Reservation</h3>
              <p className="text-xs text-zinc-400 max-w-md mx-auto">
                You need to select and hold an available seat before proceeding to checkout.
              </p>
              <button
                onClick={() => setStep("seats")}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 hover:brightness-110 text-white font-bold text-xs shadow-lg transition-all"
              >
                Choose a Seat Now →
              </button>
            </div>
          )
        )}

        {step === "confirmation" && (
          booking.ticketId ? (
            <TicketCard
              ticketId={booking.ticketId}
              ticketIds={booking.ticketIds}
              seatNumber={booking.selectedSeatNumber || "A-1"}
              seatNumbers={booking.selectedSeats?.map((s) => s.seatNumber)}
              userId={userId}
              providerPaymentId={booking.providerPaymentId}
              onTicketCancelled={() => {
                clearBookingState();
              }}
              onBookAnother={handleResetDemo}
            />
          ) : (
            <div className="w-full max-w-xl mx-auto my-12 text-center p-8 rounded-2xl border border-zinc-800 bg-zinc-900/90 shadow-2xl space-y-4">
              <div className="text-4xl">💳</div>
              <h3 className="text-xl font-bold text-white">No Confirmed Ticket Yet</h3>
              <p className="text-xs text-zinc-400 max-w-md mx-auto">
                Complete seat reservation and payment first to view your event ticket stub.
              </p>
              <button
                onClick={() => handleProgressNavigation("seats")}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 hover:brightness-110 text-white font-bold text-xs shadow-lg transition-all"
              >
                Choose a Seat →
              </button>
            </div>
          )
        )}
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-zinc-800/80 bg-zinc-950 py-6 text-center text-xs text-zinc-500">
        <div className="mx-auto max-w-6xl px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <span className="font-bold text-zinc-300">DropTix</span> • High-Demand Concert Ticketing
          </div>
          <div className="flex items-center gap-4 text-[11px] text-zinc-400">
            <span>Verified Digital Tickets</span>
            <span>•</span>
            <span>Secure 256-bit Encryption</span>
          </div>
        </div>
      </footer>

      {/* Admin Panel Modal */}
      <AdminModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        onSeatsReset={handleSeatsReset}
      />
    </div>
  );
}
