"use client";
import { useEffect, useRef } from "react";
import { useWorkspace } from "./WorkspaceProvider";

export type EnvMood = "overview" | "network" | "assessment" | "actions";

export function SceneBackdrop({ mood }: { mood: EnvMood }) {
  const { reducedMotion, fetchingScan } = useWorkspace();
  const layer3Ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion) return;
    const el = layer3Ref.current;
    if (!el) return;

    let raf = 0;
    let targetX = 0;
    let targetY = 0;

    const onPointer = (e: PointerEvent) => {
      if (document.hidden) return;
      targetX = (e.clientX / window.innerWidth - 0.5) * 18;
      targetY = (e.clientY / window.innerHeight - 0.5) * 12;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          if (el) {
            el.style.transform = `translate3d(${targetX.toFixed(1)}px, ${targetY.toFixed(1)}px, 0)`;
          }
        });
      }
    };

    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [reducedMotion, mood]);

  return (
    <div
      className={`env-backdrop env-${mood}${fetchingScan && mood === "assessment" ? " scan-active" : ""}${reducedMotion ? " reduced" : ""}`}
      aria-hidden="true"
    >
      {/* Layer 1: Distant contour geometry */}
      <div className="env-layer-1">
        {mood === "overview" && (
          <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="ov-arc-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ff6b4a" stopOpacity="0.6" />
                <stop offset="55%" stopColor="#9f7aea" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#ff6b4a" stopOpacity="0" />
              </linearGradient>
            </defs>
            <g fill="none">
              <path
                d="M920 -40 C860 280, 1140 520, 1460 660"
                stroke="url(#ov-arc-grad)"
                strokeWidth="2.2"
              />
              <path
                d="M1010 -40 C940 240, 1190 460, 1480 580"
                stroke="#9f7aea"
                strokeOpacity="0.18"
                strokeWidth="1"
              />
              <circle
                cx="1180"
                cy="310"
                r="340"
                stroke="#ff6b4a"
                strokeOpacity="0.1"
                strokeDasharray="3 9"
              />
              <circle
                cx="1180"
                cy="310"
                r="220"
                stroke="#b794f4"
                strokeOpacity="0.12"
              />
            </g>
          </svg>
        )}
        {mood === "network" && (
          <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
            <defs>
              <pattern
                id="net-grid"
                width="48"
                height="48"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M48 0H0v48"
                  fill="none"
                  stroke="#38bdf8"
                  strokeOpacity="0.06"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width="1440" height="900" fill="url(#net-grid)" />
            <g fill="none" stroke="#2dd4bf" strokeOpacity="0.11">
              <ellipse cx="720" cy="450" rx="560" ry="250" transform="rotate(-8 720 450)" />
              <ellipse cx="720" cy="450" rx="390" ry="175" transform="rotate(-8 720 450)" strokeDasharray="4 8" />
              <ellipse cx="720" cy="450" rx="220" ry="100" transform="rotate(-8 720 450)" />
            </g>
          </svg>
        )}
        {mood === "assessment" && (
          <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
            <defs>
              <pattern
                id="doc-grid"
                width="32"
                height="32"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M32 0H0v32"
                  fill="none"
                  stroke="#c4b5fd"
                  strokeOpacity="0.05"
                />
              </pattern>
            </defs>
            <rect width="1440" height="900" fill="url(#doc-grid)" />
            <g stroke="#c4b5fd" strokeOpacity="0.14" fill="none">
              <path d="M120 0V900 M1320 0V900 M0 178H1440" />
              <path d="M108 178h24M120 166v24 M1308 178h24M1320 166v24" />
            </g>
          </svg>
        )}
        {mood === "actions" && (
          <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
            <g stroke="#e08b55" strokeOpacity="0.08" fill="none">
              {[160, 280, 400, 520, 640, 760].map((y) => (
                <path key={y} d={`M0 ${y}H1440`} />
              ))}
              <path d="M180 0V900" strokeDasharray="2 10" />
            </g>
          </svg>
        )}
      </div>

      {/* Layer 2: Slowly moving directional light source */}
      <div className="env-layer-2">
        {mood === "assessment" && <div className="evidence-scan-beam" />}
      </div>

      {/* Layer 3: Pointer-reactive foreground depth marks */}
      <div className="env-layer-3" ref={layer3Ref}>
        <span className="depth-tick t1" />
        <span className="depth-tick t2" />
        <span className="depth-tick t3" />
      </div>
    </div>
  );
}
