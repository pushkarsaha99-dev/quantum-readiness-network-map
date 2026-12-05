"use client";
import dynamic from "next/dynamic";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  Handle,
  Position,
  BaseEdge,
  getBezierPath,
  MarkerType,
  type NodeProps,
  type EdgeProps,
  type Node,
  type Edge,
} from "@xyflow/react";
import {
  AlertCircle,
  ArrowRight,
  Box,
  Building2,
  Check,
  GitBranch,
  Layers,
  List,
  Minus,
  Plus,
  RotateCcw,
  Scan,
  Sparkles,
  Trash2,
  Waypoints,
} from "lucide-react";
import {
  assess,
  incomplete,
  level,
  riskColors,
  traceRoutes,
  type Link as LinkEdgeModel,
  type Supplier,
  type Workflow,
} from "../lib/model";
import { AtlasShell } from "./AtlasShell";
import { useWorkspace } from "./WorkspaceProvider";
import { MagneticButton, RiskArcGauge, SpotlightCard } from "./MotionPrimitives";

const NetworkGraph3D = dynamic(
  () => import("./NetworkGraph3D").then((m) => m.NetworkGraph3D),
  {
    ssr: false,
    loading: () => (
      <div className="net-3d-loading">
        <span>Booting Three.js 3D dependency engine…</span>
      </div>
    ),
  },
);

type NodeFaceData = {
  id: string;
  label: string;
  sub: string;
  kind: "supplier" | "workflow";
  selected: boolean;
  connected: boolean;
  dimmed: boolean;
  missing: boolean;
  riskTone: string;
  riskColor: string;
  score: number | null;
  litDelay: number;
  traceSeq: number;
  onSelect: () => void;
};

type CustomNode = Node<NodeFaceData, "atlasNode">;

function AtlasNodeFace({ data }: NodeProps<CustomNode>) {
  const litStyle =
    data.litDelay >= 0 ? { animationDelay: `${data.litDelay}s` } : undefined;
  if (data.kind === "workflow") {
    return (
      <div
        className={`net-node net-workflow${data.dimmed ? " dimmed" : ""}${data.litDelay >= 0 ? " trace-lit" : ""}`}
        style={litStyle}
      >
        <Handle type="target" position={Position.Left} className="net-handle" />
        <Handle type="source" position={Position.Right} className="net-handle" />
        <div
          key={data.litDelay >= 0 ? `wf-${data.traceSeq}` : "wf"}
          className="net-workflow-pill"
          style={litStyle}
        >
          <Layers size={14} />
          <span>{data.label}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`net-node net-supplier${data.selected ? " selected" : ""}${data.dimmed ? " dimmed" : ""}${data.missing ? " missing" : ""}${data.litDelay >= 0 ? " trace-lit" : ""}`}
    >
      <Handle type="target" position={Position.Left} className="net-handle" />
      <Handle type="source" position={Position.Right} className="net-handle" />
      <button
        type="button"
        data-grip={data.id}
        className="net-node-btn nodrag nopan"
        onClick={data.onSelect}
        aria-pressed={data.selected}
        aria-label={`Select ${data.label}`}
      >
        <span
          key={data.litDelay >= 0 ? `ring-${data.traceSeq}` : "ring"}
          className="net-node-orb"
          style={{
            borderColor: data.selected ? "#5eead4" : data.riskColor,
            ...litStyle,
          }}
        >
          <Building2 size={20} strokeWidth={1.7} />
          <i
            className="net-risk-dot"
            style={{ background: data.riskColor }}
            title={`Risk: ${data.riskTone}`}
          />
        </span>
        <strong className="net-node-label">{data.label}</strong>
        <small className="net-node-sub">
          {data.score !== null ? `${data.riskTone} · ${data.score}` : data.sub}
        </small>
      </button>
    </div>
  );
}

type EdgeFaceData = {
  label: string;
  active: boolean;
  dimmed: boolean;
  tracing: boolean;
  hop: number;
  traceSeq: number;
  reducedMotion: boolean;
  justSaved: boolean;
};

