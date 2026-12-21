"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

interface FAQItem {
  question: string;
  answer: string;
}

const faqs: FAQItem[] = [
  {
    question: "Is WATsForFree completely free to use?",
    answer:
      "Yes! WATsForFree is 100% free for all students across UWaterloo and Wilfrid Laurier. Our goal is to make campus life more affordable and accessible for everyone."
  },
  {
    question: "How do you verify if a free drop is real?",
    answer:
      "Submissions are reviewed before publication. Community votes are feedback, not proof of availability. Check the linked organizer for current details before heading out."
  },
  {
    question: "Which campuses and buildings are covered?",
    answer:
      "We cover main campus spots across UWaterloo (DC, MC, SLC, STC, E7) and Wilfrid Laurier (Lazaridis Hall, Science Building, Concourse, Peters Building), as well as surrounding student housing drops."
  },
  {
    question: "Can I post free items or food from my club/event?",
    answer:
      "Students and organizers can use Submit a freebie when submissions are open. Every submission stays private until an admin reviews and approves it."
  },
  {
    question: "How often are listings updated?",
    answer:
      "Refresh the feed to see newly approved posts. Approved sources are checked daily when collection is enabled; instant push notifications are not available."
  }
];

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggleFAQ = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <section id="faq" aria-labelledby="faq-heading" className="campus-width landing-section landing-faq">
      {/* Section Header */}
      <header className="landing-section-heading">
        <h2 id="faq-heading" className="landing-title">
          Frequently Asked Questions
        </h2>
        <p className="landing-copy">
          Got questions about how WATsForFree tracks campus freebies? Here is everything you need to know.
        </p>
      </header>

      {/* Accordion List */}
      <div className="landing-faq-list">
        {faqs.map((faq, index) => {
          const isOpen = openIndex === index;
          return (
            <div
              key={index}
              className="landing-faq-item"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`faq-answer-${index}`}
                id={`faq-question-${index}`}
                onClick={() => toggleFAQ(index)}
                className="w-full py-5 flex items-center justify-between gap-4 text-left"
              >
                <span className="text-base md:text-lg font-medium text-white pr-4">
                  {faq.question}
                </span>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all ${
                    isOpen
                      ? "bg-amber-400/20 text-amber-400 rotate-180"
                      : "bg-white/5 text-slate-400"
                  }`}
                >
                  <ChevronDown className="w-4 h-4" />
                </div>
              </button>

              {isOpen && (
                <div id={`faq-answer-${index}`} role="region" aria-labelledby={`faq-question-${index}`} className="pb-6 text-sm md:text-base text-slate-300 leading-relaxed max-w-prose">
                  {faq.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default FAQ;