"use client";
import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  FileText,
  FlaskConical,
  Globe,
  ListChecks,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  assess,
  domains,
  evidenceTypes,
  factorNames,
  isEvidenceStale,
  level,
  manualStatusOptions,
  rehearse,
  riskColors,
  scenarioNames,
  weights,
  type Domain,
  type EvidenceStatus,
  type EvidenceType,
  type Scenario,
} from "../lib/model";
import { AtlasShell } from "./AtlasShell";
import { useWorkspace } from "./WorkspaceProvider";
import {
  AnimatedNumber,
  MagneticButton,
  RiskArcGauge,
  SpotlightCard,
} from "./MotionPrimitives";

const todayUtc = () => new Date().toISOString().slice(0, 10);

export function SupplierAssessmentPage({ supplierId }: { supplierId?: string }) {
  const {
    data,
    loading,
    setData,
    navigateTo,
    openAddModal,
    setFetchingScan,
    setHighlightActionId,
    reducedMotion,
  } = useWorkspace();

  const supplier =
    (supplierId
      ? data.suppliers.find((s) => s.id === supplierId)
      : data.suppliers[0]) || null;

  // Live fetch state
  const [hostInput, setHostInput] = useState<string | null>(null);
  const [fetchPhase, setFetchPhase] = useState<
    "idle" | "fetching" | "fresh" | "unavailable" | "unconfigured"
  >("idle");
  const [fetchError, setFetchError] = useState("");

  // Editable assessment inputs
  const [editingInputs, setEditingInputs] = useState(false);
  const [algoVal, setAlgoVal] = useState("");
  const [expVal, setExpVal] = useState("");
  const [critVal, setCritVal] = useState("");
  const [yearsVal, setYearsVal] = useState("");
  const [milestonesVal, setMilestonesVal] = useState<(boolean | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const [inputPhase, setInputPhase] = useState<
    "idle" | "saving" | "success" | "error"
  >("idle");
  const [inputErr, setInputErr] = useState("");

  // Manual evidence form
  const [showEvForm, setShowEvForm] = useState(false);
  const [evType, setEvType] = useState<EvidenceType>(evidenceTypes[0]);
  const [evStatus, setEvStatus] = useState<EvidenceStatus>("Supplier-reported");
  const [evDomain, setEvDomain] = useState<Domain>("Cryptography");
  const [evSource, setEvSource] = useState("");
  const [evDate, setEvDate] = useState(todayUtc());
  const [evService, setEvService] = useState("");
  const [evObs, setEvObs] = useState("");
  const [evPhase, setEvPhase] = useState<
    "idle" | "saving" | "success" | "error"
  >("idle");
  const [evErr, setEvErr] = useState("");

  // Action creation form
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskKind, setTaskKind] = useState("Migration task");
  const [taskReason, setTaskReason] = useState("");
  const [taskGap, setTaskGap] = useState("");
  const [taskOwner, setTaskOwner] = useState("Security & Procurement");
  const [taskPriority, setTaskPriority] = useState("High");
  const [taskDue, setTaskDue] = useState("");
  const [taskPhase, setTaskPhase] = useState<
    "idle" | "saving" | "success" | "error"
  >("idle");
  const [taskErr, setTaskErr] = useState("");

  if (loading && !supplier) {
    return (
      <AtlasShell mood="assessment">
        <div className="case-empty">
          <p>Loading supplier assessment…</p>
        </div>
      </AtlasShell>
    );
  }

  if (!supplier) {
    return (
      <AtlasShell mood="assessment">
        <div className="case-empty">
          <span className="eyebrow">SUPPLIER ASSESSMENT</span>
          <h1>
            {data.suppliers.length === 0
              ? "No suppliers in workspace"
              : "Supplier not found"}
          </h1>
          <p>
            {data.suppliers.length === 0
              ? "Add your first supplier to inspect live TLS certificates, record evidence, and calculate post-quantum exposure."
              : "The requested supplier ID does not exist in the database."}
          </p>
          <div className="case-empty-actions">
            <button
              type="button"
              className="btn-primary btn-lg"
              onClick={openAddModal}
            >
              <Plus size={16} /> Add supplier
            </button>
            <button
              type="button"
              className="btn-ghost btn-lg"
              onClick={() => navigateTo("/network", { kind: "reverse" })}
            >
              <ArrowLeft size={16} /> Back to network
            </button>
          </div>
        </div>
      </AtlasShell>
    );
  }

  const assessment = assess(supplier, data.links, data.workflows);
  const riskTone =
    supplier.algorithm.toLowerCase() === "unknown"
      ? "Unknown"
      : level(assessment.total);

  const liveObservations = supplier.evidence.filter(
    (e) => e.status === "Live observation" && e.liveMeta,
  );
  const latestLive = liveObservations[0];
  const latestLiveMeta = latestLive?.liveMeta;
  const latestIsStale = latestLive
    ? isEvidenceStale(latestLive.date)
    : false;

  const activeHost = hostInput !== null ? hostInput : supplier.hostname;

  const rehearsalState = data.rehearsals[supplier.id];
  const currentScenario: Scenario =
    rehearsalState?.scenario || scenarioNames[0];
  const currentReady = rehearsalState?.ready || false;
  const sim = rehearse(
    supplier,
    currentScenario,
    currentReady,
    data.links,
    data.workflows,
  );

  async function handleFetchLive(e?: FormEvent) {
    if (e) e.preventDefault();
    if (!supplier) return;
    setFetchError("");
    if (!activeHost.trim()) {
      setFetchPhase("unconfigured");
      setFetchError("Enter a public hostname first (e.g. example.com).");
      return;
    }
    setFetchPhase("fetching");
    setFetchingScan(true);
    try {
      const res = await fetch("/api/evidence/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId: supplier.id,
          hostname: activeHost.trim(),
        }),
      });
      const json = await res.json();
      if (json.workspace) setData(json.workspace);
      if (!res.ok || !json.ok) {
        setFetchPhase(
          json.state === "unconfigured" ? "unconfigured" : "unavailable",
        );
        setFetchError(json.error || "Live evidence fetch failed.");
        return;
      }
      setFetchPhase("fresh");
      setHostInput(null);
    } catch (err) {
      setFetchPhase("unavailable");
      setFetchError(
        err instanceof Error ? err.message : "Network error during fetch.",
      );
    } finally {
      setFetchingScan(false);
    }
  }

  function startEditInputs() {
    if (!supplier) return;
    setAlgoVal(supplier.algorithm);
    setExpVal(supplier.exposure === null ? "" : String(supplier.exposure));
    setCritVal(
      supplier.criticality === null ? "" : String(supplier.criticality),
    );
    setYearsVal(supplier.years === null ? "" : String(supplier.years));
    setMilestonesVal([...supplier.milestones]);
    setInputPhase("idle");
    setInputErr("");
    setEditingInputs(true);
  }

  async function saveInputs(e: FormEvent) {
    e.preventDefault();
    if (!supplier) return;
    setInputErr("");
    setInputPhase("saving");
    try {
      const res = await fetch(`/api/suppliers/${supplier.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          algorithm: algoVal.trim() || "Unknown",
          exposure: expVal === "" ? null : Number(expVal),
          criticality: critVal === "" ? null : Number(critVal),
          years: yearsVal === "" ? null : Number(yearsVal),
          milestones: milestonesVal,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update inputs.");
      setData(json.workspace);
      setInputPhase("success");
      window.setTimeout(
        () => {
          setEditingInputs(false);
          setInputPhase("idle");
        },
        reducedMotion ? 80 : 420,
      );
    } catch (err) {
      setInputPhase("error");
      setInputErr(
        err instanceof Error ? err.message : "Could not save assessment inputs.",
      );
    }
  }

  async function submitManualEvidence(e: FormEvent) {
    e.preventDefault();
    if (!supplier) return;
    setEvErr("");
    setEvPhase("saving");
    try {
      const res = await fetch("/api/evidence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId: supplier.id,
          type: evType,
          status: evStatus,
          domain: evDomain,
          source: evSource,
          date: evDate,
          service: evService || supplier.service,
          observation: evObs,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save evidence.");
      setData(json.workspace);
      setEvPhase("success");
      window.setTimeout(
        () => {
          setShowEvForm(false);
          setEvSource("");
          setEvObs("");
          setEvPhase("idle");
        },
        reducedMotion ? 80 : 460,
      );
    } catch (err) {
      setEvPhase("error");
      setEvErr(
        err instanceof Error ? err.message : "Could not save evidence record.",
      );
    }
  }

  async function updateRehearsal(nextScenario: Scenario, nextReady: boolean) {
    if (!supplier) return;
    const res = await fetch("/api/rehearsal", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId: supplier.id,
        scenario: nextScenario,
        ready: nextReady,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      setData(json.workspace);
    }
  }

  async function submitAction(e: FormEvent) {
    e.preventDefault();
    if (!supplier) return;
    setTaskErr("");
    setTaskPhase("saving");
    try {
      const res = await fetch("/api/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId: supplier.id,
          service: supplier.service,
          kind: taskKind,
          reason: taskReason || supplier.recommendation,
          gap: taskGap || supplier.question,
          owner: taskOwner,
          priority: taskPriority,
          due: taskDue,
          status: "Open",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create action.");
      setData(json.workspace);
      setTaskPhase("success");
      if (json.action?.id) setHighlightActionId(json.action.id);
      window.setTimeout(
        () => {
          navigateTo("/actions", { kind: "line-sweep" });
        },
        reducedMotion ? 80 : 520,
      );
    } catch (err) {
      setTaskPhase("error");
      setTaskErr(
        err instanceof Error ? err.message : "Failed to save action item.",
      );
    }
  }

  async function handleDeleteSupplier() {
    if (!supplier) return;
    const res = await fetch(`/api/suppliers/${supplier.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const json = await res.json();
      setData(json.workspace);
      navigateTo("/network", { kind: "reverse" });
    }
  }

  return (
    <AtlasShell mood="assessment">
      <article className="case-file">
        {/* Editorial Case Header */}
        <header className="case-header">
          <div className="case-header-top">
            <button
              type="button"
              className="mini-link"
              onClick={() => navigateTo("/network", { kind: "reverse" })}
            >
              <ArrowLeft size={14} /> Network atlas
            </button>

            {data.suppliers.length > 1 && (
              <div className="case-switcher">
                <label>
                  <span>Switch supplier</span>
                  <select
                    value={supplier.id}
                    onChange={(e) =>
                      navigateTo(`/suppliers/${e.target.value}`, {
                        kind: "node-to-supplier",
                        supplierName: data.suppliers.find(
                          (x) => x.id === e.target.value,
                        )?.name,
                      })
                    }
                  >
                    {data.suppliers.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>

          <div className="case-title-row">
            <div>
              <span className="eyebrow">
                SUPPLIER CASE FILE · {supplier.role || "MAPPED VENDOR"}
              </span>
              <h1>{supplier.name}</h1>
              <p className="case-service">
                Assessed service: <strong>{supplier.service}</strong>
              </p>
            </div>

            <div className="case-score-summary">
              <RiskArcGauge
                score={assessment.total}
                tone={riskTone}
                label="Modeled risk"
                size={152}
              />
              <SpotlightCard className="case-metric">
                <span className="eyebrow">READINESS</span>
                <strong>
                  {assessment.readinessKnown ? (
                    <AnimatedNumber value={assessment.readiness} suffix="%" />
                  ) : (
                    "Unknown"
                  )}
                </strong>
                <span className="metric-sub">
                  {supplier.milestones.filter((m) => m === true).length}/4 milestones
                </span>
              </SpotlightCard>
              <SpotlightCard className="case-metric">
                <span className="eyebrow">CONFIDENCE</span>
                <strong>
                  <AnimatedNumber value={assessment.confidence} suffix="%" />
                </strong>
                <span className="metric-sub">Service evidence</span>
              </SpotlightCard>
            </div>
          </div>
        </header>

        {/* Clean Reading Column */}
        <div className="case-column">
          {/* 1. Evidence Gaps Alert */}
          {assessment.gaps.length > 0 && (
            <section className="case-section case-gaps">
              <div className="section-head">
                <AlertTriangle size={16} />
                <h2>Open evidence gaps ({assessment.gaps.length})</h2>
              </div>
              <p className="quiet-note">
                Missing inputs use provisional heuristics (65/100) and reduce
                confidence instead of producing a reassuring score.
              </p>
              <ul>
                {assessment.gaps.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </section>
          )}

          {/* 2. Live Public TLS Certificate Evidence */}
          <section className="case-section case-live-tls">
            <div className="section-head">
              <Globe size={17} />
              <h2>Live endpoint TLS observation</h2>
              <span
                className={`state-tag ${
                  fetchPhase === "fetching"
                    ? "fetching"
                    : fetchPhase === "fresh"
                      ? "fresh"
                      : fetchPhase === "unavailable"
                        ? "unavailable"
                        : fetchPhase === "unconfigured" || !activeHost
                          ? "unconfigured"
                          : latestLiveMeta
                            ? latestIsStale
                              ? "stale"
                              : "stored"
                            : "unconfigured"
                }`}
              >
                {fetchPhase === "fetching"
                  ? "Fetching…"
                  : fetchPhase === "fresh"
                    ? "Freshly fetched"
                    : fetchPhase === "unavailable"
                      ? "Unavailable"
                      : fetchPhase === "unconfigured" || !activeHost
                        ? "Not configured"
                        : latestLiveMeta
                          ? latestIsStale
                            ? "Stale observation"
                            : "Stored observation"
                          : "Not configured"}
              </span>
            </div>

            <form className="live-fetch-bar" onSubmit={handleFetchLive}>
              <label>
                Authorized public hostname
                <input
                  value={activeHost}
                  onChange={(e) => setHostInput(e.target.value)}
                  placeholder="e.g. example.com or csrc.nist.gov"
                />
              </label>
              <MagneticButton
                type="submit"
                className="btn-primary"
                disabled={fetchPhase === "fetching"}
              >
                <RefreshCw
                  size={15}
                  className={fetchPhase === "fetching" ? "spin" : ""}
                />
                {latestLiveMeta ? "Refresh evidence" : "Fetch live evidence"}
              </MagneticButton>
            </form>

            <div className="source-config-row">
              <span>
                TLS handshake source:{" "}
                <b>
                  {data.fetchConfig.tlsEnabled &&
                  data.fetchConfig.authorizedHostsConfigured
                    ? `Configured (${data.fetchConfig.authorizedHosts.join(", ")})`
                    : "Not configured"}
                </b>
              </span>
              <span>
                Optional CT enrichment API:{" "}
                <b>
                  {data.fetchConfig.ctSourceConfigured
                    ? "Configured"
                    : "Not configured"}
                </b>
              </span>
            </div>

            {fetchPhase === "fetching" && (
              <div className="submission-beam phase-fetching" role="status">
                <div className="beam-track">
                  <span className="beam-pulse" />
                </div>
                <div className="beam-status">
                  <Sparkles size={14} />
                  <span>Fetching certificate evidence from {activeHost}…</span>
                </div>
              </div>
            )}

            {(fetchPhase === "unavailable" || fetchPhase === "unconfigured") &&
              fetchError && (
                <div className="fetch-error-box" role="alert">
                  <AlertCircle size={16} />
                  <div>
                    <strong>
                      {fetchPhase === "unconfigured"
                        ? "Source or hostname not configured"
                        : "Live source unavailable"}
                    </strong>
                    <p>{fetchError}</p>
                  </div>
                </div>
              )}

            {latestLiveMeta && (
              <div className="live-cert-card">
                <div className="cert-card-top">
                  <div>
                    <span className="eyebrow">OBSERVED HOSTNAME</span>
                    <strong>{latestLiveMeta.hostname}:443</strong>
                  </div>
                  <div>
                    <span className="eyebrow">LAST SUCCESSFUL REFRESH</span>
                    <time>
                      <Clock size={12} />{" "}
                      {new Date(latestLiveMeta.observedAt).toLocaleString()}
                    </time>
                  </div>
                </div>

                <dl className="cert-grid">
                  <div>
                    <dt>Source</dt>
                    <dd>{latestLiveMeta.source}</dd>
                  </div>
                  <div>
                    <dt>Evidence label</dt>
                    <dd>Live observation</dd>
                  </div>
                  <div>
                    <dt>Certificate key algorithm</dt>
                    <dd>
                      <code>{latestLiveMeta.keyAlgorithm}</code>
                    </dd>
                  </div>
                  <div>
                    <dt>Certificate signature algorithm</dt>
                    <dd>
                      <code>{latestLiveMeta.signatureAlgorithm}</code>
                    </dd>
                  </div>
                  <div>
                    <dt>Issuer</dt>
                    <dd>{latestLiveMeta.issuer}</dd>
                  </div>
                  <div>
                    <dt>Expiry</dt>
                    <dd>{latestLiveMeta.validTo}</dd>
                  </div>
                </dl>

                <p className="cert-scope-warning">
                  <strong>Scope boundary:</strong> This observation reports the
                  public X.509 certificate presented on{" "}
                  <code>{latestLiveMeta.hostname}:443</code> only. It does{" "}
                  <em>not</em> tell you which key-exchange protocol was
                  negotiated, which algorithms this supplier uses internally, or
                  whether post-quantum cryptography is deployed elsewhere.
                </p>
              </div>
            )}
          </section>

          {/* 3. Assessment Inputs & Weighted Drivers */}
          <section className="case-section">
            <div className="section-head">
              <ShieldAlert size={17} />
              <h2>Assessment inputs & score drivers</h2>
              <button
                type="button"
                className="mini-link"
                onClick={() =>
                  editingInputs ? setEditingInputs(false) : startEditInputs()
                }
              >
                {editingInputs ? "Cancel" : "Edit inputs"}
              </button>
            </div>

            {editingInputs ? (
              <form className="atlas-form" onSubmit={saveInputs}>
                <div className="form-grid">
                  <label>
                    Declared algorithm
                    <input
                      value={algoVal}
                      onChange={(e) => setAlgoVal(e.target.value)}
                      placeholder="Unknown"
                    />
                  </label>
                  <label>
                    Crypto exposure (0–100, blank = Unknown)
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={expVal}
                      onChange={(e) => setExpVal(e.target.value)}
                      placeholder="Unknown"
                    />
                  </label>
                  <label>
                    Business criticality (0–100, blank = Unknown)
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={critVal}
                      onChange={(e) => setCritVal(e.target.value)}
                      placeholder="Unknown"
                    />
                  </label>
                  <label>
                    Retention / confidentiality (years, blank = Unknown)
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={yearsVal}
                      onChange={(e) => setYearsVal(e.target.value)}
                      placeholder="Unknown"
                    />
                  </label>
                </div>

                <div className="milestone-grid">
                  {["Inventory", "Plan", "Pilot", "Deployment"].map((m, idx) => (
                    <label key={m}>
                      {m}
                      <select
                        value={
                          milestonesVal[idx] === null
                            ? "Unknown"
                            : milestonesVal[idx]
                              ? "Done"
                              : "Pending"
                        }
                        onChange={(e) => {
                          const v = e.target.value;
                          setMilestonesVal((prev) =>
                            prev.map((x, j) =>
                              j === idx
                                ? v === "Unknown"
                                  ? null
                                  : v === "Done"
                                : x,
                            ),
                          );
                        }}
                      >
                        <option>Unknown</option>
                        <option>Done</option>
                        <option>Pending</option>
                      </select>
                    </label>
                  ))}
                </div>

                {inputPhase !== "idle" && (
                  <div className={`submission-beam phase-${inputPhase}`}>
                    <div className="beam-track">
                      <span className="beam-pulse" />
                    </div>
                    <div className="beam-status">
                      <span>
                        {inputPhase === "error"
                          ? inputErr
                          : inputPhase === "success"
                            ? "Inputs updated"
                            : "Recalculating and saving…"}
                      </span>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={inputPhase === "saving"}
                >
                  <Check size={15} />
                  {inputPhase === "saving" ? "Saving…" : "Save assessment inputs"}
                </button>
              </form>
            ) : (
              <>
                <div className="case-facts-strip">
                  <div>
                    <span className="eyebrow">ALGORITHM</span>
                    <code>{supplier.algorithm}</code>
                  </div>
                  <div>
                    <span className="eyebrow">RETENTION</span>
                    <strong>
                      {supplier.years === null
                        ? "Unknown"
                        : `${supplier.years} years`}
                    </strong>
                  </div>
                  <div>
                    <span className="eyebrow">DOWNSTREAM REACH</span>
                    <strong>
                      {assessment.path.length} link
                      {assessment.path.length === 1 ? "" : "s"}
                    </strong>
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="case-table">
                    <thead>
                      <tr>
                        <th>Driver</th>
                        <th>Input</th>
                        <th>Weight</th>
                        <th>Points</th>
                      </tr>
                    </thead>
                    <tbody>
                      {factorNames.map((fn, idx) => (
                        <tr key={fn}>
                          <td>
                            {fn}
                            {assessment.unknowns[idx] && (
                              <small className="prov-badge">
                                Unknown · provisional
                              </small>
                            )}
                          </td>
                          <td>
                            <div className="driver-bar-cell">
                              <span>{assessment.factors[idx]}</span>
                              <div className="driver-bar-track" aria-hidden="true">
                                <span
                                  style={{
                                    width: `${Math.min(100, assessment.factors[idx])}%`,
                                    background:
                                      assessment.factors[idx] >= 75
                                        ? "#ef4444"
                                        : assessment.factors[idx] >= 45
                                          ? "#f59e0b"
                                          : "#22c55e",
                                  }}
                                />
                              </div>
                            </div>
                          </td>
                          <td>{weights[idx]}%</td>
                          <td>{assessment.contributions[idx].toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* 4. Manual Evidence Ledger */}
          <section className="case-section">
            <div className="section-head">
              <FileText size={17} />
              <h2>Evidence ledger ({supplier.evidence.length})</h2>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowEvForm(!showEvForm)}
              >
                <Plus size={14} /> Record manual evidence
              </button>
            </div>

            {showEvForm && (
              <form className="atlas-form ev-form" onSubmit={submitManualEvidence}>
                <div className="form-grid">
                  <label>
                    Evidence type
                    <select
                      value={evType}
                      onChange={(e) =>
                        setEvType(e.target.value as EvidenceType)
                      }
                    >
                      {evidenceTypes.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Evidence label / status
                    <select
                      value={evStatus}
                      onChange={(e) =>
                        setEvStatus(e.target.value as EvidenceStatus)
                      }
                    >
                      {manualStatusOptions.map((st) => (
                        <option key={st}>{st}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Domain
                    <select
                      value={evDomain}
                      onChange={(e) => setEvDomain(e.target.value as Domain)}
                    >
                      {domains.map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Date
                    <input
                      type="date"
                      required
                      max={todayUtc()}
                      value={evDate}
                      onChange={(e) => setEvDate(e.target.value)}
                    />
                  </label>
                  <label>
                    Source *
                    <input
                      required
                      value={evSource}
                      onChange={(e) => setEvSource(e.target.value)}
                      placeholder="e.g. Security questionnaire Q3"
                    />
                  </label>
                  <label>
                    Assessed service *
                    <input
                      required
                      value={evService || supplier.service}
                      onChange={(e) => setEvService(e.target.value)}
                    />
                  </label>
                </div>

                <label>
                  Observation (leave "Unknown" if unverified) *
                  <textarea
                    required
                    value={evObs}
                    onChange={(e) => setEvObs(e.target.value)}
                    placeholder="Document questionnaire answer, migration timeline, internal inventory, or retention requirement…"
                  />
                </label>

                {evPhase !== "idle" && (
                  <div className={`submission-beam phase-${evPhase}`}>
                    <div className="beam-track">
                      <span className="beam-pulse" />
                    </div>
                    <div className="beam-status">
                      <span>
                        {evPhase === "error"
                          ? evErr
                          : evPhase === "success"
                            ? "Evidence recorded"
                            : "Saving evidence…"}
                      </span>
                    </div>
                  </div>
                )}

                <div className="dialog-actions">
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setShowEvForm(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={evPhase === "saving"}
                  >
                    <Check size={15} />
                    {evPhase === "saving"
                      ? "Saving…"
                      : evPhase === "error"
                        ? "Retry save"
                        : "Save evidence"}
                  </button>
                </div>
              </form>
            )}

            {supplier.evidence.length === 0 ? (
              <p className="quiet-note">
                No evidence items recorded yet. Run a live TLS fetch above or
                record manual questionnaire / policy evidence.
              </p>
            ) : (
              <div className="ev-list">
                {supplier.evidence.map((ev) => (
                  <article className="ev-item" key={ev.id}>
                    <div className="ev-item-head">
                      <strong>{ev.source}</strong>
                      <span
                        className={`ev-badge badge-${ev.status.toLowerCase().replace(/\s+/g, "-")}`}
                      >
                        {ev.status}
                      </span>
                    </div>
                    <p>{ev.observation}</p>
                    <small>
                      {ev.date} · {ev.domain} · {ev.type} · {ev.service}
                      {ev.endpoint ? ` · ${ev.endpoint}` : ""}
                    </small>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 5. Migration Rehearsal (Clearly Labeled Simulation) */}
          <section className="case-section case-rehearsal">
            <div className="section-head">
              <FlaskConical size={17} />
              <h2>Migration rehearsal</h2>
              <span className="sim-badge">SIMULATION · NOT OBSERVED DATA</span>
            </div>

            <div className="rehearsal-controls">
              {scenarioNames.map((sc) => (
                <button
                  key={sc}
                  type="button"
                  aria-pressed={currentScenario === sc}
                  onClick={() => updateRehearsal(sc, currentReady)}
                >
                  {sc}
                </button>
              ))}
            </div>

            {currentScenario === scenarioNames[2] && (
              <div className="rehearsal-verifier">
                <span>Downstream handoff verifier readiness:</span>
                <button
                  type="button"
                  aria-pressed={!currentReady}
                  onClick={() => updateRehearsal(currentScenario, false)}
                >
                  Not yet ready
                </button>
                <button
                  type="button"
                  aria-pressed={currentReady}
                  onClick={() => updateRehearsal(currentScenario, true)}
                >
                  Ready for PQC
                </button>
              </div>
            )}

            <div className="rehearsal-readout">
              <div>
                <span className="eyebrow">SIMULATED SCORE</span>
                <strong>
                  {sim.simTotal}/100{" "}
                  <small>
                    ({sim.delta === 0 ? "±0" : sim.delta} pts vs baseline)
                  </small>
                </strong>
              </div>
              <div>
                <span className="eyebrow">LEGACY WINDOW</span>
                <strong>
                  {sim.baseMonths} mo → {sim.months} mo
                </strong>
              </div>
              <div>
                <span className="eyebrow">CONFIDENCE (ANCHORED)</span>
                <strong>{sim.confidence}%</strong>
              </div>
            </div>

            <p className="rehearsal-msg">{sim.message}</p>
            <p className="quiet-note">{sim.historicalConcern}</p>
          </section>

          {/* 6. Create Action Item */}
          <section className="case-section">
            <div className="section-head">
              <ListChecks size={17} />
              <h2>Next action</h2>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setTaskReason(supplier.recommendation);
                  setTaskGap(supplier.question);
                  setShowTaskForm(!showTaskForm);
                }}
              >
                <Plus size={15} /> Add to action plan
              </button>
            </div>

            {showTaskForm && (
              <form className="atlas-form" onSubmit={submitAction}>
                <div className="form-grid">
                  <label>
                    Action type
                    <select
                      value={taskKind}
                      onChange={(e) => setTaskKind(e.target.value)}
                    >
                      <option>Migration task</option>
                      <option>Evidence request</option>
                      <option>Compatibility check</option>
                    </select>
                  </label>
                  <label>
                    Priority
                    <select
                      value={taskPriority}
                      onChange={(e) => setTaskPriority(e.target.value)}
                    >
                      <option>High</option>
                      <option>Medium</option>
                      <option>Low</option>
                    </select>
                  </label>
                  <label>
                    Owner
                    <input
                      required
                      value={taskOwner}
                      onChange={(e) => setTaskOwner(e.target.value)}
                    />
                  </label>
                  <label>
                    Due date
                    <input
                      type="date"
                      value={taskDue}
                      onChange={(e) => setTaskDue(e.target.value)}
                    />
                  </label>
                </div>

                <label>
                  Action description *
                  <textarea
                    required
                    value={taskReason}
                    onChange={(e) => setTaskReason(e.target.value)}
                  />
                </label>

                <label>
                  Evidence gap to close
                  <textarea
                    value={taskGap}
                    onChange={(e) => setTaskGap(e.target.value)}
                  />
                </label>

                {taskPhase !== "idle" && (
                  <div className={`submission-beam phase-${taskPhase}`}>
                    <div className="beam-track">
                      <span className="beam-pulse" />
                    </div>
                    <div className="beam-status">
                      <span>
                        {taskPhase === "error"
                          ? taskErr
                          : taskPhase === "success"
                            ? "Action saved — opening Action Plan…"
                            : "Saving action to SQLite…"}
                      </span>
                    </div>
                  </div>
                )}

                <div className="dialog-actions">
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setShowTaskForm(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={taskPhase === "saving"}
                  >
                    <Check size={15} />
                    {taskPhase === "saving"
                      ? "Saving…"
                      : taskPhase === "error"
                        ? "Retry save"
                        : "Save action"}
                  </button>
                </div>
              </form>
            )}

            <div className="case-danger-row">
              <button
                type="button"
                className="btn-danger-ghost"
                onClick={handleDeleteSupplier}
              >
                <Trash2 size={14} /> Remove {supplier.name} from workspace
              </button>
              <button
                type="button"
                className="mini-link"
                onClick={() => navigateTo("/actions", { kind: "line-sweep" })}
              >
                View all saved actions <ArrowRight size={14} />
              </button>
            </div>
          </section>
        </div>
      </article>
    </AtlasShell>
  );
}