function AtlasEdgeFace(props: EdgeProps) {
  const d = (props.data || {}) as EdgeFaceData;
  const [path, labelX, labelY] = getBezierPath({
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    targetX: props.targetX,
    targetY: props.targetY,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    curvature: 0.3,
  });

  const delay = 0.14 + (d.hop || 0) * 0.88;

  return (
    <g
      className={`net-edge${d.active ? " active" : ""}${d.dimmed ? " dimmed" : ""}${d.justSaved ? " newly-saved" : ""}`}
    >
      <title>{d.label}</title>
      {d.active && (
        <path
          d={path}
          fill="none"
          stroke={d.tracing ? "#fbbf24" : "#5eead4"}
          strokeWidth={7}
          strokeOpacity={0.14}
        />
      )}
      <BaseEdge
        id={props.id}
        path={path}
        markerEnd={props.markerEnd}
        style={{
          stroke: d.tracing && d.active
            ? "#f59e0b"
            : d.active
              ? "#5eead4"
              : "#4b646b",
          strokeWidth: d.active ? 2.4 : 1.4,
        }}
      />
      {(d.active || d.tracing) && (
        <text
          x={labelX}
          y={labelY - 8}
          textAnchor="middle"
          className="net-edge-label"
        >
          {d.label.length > 34 ? d.label.slice(0, 32) + "…" : d.label}
        </text>
      )}
      {d.tracing && d.active && !d.reducedMotion && (
        <g
          key={`flight-${d.traceSeq}`}
          className="net-trace-packet"
          style={{ animationDelay: `${delay}s` }}
        >
          <path
            d={path}
            fill="none"
            pathLength={100}
            stroke="#fbbf24"
            strokeWidth={5}
            strokeOpacity={0.45}
            strokeLinecap="round"
          />
          <path
            d={path}
            fill="none"
            pathLength={100}
            stroke="#fff7ed"
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        </g>
      )}
    </g>
  );
}

const nodeTypes = { atlasNode: AtlasNodeFace };
const edgeTypes = { atlasEdge: AtlasEdgeFace };

function computePositions(
  suppliers: Supplier[],
  workflows: Workflow[],
  links: LinkEdgeModel[],
  compact: boolean,
): Record<string, { x: number; y: number }> {
  const pos: Record<string, { x: number; y: number }> = {};
  const w = compact ? 380 : 900;
  const h = compact ? 520 : 460;

  const inDegree = new Map<string, number>();
  suppliers.forEach((s) => inDegree.set(s.id, 0));
  links.forEach((l) => {
    if (inDegree.has(l.to)) {
      inDegree.set(l.to, (inDegree.get(l.to) || 0) + 1);
    }
  });

  const depth = new Map<string, number>();
  const q: string[] = [];
  suppliers.forEach((s) => {
    if ((inDegree.get(s.id) || 0) === 0) {
      depth.set(s.id, 0);
      q.push(s.id);
    }
  });
  for (let i = 0; i < q.length; i++) {
    const curr = q[i];
    const d = depth.get(curr) || 0;
    links
      .filter((l) => l.from === curr)
      .forEach((l) => {
        if (suppliers.some((s) => s.id === l.to)) {
          const nextD = Math.max(depth.get(l.to) || 0, d + 1);
          if (nextD <= suppliers.length) {
            depth.set(l.to, nextD);
            q.push(l.to);
          }
        }
      });
  }
  suppliers.forEach((s) => {
    if (!depth.has(s.id)) depth.set(s.id, 0);
  });

  const maxSupDepth = Math.max(0, ...Array.from(depth.values()));
  const totalCols = maxSupDepth + (workflows.length > 0 ? 2 : 1);

  const colGroups = new Map<number, Supplier[]>();
  suppliers.forEach((s) => {
    const col = depth.get(s.id) || 0;
    const list = colGroups.get(col) || [];
    list.push(s);
    colGroups.set(col, list);
  });

  colGroups.forEach((list, col) => {
    list.forEach((s, idx) => {
      if (compact) {
        const x = 90 + (idx % 2) * 190;
        const y = 78 + col * 140 + Math.floor(idx / 2) * 95;
        pos[s.id] = { x, y };
      } else {
        const x =
          suppliers.length === 1 && workflows.length === 0
            ? w * 0.5
            : 135 + (col * (w - 270)) / Math.max(1, totalCols - 1);
        const y = ((idx + 1) * h) / (list.length + 1);
        pos[s.id] = { x, y };
      }
    });
  });

  workflows.forEach((wf, idx) => {
    if (compact) {
      pos[wf.id] = {
        x: workflows.length === 1 ? 190 : 95 + (idx % 2) * 190,
        y: Math.max(320, h - 90 + Math.floor(idx / 2) * 58),
      };
    } else {
      pos[wf.id] = {
        x: w - 135,
        y: ((idx + 1) * h) / (workflows.length + 1),
      };
    }
  });

  return pos;
}

