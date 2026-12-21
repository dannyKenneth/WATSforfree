"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Zap,
  MapPin,
  Bell,
  ShieldCheck,
  Filter,
  Calendar,
  MessageSquare,
  Clock,
  Navigation,

  TrendingUp,
} from "lucide-react";

export function Features() {
  const [activeFilter, setActiveFilter] = useState("all");


  const filters = [
    { id: "all", label: "All categories" },
    { id: "food", label: "Food" },
    { id: "swag", label: "Merch" },
    { id: "supplies", label: "Supplies" },
  ];

  return (
    <section id="features" aria-labelledby="features-heading" className="campus-width landing-section landing-features">
      {/* Section Header */}
      <header className="landing-section-heading">
        <h2 id="features-heading" className="landing-title">
          Everything you need. Zero noise.
        </h2>
        <p className="landing-copy">
          Engineered for UWaterloo and Laurier students to discover, verify, and reach campus perks before supplies run out.
        </p>
      </header>

      <p className="mb-6 text-sm text-slate-300">Illustrative previews below are examples, not live offers, stock counts, or walking directions.</p>
      {/* Feature grid */}
      <div className="landing-features-grid">
        
        {/* CARD 1: Real-Time Feed */}
        <div className="landing-feature">
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400 ">
                <Zap className="w-5 h-5" />
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-mono font-medium text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                REVIEWED POSTS
              </span>
            </div>

            <h3 className="text-xl font-semibold text-white mb-2">Campus Listings</h3>
            <p className="text-slate-400 text-sm leading-relaxed mb-6">
              Find reviewed Free and Pay what you can offers. Refresh the feed for newly approved posts.
            </p>
          </div>

          {/* Interactive Live Mini List */}
          <div className="space-y-2.5 pt-4 border-t border-white/10">
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-amber-400" />
                <div>
                  <div className="text-xs font-semibold text-slate-200">Free Pizza & Drinks</div>
                  <div className="text-[11px] text-slate-400">Davis Centre Foyer (DC)</div>
                </div>
              </div>
              <span className="text-[10px] font-mono text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded">Example</span>
            </div>

            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 flex items-center justify-between opacity-80">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-purple-400" />
                <div>
                  <div className="text-xs font-semibold text-slate-200">GitHub T-Shirts & Stickers</div>
                  <div className="text-[11px] text-slate-400">Lazaridis Hall (LA)</div>
                </div>
              </div>
              <span className="text-[10px] font-mono text-slate-400 bg-white/5 px-2 py-0.5 rounded">Example</span>
            </div>
          </div>
        </div>

        {/* CARD 2: Precise Location Coordinates */}
        <div className="landing-feature">
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400 ">
                <MapPin className="w-5 h-5" />
              </div>
              <span className="text-xs font-mono text-purple-300/70">UW & WLU MAPS</span>
            </div>

            <h3 className="text-xl font-semibold text-white mb-2">Verified Location Pins</h3>
            <p className="text-slate-400 text-sm leading-relaxed mb-6">
              Exact room numbers and building coordinates so you never waste time hunting ghosts across campus.
            </p>
          </div>

          {/* Interactive Map Visual Mockup */}
          <div className="p-4 rounded-xl bg-[#11052C] border border-white/10 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5 text-amber-400" />
                Math & Computer (MC) 3rd Floor
              </span>
              <span className="font-mono text-[10px] text-emerald-400">Example venue</span>
            </div>
            
            <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
              <div className="bg-amber-400 h-full w-3/4 rounded-full" />
            </div>

            <div className="flex justify-between items-center text-[11px] text-slate-400 pt-1">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" />
                ~3 min walk
              </span>
              <span className="text-amber-400 font-mono font-medium">Example only</span>
            </div>
          </div>
        </div>

        {/* CARD 3: Smart Push Alerts */}
        <div className="landing-feature">
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400 ">
                <Bell className="w-5 h-5" />
              </div>
              <span className="text-xs font-mono text-purple-300/70">OFFER CONDITIONS</span>
            </div>

            <h3 className="text-xl font-semibold text-white mb-2">Conditions & Eligibility</h3>
            <p className="text-slate-400 text-sm leading-relaxed mb-6">
              Check student ID, RSVP, purchase conditions, and quantity notes on each post before travelling.
            </p>
          </div>

          {/* Notification Stack Preview */}
          <div className="relative pt-2">
            <div className="p-3.5 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center font-bold text-xs shrink-0">
                WFS
              </div>
              <div>
                <div className="text-xs font-semibold text-white">Free Bubble Tea Drop!</div>
                <div className="text-[11px] text-amber-200/80">Example: check the source for quantities</div>
              </div>
            </div>
          </div>
        </div>

        {/* CARD 4: Community Verification */}
        <div className="landing-feature">
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400 ">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <span className="text-xs font-mono text-emerald-400 font-medium">COMMUNITY FEEDBACK</span>
            </div>

            <h3 className="text-xl font-semibold text-white mb-2">Community Feedback</h3>
            <p className="text-slate-400 text-sm leading-relaxed mb-6">
              Upvote or downvote an offer to share feedback. Votes do not confirm availability; check the organizer before heading out.
            </p>
          </div>

          {/* Upvote & Verification Bar */}
          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-semibold text-slate-200">Example community score</span>
              </div>
              <span className="text-xs font-mono font-bold text-amber-400 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" />
                +42 Upvotes
              </span>
            </div>
            
            <div className="flex gap-1.5 pt-1">
              <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px] font-mono">Votes do not confirm availability</span>
              <span className="px-2 py-0.5 rounded bg-white/5 text-slate-400 text-[10px] font-mono">1m ago</span>
            </div>
          </div>
        </div>

        {/* CARD 5: Category Filters */}
        <div className="landing-feature">
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400 ">
                <Filter className="w-5 h-5" />
              </div>
              <span className="text-xs font-mono text-purple-300/70">SMART FILTERS</span>
            </div>

            <h3 className="text-xl font-semibold text-white mb-2">Instant Categorization</h3>
            <p className="text-slate-400 text-sm leading-relaxed mb-6">
              Use category and campus filters. Free and Pay what you can offers stay together, with a clear price label.
            </p>
          </div>

          {/* Interactive Tag Filter Bar */}
          <div className="flex flex-wrap gap-2 pt-2">
            {filters.map((filter) => (
              <button
                key={filter.id}
                type="button"
                aria-pressed={activeFilter === filter.id}
                onClick={() => setActiveFilter(filter.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  activeFilter === filter.id
                    ? "bg-amber-400 text-slate-950"
                    : "bg-white/[0.05] text-slate-300 hover:bg-white/10 border border-white/10"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {/* CARD 6: Schedule Sync */}
        <div className="landing-feature">
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400 ">
                <Calendar className="w-5 h-5" />
              </div>
              <span className="text-xs font-mono text-purple-300/70">TIMETABLE FIT</span>
            </div>

            <h3 className="text-xl font-semibold text-white mb-2">Between-Class Timing</h3>
            <p className="text-slate-400 text-sm leading-relaxed mb-6">
              Read upcoming event times and recurring schedules in Toronto time, including recorded closures and exceptions.
            </p>
          </div>

          {/* Interactive Calendar Sync Button */}
          <div className="pt-2">
<Link href="/login" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-xs font-semibold text-white hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-amber-400"><Calendar className="size-4 text-amber-400" aria-hidden="true"/>Browse upcoming offers</Link>
          </div>
        </div>

      </div>
    </section>
  );
}

export default Features;