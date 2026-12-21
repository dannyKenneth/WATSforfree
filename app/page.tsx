import "./landing.css";
import Hero from "@/components/Hero";
import Navbar from "../components/Navbar";
import About from "@/components/About";
import HowItWorks from "@/components/HowItWorks";
import Features from "@/components/Features";
import Action from "@/components/Action";
import FAQ from "@/components/FAQ";


export const dynamic = 'force-dynamic';

export default function Home() {
  return (
    <div className="landing-page">
      <Navbar />
      <main id="main-content">
        <Hero />
        <About />
        <Features />
        <HowItWorks landing />
        <FAQ />
        <Action />
      </main>
      <footer className="campus-width landing-footer">
        <div className="flex items-center gap-2">
          <span className="font-bold text-white tracking-tight">WATsForFree</span>
          <span>•</span>
          <span>Built for UWaterloo & Wilfrid Laurier students</span>
        </div>
      </footer>
    </div>
  );
}
