import SubmitFreebie from '@/components/SubmitFreebie';
import Link from "next/link";
import HowItWorksLink from "@/components/HowItWorksLink";

export default function Hero() {
  return (
    <header id="hero" aria-labelledby="hero-heading" className="campus-width landing-hero">
      <p className="landing-release"><span>New</span><span aria-hidden="true">|</span>Version 1.0 Released!</p>
      <h1 id="hero-heading">Never pay for campus <span>food again</span></h1>
      <p className="landing-hero-copy">Find verified Free and Pay what you can food, merch, and supplies around Waterloo and Laurier. Check the time, conditions, and organizer before heading out.</p>
      <div className="landing-ctas">
        <Link href="/signup" className="landing-button landing-button-primary">Find Free Stuff</Link>
        <HowItWorksLink className="landing-button landing-button-secondary">How it works</HowItWorksLink>
      </div>
      <SubmitFreebie/>
    </header>
  );
}
