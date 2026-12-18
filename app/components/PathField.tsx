"use client";

import { useEffect, useRef } from "react";

/**
 * Signature visual: dozens of payment paths converge into one identity,
 * then fan out to the rail the policy is currently choosing.
 * Geometry is shared with the DOM via CSS percentages (see .field-* in globals.css).
 */
export const FIELD = {
  desktop: { cx: 0.44, cy: 0.5, railX: 0.76, railTop: 0.18, railStep: 0.16 },
  mobile: { cx: 0.42, cy: 0.5, railX: 1.05, railTop: 0.12, railStep: 0.06 },
};

type Point = { x: number; y: number };

function bezier(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
}

export function PathField({ active, rails }: { active: number; rails: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeRef = useRef(active);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let raf = 0;
    let visible = true;
    let time = 0;
    let glow = 0;
    const SOURCES = 46;
    const PER_RAIL = 7;

    type Packet = { src: number; rail: number; lane: number; t: number; speed: number };
    const packets: Packet[] = Array.from({ length: 22 }, (_, i) => ({
      src: (i * 17) % SOURCES,
      rail: i % rails,
      lane: i % PER_RAIL,
      t: (i * 0.37) % 2,
      speed: 0.0035 + ((i * 7) % 10) * 0.00045,
    }));

    const geometry = () => (width < 760 ? FIELD.mobile : FIELD.desktop);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * scale);
      canvas.height = Math.floor(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    };

    const leftCurve = (i: number, c: Point): [Point, Point, Point, Point] => {
      const spread = (i / (SOURCES - 1)) * 1.3 - 0.15;
      const wave = reduced ? 0 : Math.sin(time * 0.6 + i * 0.45) * 7;
      const y = spread * height + wave;
      return [
        { x: -30, y },
        { x: c.x * 0.5, y: y * 0.92 + c.y * 0.08 },
        { x: c.x * 0.78, y: c.y + (y - c.y) * 0.12 },
        c,
      ];
    };

    const rightCurve = (rail: number, lane: number, c: Point): [Point, Point, Point, Point] => {
      const g = geometry();
      const base = width < 760 ? c.y - height * 0.32 + rail * height * 0.16 : (g.railTop + rail * g.railStep) * height;
      const ry = base + (lane - (PER_RAIL - 1) / 2) * 2.2;
      const rx = g.railX * width - 18;
      return [c, { x: c.x + (rx - c.x) * 0.35, y: c.y }, { x: c.x + (rx - c.x) * 0.55, y: ry }, { x: rx, y: ry }];
    };

    const stroke = (pts: [Point, Point, Point, Point], color: string, lw: number) => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.bezierCurveTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y, pts[3].x, pts[3].y);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.stroke();
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const g = geometry();
      const c = { x: g.cx * width, y: g.cy * height };
      const current = activeRef.current;

      for (let i = 0; i < SOURCES; i += 1) {
        const edge = Math.abs(i / (SOURCES - 1) - 0.5) * 2;
        stroke(leftCurve(i, c), `rgba(236,233,226,${0.05 + (1 - edge) * 0.1})`, 0.65);
      }

      for (let r = 0; r < rails; r += 1) {
        const on = r === current;
        for (let l = 0; l < PER_RAIL; l += 1) {
          stroke(
            rightCurve(r, l, c),
            on ? `rgba(255,107,44,${0.16 + glow * 0.32})` : "rgba(236,233,226,0.06)",
            on ? 0.8 : 0.6,
          );
        }
      }

      for (const p of packets) {
        const onLeft = p.t < 1;
        const curve = onLeft ? leftCurve(p.src, c) : rightCurve(p.rail, p.lane, c);
        const lt = onLeft ? p.t : p.t - 1;
        const hot = !onLeft && p.rail === current;
        for (let k = 0; k < 10; k += 1) {
          const tt = Math.max(0, lt - k * 0.009);
          const pt = bezier(curve[0], curve[1], curve[2], curve[3], tt);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, k === 0 ? 1.6 : 1.1 * (1 - k / 10), 0, Math.PI * 2);
          ctx.fillStyle = hot
            ? `rgba(255,120,60,${0.95 * (1 - k / 10)})`
            : `rgba(236,233,226,${0.7 * (1 - k / 10)})`;
          ctx.fill();
        }
        if (!reduced) p.t += p.speed;
        if (p.t >= 2) {
          p.t = 0;
          p.src = Math.floor(Math.random() * SOURCES);
          p.rail = Math.random() < 0.55 ? activeRef.current : Math.floor(Math.random() * rails);
          p.lane = Math.floor(Math.random() * PER_RAIL);
        }
      }

      const halo = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 90);
      halo.addColorStop(0, "rgba(255,107,44,0.20)");
      halo.addColorStop(1, "rgba(255,107,44,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(c.x - 90, c.y - 90, 180, 180);

      time += 1 / 60;
      glow += (1 - glow) * 0.04;
      if (!reduced && visible) raf = requestAnimationFrame(draw);
    };

    let lastActive = activeRef.current;
    const watch = window.setInterval(() => {
      if (activeRef.current !== lastActive) {
        lastActive = activeRef.current;
        glow = 0;
      }
    }, 100);

    const io = new IntersectionObserver(([entry]) => {
      const was = visible;
      visible = entry.isIntersecting;
      if (visible && !was && !reduced) raf = requestAnimationFrame(draw);
    });
    io.observe(canvas);

    resize();
    draw();
    const onResize = () => {
      resize();
      if (reduced) draw();
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(watch);
      io.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, [rails]);

  return <canvas ref={canvasRef} className="path-field" aria-hidden="true" />;
}
