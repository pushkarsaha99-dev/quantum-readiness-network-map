"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { useWorkspace } from "./WorkspaceProvider";

export type EnvMood = "overview" | "network" | "assessment" | "actions";

const QuantumScene3D = dynamic(
  () => import("./QuantumScene3D").then((m) => m.QuantumScene3D),
  { ssr: false },
);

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
      targetX = (e.clientX / window.innerWidth - 0.5) * 20;
      targetY = (e.clientY / window.innerHeight - 0.5) * 14;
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
      {/* Layer 1: Live Three.js GLSL Quantum Field (or crisp static dark obsidian fallback under Reduced Motion) */}
      <div className="env-layer-1">
        {reducedMotion ? (
          <div className="env-webgl-fallback" aria-hidden="true" />
        ) : (
          <QuantumScene3D
            mood={mood}
            reducedMotion={reducedMotion}
            fetchingScan={fetchingScan}
          />
        )}
      </div>

      {/* Layer 2: Atmospheric radial glow + optional evidence scan sweep */}
      <div className="env-layer-2">
        {mood === "assessment" && <div className="evidence-scan-beam" />}
      </div>

      {/* Layer 3: Precision coordinate reticles */}
      <div className="env-layer-3" ref={layer3Ref}>
        <span className="depth-tick t1" />
        <span className="depth-tick t2" />
        <span className="depth-tick t3" />
      </div>
    </div>
  );
}