function NetworkGraph2D({
  suppliers,
  workflows,
  links,
  selectedId,
  filterTone,
  onSelect,
  tracing,
  traceSeq,
  highlightLinkId,
  reducedMotion,
}: {
  suppliers: Supplier[];
  workflows: Workflow[];
  links: LinkEdgeModel[];
  selectedId: string;
  filterTone: string;
  onSelect: (id: string) => void;
  tracing: boolean;
  traceSeq: number;
  highlightLinkId: string;
  reducedMotion: boolean;
}) {
  const flow = useReactFlow();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  const [pull, setPull] = useState({ id: "", x: 0, y: 0 });
  const pullRef = useRef({ id: "", x: 0, y: 0 });
  const gripRef = useRef<{
    pointer: number;
    id: string;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const springRaf = useRef(0);
  const suppressClick = useRef(false);

  useEffect(() => () => cancelAnimationFrame(springRaf.current), []);

  function updatePull(next: { id: string; x: number; y: number }) {
    pullRef.current = next;
    setPull(next);
  }

  function onPointerDownCapture(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || gripRef.current) return;
    const btn = (e.target as Element).closest<HTMLElement>("[data-grip]");
    if (!btn) return;
    const id = btn.dataset.grip!;
    cancelAnimationFrame(springRaf.current);
    suppressClick.current = false;
    gripRef.current = {
      pointer: e.pointerId,
      id,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
    btn.setPointerCapture(e.pointerId);
    updatePull({ id, x: 0, y: 0 });
  }

  function onPointerMoveCapture(e: React.PointerEvent<HTMLDivElement>) {
    const g = gripRef.current;
    if (!g || g.pointer !== e.pointerId) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.moved && Math.hypot(dx, dy) < 4) return;
    g.moved = true;
    const z = flow.getZoom() || 1;
    updatePull({
      id: g.id,
      x: 120 * Math.tanh(dx / z / 120),
      y: 90 * Math.tanh(dy / z / 90),
    });
  }

  function onPointerRelease(e: React.PointerEvent<HTMLDivElement>) {
    const g = gripRef.current;
    if (!g || g.pointer !== e.pointerId) return;
    suppressClick.current = g.moved;
    gripRef.current = null;
    const snap = pullRef.current;
    if (reducedMotion || Math.hypot(snap.x, snap.y) < 1) {
      updatePull({ id: "", x: 0, y: 0 });
      return;
    }
    const startTime = performance.now();
    function step(now: number) {
      const t = (now - startTime) / 1000;
      if (t >= 0.72) {
        updatePull({ id: "", x: 0, y: 0 });
        return;
      }
      const k =
        Math.exp(-8.2 * t) * (Math.cos(13 * t) + (8.2 / 13) * Math.sin(13 * t));
      updatePull({ id: snap.id, x: snap.x * k, y: snap.y * k });
      springRaf.current = requestAnimationFrame(step);
    }
    springRaf.current = requestAnimationFrame(step);
  }

  function onClickCapture(e: React.MouseEvent<HTMLDivElement>) {
    if (suppressClick.current && e.detail > 0) {
      suppressClick.current = false;
      e.stopPropagation();
      e.preventDefault();
    }
  }

  const basePositions = useMemo(
    () => computePositions(suppliers, workflows, links, compact),
    [suppliers, workflows, links, compact],
  );

  const activeTrace = useMemo(
    () =>
      selectedId
        ? traceRoutes(selectedId, links, workflows)
        : { paths: [], workflows: [], edges: [] },
    [selectedId, links, workflows],
  );

  const connectedNodes = useMemo(() => {
    const set = new Set<string>();
    if (!selectedId) return set;
    set.add(selectedId);
    activeTrace.paths.flat().forEach((n) => set.add(n));
    links.forEach((l) => {
      if (l.from === selectedId || l.to === selectedId) {
        set.add(l.from);
        set.add(l.to);
      }
    });
    return set;
  }, [selectedId, activeTrace, links]);

  const activeEdgeIds = useMemo(() => {
    if (!selectedId) return new Set<string>();
    if (tracing) return new Set(activeTrace.edges.map((e) => e.id));
    return new Set(
      links
        .filter((l) => l.from === selectedId || l.to === selectedId)
        .map((l) => l.id),
    );
  }, [selectedId, tracing, activeTrace, links]);

  const dragNeighbors = useMemo(() => {
    if (!pull.id) return new Set<string>();
    const set = new Set<string>();
    links.forEach((l) => {
      if (l.from === pull.id) set.add(l.to);
      if (l.to === pull.id) set.add(l.from);
    });
    return set;
  }, [pull.id, links]);

  const nodes: CustomNode[] = [
    ...suppliers.map((s) => {
      const a = assess(s, links, workflows);
      const tone =
        s.algorithm.toLowerCase() === "unknown" ? "Unknown" : level(a.total);
      const matchesFilter = filterTone === "All" || tone === filterTone;
      const base = basePositions[s.id] || { x: 200, y: 200 };
      const weight =
        pull.id === s.id ? 1 : dragNeighbors.has(s.id) ? 0.22 : 0;
      const depth =
        tracing && selectedId
          ? activeTrace.paths.find((p) => p.includes(s.id))?.indexOf(s.id) ?? -1
          : -1;
      return {
        id: s.id,
        type: "atlasNode" as const,
        position: {
          x: base.x + pull.x * weight,
          y: base.y + pull.y * weight,
        },
        data: {
          id: s.id,
          label: s.name,
          sub: s.service,
          kind: "supplier" as const,
          selected: s.id === selectedId,
          connected: connectedNodes.has(s.id),
          dimmed: !matchesFilter || (Boolean(selectedId) && !connectedNodes.has(s.id)),
          missing: incomplete(s),
          riskTone: tone,
          riskColor: riskColors[tone],
          score: a.total,
          litDelay: depth >= 0 ? depth * 0.88 : -1,
          traceSeq,
          onSelect: () => onSelect(s.id),
        },
        draggable: false,
        zIndex: pull.id === s.id ? 10 : s.id === selectedId ? 5 : 1,
      };
    }),
    ...workflows.map((wf) => {
      const base = basePositions[wf.id] || { x: 740, y: 220 };
      const weight = dragNeighbors.has(wf.id) ? 0.16 : 0;
      const depth =
        tracing && selectedId
          ? activeTrace.paths.find((p) => p.includes(wf.id))?.indexOf(wf.id) ?? -1
          : -1;
      return {
        id: wf.id,
        type: "atlasNode" as const,
        position: {
          x: base.x + pull.x * weight,
          y: base.y + pull.y * weight,
        },
        data: {
          id: wf.id,
          label: wf.name,
          sub: wf.description || "Business workflow",
          kind: "workflow" as const,
          selected: false,
          connected: connectedNodes.has(wf.id),
          dimmed: Boolean(selectedId) && !connectedNodes.has(wf.id),
          missing: false,
          riskTone: "Workflow",
          riskColor: "#5eead4",
          score: null,
          litDelay: depth >= 0 ? 0.14 + (depth - 1) * 0.88 + 0.7 : -1,
          traceSeq,
          onSelect: () => {},
        },
        draggable: false,
      };
    }),
  ];

  const edges: Edge[] = links.map((l) => {
    const active = activeEdgeIds.has(l.id);
    const route = activeTrace.paths.find((p) =>
      p.some((nid, idx) => nid === l.from && p[idx + 1] === l.to),
    );
    const hop = route ? Math.max(0, route.indexOf(l.from)) : 0;
    return {
      id: l.id,
      source: l.from,
      target: l.to,
      type: "atlasEdge",
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 14,
        height: 14,
        color: tracing && active ? "#f59e0b" : active ? "#5eead4" : "#567078",
      },
      data: {
        label: l.label,
        active,
        dimmed: Boolean(selectedId) && !active,
        tracing,
        hop,
        traceSeq,
        reducedMotion,
        justSaved: l.id === highlightLinkId,
      },
    };
  });

  function fit() {
    const el = wrapRef.current;
    if (!el || !el.clientWidth || !el.clientHeight) return;
    const width = compact ? 380 : 900;
    const height = compact ? 520 : 460;
    const z = Math.min(el.clientWidth / width, el.clientHeight / height, 1.15);
    void flow.setViewport({
      x: (el.clientWidth - width * z) / 2,
      y: (el.clientHeight - height * z) / 2,
      zoom: z,
    });
  }

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let rafId = 0;
    const onResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (!el.clientWidth) return;
        setCompact(el.clientWidth < 540);
        fit();
      });
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);
    onResize();
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [suppliers.length, workflows.length, links.length]);

  return (
    <div
      ref={wrapRef}
      className={`net-canvas-wrap${pull.id ? " pulling" : ""}${tracing ? " tracing" : ""}`}
      onPointerDownCapture={onPointerDownCapture}
      onPointerMoveCapture={onPointerMoveCapture}
      onPointerUpCapture={onPointerRelease}
      onPointerCancelCapture={onPointerRelease}
      onLostPointerCapture={onPointerRelease}
      onClickCapture={onClickCapture}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodeOrigin={[0.5, 0.5]}
        minZoom={0.25}
        maxZoom={2.2}
        panOnDrag
        zoomOnScroll={false}
        nodesConnectable={false}
        elementsSelectable={false}
        proOptions={{ hideAttribution: true }}
      />
      <div className="net-tools">
        <button
          type="button"
          title="Zoom out"
          onClick={() => flow.zoomOut({ duration: 150 })}
        >
          <Minus size={15} />
        </button>
        <button
          type="button"
          title="Zoom in"
          onClick={() => flow.zoomIn({ duration: 150 })}
        >
          <Plus size={15} />
        </button>
        <button type="button" title="Fit network" onClick={fit}>
          <Scan size={15} />
        </button>
      </div>
    </div>
  );
}

