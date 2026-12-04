"use client";
import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  GitBranch,
  Globe,
  Layers,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import {
  assess,
  factorNames,
  level,
  rehearse,
  riskColors,
  scenarioNames,
  traceRoutes,
  weights,
  type Scenario,
  type Supplier,
} from "../lib/model";
import { useWorkspace } from "./WorkspaceProvider";
import type { WorldKey } from "./WorldArtwork";

export function WorldControls({
  worldKey,
  selectedSupplier,
  onSelectSupplier,
  onSupplierSaved,
  onLiveFetchPulse,
  traceActive,
  onToggleTrace,
  scenario,
  ready,
  onScenarioChange,
  assessTab,
  onAssessTabChange,
  onActionSaved,
}: {
  worldKey: WorldKey;
  selectedSupplier: Supplier | null;
  onSelectSupplier: (id: string) => void;
  onSupplierSaved: (id: string) => void;
  onLiveFetchPulse: () => void;
  traceActive: boolean;
  onToggleTrace: () => void;
  scenario: Scenario;
  ready: boolean;
  onScenarioChange: (sc: Scenario, rd: boolean) => void;
  assessTab: "Risk" | "Readiness" | "Confidence";
  onAssessTabChange: (t: "Risk" | "Readiness" | "Confidence") => void;
  onActionSaved: (actionId: string) => void;
}) {
  const { data, setData, navigateTo } = useWorkspace();

  // 01 Add Supplier inline form
  const [supName, setSupName] = useState("");
  const [supService, setSupService] = useState("");
  const [supHost, setSupHost] = useState("");
  const [supWf, setSupWf] = useState("");
  const [supPhase, setSupPhase] = useState<
    "idle" | "saving" | "success" | "error"
  >("idle");
  const [supErr, setSupErr] = useState("");

  // 02 Live TLS Fetch
  const [hostOverride, setHostOverride] = useState<string | null>(null);
  const [fetchPhase, setFetchPhase] = useState<
    "idle" | "fetching" | "fresh" | "unavailable" | "unconfigured"
  >("idle");
  const [fetchErr, setFetchErr] = useState("");

  // 06 Action Plan inline form
  const [actReason, setActReason] = useState("");
  const [actPriority, setActPriority] = useState("High");
  const [actPhase, setActPhase] = useState<
    "idle" | "saving" | "success" | "error"
  >("idle");
  const [actErr, setActErr] = useState("");
  const [recentActionId, setRecentActionId] = useState("");

  async function saveQuickSupplier(e: FormEvent) {
    e.preventDefault();
    setSupErr("");
    setSupPhase("saving");
    try {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: supName,
          service: supService,
          hostname: supHost,
          workflowNames: supWf.trim() ? [supWf.trim()] : [],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save supplier.");
      setData(json.workspace);
      setSupPhase("success");
      setSupName("");
      setSupService("");
      setSupHost("");
      setSupWf("");
      onSupplierSaved(json.supplier.id);
      window.setTimeout(() => setSupPhase("idle"), 1600);
    } catch (err) {
      setSupPhase("error");
      setSupErr(err instanceof Error ? err.message : "Failed to save.");
    }
  }

  async function runLiveFetch(e: FormEvent) {
    e.preventDefault();
    if (!selectedSupplier) return;
    const host = (
      hostOverride !== null ? hostOverride : selectedSupplier.hostname
    ).trim();
    if (!host) {
      setFetchPhase("unconfigured");
      setFetchErr("Enter a public hostname first (e.g. example.com).");
      return;
    }
    setFetchErr("");
    setFetchPhase("fetching");
    try {
      const res = await fetch("/api/evidence/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ supplierId: selectedSupplier.id, hostname: host }),
      });
      const json = await res.json();
      if (json.workspace) setData(json.workspace);
      if (!res.ok || !json.ok) {
        setFetchPhase(
          json.state === "unconfigured" ? "unconfigured" : "unavailable",
        );
        setFetchErr(json.error || "Live fetch failed.");
        return;
      }
      setFetchPhase("fresh");
      setHostOverride(null);
      onLiveFetchPulse();
    } catch (err) {
      setFetchPhase("unavailable");
      setFetchErr(err instanceof Error ? err.message : "Network error.");
    }
  }

  async function saveQuickAction(e: FormEvent) {
    e.preventDefault();
    if (!selectedSupplier) return;
    setActErr("");
    setActPhase("saving");
    try {
      const res = await fetch("/api/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId: selectedSupplier.id,
          service: selectedSupplier.service,
          kind: "Migration task",
          priority: actPriority,
          reason: actReason,
          gap: selectedSupplier.question,
          owner: "Security & Procurement",
          status: "Open",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save action.");
      setData(json.workspace);
      setActPhase("success");
      setActReason("");
      if (json.action?.id) {
        setRecentActionId(json.action.id);
        onActionSaved(json.action.id);
      }
      window.setTimeout(() => setActPhase("idle"), 1600);
    } catch (err) {
      setActPhase("error");
      setActErr(err instanceof Error ? err.message : "Could not save action.");
    }
  }

  // Supplier selector helper for stages 02-06
  const supplierPicker = data.suppliers.length > 0 && (
    <label className="ctrl-select">
      <span>Active supplier</span>
      <select
        value={selectedSupplier?.id || ""}
        onChange={(e) => {
          setHostOverride(null);
          onSelectSupplier(e.target.value);
        }}
      >
        {data.suppliers.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} ({s.service})
          </option>
        ))}
      </select>
    </label>
  );

  // 01 / Add Supplier
  if (worldKey === "supplier") {
    return (
      <div className="world-ctrl-panel">
        <div className="ctrl-head">
          <span className="eyebrow">SUPPLIER INTAKE</span>
          <small>{data.suppliers.length} in atlas</small>
        </div>
        <form className="ctrl-form" onSubmit={saveQuickSupplier}>
          <label>
            Supplier name *
            <input
              required
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              placeholder="e.g. Meridian Freight"
            />
          </label>
          <label>
            Assessed service *
            <input
              required
              value={supService}
              onChange={(e) => setSupService(e.target.value)}
              placeholder="e.g. Shipment manifest signing"
            />
          </label>
          <div className="ctrl-row-2">
            <label>
              Public hostname
              <input
                value={supHost}
                onChange={(e) => setSupHost(e.target.value)}
                placeholder="example.com"
              />
            </label>
            <label>
              Workflow
              <input
                value={supWf}
                onChange={(e) => setSupWf(e.target.value)}
                placeholder="Customs Clearance"
              />
            </label>
          </div>
          {supPhase !== "idle" && (
            <div className={`ctrl-status ${supPhase}`} role="status">
              {supPhase === "success" ? <Check size={14} /> : supPhase === "error" ? <AlertCircle size={14} /> : <Sparkles size={14} />}
              <span>
                {supPhase === "error"
                  ? supErr
                  : supPhase === "success"
                    ? "Supplier saved & linked to network"
                    : "Saving supplier…"}
              </span>
            </div>
          )}
          <button
            type="submit"
            className="btn-primary full"
            disabled={supPhase === "saving"}
          >
            <Plus size={15} />
            {supPhase === "saving" ? "Saving…" : "Save supplier"}
          </button>
        </form>
      </div>
    );
  }

  // Empty guard for stages 02-06
  if (!selectedSupplier) {
    return (
      <div className="world-ctrl-panel">
        <div className="ctrl-head">
          <span className="eyebrow">EMPTY WORKSPACE</span>
        </div>
        <p className="ctrl-empty-note">
          No suppliers added yet. Add your first supplier in Stage 01 to unlock
          live certificate checks, dependency tracing, and migration rehearsal.
        </p>
        <button
          type="button"
          className="btn-primary full"
          onClick={() => onSelectSupplier("__open_add__")}
        >
          <Plus size={15} /> Add your first supplier
        </button>
      </div>
    );
  }

  // 02 / Collect Evidence
  if (worldKey === "evidence") {
    const activeHost =
      hostOverride !== null ? hostOverride : selectedSupplier.hostname;
    const latestLive = selectedSupplier.evidence.find(
      (ev) => ev.status === "Live observation" && ev.liveMeta,
    )?.liveMeta;

    return (
      <div className="world-ctrl-panel">
        <div className="ctrl-head">
          <span className="eyebrow">LIVE TLS INSPECTOR</span>
          <small>{selectedSupplier.evidence.length} records</small>
        </div>
        {supplierPicker}
        <form className="ctrl-form" onSubmit={runLiveFetch}>
          <label>
            Authorized public hostname
            <input
              value={activeHost}
              onChange={(e) => setHostOverride(e.target.value)}
              placeholder="e.g. example.com"
            />
          </label>
          <button
            type="submit"
            className="btn-primary full"
            disabled={fetchPhase === "fetching"}
          >
            <RefreshCw
              size={15}
              className={fetchPhase === "fetching" ? "spin" : ""}
            />
            {fetchPhase === "fetching"
              ? "Fetching certificate…"
              : latestLive
                ? "Refresh live evidence"
                : "Fetch live evidence"}
          </button>
        </form>
        {fetchErr && (
          <div className="ctrl-status error" role="alert">
            <AlertCircle size={14} />
            <span>{fetchErr}</span>
          </div>
        )}
        {latestLive ? (
          <div className="ctrl-cert-box">
            <div>
              <b>{latestLive.hostname}:443</b>
              <span>{latestLive.keyAlgorithm} · {latestLive.signatureAlgorithm}</span>
            </div>
            <small>
              <Globe size={12} /> {latestLive.issuer} ·{" "}
              {new Date(latestLive.observedAt).toLocaleTimeString()}
            </small>
          </div>
        ) : (
          <p className="ctrl-empty-note">
            No live observation recorded yet. Endpoint checks stay separate from
            internal algorithm claims.
          </p>
        )}
        <button
          type="button"
          className="mini-link"
          onClick={() => navigateTo(`/suppliers/${selectedSupplier.id}`)}
        >
          Open full case file <ArrowRight size={13} />
        </button>
      </div>
    );
  }

  // 03 / Trace Impact
  if (worldKey === "network") {
    const traced = traceRoutes(selectedSupplier.id, data.links, data.workflows);
    return (
      <div className="world-ctrl-panel">
        <div className="ctrl-head">
          <span className="eyebrow">DIRECTED DEPENDENCY TRACE</span>
          <small>{traced.workflows.length} workflows</small>
        </div>
        {supplierPicker}
        <button
          type="button"
          className="btn-primary full"
          onClick={onToggleTrace}
        >
          <GitBranch size={15} />
          {traceActive ? "Tracing active — replay" : "Trace impact"}
        </button>
        {traced.workflows.length > 0 ? (
          <div className="ctrl-wf-list">
            {traced.workflows.map((wf) => (
              <span key={wf.id} className="ctrl-wf-chip">
                <Layers size={12} /> {wf.name}
              </span>
            ))}
          </div>
        ) : (
          <p className="ctrl-empty-note">
            No downstream workflows linked yet. Add one in the full Network
            canvas.
          </p>
        )}
        <button
          type="button"
          className="mini-link"
          onClick={() => navigateTo("/network")}
        >
          Open full Network atlas <ArrowRight size={13} />
        </button>
      </div>
    );
  }

  // 04 / Plan Migration
  if (worldKey === "migrate") {
    const sim = rehearse(
      selectedSupplier,
      scenario,
      ready,
      data.links,
      data.workflows,
    );
    return (
      <div className="world-ctrl-panel">
        <div className="ctrl-head">
          <span className="eyebrow">MIGRATION SIMULATOR</span>
          <small>SIMULATION</small>
        </div>
        {supplierPicker}
        <div className="ctrl-seg">
          {scenarioNames.map((sc) => (
            <button
              key={sc}
              type="button"
              aria-pressed={scenario === sc}
              onClick={() => onScenarioChange(sc, ready)}
            >
              {sc === "Current assessment"
                ? "Baseline"
                : sc === "Delay by 24 months"
                  ? "Delay +24m"
                  : "PQC upgrade"}
            </button>
          ))}
        </div>
        {scenario === scenarioNames[2] && (
          <div className="ctrl-seg">
            <button
              type="button"
              aria-pressed={!ready}
              onClick={() => onScenarioChange(scenario, false)}
            >
              Verifier not ready
            </button>
            <button
              type="button"
              aria-pressed={ready}
              onClick={() => onScenarioChange(scenario, true)}
            >
              Verifier ready
            </button>
          </div>
        )}
        <div className="ctrl-sim-readout">
          <div>
            <span>Current</span>
            <strong>{sim.baseTotal}/100</strong>
          </div>
          <div>
            <span>Simulated</span>
            <strong>{sim.simTotal}/100</strong>
          </div>
          <div>
            <span>Window</span>
            <strong>{sim.months} mo</strong>
          </div>
          <div>
            <span>Confidence</span>
            <strong>{sim.confidence}%</strong>
          </div>
        </div>
        <p className="ctrl-empty-note">{sim.message}</p>
      </div>
    );
  }

  // 05 / Review Assessment
  if (worldKey === "assess") {
    const a = assess(selectedSupplier, data.links, data.workflows);
    const tone =
      selectedSupplier.algorithm.toLowerCase() === "unknown"
        ? "Unknown"
        : level(a.total);
    return (
      <div className="world-ctrl-panel">
        <div className="ctrl-head">
          <span className="eyebrow">EVIDENCE DOSSIER</span>
          <small style={{ color: riskColors[tone] }}>{tone}</small>
        </div>
        {supplierPicker}
        <div className="ctrl-seg">
          {(["Risk", "Readiness", "Confidence"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={assessTab === tab}
              onClick={() => onAssessTabChange(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
        {assessTab === "Risk" ? (
          <div className="ctrl-drivers">
            <div className="ctrl-big-num">
              <strong style={{ color: riskColors[tone] }}>{a.total}/100</strong>
              <span>Modeled exposure</span>
            </div>
            {factorNames.map((fn, i) => (
              <div key={fn} className="ctrl-driver-row">
                <span>
                  {fn} {a.unknowns[i] ? "(Unknown · 65)" : ""}
                </span>
                <b>
                  {a.contributions[i].toFixed(1)} / {weights[i]}
                </b>
              </div>
            ))}
          </div>
        ) : assessTab === "Readiness" ? (
          <div className="ctrl-drivers">
            <div className="ctrl-big-num">
              <strong>{a.readinessKnown ? `${a.readiness}%` : "Unknown"}</strong>
              <span>Milestone completion</span>
            </div>
            {["Inventory", "Plan", "Pilot", "Deployment"].map((m, i) => (
              <div key={m} className="ctrl-driver-row">
                <span>{m}</span>
                <b>
                  {selectedSupplier.milestones[i] === null
                    ? "Unknown"
                    : selectedSupplier.milestones[i]
                      ? "Done"
                      : "Pending"}
                </b>
              </div>
            ))}
          </div>
        ) : (
          <div className="ctrl-drivers">
            <div className="ctrl-big-num">
              <strong>{a.confidence}%</strong>
              <span>Evidence reliability</span>
            </div>
            {a.gaps.slice(0, 3).map((g) => (
              <p key={g} className="ctrl-gap-line">
                • {g}
              </p>
            ))}
          </div>
        )}
        <button
          type="button"
          className="mini-link"
          onClick={() => navigateTo(`/suppliers/${selectedSupplier.id}`)}
        >
          Edit inputs & evidence <ArrowRight size={13} />
        </button>
      </div>
    );
  }

  // 06 / Action Plan
  return (
    <div className="world-ctrl-panel">
      <div className="ctrl-head">
        <span className="eyebrow">ACTION LEDGER</span>
        <small>{data.actions.length} saved</small>
      </div>
      {supplierPicker}
      <form className="ctrl-form" onSubmit={saveQuickAction}>
        <label>
          Priority
          <select
            value={actPriority}
            onChange={(e) => setActPriority(e.target.value)}
          >
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
          </select>
        </label>
        <label>
          Task description *
          <input
            required
            value={actReason}
            onChange={(e) => setActReason(e.target.value)}
            placeholder="e.g. Request ML-DSA rollout date"
          />
        </label>
        {actPhase !== "idle" && (
          <div className={`ctrl-status ${actPhase}`} role="status">
            <span>
              {actPhase === "error"
                ? actErr
                : actPhase === "success"
                  ? "Saved to Action Plan"
                  : "Saving action…"}
            </span>
          </div>
        )}
        <button
          type="submit"
          className="btn-primary full"
          disabled={actPhase === "saving"}
        >
          <Plus size={15} />
          {actPhase === "saving" ? "Saving…" : "Save action"}
        </button>
      </form>
      {data.actions.slice(0, 2).map((act) => (
        <div
          key={act.id}
          className={`ctrl-action-slip${recentActionId === act.id ? " highlight" : ""}`}
        >
          <b>{act.priority}</b>
          <span>{act.reason}</span>
        </div>
      ))}
      <button
        type="button"
        className="mini-link"
        onClick={() => navigateTo("/actions")}
      >
        Open full Action Plan <ArrowRight size={13} />
      </button>
    </div>
  );
}
