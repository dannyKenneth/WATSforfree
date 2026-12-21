import Link from "next/link";
import HowItWorksLink from "@/components/HowItWorksLink";
import { ArrowRight } from "lucide-react";

export function Action() {
  return (
    <section id="action" aria-labelledby="action-heading" className="campus-width landing-section landing-action">
      <h2 id="action-heading" className="landing-title">So, what are you waiting for? <br className="hidden sm:inline" /><span>Never miss free stuff again.</span></h2>
      <p className="landing-copy">Stop paying full price for campus food, coffee, and merch. Join the lightning-fast student radar today and grab your first freebie in under 5 minutes.</p>
      <div className="landing-ctas">
        <Link href="/signup" className="landing-button landing-button-primary"><span>Get Started Now</span><ArrowRight className="size-4" aria-hidden="true" /></Link>
        <HowItWorksLink className="landing-button landing-button-secondary"><span>How it works</span></HowItWorksLink>
      </div>
    </section>
  );
}
export default Action;
