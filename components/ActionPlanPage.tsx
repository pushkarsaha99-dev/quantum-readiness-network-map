"use client";
import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Pencil,
  Plus,
  Printer,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Task } from "../lib/model";
import { AtlasShell } from "./AtlasShell";
import { useWorkspace } from "./WorkspaceProvider";
import { AnimatedNumber, MagneticButton, SpotlightCard } from "./MotionPrimitives";

const refCode = (id: string) =>
  "AP–" + id.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();

export function ActionPlanPage() {
  const {
    data,
    setData,
    navigateTo,
    openAddModal,
    highlightActionId,
    setHighlightActionId,
    reducedMotion,
  } = useWorkspace();

  const [filterPriority, setFilterPriority] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [supplierId, setSupplierId] = useState("");
  const [kind, setKind] = useState("Migration task");
  const [priority, setPriority] = useState("High");
  const [status, setStatus] = useState("Open");
  const [owner, setOwner] = useState("Security & Procurement");
  const [due, setDue] = useState("");
  const [reason, setReason] = useState("");
  const [gap, setGap] = useState("");
  const [savePhase, setSavePhase] = useState<
    "idle" | "saving" | "success" | "error"
  >("idle");
  const [saveErr, setSaveErr] = useState("");

  useEffect(() => {
    if (!supplierId && data.suppliers.length > 0) {
      setSupplierId(data.suppliers[0].id);
    }
  }, [data.suppliers, supplierId]);

  useEffect(() => {
    if (!highlightActionId) return;
    const t = window.setTimeout(() => setHighlightActionId(""), 2800);
    return () => clearTimeout(t);
  }, [highlightActionId, setHighlightActionId]);

  const sorted = [...data.actions]
    .filter(
      (a) =>
        (filterPriority === "All" || a.priority === filterPriority) &&
        (filterStatus === "All" || a.status === filterStatus),
    )
    .sort(
      (a, b) =>
        ["High", "Medium", "Low"].indexOf(a.priority) -
          ["High", "Medium", "Low"].indexOf(b.priority) ||
        (a.due || "9999").localeCompare(b.due || "9999"),
    );

  function openNew() {
    const first = data.suppliers[0];
    setEditing(null);
    setSupplierId(first?.id || "");
    setKind("Migration task");
    setPriority("High");
    setStatus("Open");
    setOwner("Security & Procurement");
    setDue("");
    setReason(first?.recommendation || "");
    setGap(first?.question || "");
    setSavePhase("idle");
    setSaveErr("");
    setShowForm(true);
  }

  function openEdit(task: Task) {
    setEditing(task);
    setSupplierId(task.supplierId);
    setKind(task.kind);
    setPriority(task.priority);
    setStatus(task.status);
    setOwner(task.owner);
    setDue(task.due);
    setReason(task.reason);
    setGap(task.gap);
    setSavePhase("idle");
    setSaveErr("");
    setShowForm(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaveErr("");
    setSavePhase("saving");
    const sup = data.suppliers.find((s) => s.id === supplierId);

    try {
      const url = editing ? `/api/actions/${editing.id}` : "/api/actions";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId,
          service: sup?.service || editing?.service || "Assessed service",
          kind,
          priority,
          status,
          owner,
          due,
          reason,
          gap,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save action.");
      setData(json.workspace);
      if (json.action?.id) setHighlightActionId(json.action.id);
      setSavePhase("success");
      window.setTimeout(
        () => {
          setShowForm(false);
          setEditing(null);
          setSavePhase("idle");
        },
        reducedMotion ? 80 : 460,
      );
    } catch (err) {
      setSavePhase("error");
      setSaveErr(
        err instanceof Error ? err.message : "Could not save action item.",
      );
    }
  }

  async function quickStatus(task: Task, nextStatus: string) {
    const res = await fetch(`/api/actions/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      const json = await res.json();
      setData(json.workspace);
      setHighlightActionId(task.id);
    }
  }

  async function removeAction(id: string) {
    const res = await fetch(`/api/actions/${id}`, { method: "DELETE" });
    if (res.ok) {
      const json = await res.json();
      setData(json.workspace);
    }
  }

  return (
    <AtlasShell mood="actions">
      <section className="actions-page">
        <header className="actions-header">
          <div>
            <span className="eyebrow">MIGRATION & EVIDENCE LEDGER</span>
            <h1>Action plan</h1>
            <p className="actions-lead">
              Prioritized tasks, evidence requests, and compatibility checks
              persisted in SQLite.
            </p>
          </div>

          <div className="actions-toolbar no-print">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => window.print()}
            >
              <Printer size={15} /> Print / save PDF
            </button>
            {data.suppliers.length > 0 ? (
              <MagneticButton type="button" className="btn-primary" onClick={openNew}>
                <Plus size={15} /> New action
              </MagneticButton>
            ) : (
              <MagneticButton
                type="button"
                className="btn-primary"
                onClick={openAddModal}
              >
                <Plus size={15} /> Add first supplier
              </MagneticButton>
            )}
          </div>
        </header>

        {/* Action Telemetry Summary Strip */}
        <div className="actions-kpi-strip no-print">
          <SpotlightCard className="cmd-kpi-card">
            <span className="eyebrow">TOTAL ACTIONS</span>
            <strong>
              <AnimatedNumber value={data.actions.length} />
            </strong>
            <small>Persisted in SQLite ledger</small>
          </SpotlightCard>
          <SpotlightCard className="cmd-kpi-card">
            <span className="eyebrow">OPEN / IN PROGRESS</span>
            <strong style={{ color: "#f59e0b" }}>
              <AnimatedNumber
                value={data.actions.filter((a) => a.status !== "Done").length}
              />
            </strong>
            <small>Requiring supplier follow-up</small>
          </SpotlightCard>
          <SpotlightCard className="cmd-kpi-card">
            <span className="eyebrow">HIGH PRIORITY</span>
            <strong style={{ color: "#ef4444" }}>
              <AnimatedNumber
                value={data.actions.filter((a) => a.priority === "High" && a.status !== "Done").length}
              />
            </strong>
            <small>Critical PQC migration blockers</small>
          </SpotlightCard>
          <SpotlightCard className="cmd-kpi-card">
            <span className="eyebrow">COMPLETED</span>
            <strong style={{ color: "#22c55e" }}>
              <AnimatedNumber
                value={data.actions.filter((a) => a.status === "Done").length}
              />
            </strong>
            <small>Verified closed items</small>
          </SpotlightCard>
        </div>

        {data.actions.length > 0 && (
          <div className="actions-filters no-print">
            <div className="filter-group">
              <span>Priority:</span>
              {["All", "High", "Medium", "Low"].map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={filterPriority === p}
                  onClick={() => setFilterPriority(p)}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="filter-group">
              <span>Status:</span>
              {["All", "Open", "In progress", "Done"].map((st) => (
                <button
                  key={st}
                  type="button"
                  aria-pressed={filterStatus === st}
                  onClick={() => setFilterStatus(st)}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        )}

        {showForm && (
          <form className="atlas-form actions-editor no-print" onSubmit={handleSubmit}>
            <div className="editor-head">
              <h2>{editing ? `Edit ${refCode(editing.id)}` : "New action item"}</h2>
            </div>

            <div className="form-grid">
              <label>
                Supplier *
                <select
                  required
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                >
                  {data.suppliers.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.name} ({sup.service})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Action type
                <select value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option>Migration task</option>
                  <option>Evidence request</option>
                  <option>Compatibility check</option>
                </select>
              </label>
              <label>
                Priority
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  <option>High</option>
                  <option>Medium</option>
                  <option>Low</option>
                </select>
              </label>
              <label>
                Status
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option>Open</option>
                  <option>In progress</option>
                  <option>Done</option>
                </select>
              </label>
              <label>
                Owner
                <input
                  required
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                />
              </label>
              <label>
                Due date
                <input
                  type="date"
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                />
              </label>
            </div>

            <label>
              Action description *
              <textarea
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>

            <label>
              Associated evidence gap
              <textarea value={gap} onChange={(e) => setGap(e.target.value)} />
            </label>

            {savePhase !== "idle" && (
              <div className={`submission-beam phase-${savePhase}`}>
                <div className="beam-track">
                  <span className="beam-pulse" />
                </div>
                <div className="beam-status">
                  {savePhase === "success" ? (
                    <Check size={15} />
                  ) : savePhase === "error" ? (
                    <AlertCircle size={15} />
                  ) : (
                    <Sparkles size={15} />
                  )}
                  <span>
                    {savePhase === "error"
                      ? saveErr
                      : savePhase === "success"
                        ? "Saved to Action Plan"
                        : "Saving action…"}
                  </span>
                </div>
              </div>
            )}

            <div className="dialog-actions">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={savePhase === "saving"}
              >
                <Check size={15} />
                {savePhase === "saving"
                  ? "Saving…"
                  : savePhase === "error"
                    ? "Retry save"
                    : editing
                      ? "Save changes"
                      : "Save action"}
              </button>
            </div>
          </form>
        )}

        {sorted.length === 0 ? (
          <div className="actions-empty">
            <h2>No action items recorded</h2>
            <p>
              {data.suppliers.length === 0
                ? "Add a supplier first, inspect its evidence or trace its impact, then commit actions here."
                : "Create an action from any supplier assessment or click New action above."}
            </p>
          </div>
        ) : (
          <div className="actions-ledger" role="list">
            {sorted.map((task) => {
              const sup = data.suppliers.find((s) => s.id === task.supplierId);
              const isHighlighted = highlightActionId === task.id;
              return (
                <article
                  key={task.id}
                  role="listitem"
                  className={`ledger-row${isHighlighted ? " trace-saved" : ""}`}
                >
                  {isHighlighted && (
                    <span className="ledger-trace-line" aria-hidden="true" />
                  )}
                  <div className="ledger-col-ref">
                    <span className="mono-chip">{refCode(task.id)}</span>
                    <span className={`prio-tag prio-${task.priority.toLowerCase()}`}>
                      {task.priority}
                    </span>
                  </div>

                  <div className="ledger-col-main">
                    <div className="ledger-title-line">
                      <button
                        type="button"
                        className="ledger-sup-link"
                        onClick={() =>
                          navigateTo(`/suppliers/${task.supplierId}`, {
                            kind: "node-to-supplier",
                            supplierName: sup?.name || task.supplierName,
                          })
                        }
                      >
                        <strong>{sup?.name || task.supplierName || "Supplier"}</strong>
                        <ArrowRight size={13} />
                      </button>
                      <span className="ledger-kind">{task.kind}</span>
                      <span className="ledger-service">{task.service}</span>
                    </div>
                    <p className="ledger-reason">{task.reason}</p>
                    {task.gap && (
                      <small className="ledger-gap">Gap: {task.gap}</small>
                    )}
                  </div>

                  <div className="ledger-col-meta">
                    <span>Owner: {task.owner}</span>
                    {task.due && <span>Due: {task.due}</span>}
                  </div>

                  <div className="ledger-col-actions no-print">
                    <select
                      aria-label={`Status for ${refCode(task.id)}`}
                      value={task.status}
                      onChange={(e) => quickStatus(task, e.target.value)}
                    >
                      <option>Open</option>
                      <option>In progress</option>
                      <option>Done</option>
                    </select>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Edit action"
                      onClick={() => openEdit(task)}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Delete action"
                      onClick={() => removeAction(task.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </AtlasShell>
  );
}
