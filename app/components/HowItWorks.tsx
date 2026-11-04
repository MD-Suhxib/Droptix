import React from "react";

export function HowItWorks() {
  const steps = [
    {
      num: "01",
      title: "Choose your seats",
      desc: "Browse live seat availability on our visual map and choose your favorite seats in seconds.",
      icon: "🎟️",
    },
    {
      num: "02",
      title: "5-minute hold",
      desc: "Your seats are reserved exclusively for you for 5 minutes, giving you plenty of time to checkout.",
      icon: "⏱️",
    },
    {
      num: "03",
      title: "Instant checkout",
      desc: "Review your selected seats, confirm your order, and complete payment through secure checkout.",
      icon: "💳",
    },
    {
      num: "04",
      title: "Get your tickets",
      desc: "Receive your official digital ticket stub instantly with entrance gates and barcode details.",
      icon: "🎉",
    },
  ];

  return (
    <section id="how-it-works" className="w-full py-10 border-t border-zinc-800/60">
      <div className="mx-auto max-w-5xl">
        <div className="text-center mb-8">
          <span className="text-xs font-semibold uppercase tracking-widest text-indigo-400">
            Simple 4-Step Process
          </span>
          <h2 className="mt-1 text-2xl font-bold text-white tracking-tight sm:text-3xl">
            How It Works
          </h2>
          <p className="mt-2 text-sm text-zinc-400 max-w-xl mx-auto">
            Quick, transparent, and fair ticketing built for high-demand concert events.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {steps.map((s, idx) => (
            <div
              key={idx}
              className="relative flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5 hover:border-indigo-500/40 hover:bg-zinc-900 transition-all duration-300 shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-2xl font-black text-indigo-400 font-mono">
                    {s.num}
                  </span>
                  <span className="text-xl">{s.icon}</span>
                </div>
                <h3 className="text-base font-semibold text-white mb-1.5">
                  {s.title}
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {s.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