export function NetworkPage() {
  const {
    data,
    setData,
    navigateTo,
    openAddModal,
    reducedMotion,
    highlightNodeId,
    highlightLinkId,
    setHighlightLinkId,
  } = useWorkspace();

  const [selectedId, setSelectedId] = useState("");
  const [tracing, setTracing] = useState(false);
  const [traceSeq, setTraceSeq] = useState(0);
  const [viewMode, setViewMode] = useState<"3d" | "2d">("3d");
  const [mobileView, setMobileView] = useState<"map" | "list">("map");
  const [filterTone, setFilterTone] = useState("All");

  // Add dependency inline form state
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [targetChoice, setTargetChoice] = useState("");
  const [newWorkflowName, setNewWorkflowName] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [linkPhase, setLinkPhase] = useState<
    "idle" | "saving" | "success" | "error"
  >("idle");
  const [linkErr, setLinkErr] = useState("");

  useEffect(() => {
    if (highlightNodeId && data.suppliers.some((s) => s.id === highlightNodeId)) {
      setSelectedId(highlightNodeId);
    } else if (!selectedId && data.suppliers.length > 0) {
      setSelectedId(data.suppliers[0].id);
    } else if (
      selectedId &&
      !data.suppliers.some((s) => s.id === selectedId)
    ) {
      setSelectedId(data.suppliers[0]?.id || "");
    }
  }, [data.suppliers, highlightNodeId, selectedId]);

  const selected = data.suppliers.find((s) => s.id === selectedId) || null;
  const selectedAssess = selected
    ? assess(selected, data.links, data.workflows)
    : null;
  const selectedTrace = selected
    ? traceRoutes(selected.id, data.links, data.workflows)
    : null;

  const selectedTone =
    selected && selectedAssess
      ? selected.algorithm.toLowerCase() === "unknown"
        ? "Unknown"
        : level(selectedAssess.total)
      : "Unknown";

  function handleTrace() {
    setTracing(true);
    setTraceSeq((v) => v + 1);
  }

  async function submitLink(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setLinkErr("");
    setLinkPhase("saving");
    try {
      const isNewWorkflow = targetChoice === "__new_workflow__";
      const res = await fetch("/api/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: selected.id,
          to: isNewWorkflow ? "" : targetChoice,
          newWorkflowName: isNewWorkflow ? newWorkflowName : "",
          label: linkLabel,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save dependency.");
      setData(json.workspace);
      if (json.link?.id) setHighlightLinkId(json.link.id);
      setLinkPhase("success");
      window.setTimeout(() => {
        setShowLinkForm(false);
        setTargetChoice("");
        setNewWorkflowName("");
        setLinkLabel("");
        setLinkPhase("idle");
      }, 480);
    } catch (err) {
      setLinkPhase("error");
      setLinkErr(
        err instanceof Error ? err.message : "Could not save dependency.",
      );
    }
  }

  async function removeLink(linkId: string) {
    const res = await fetch(`/api/links?id=${encodeURIComponent(linkId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const json = await res.json();
      setData(json.workspace);
    }
  }

  return (
    <AtlasShell mood="network">
      <section className="net-page">
        <div className="net-topbar">
          <div>
            <span className="eyebrow">QUANTUM DEPENDENCY ATLAS</span>
            <h1>3D supplier topology</h1>
          </div>

          <div className="net-topbar-controls">
            {/* Risk Filter Dock */}
            <div className="net-filter-pills" role="group" aria-label="Filter nodes by readiness band">
              {[
                { key: "All", label: "All", dot: "#94a3b8" },
                { key: "High", label: "Vulnerable", dot: riskColors.High },
                { key: "Moderate", label: "Partial", dot: riskColors.Moderate },
                { key: "Low", label: "Ready", dot: riskColors.Low },
                { key: "Unknown", label: "Unknown", dot: riskColors.Unknown },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={filterTone === f.key}
                  onClick={() => setFilterTone(f.key)}
                >
                  <i style={{ background: f.dot }} />
                  {f.label}
                </button>
              ))}
            </div>

            {data.suppliers.length > 0 && (
              <div className="net-view-switch" role="group" aria-label="Visualization mode">
                <button
                  type="button"
                  aria-pressed={viewMode === "3d"}
                  onClick={() => setViewMode("3d")}
                >
                  <Box size={14} /> 3D Spatial
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "2d"}
                  onClick={() => setViewMode("2d")}
                >
                  <Waypoints size={14} /> 2D Flow
                </button>
              </div>
            )}

            {data.suppliers.length > 0 && (
              <div className="net-mobile-tabs">
                <button
                  type="button"
                  aria-pressed={mobileView === "map"}
                  onClick={() => setMobileView("map")}
                >
                  <Waypoints size={14} /> Map
                </button>
                <button
                  type="button"
                  aria-pressed={mobileView === "list"}
                  onClick={() => setMobileView("list")}
                >
                  <List size={14} /> List
                </button>
              </div>
            )}
          </div>
        </div>

        {data.suppliers.length === 0 ? (
          <SpotlightCard className="net-empty">
            <Waypoints size={30} />
            <h2>No suppliers mapped yet</h2>
            <p>
              Add your first supplier and connect it to downstream suppliers or
              business workflows to launch the interactive 3D cryptographic graph.
            </p>
            <MagneticButton
              type="button"
              className="btn-primary btn-lg"
              onClick={openAddModal}
            >
              <Plus size={17} />
              Add your first supplier
            </MagneticButton>
          </SpotlightCard>
        ) : (
          <div className={`net-stage view-${mobileView}`}>
            <SpotlightCard className="net-canvas-panel">
              {viewMode === "3d" ? (
                <NetworkGraph3D
                  suppliers={data.suppliers}
                  workflows={data.workflows}
                  links={data.links}
                  selectedId={selected?.id || ""}
                  filterTone={filterTone}
                  onSelect={(id) => {
                    setSelectedId(id);
                    setTracing(false);
                  }}
                  tracing={tracing}
                  traceSeq={traceSeq}
                  reducedMotion={reducedMotion}
                />
              ) : (
                <ReactFlowProvider>
                  <NetworkGraph2D
                    suppliers={data.suppliers}
                    workflows={data.workflows}
                    links={data.links}
                    selectedId={selected?.id || ""}
                    filterTone={filterTone}
                    onSelect={(id) => {
                      setSelectedId(id);
                      setTracing(false);
                    }}
                    tracing={tracing}
                    traceSeq={traceSeq}
                    highlightLinkId={highlightLinkId}
                    reducedMotion={reducedMotion}
                  />
                </ReactFlowProvider>
              )}

              <div className="net-canvas-footer">
                <span>
                  {data.suppliers.length} supplier
                  {data.suppliers.length === 1 ? "" : "s"} ·{" "}
                  {data.links.length} link{data.links.length === 1 ? "" : "s"} ·{" "}
                  {data.workflows.length} workflow
                  {data.workflows.length === 1 ? "" : "s"}
                </span>
                <span>
                  {viewMode === "3d"
                    ? "Orbit, scroll-zoom & click any 3D node to focus"
                    : "Drag nodes to test spring tension · tap to inspect"}
                </span>
              </div>
            </SpotlightCard>

            {/* Supplier directory strip (mobile tab / compact list) */}
            <div className="net-list-view">
              <h3>Suppliers in network</h3>
              {data.suppliers.map((sup) => {
                const a = assess(sup, data.links, data.workflows);
                const t =
                  sup.algorithm.toLowerCase() === "unknown"
                    ? "Unknown"
                    : level(a.total);
                return (
                  <button
                    key={sup.id}
                    type="button"
                    className={`net-list-row${sup.id === selected?.id ? " active" : ""}`}
                    onClick={() => {
                      setSelectedId(sup.id);
                      setTracing(false);
                      setMobileView("map");
                    }}
                  >
                    <span
                      className="risk-dot"
                      style={{ background: riskColors[t] }}
                    />
                    <div>
                      <strong>{sup.name}</strong>
                      <small>{sup.service}</small>
                    </div>
                    <span className="net-list-score">
                      {a.total}/100 ({t})
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Palantir-inspired Supplier Telemetry Rail */}
            {selected && selectedAssess && selectedTrace && (
              <aside className="net-detail" aria-label="Selected supplier details">
                <div className="net-detail-head">
                  <span
                    className="risk-pill"
                    style={{
                      borderColor: riskColors[selectedTone],
                      color: riskColors[selectedTone],
                    }}
                  >
                    <i style={{ background: riskColors[selectedTone] }} />
                    {selectedTone} · {selectedAssess.total}/100
                  </span>
                  <span className="mono-chip">
                    Confidence {selectedAssess.confidence}%
                  </span>
                </div>

                <h2>{selected.name}</h2>
                <p className="net-detail-service">
                  {selected.service}
                  {selected.hostname ? ` · ${selected.hostname}` : ""}
                </p>

                <div className="net-detail-gauge">
                  <RiskArcGauge
                    score={selectedAssess.total}
                    tone={selectedTone}
                    label="Modeled exposure"
                    size={156}
                  />
                  <div className="net-detail-facts">
                    <div>
                      <span>ALGORITHM</span>
                      <code>{selected.algorithm}</code>
                    </div>
                    <div>
                      <span>READINESS</span>
                      <b>
                        {selectedAssess.readinessKnown
                          ? `${selectedAssess.readiness}%`
                          : "Unknown"}
                      </b>
                    </div>
                    <div>
                      <span>EVIDENCE ITEMS</span>
                      <b>{selected.evidence.length}</b>
                    </div>
                  </div>
                </div>

                <div className="net-trace-controls">
                  <button
                    type="button"
                    className="btn-amber"
                    onClick={handleTrace}
                  >
                    {!tracing ? <GitBranch size={15} /> : <RotateCcw size={15} />}
                    {!tracing ? "Trace impact" : "Replay propagation"}
                  </button>

                  <MagneticButton
                    type="button"
                    className="btn-primary"
                    onClick={() =>
                      navigateTo(`/suppliers/${selected.id}`, {
                        kind: "node-to-supplier",
                        supplierName: selected.name,
                        supplierColor: riskColors[selectedTone],
                      })
                    }
                  >
                    Open assessment
                    <ArrowRight size={15} />
                  </MagneticButton>
                </div>

                <div className="net-trace-summary">
                  <h4>Affected workflows ({selectedTrace.workflows.length})</h4>
                  {selectedTrace.workflows.length > 0 ? (
                    <div className="net-wf-chips">
                      {selectedTrace.workflows.map((wf) => (
                        <span key={wf.id} className="wf-chip">
                          <Layers size={12} /> {wf.name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="net-no-wf">
                      <p>
                        No workflows are linked downstream of {selected.name} yet.
                      </p>
                      <button
                        type="button"
                        className="mini-link"
                        onClick={() => {
                          setShowLinkForm(true);
                          setTargetChoice("__new_workflow__");
                        }}
                      >
                        + Add a workflow dependency
                      </button>
                    </div>
                  )}

                  {selectedTrace.edges.length > 0 && (
                    <ul className="net-edge-list">
                      {selectedTrace.edges.map((e) => (
                        <li key={e.id}>
                          <span>{e.label}</span>
                          <button
                            type="button"
                            title="Remove dependency"
                            onClick={() => removeLink(e.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="net-link-box">
                  {!showLinkForm ? (
                    <button
                      type="button"
                      className="btn-ghost full"
                      onClick={() => setShowLinkForm(true)}
                    >
                      <Plus size={15} />
                      Add dependency from {selected.name}
                    </button>
                  ) : (
                    <form className="net-link-form" onSubmit={submitLink}>
                      <h4>Connect {selected.name} downstream</h4>
                      <label>
                        Target supplier or workflow
                        <select
                          required
                          value={targetChoice}
                          onChange={(e) => setTargetChoice(e.target.value)}
                        >
                          <option value="">Select destination…</option>
                          <option value="__new_workflow__">
                            + Create new business workflow
                          </option>
                          {data.workflows.map((w) => (
                            <option key={w.id} value={w.id}>
                              Workflow: {w.name}
                            </option>
                          ))}
                          {data.suppliers
                            .filter((sup) => sup.id !== selected.id)
                            .map((sup) => (
                              <option key={sup.id} value={sup.id}>
                                Supplier: {sup.name}
                              </option>
                            ))}
                        </select>
                      </label>

                      {targetChoice === "__new_workflow__" && (
                        <label>
                          New workflow name
                          <input
                            required
                            value={newWorkflowName}
                            onChange={(e) => setNewWorkflowName(e.target.value)}
                            placeholder="e.g. Warehouse Release"
                          />
                        </label>
                      )}

                      <label>
                        What does this link carry?
                        <input
                          required
                          value={linkLabel}
                          onChange={(e) => setLinkLabel(e.target.value)}
                          placeholder="e.g. Signs shipment manifests"
                        />
                      </label>

                      {linkPhase !== "idle" && (
                        <div className={`submission-beam phase-${linkPhase}`}>
                          <div className="beam-track">
                            <span className="beam-pulse" />
                          </div>
                          <div className="beam-status">
                            {linkPhase === "success" ? (
                              <Check size={14} />
                            ) : linkPhase === "error" ? (
                              <AlertCircle size={14} />
                            ) : (
                              <Sparkles size={14} />
                            )}
                            <span>
                              {linkPhase === "error"
                                ? linkErr
                                : linkPhase === "success"
                                  ? "Connection added"
                                  : "Saving dependency…"}
                            </span>
                          </div>
                        </div>
                      )}

                      <div className="net-link-actions">
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => {
                            setShowLinkForm(false);
                            setLinkPhase("idle");
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn-primary"
                          disabled={linkPhase === "saving"}
                        >
                          {linkPhase === "saving"
                            ? "Saving…"
                            : linkPhase === "error"
                              ? "Retry"
                              : "Save link"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </aside>
            )}
          </div>
        )}
      </section>
    </AtlasShell>
  );
}
