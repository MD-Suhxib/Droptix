"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

interface HeaderProps {
  userId?: string;
  user?: { id: string; email?: string; full_name?: string } | null;
  onUpdateUserId?: (newId: string) => void;
  onNavigateTab?: (sectionId: string) => void;
  onResetDemo?: () => void;
  onOpenAdmin?: () => void;
  currentStep?: string;
  onGoHome?: () => void;
}

export function Header({
  userId,
  user,
  onNavigateTab,
  onOpenAdmin,
  onGoHome,
}: HeaderProps) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
      router.refresh();
      window.location.reload();
    } catch {
      setIsLoggingOut(false);
    }
  };

  const displayName = user?.full_name || user?.email || (userId ? `User: ${userId.slice(0, 10)}` : null);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        {/* Brand Logo */}
        <button
          onClick={onGoHome}
          className="group flex items-center gap-2.5 text-left focus:outline-none cursor-pointer"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-violet-600 via-indigo-600 to-cyan-400 font-black text-white shadow-lg shadow-indigo-500/20 group-hover:scale-105 transition-transform">
            ⚡
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-lg tracking-tight text-white group-hover:text-indigo-300 transition-colors">
                DropTix
              </span>
              <span className="rounded-md bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-bold text-indigo-400 border border-indigo-500/20">
                FLASH SALE
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 hidden sm:block">
              High-Demand Ticketing Platform
            </p>
          </div>
        </button>

        {/* Navigation */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-400">
          <button
            onClick={() => {
              onGoHome?.();
              onNavigateTab?.("event-details");
            }}
            className="hover:text-white transition-colors cursor-pointer"
          >
            Event Details
          </button>
          <button
            onClick={() => {
              onGoHome?.();
              onNavigateTab?.("how-it-works");
            }}
            className="hover:text-white transition-colors cursor-pointer"
          >
            How It Works
          </button>
        </nav>

        {/* Right side controls */}
        <div className="flex items-center gap-3">
          {/* User Auth Info */}
          {user ? (
            <div className="flex items-center gap-2">
              <div
                title={`Logged in as ${user.email || user.id}`}
                className="flex items-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-950/60 px-3 py-1.5 text-xs text-indigo-200"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-bold max-w-[140px] truncate">
                  {displayName}
                </span>
              </div>
              <button
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="text-xs text-zinc-400 hover:text-white px-3 py-1.5 rounded-xl border border-zinc-800 bg-zinc-900/90 hover:bg-zinc-800 transition-all cursor-pointer disabled:opacity-50"
              >
                {isLoggingOut ? "..." : "Log Out"}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="text-xs font-bold text-zinc-300 hover:text-white px-3.5 py-1.5 rounded-xl border border-zinc-800 bg-zinc-900/90 hover:bg-zinc-800 transition-all"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="text-xs font-extrabold text-white px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-500 hover:brightness-110 shadow-md shadow-indigo-900/30 transition-all"
              >
                Register
              </Link>
            </div>
          )}

          {/* Live Sale Badge */}
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-950/60 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
            Live Sale
          </span>

          {/* Admin Button */}
          {onOpenAdmin && (
            <button
              onClick={onOpenAdmin}
              title="Open Admin Controls"
              className="flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-950/50 px-3 py-1.5 text-xs font-semibold text-purple-300 hover:bg-purple-900/60 hover:text-purple-100 hover:border-purple-400 transition-all shadow-sm cursor-pointer"
            >
              <span>🛡️</span>
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
