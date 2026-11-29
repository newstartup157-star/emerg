import React, { useEffect, useRef, useState } from 'react';

interface Props {
  text: string;
  tagline: string;
}

export const TaglineReveal: React.FC<Props> = ({ text, tagline }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeWordsCount, setActiveWordsCount] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const words = text.split(/\s+/).filter(Boolean);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);

    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) {
      setActiveWordsCount(words.length);
      return;
    }

    const el = containerRef.current;
    if (!el) return;

    let ticking = false;

    const calculateProgress = () => {
      const rect = el.getBoundingClientRect();
      const windowHeight = window.innerHeight;

      // Start activating when top enters 75% of viewport, finish by 35%
      const startTrigger = windowHeight * 0.75;
      const endTrigger = windowHeight * 0.35;

      const progress = Math.max(0, Math.min(1, (startTrigger - rect.top) / (startTrigger - endTrigger)));
      const count = Math.floor(progress * words.length);
      setActiveWordsCount(count);
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(calculateProgress);
        ticking = true;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    calculateProgress();

    return () => window.removeEventListener('scroll', onScroll);
  }, [words.length, prefersReducedMotion]);

  return (
    <section className="py-20 px-4 bg-transparent">
      <div ref={containerRef} className="max-w-[680px] mx-auto text-center space-y-4">
        <p className="text-xs uppercase tracking-widest font-semibold text-emerald-600 dark:text-emerald-400">
          {tagline}
        </p>

        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight [text-wrap:balance]">
          {words.map((word, idx) => {
            const isRevealed = prefersReducedMotion || idx < activeWordsCount;
            return (
              <span
                key={`${word}-${idx}`}
                className={`inline-block mr-2 transition-colors duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isRevealed
                    ? 'text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-300 dark:text-zinc-700'
                }`}
              >
                {word}
              </span>
            );
          })}
        </h2>
      </div>
    </section>
  );
};
