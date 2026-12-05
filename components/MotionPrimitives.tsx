"use client";
import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import gsap from "gsap";
import { useWorkspace } from "./WorkspaceProvider";

/** Smooth animated numeric counter respecting reduced motion. */
export function AnimatedNumber({
  value,
  suffix = "",
  decimals = 0,
  duration = 0.75,
}: {
  value: number;
  suffix?: string;
  decimals?: number;
  duration?: number;
}) {
  const { reducedMotion } = useWorkspace();
  const [display, setDisplay] = useState(value);
  const currentRef = useRef({ val: value });

  useEffect(() => {
    gsap.killTweensOf(currentRef.current);
    if (reducedMotion) {
      currentRef.current.val = value;
      setDisplay(value);
      return;
    }
    gsap.to(currentRef.current, {
      val: value,
      duration,
      ease: "power3.out",
      onUpdate: () => setDisplay(currentRef.current.val),
    });
    return () => {
      gsap.killTweensOf(currentRef.current);
    };
  }, [value, duration, reducedMotion]);

  const effective = reducedMotion ? value : display;
  const formatted =
    decimals > 0 ? effective.toFixed(decimals) : String(Math.round(effective));
  return (
    <>
      {formatted}
      {suffix}
    </>
  );
}

/** Tactile magnetic button micro-interaction powered by GSAP quickTo. */
export function MagneticButton({
  children,
  className = "",
  strength = 0.24,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  strength?: number;
}) {
  const { reducedMotion } = useWorkspace();
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const el = btnRef.current;
    if (!el || reducedMotion) return;

    const xTo = gsap.quickTo(el, "x", { duration: 0.35, ease: "power3.out" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.35, ease: "power3.out" });

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * strength;
      const dy = (e.clientY - (r.top + r.height / 2)) * strength;
      xTo(Math.max(-10, Math.min(10, dx)));
      yTo(Math.max(-8, Math.min(8, dy)));
    };

    const onPointerLeave = () => {
      xTo(0);
      yTo(0);
    };

    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerleave", onPointerLeave);
    return () => {
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerleave", onPointerLeave);
      gsap.set(el, { x: 0, y: 0 });
    };
  }, [reducedMotion, strength]);

  return (
    <button ref={btnRef} className={`magnetic-btn ${className}`} {...rest}>
      {children}
    </button>
  );
}

/** Glass panel with subtle cursor-tracking specular spotlight. */
export function SpotlightCard({
  children,
  className = "",
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
}) {
  const { reducedMotion } = useWorkspace();
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || reducedMotion) return;

    const onPointerMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / Math.max(1, r.width)) * 100;
      const y = ((e.clientY - r.top) / Math.max(1, r.height)) * 100;
      el.style.setProperty("--mx", `${x.toFixed(1)}%`);
      el.style.setProperty("--my", `${y.toFixed(1)}%`);
    };

    el.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      el.removeEventListener("pointermove", onPointerMove);
    };
  }, [reducedMotion]);

  return (
    <div ref={cardRef} className={`q-glass spotlight-card ${className}`} {...rest}>
      {children}
    </div>
  );
}

/** Palantir-grade radial semicircular gauge for exposure / risk score (0-100). */
export function RiskArcGauge({
  score,
  tone,
  label = "Exposure index",
  size = 176,
}: {
  score: number;
  tone: string;
  label?: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, score));
  const color =
    tone === "High"
      ? "#ef4444"
      : tone === "Moderate"
        ? "#f59e0b"
        : tone === "Low"
          ? "#22c55e"
          : "#c4b5fd";

  // 220-degree sweep arc from 160deg to 380deg
  const r = 64;
  const cx = 90;
  const cy = 86;
  const startAngle = (155 * Math.PI) / 180;
  const totalSweep = (230 * Math.PI) / 180;
  const endAngle = startAngle + totalSweep;
  const valAngle = startAngle + (totalSweep * clamped) / 100;

  const polar = (ang: number, rad = r) => ({
    x: cx + rad * Math.cos(ang),
    y: cy + rad * Math.sin(ang),
  });

  const arcPath = (a0: number, a1: number, rad = r) => {
    const p0 = polar(a0, rad);
    const p1 = polar(a1, rad);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${rad} ${rad} 0 ${large} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  };

  const needle = polar(valAngle, r - 6);

  return (
    <div className="risk-gauge" style={{ width: size }}>
      <svg viewBox="0 0 180 142" role="img" aria-label={`${label}: ${clamped} out of 100 (${tone})`}>
        <defs>
          <linearGradient id="qrnm-gauge-spectrum" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#22c55e" />
            <stop offset="52%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#ef4444" />
          </linearGradient>
        </defs>
        {/* Outer tick ring */}
        <path
          d={arcPath(startAngle, endAngle, r + 11)}
          fill="none"
          stroke="rgba(148, 163, 184, 0.16)"
          strokeWidth="1.5"
          strokeDasharray="2 7"
        />
        {/* Track */}
        <path
          d={arcPath(startAngle, endAngle)}
          fill="none"
          stroke="rgba(148, 163, 184, 0.15)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        {/* Active arc */}
        {clamped > 0 && (
          <path
            d={arcPath(startAngle, valAngle)}
            fill="none"
            stroke={tone === "Unknown" ? "#c4b5fd" : "url(#qrnm-gauge-spectrum)"}
            strokeWidth="10"
            strokeLinecap="round"
          />
        )}
        {/* Indicator pip */}
        <circle cx={needle.x} cy={needle.y} r="4.5" fill={color} />
        <circle cx={needle.x} cy={needle.y} r="8.5" fill={color} fillOpacity="0.24" />
        {/* Center numerical readout */}
        <text x={cx} y={cy + 2} textAnchor="middle" className="gauge-val" fill="#f8fafc">
          <AnimatedNumber value={clamped} />
        </text>
        <text x={cx} y={cy + 20} textAnchor="middle" className="gauge-band" fill={color}>
          {tone.toUpperCase()} BAND
        </text>
        <text x={cx} y={cy + 36} textAnchor="middle" className="gauge-lbl" fill="#94a3b8">
          {label}
        </text>
      </svg>
    </div>
  );
}
