"use client";
import dynamic from "next/dynamic";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { motion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  assess,
  level,
  projectIdentity,
  rehearse,
  riskColors,
  scenarioNames,
  type Scenario,
} from "../lib/model";
import { AtlasShell } from "./AtlasShell";
import { useWorkspace } from "./WorkspaceProvider";
import { worlds, WorldArtwork, MigrateHexagon } from "./WorldArtwork";
import { WorldControls } from "./WorldControls";
import {
  AnimatedNumber,
  MagneticButton,
  RiskArcGauge,
  SpotlightCard,
} from "./MotionPrimitives";

gsap.registerPlugin(ScrollTrigger);

const HeroQuantumCore3D = dynamic(
  () => import("./HeroQuantumCore3D").then((m) => m.HeroQuantumCore3D),
  {
    ssr: false,
    loading: () => (
      <div className="hero-core-skeleton" aria-hidden="true">
        <span>Initializing 3D quantum core…</span>
      </div>
    ),
  },
);

export function OverviewPage() {
  const {
    data,
    reducedMotion,
    openAddModal,
    navigateTo,
    setData,
  } = useWorkspace();

  const [stageIdx, setStageIdx] = useState(0);
  const [swipeRatio, setSwipeRatio] = useState(0);
  const stageRef = useRef<HTMLElement>(null);
  const swipeAnim = useRef({ val: 0 });
  const pointerState = useRef<{
    id: number;
    startX: number;
    startY: number;
    axis: "none" | "x" | "y";
  } | null>(null);

  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [savedPulse, setSavedPulse] = useState(false);
  const [liveFetchPulse, setLiveFetchPulse] = useState(false);
  const [traceActive, setTraceActive] = useState(false);
  const [scenario, setScenario] = useState<Scenario>(scenarioNames[0]);
  const [ready, setReady] = useState(false);
  const [assessTab, setAssessTab] = useState<"Risk" | "Readiness" | "Confidence">("Risk");
  const [actionSavedPulse, setActionSavedPulse] = useState(false);

  useEffect(() => {
    if (!selectedSupplierId && data.suppliers.length > 0) {
      setSelectedSupplierId(data.suppliers[0].id);
    } else if (
      selectedSupplierId &&
      !data.suppliers.some((s) => s.id === selectedSupplierId)
    ) {
      setSelectedSupplierId(data.suppliers[0]?.id || "");
    }
  }, [data.suppliers, selectedSupplierId]);

  const selectedSupplier =
    data.suppliers.find((s) => s.id === selectedSupplierId) || null;

  useEffect(() => {
    if (!selectedSupplier) return;
    const savedReh = data.rehearsals[selectedSupplier.id];
    if (savedReh) {
      setScenario(savedReh.scenario);
      setReady(savedReh.ready);
    }
  }, [selectedSupplier?.id, data.rehearsals]);

  const portfolioStats = useMemo(() => {
    const counts = { High: 0, Moderate: 0, Low: 0, Unknown: 0 };
    let scoreSum = 0;
    let totalGaps = 0;
    const scored = data.suppliers.map((s) => {
      const a = assess(s, data.links, data.workflows);
      const tone =
        s.algorithm.toLowerCase() === "unknown" ? "Unknown" : level(a.total);
      counts[tone as keyof typeof counts] += 1;
      scoreSum += a.total;
      totalGaps += a.gaps.length;
      return { supplier: s, assess: a, tone };
    });
    const meanScore = data.suppliers.length
      ? Math.round(scoreSum / data.suppliers.length)
      : 0;
    const meanTone =
      data.suppliers.length === 0
        ? "Unknown"
        : counts.Unknown === data.suppliers.length
          ? "Unknown"
          : level(meanScore);
    return { scored, counts, meanScore, meanTone, totalGaps };
  }, [data.suppliers, data.links, data.workflows]);

  async function handleScenarioChange(nextSc: Scenario, nextRd: boolean) {
    setScenario(nextSc);
    setReady(nextRd);
    if (!selectedSupplier) return;
    const res = await fetch("/api/rehearsal", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId: selectedSupplier.id,
        scenario: nextSc,
        ready: nextRd,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      setData(json.workspace);
    }
  }

  function animateToStage(targetIdx: number, directionHint?: -1 | 1) {
    const wrapped = (targetIdx + worlds.length) % worlds.length;
    if (wrapped === stageIdx && Math.abs(swipeRatio) < 0.01) return;
    gsap.killTweensOf(swipeAnim.current);

    if (reducedMotion) {
      swipeAnim.current.val = 0;
      setSwipeRatio(0);
      setStageIdx(wrapped);
      return;
    }

    const dir =
      directionHint ||
      (wrapped === (stageIdx + 1) % worlds.length
        ? -1
        : wrapped === (stageIdx - 1 + worlds.length) % worlds.length
          ? 1
          : wrapped > stageIdx
            ? -1
            : 1);

    const isAdjacent =
      wrapped === (stageIdx + 1) % worlds.length ||
      wrapped === (stageIdx - 1 + worlds.length) % worlds.length;

    if (!isAdjacent) {
      swipeAnim.current.val = 0;
      setSwipeRatio(0);
      setStageIdx(wrapped);
      return;
    }

    swipeAnim.current.val = swipeRatio;
    gsap.to(swipeAnim.current, {
      val: dir,
      duration: 0.36,
      ease: "power3.out",
      onUpdate: () => setSwipeRatio(swipeAnim.current.val),
      onComplete: () => {
        swipeAnim.current.val = 0;
        setSwipeRatio(0);
        setStageIdx(wrapped);
      },
    });
  }

  function onStagePointerDown(e: PointerEvent<HTMLElement>) {
    if ((e.target as Element).closest("button, a, input, select, textarea, form")) {
      return;
    }
    gsap.killTweensOf(swipeAnim.current);
    pointerState.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      axis: "none",
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onStagePointerMove(e: PointerEvent<HTMLElement>) {
    const p = pointerState.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    if (p.axis === "none") {
      if (Math.hypot(dx, dy) < 8) return;
      p.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    }
    if (p.axis !== "x") return;
    const width = stageRef.current?.clientWidth || 960;
    const ratio = Math.max(-0.98, Math.min(0.98, dx / (width * 0.55)));
    swipeAnim.current.val = ratio;
    setSwipeRatio(ratio);
  }

  function onStagePointerRelease(e: PointerEvent<HTMLElement>) {
    const p = pointerState.current;
    if (!p || p.id !== e.pointerId) return;
    pointerState.current = null;
    if (p.axis !== "x") return;

    const r = swipeAnim.current.val;
    const threshold = 0.24;
    if (Math.abs(r) >= threshold) {
      const dir = r < 0 ? -1 : 1;
      const nextIdx =
        dir === -1
          ? (stageIdx + 1) % worlds.length
          : (stageIdx - 1 + worlds.length) % worlds.length;
      animateToStage(nextIdx, dir);
    } else {
      gsap.to(swipeAnim.current, {
        val: 0,
        duration: 0.28,
        ease: "power3.out",
        onUpdate: () => setSwipeRatio(swipeAnim.current.val),
      });
    }
  }

  const currentWorld = worlds[stageIdx];
  const incomingIdx =
    swipeRatio < 0
      ? (stageIdx + 1) % worlds.length
      : swipeRatio > 0
        ? (stageIdx - 1 + worlds.length) % worlds.length
        : null;
  const incomingWorld = incomingIdx !== null ? worlds[incomingIdx] : null;
  const swipeProgress = Math.min(1, Math.abs(swipeRatio));
  const swipeSign = swipeRatio < 0 ? -1 : 1;

  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const basePathRef = useRef<SVGPathElement>(null);
  const trailRef = useRef<SVGPathElement>(null);
  const arrowRef = useRef<SVGGElement>(null);
  const markerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [litStage, setLitStage] = useState(-1);

  useLayoutEffect(() => {
    const wrap = scrollWrapRef.current;
    const svg = svgRef.current;
    const basePath = basePathRef.current;
    const trail = trailRef.current;
    const arrow = arrowRef.current;
    if (!wrap || !svg || !basePath || !trail || !arrow) return;

    let st: ScrollTrigger | null = null;
    let thresholds: number[] = worlds.map((_, i) => (i + 0.5) / worlds.length);

    function buildAndBind() {
      if (!wrap || !svg || !basePath || !trail || !arrow) return;
      const rect = wrap.getBoundingClientRect();
      const w = Math.max(300, wrap.clientWidth);
      const h = Math.max(600, wrap.scrollHeight);
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      svg.setAttribute("width", String(w));
      svg.setAttribute("height", String(h));

      const isMobile = w < 780;
      const pts = markerRefs.current.map((el, idx) => {
        if (!el) {
          return { x: isMobile ? 22 : w * 0.5, y: 100 + idx * 320 };
        }
        const r = el.getBoundingClientRect();
        return {
          x: isMobile ? 22 : r.left - rect.left + r.width * 0.5,
          y: r.top - rect.top + r.height * 0.5,
        };
      });

      let d = "";
      if (isMobile) {
        const x = 22;
        d = `M ${x} ${Math.max(20, pts[0].y - 54)} L ${x} ${pts[0].y}`;
        for (let i = 1; i < pts.length; i++) {
          const midY = (pts[i - 1].y + pts[i].y) / 2;
          d += ` C ${x} ${midY}, ${x + 14} ${midY}, ${x} ${pts[i].y}`;
        }
        d += ` L ${x} ${Math.min(h - 20, pts[pts.length - 1].y + 72)}`;
      } else {
        const p0 = pts[0];
        d = `M ${p0.x} ${Math.max(16, p0.y - 56)} L ${p0.x} ${p0.y}`;
        for (let i = 1; i < pts.length; i++) {
          const prev = pts[i - 1];
          const curr = pts[i];
          const cy1 = prev.y + (curr.y - prev.y) * 0.54;
          const cy2 = prev.y + (curr.y - prev.y) * 0.46;
          d += ` C ${prev.x} ${cy1}, ${curr.x} ${cy2}, ${curr.x} ${curr.y}`;
        }
        const last = pts[pts.length - 1];
        d += ` L ${last.x} ${Math.min(h - 16, last.y + 60)}`;
      }

      basePath.setAttribute("d", d);
      trail.setAttribute("d", d);

      const totalLen = Math.max(1, trail.getTotalLength());
      trail.style.strokeDasharray = String(totalLen);

      thresholds = pts.map((target) => {
        let bestDist = Infinity;
        let bestLen = 0;
        const samples = 140;
        for (let i = 0; i <= samples; i++) {
          const len = (totalLen * i) / samples;
          const pt = trail.getPointAtLength(len);
          const dist = Math.hypot(pt.x - target.x, pt.y - target.y);
          if (dist < bestDist) {
            bestDist = dist;
            bestLen = len;
          }
        }
        return bestLen / totalLen;
      });

      if (reducedMotion) {
        trail.style.strokeDashoffset = "0";
        const endPt = trail.getPointAtLength(totalLen);
        const prevPt = trail.getPointAtLength(Math.max(0, totalLen - 4));
        const angle =
          (Math.atan2(endPt.y - prevPt.y, endPt.x - prevPt.x) * 180) / Math.PI;
        arrow.setAttribute(
          "transform",
          `translate(${endPt.x}, ${endPt.y}) rotate(${angle})`,
        );
        setLitStage(worlds.length - 1);
        return;
      }

      const updateAt = (progress: number) => {
        const clamped = Math.max(0, Math.min(1, progress));
        const len = totalLen * clamped;
        trail.style.strokeDashoffset = String(totalLen - len);

        const pt = trail.getPointAtLength(len);
        const ahead = trail.getPointAtLength(Math.min(totalLen, len + 2.5));
        const behind = trail.getPointAtLength(Math.max(0, len - 2.5));
        const angle =
          (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI;
        arrow.setAttribute(
          "transform",
          `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) rotate(${angle.toFixed(1)})`,
        );

        let reached = -1;
        thresholds.forEach((th, idx) => {
          if (clamped >= th - 0.03) reached = idx;
        });
        setLitStage(reached);
      };

      if (st) st.kill();
      st = ScrollTrigger.create({
        trigger: wrap,
        start: "top 68%",
        end: "bottom 94%",
        scrub: true,
        onUpdate: (self) => updateAt(self.progress),
      });
      updateAt(st.progress);
    }

    buildAndBind();
    const ro = new ResizeObserver(() => {
      buildAndBind();
      ScrollTrigger.refresh();
    });
    ro.observe(wrap);

    return () => {
      ro.disconnect();
      if (st) st.kill();
    };
  }, [reducedMotion, data.suppliers.length]);

  const simPreview = selectedSupplier
    ? rehearse(selectedSupplier, scenario, ready, data.links, data.workflows)
    : { blocked: false };

  return (
    <AtlasShell mood="overview">
      {/* ── EXECUTIVE QUANTUM INTELLIGENCE COMMAND HERO ── */}
      <section className="cmd-hero">
        <div className="cmd-hero-grid">
          <motion.div
            className="cmd-hero-copy"
            initial={reducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="cmd-badge">
              <Sparkles size={13} />
              <span>{projectIdentity.team}</span>
            </div>

            <h1 className="cmd-title">{projectIdentity.title}</h1>
            <p className="cmd-lead">
              {projectIdentity.tagline} Map cryptographic dependencies in 3D,
              inspect live public TLS certificates, and rehearse ML-DSA
              migration before harvest-now-decrypt-later exposure hits production.
            </p>

            <div className="cmd-cta-row">
              <MagneticButton
                type="button"
                className="btn-primary btn-lg"
                onClick={() => navigateTo("/network", { kind: "overview-to-network" })}
              >
                <GitBranch size={16} />
                <span>Explore 3D network</span>
                <ArrowRight size={15} />
              </MagneticButton>

              <button
                type="button"
                className="btn-ghost btn-lg"
                onClick={openAddModal}
              >
                <Plus size={16} />
                <span>
                  {data.suppliers.length === 0 ? "Add your first supplier" : "Onboard supplier"}
                </span>
              </button>
            </div>

            {/* Live KPI Telemetry Strip */}
            <div className="cmd-kpi-strip">
              <SpotlightCard className="cmd-kpi-card">
                <span className="eyebrow">MAPPED SUPPLIERS</span>
                <strong>
                  <AnimatedNumber value={data.suppliers.length} />
                </strong>
                <small>{data.workflows.length} protected workflows</small>
              </SpotlightCard>

              <SpotlightCard className="cmd-kpi-card">
                <span className="eyebrow">OPEN EVIDENCE GAPS</span>
                <strong style={{ color: portfolioStats.totalGaps > 0 ? "#f59e0b" : "#22c55e" }}>
                  <AnimatedNumber value={portfolioStats.totalGaps} />
                </strong>
                <small>Unverified cryptographic claims</small>
              </SpotlightCard>

              <SpotlightCard className="cmd-kpi-card">
                <span className="eyebrow">VULNERABLE / UNKNOWN</span>
                <strong style={{ color: portfolioStats.counts.High > 0 ? "#ef4444" : "#c4b5fd" }}>
                  <AnimatedNumber value={portfolioStats.counts.High + portfolioStats.counts.Unknown} />
                </strong>
                <small>{data.actions.length} saved remediation tasks</small>
              </SpotlightCard>
            </div>
          </motion.div>

          {/* Right: 3D Crystalline Core + Portfolio Risk Arc */}
          <motion.div
            className="cmd-hero-stage"
            initial={reducedMotion ? false : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.56, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          >
            <SpotlightCard className="cmd-3d-frame">
              <HeroQuantumCore3D
                suppliers={data.suppliers}
                links={data.links}
                workflows={data.workflows}
                reducedMotion={reducedMotion}
                onSelectSupplier={(sid) => {
                  const s = data.suppliers.find((x) => x.id === sid);
                  const a = s ? assess(s, data.links, data.workflows) : null;
                  const tone =
                    s && a
                      ? s.algorithm.toLowerCase() === "unknown"
                        ? "Unknown"
                        : level(a.total)
                      : "Unknown";
                  navigateTo(`/suppliers/${sid}`, {
                    kind: "node-to-supplier",
                    supplierName: s?.name,
                    supplierColor: riskColors[tone],
                  });
                }}
              />

              {/* Bottom Telemetry Bar inside 3D Frame (Image 2 gauge inspiration) */}
              <div className="cmd-frame-telemetry">
                <RiskArcGauge
                  score={portfolioStats.meanScore}
                  tone={portfolioStats.meanTone}
                  label={data.suppliers.length ? "Mean network risk" : "Awaiting data"}
                  size={152}
                />

                <div className="cmd-band-breakdown">
                  <div className="band-head">
                    <span>READINESS DISTRIBUTION</span>
                    <small>{data.suppliers.length} nodes assessed</small>
                  </div>
                  <div className="band-bars">
                    {[
                      { key: "Low", label: "Quantum-Ready", color: "#22c55e" },
                      { key: "Moderate", label: "Partial", color: "#f59e0b" },
                      { key: "High", label: "Vulnerable", color: "#ef4444" },
                      { key: "Unknown", label: "Unknown / Gap", color: "#c4b5fd" },
                    ].map((b) => {
                      const cnt =
                        portfolioStats.counts[
                          b.key as keyof typeof portfolioStats.counts
                        ];
                      const pct = data.suppliers.length
                        ? Math.round((cnt / data.suppliers.length) * 100)
                        : 0;
                      return (
                        <div key={b.key} className="band-row">
                          <span>
                            <i style={{ background: b.color }} />
                            {b.label}
                          </span>
                          <div className="band-track">
                            <div
                              style={{ width: `${pct}%`, background: b.color }}
                            />
                          </div>
                          <b>{cnt}</b>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </SpotlightCard>
          </motion.div>
        </div>
      </section>

      {/* ── INTERACTIVE 6-STAGE QUANTUM DECK ── */}
      <section
        ref={stageRef}
        className="six-stage"
        style={{ background: currentWorld.gradient }}
        tabIndex={0}
        aria-label="Six QRNM workflow worlds stage viewer"
        onPointerDown={onStagePointerDown}
        onPointerMove={onStagePointerMove}
        onPointerUp={onStagePointerRelease}
        onPointerCancel={onStagePointerRelease}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") animateToStage(stageIdx + 1, -1);
          if (e.key === "ArrowLeft") animateToStage(stageIdx - 1, 1);
        }}
      >
        {incomingWorld && (
          <div
            className="stage-bg-incoming"
            style={{
              background: incomingWorld.gradient,
              opacity: swipeProgress,
            }}
            aria-hidden="true"
          />
        )}

        <div
          className="stage-scene current-scene"
          style={
            {
              opacity: 1 - swipeProgress * 0.72,
              "--world-accent": currentWorld.accent,
              "--world-ink": currentWorld.ink,
            } as CSSProperties
          }
        >
          <div
            className="stage-watermark"
            style={{
              color: currentWorld.ink,
              transform: `translate3d(calc(-50% + ${swipeRatio * 75}px), -54%, 0)`,
            }}
            aria-hidden="true"
          >
            {currentWorld.watermark}
          </div>

          <div className="stage-grid">
            <div
              className="stage-left"
              style={{
                transform: `translate3d(${swipeRatio * 90}px, 0, 0)`,
              }}
            >
              <span className="stage-eyebrow" style={{ color: currentWorld.accent }}>
                {currentWorld.eyebrow}
              </span>
              <h2 className="stage-title" style={{ color: currentWorld.ink }}>
                {currentWorld.title}
              </h2>
              <p className="stage-subtitle">{currentWorld.subtitle}</p>
              <p className="stage-desc">{currentWorld.description}</p>
              {data.suppliers.length === 0 && (
                <button
                  type="button"
                  className="btn-primary btn-lg"
                  style={{ background: currentWorld.accent }}
                  onClick={openAddModal}
                >
                  <Plus size={17} /> Add your first supplier
                </button>
              )}
            </div>

            <div
              className="stage-center"
              style={{
                transform: `translate3d(${swipeRatio * 180}px, 0, 0)`,
              }}
            >
              <WorldArtwork
                worldKey={currentWorld.key}
                suppliers={data.suppliers}
                links={data.links}
                workflows={data.workflows}
                selectedSupplier={selectedSupplier}
                savedPulse={savedPulse}
                liveFetchPulse={liveFetchPulse}
                traceActive={traceActive}
                scenario={scenario}
                blocked={simPreview.blocked}
                assessTab={assessTab}
                actionSavedPulse={actionSavedPulse}
              />
            </div>

            <div
              className="stage-right"
              style={{
                transform: `translate3d(${swipeRatio * 110}px, 0, 0)`,
              }}
            >
              <WorldControls
                worldKey={currentWorld.key}
                selectedSupplier={selectedSupplier}
                onSelectSupplier={(sid) => {
                  if (sid === "__open_add__") openAddModal();
                  else setSelectedSupplierId(sid);
                }}
                onSupplierSaved={(sid) => {
                  setSelectedSupplierId(sid);
                  setSavedPulse(true);
                  window.setTimeout(() => setSavedPulse(false), 1800);
                }}
                onLiveFetchPulse={() => {
                  setLiveFetchPulse(true);
                  window.setTimeout(() => setLiveFetchPulse(false), 1500);
                }}
                traceActive={traceActive}
                onToggleTrace={() => setTraceActive((v) => !v)}
                scenario={scenario}
                ready={ready}
                onScenarioChange={handleScenarioChange}
                assessTab={assessTab}
                onAssessTabChange={setAssessTab}
                onActionSaved={() => {
                  setActionSavedPulse(true);
                  window.setTimeout(() => setActionSavedPulse(false), 1800);
                }}
              />
            </div>
          </div>
        </div>

        {incomingWorld && (
          <div
            className="stage-scene incoming-scene"
            style={
              {
                opacity: swipeProgress,
                "--world-accent": incomingWorld.accent,
                "--world-ink": incomingWorld.ink,
              } as CSSProperties
            }
          >
            <div
              className="stage-watermark"
              style={{
                color: incomingWorld.ink,
                transform: `translate3d(calc(-50% + ${(1 - swipeProgress) * -swipeSign * 75}px), -54%, 0)`,
              }}
              aria-hidden="true"
            >
              {incomingWorld.watermark}
            </div>

            <div className="stage-grid">
              <div
                className="stage-left"
                style={{
                  transform: `translate3d(${(1 - swipeProgress) * -swipeSign * 90}px, 0, 0)`,
                }}
              >
                <span className="stage-eyebrow" style={{ color: incomingWorld.accent }}>
                  {incomingWorld.eyebrow}
                </span>
                <h2 className="stage-title" style={{ color: incomingWorld.ink }}>
                  {incomingWorld.title}
                </h2>
                <p className="stage-subtitle">{incomingWorld.subtitle}</p>
                <p className="stage-desc">{incomingWorld.description}</p>
              </div>

              <div
                className="stage-center"
                style={{
                  transform: `translate3d(${(1 - swipeProgress) * -swipeSign * 180}px, 0, 0)`,
                }}
              >
                <WorldArtwork
                  worldKey={incomingWorld.key}
                  suppliers={data.suppliers}
                  links={data.links}
                  workflows={data.workflows}
                  selectedSupplier={selectedSupplier}
                  savedPulse={savedPulse}
                  liveFetchPulse={liveFetchPulse}
                  traceActive={traceActive}
                  scenario={scenario}
                  blocked={simPreview.blocked}
                  assessTab={assessTab}
                  actionSavedPulse={actionSavedPulse}
                />
              </div>

              <div className="stage-right" />
            </div>
          </div>
        )}

        <button
          type="button"
          className="stage-nav-arrow prev"
          aria-label="Previous world"
          onClick={() => animateToStage(stageIdx - 1, 1)}
        >
          <ChevronLeft size={24} />
        </button>
        <button
          type="button"
          className="stage-nav-arrow next"
          aria-label="Next world"
          onClick={() => animateToStage(stageIdx + 1, -1)}
        >
          <ChevronRight size={24} />
        </button>

        <div className="stage-dock-bar">
          <div className="stage-thumbs" role="tablist" aria-label="QRNM worlds">
            {worlds.map((w, idx) => {
              const active = idx === stageIdx;
              return (
                <button
                  key={w.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`${w.step} ${w.label}`}
                  className={`stage-thumb${active ? " active" : ""}`}
                  style={{
                    borderColor: active ? w.accent : undefined,
                    color: active ? w.ink : undefined,
                  }}
                  onClick={() => animateToStage(idx)}
                >
                  <b>{w.step}</b>
                  <span>{w.watermark}</span>
                </button>
              );
            })}
          </div>
          <div className="stage-progress-line">
            <button
              type="button"
              aria-label="Previous world"
              onClick={() => animateToStage(stageIdx - 1, 1)}
            >
              <ArrowLeft size={13} />
            </button>
            <strong>
              {currentWorld.step} / 0{worlds.length}
            </strong>
            <i />
            <small>SWIPE OR DRAG HORIZONTALLY · SCROLL DOWN FOR PIPELINE</small>
            <button
              type="button"
              aria-label="Next world"
              onClick={() => animateToStage(stageIdx + 1, -1)}
            >
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </section>

      {/* ── SCROLL-LINKED PROGRESSION PATHWAY ── */}
      <section className="orange-journey" ref={scrollWrapRef}>
        <svg ref={svgRef} className="orange-scroll-svg" aria-hidden="true">
          <path ref={basePathRef} className="orange-path-base" fill="none" />
          <path ref={trailRef} className="orange-path-trail" fill="none" />
          <g ref={arrowRef} className="orange-scroll-arrow">
            <circle r="11" className="orange-arrow-halo" />
            <path
              d="M -9 -6 L 9 0 L -9 6 L -5 0 Z"
              className="orange-arrow-head"
            />
          </g>
        </svg>

        <div className="orange-sections">
          {worlds.map((w, idx) => {
            const lit = litStage >= idx;
            return (
              <article
                key={w.key}
                className={`orange-section${idx % 2 === 1 ? " right" : ""}${lit ? " lit" : ""}`}
                style={{ "--sec-accent": w.accent } as CSSProperties}
              >
                <div
                  className="orange-marker"
                  ref={(el) => {
                    markerRefs.current[idx] = el;
                  }}
                >
                  <span>{w.step}</span>
                </div>

                <div className="orange-section-art">
                  {w.key === "migrate" ? (
                    <MigrateHexagon
                      scenario={scenario}
                      blocked={simPreview.blocked}
                      active={lit}
                      compact
                    />
                  ) : (
                    <WorldArtwork
                      worldKey={w.key}
                      suppliers={data.suppliers}
                      links={data.links}
                      workflows={data.workflows}
                      selectedSupplier={selectedSupplier}
                      savedPulse={savedPulse}
                      liveFetchPulse={liveFetchPulse}
                      traceActive={traceActive}
                      scenario={scenario}
                      blocked={simPreview.blocked}
                      assessTab={assessTab}
                      actionSavedPulse={actionSavedPulse}
                    />
                  )}
                </div>

                <div className="orange-section-body">
                  <span className="eyebrow" style={{ color: w.accent }}>
                    {w.eyebrow}
                  </span>
                  <h2>{w.title}</h2>
                  <p>{w.description}</p>
                  <WorldControls
                    worldKey={w.key}
                    selectedSupplier={selectedSupplier}
                    onSelectSupplier={(sid) => {
                      if (sid === "__open_add__") openAddModal();
                      else setSelectedSupplierId(sid);
                    }}
                    onSupplierSaved={(sid) => {
                      setSelectedSupplierId(sid);
                      setSavedPulse(true);
                      window.setTimeout(() => setSavedPulse(false), 1800);
                    }}
                    onLiveFetchPulse={() => {
                      setLiveFetchPulse(true);
                      window.setTimeout(() => setLiveFetchPulse(false), 1500);
                    }}
                    traceActive={traceActive}
                    onToggleTrace={() => setTraceActive((v) => !v)}
                    scenario={scenario}
                    ready={ready}
                    onScenarioChange={handleScenarioChange}
                    assessTab={assessTab}
                    onAssessTabChange={setAssessTab}
                    onActionSaved={() => {
                      setActionSavedPulse(true);
                      window.setTimeout(() => setActionSavedPulse(false), 1800);
                    }}
                  />
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ── ACTIVE SUPPLIER REGISTRY ── */}
      {data.suppliers.length > 0 && (
        <section className="ov-quick-roster">
          <div className="ov-roster-head">
            <div>
              <span className="eyebrow">ACTIVE CRYPTOGRAPHIC INVENTORY</span>
              <h2>Mapped supplier ledger</h2>
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigateTo("/network", { kind: "overview-to-network" })}
            >
              Open 3D network <ArrowRight size={15} />
            </button>
          </div>
          <div className="ov-roster-list">
            {portfolioStats.scored.map(({ supplier: sup, assess: a, tone }) => (
              <button
                key={sup.id}
                type="button"
                className="ov-roster-row"
                onClick={() =>
                  navigateTo(`/suppliers/${sup.id}`, {
                    kind: "node-to-supplier",
                    supplierName: sup.name,
                    supplierColor: riskColors[tone],
                  })
                }
              >
                <span
                  className="risk-dot"
                  style={{ background: riskColors[tone] }}
                />
                <div className="ov-roster-name">
                  <strong>{sup.name}</strong>
                  <small>
                    {sup.service}
                    {sup.hostname ? ` · ${sup.hostname}` : ""}
                  </small>
                </div>
                <span className="mono-chip">{sup.algorithm}</span>
                <span className="ov-roster-score">
                  {tone === "Low" ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />}
                  {a.total}/100 ({tone})
                </span>
                <ArrowRight size={15} />
              </button>
            ))}
          </div>
        </section>
      )}
    </AtlasShell>
  );
}
