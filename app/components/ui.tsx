"use client";

import { useEffect, useRef, useState } from "react";

/** SatsPath mark: one node, one trunk, three branches. */
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="4.6" cy="12" r="2.6" fill="currentColor" />
      <path d="M7.2 12h3.6c3.2 0 4-6.4 8.2-6.4M10.8 12h8.4M10.8 12c3.2 0 4 6.4 8.2 6.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="20.2" cy="5.6" r="1.3" fill="var(--accent)" />
      <circle cx="20.2" cy="12" r="1.3" fill="currentColor" />
      <circle cx="20.2" cy="18.4" r="1.3" fill="currentColor" />
    </svg>
  );
}

/** Drum-roll digits: every digit is a 0–9 column that slides into place. */
export function Ticker({ value, className = "" }: { value: string; className?: string }) {
  return (
    <span className={`ticker ${className}`} aria-label={value}>
      {value.split("").map((char, index) =>
        /\d/.test(char) ? (
          <span className="ticker-digit" aria-hidden="true" key={`${index}-${value.length}`}>
            <span style={{ transform: `translateY(-${Number(char) * 10}%)` }}>
              {"0123456789".split("").map((d) => (
                <i key={d}>{d}</i>
              ))}
            </span>
          </span>
        ) : (
          <span className="ticker-sep" aria-hidden="true" key={`${index}-${char}`}>{char}</span>
        ),
      )}
    </span>
  );
}

/** Adds .is-in to every [data-reveal] element the first time it enters the viewport. */
export function useReveal() {
  useEffect(() => {
    const root = document.documentElement;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      nodes.forEach((node) => node.classList.add("is-in"));
      return;
    }
    root.classList.add("reveal-ready");
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -6% 0px" },
    );
    nodes.forEach((node) => io.observe(node));
    return () => io.disconnect();
  }, []);
}

/** Scroll progress (0–1) of an element through the viewport, written to a CSS variable. */
export function useScrollVar<T extends HTMLElement>(name: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      const span = rect.height + window.innerHeight * 0.4;
      const progress = Math.min(1, Math.max(0, (window.innerHeight * 0.8 - rect.top) / span));
      el.style.setProperty(name, progress.toFixed(4));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [name]);
  return ref;
}

/** Cycles through a list of strings with a type/erase rhythm. */
export function useTypeCycle(words: string[], hold = 2200) {
  const [text, setText] = useState(words[0]);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let word = 0;
    let chars = words[0].length;
    let deleting = false;
    let timer = 0;
    const tick = () => {
      const target = words[word];
      if (!deleting && chars === target.length) {
        deleting = true;
        timer = window.setTimeout(tick, hold);
        return;
      }
      if (deleting && chars === 0) {
        deleting = false;
        word = (word + 1) % words.length;
      }
      chars += deleting ? -1 : 1;
      setText(words[word].slice(0, chars));
      timer = window.setTimeout(tick, deleting ? 28 : 55);
    };
    timer = window.setTimeout(tick, hold);
    return () => window.clearTimeout(timer);
  }, [words, hold]);
  return text;
}

/**
 * Exploded isometric stack: each plane is one concrete artefact of a pipeline
 * stage. Planes separate in Z when the stack scrolls in, and further on hover.
 */
export function Layers({ items, accent = items.length - 1 }: { items: string[]; accent?: number }) {
  return (
    <div className="layers" aria-hidden="true">
      <div className="layers-stage">
        {items.map((item, i) => (
          <span key={item} className={`layer${i === accent ? " is-accent" : ""}`} style={{ "--z": i } as React.CSSProperties}>
            <code>{item}</code>
          </span>
        ))}
      </div>
    </div>
  );
}

/** 3D pointer tilt with a moving glare for every [data-tilt] element (fine pointers only). */
export function useTilt() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-tilt]"));
    const handlers = nodes.map((el) => {
      const max = Number(el.dataset.tilt) || 6;
      const move = (event: PointerEvent) => {
        const rect = el.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;
        el.style.setProperty("--ry", `${((px - 0.5) * max * 2).toFixed(2)}deg`);
        el.style.setProperty("--rx", `${((0.5 - py) * max * 2).toFixed(2)}deg`);
        el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
      };
      const enter = () => el.classList.add("is-tilting");
      const leave = () => {
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
        window.setTimeout(() => el.classList.remove("is-tilting"), 400);
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerenter", enter);
      el.addEventListener("pointerleave", leave);
      return () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerenter", enter);
        el.removeEventListener("pointerleave", leave);
      };
    });
    return () => handlers.forEach((off) => off());
  }, []);
}

/** Pointer parallax: writes --px/--py (−1…1, smoothed) on the element. */
export function useParallax<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let raf = 0;
    const tick = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      el.style.setProperty("--px", x.toFixed(4));
      el.style.setProperty("--py", y.toFixed(4));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(tick) : 0;
    };
    const move = (event: PointerEvent) => {
      tx = (event.clientX / window.innerWidth - 0.5) * 2;
      ty = (event.clientY / window.innerHeight - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move);
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
    };
  }, []);
  return ref;
}
