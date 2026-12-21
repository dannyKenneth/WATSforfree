import SubmitFreebie from '@/components/SubmitFreebie';
import Link from "next/link";
import HowItWorksLink from "@/components/HowItWorksLink";

export default function Hero() {
  return (
    <section id="hero" aria-labelledby="hero-heading" className="campus-width landing-hero">
      <p className="landing-release"><span>New</span><span aria-hidden="true">|</span>Version 1.0 Released!</p>
      <h1 id="hero-heading">Never pay for campus <span>food again</span></h1>
      <p className="landing-hero-copy">Discover free food events, free club merch, and campus drops in real-time. Built specifically for students from the Waterloo Region in mind.</p>
      <div className="landing-ctas">
        <Link href="/signup" className="landing-button landing-button-primary">Find Free Stuff</Link>
        <HowItWorksLink className="landing-button landing-button-secondary">How it works</HowItWorksLink>
      </div>
      <SubmitFreebie/>
    </section>
  );
}
