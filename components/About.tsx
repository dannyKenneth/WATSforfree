import React from 'react'
import { Badge } from "@/components/ui/badge"
import { Bell, MapPin, Utensils, ShieldCheck } from "lucide-react"

export default function About() {
  return (
    <section id="about" aria-labelledby="about-heading" className="campus-width landing-section landing-about">
        
        {/* Section Header */}
        <header className="landing-section-heading">
          <h2 id="about-heading" className="landing-title">
            Built for students who want to eat well and save money.
          </h2>
        </header>

        {/* Bento Grid */}
        <div className="landing-about-grid">
          
          {/* Bento Item 1: Large Featured Alert Box */}
          <article className="landing-about-item">
            <header>
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400 mb-4">
                <Bell className="w-5 h-5" />
              </div>
              <h3 className="landing-item-title">
                Campus Food Offers
              </h3>
              <p className="landing-copy">
                Browse reviewed food offers and upcoming events. Refresh the feed for newly published posts.
              </p>
            </header>
            <div className="landing-example">
              {/* Mock Notification Graphic */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="relative flex h-3 w-3">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-slate-200">Free Pizza & Drinks</div>
                    <div className="text-xs text-slate-400">Example venue: SLC Great Hall</div>
                  </div>
                </div>
                <Badge className="bg-amber-400 text-slate-950 hover:bg-amber-300 font-semibold">
                  Example only
                </Badge>
              </div>
            </div>
          </article>

          {/* Bento Item 2: Location & Mapping */}
          <article className="landing-about-item">
            <header>
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400 mb-4">
                <MapPin className="w-5 h-5" />
              </div>
              <h3 className="landing-item-title">
                Precision Pinpointing
              </h3>
              <p className="landing-copy">
                Confirmed venue coordinates appear on the map. Posts with unknown coordinates stay in the feed with a location note.
              </p>
            </header>
            <div className="landing-example">
              <div className="flex gap-2">
                <Badge variant="outline" className="text-xs border-white/10 bg-white/5 text-slate-300">
                  MC Building
                </Badge>
                <Badge variant="outline" className="text-xs border-white/10 bg-white/5 text-slate-300">
                  3rd Floor
                </Badge>
              </div>
            </div>
          </article>

          {/* Bento Item 3: Dietary Tags */}
          <article className="landing-about-item">
            <header>
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400 mb-4">
                <Utensils className="w-5 h-5" />
              </div>
              <h3 className="landing-item-title">
                Conditions Up Front
              </h3>
              <p className="landing-copy">
                Read eligibility, RSVP, student ID, and quantity conditions before attending.
              </p>
            </header>
            <div className="landing-example flex flex-wrap gap-2">
              <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Student ID
              </Badge>
              <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30">
                RSVP
              </Badge>
              <Badge className="bg-sky-500/20 text-sky-300 border border-sky-500/30">
                While supplies last
              </Badge>
            </div>
          </article>

          {/* Bento Item 4: Verified Drops */}
          <article className="landing-about-item">
            <header>
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400 mb-4">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="landing-item-title">
                Reviewed Sources & Community Feedback
              </h3>
              <p className="landing-copy">
                Posts link to their source and show when details were checked. Availability can change; votes do not confirm stock.
              </p>
            </header>
          </article>

        </div>
    </section>
  )
}