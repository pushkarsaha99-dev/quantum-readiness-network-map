"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Check,
  Globe,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { useWorkspace } from "./WorkspaceProvider";

export function AddSupplierDialog() {
  const {
    data,
    addModalOpen,
    closeAddModal,
    setData,
    setHighlightNodeId,
    setHighlightLinkId,
    navigateTo,
    reducedMotion,
  } = useWorkspace();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [hostname, setHostname] = useState("");
  const [role, setRole] = useState("");
  const [service, setService] = useState("");
  const [workflowName, setWorkflowName] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [dependsOnId, setDependsOnId] = useState("");
  const [dependsOnLabel, setDependsOnLabel] = useState("");
  const [algorithm, setAlgorithm] = useState("");
  const [exposure, setExposure] = useState("");
  const [criticality, setCriticality] = useState("");
  const [years, setYears] = useState("");
  const [fetchNow, setFetchNow] = useState(false);

  const [phase, setPhase] = useState<
    "idle" | "saving" | "fetching" | "success" | "error"
  >("idle");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (addModalOpen) {
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
    }
  }, [addModalOpen]);

  function resetForm() {
    setName("");
    setHostname("");
    setRole("");
    setService("");
    setWorkflowName("");
    setLinkLabel("");
    setDependsOnId("");
    setDependsOnLabel("");
    setAlgorithm("");
    setExposure("");
    setCriticality("");
    setYears("");
    setFetchNow(false);
    setPhase("idle");
    setStatusMsg("");
    setErrorMsg("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setPhase("saving");
    setStatusMsg("Saving supplier to SQLite…");

    try {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          hostname,
          role,
          service,
          algorithm: algorithm || "Unknown",
          exposure: exposure === "" ? null : Number(exposure),
          criticality: criticality === "" ? null : Number(criticality),
          years: years === "" ? null : Number(years),
          workflowNames: workflowName.trim() ? [workflowName.trim()] : [],
          linkLabel: linkLabel.trim() || undefined,
          dependsOnSupplierId: dependsOnId || undefined,
          dependsOnLabel: dependsOnLabel.trim() || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not save supplier.");
      }

      let latestWorkspace = json.workspace;
      const createdSupplier = json.supplier;
      if (json.createdLinks?.[0]?.id) {
        setHighlightLinkId(json.createdLinks[0].id);
      }
      setHighlightNodeId(createdSupplier.id);
      setData(latestWorkspace);

      if (fetchNow && hostname.trim()) {
        setPhase("fetching");
        setStatusMsg(`Fetching certificate evidence from ${hostname.trim()}…`);
        const fetchRes = await fetch("/api/evidence/fetch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            supplierId: createdSupplier.id,
            hostname: hostname.trim(),
          }),
        });
        const fetchJson = await fetchRes.json();
        if (fetchJson.workspace) {
          latestWorkspace = fetchJson.workspace;
          setData(latestWorkspace);
        }
        if (!fetchRes.ok) {
          // Supplier IS saved even if live TLS fetch failed/unavailable
          setPhase("success");
          setStatusMsg(
            `Supplier saved. Live fetch marked ${fetchJson.state === "unconfigured" ? "Not configured" : "Unavailable"}: ${fetchJson.error}`,
          );
          return;
        }
      }

      setPhase("success");
      setStatusMsg(
        fetchNow && hostname.trim()
          ? `Saved ${createdSupplier.name} with live TLS observation.`
          : `Saved ${createdSupplier.name} to the network.`,
      );

      window.setTimeout(
        () => {
          resetForm();
          closeAddModal();
        },
        reducedMotion ? 120 : 620,
      );
    } catch (err) {
      setPhase("error");
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save supplier.",
      );
    }
  }

  if (!addModalOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      className="atlas-dialog"
      aria-label="Add supplier"
      onCancel={(e) => {
        e.preventDefault();
        closeAddModal();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) closeAddModal();
      }}
    >
      <div className="dialog-head">
        <div>
          <span className="eyebrow">ONBOARD SUPPLIER</span>
          <h2>Add to network atlas</h2>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Close dialog"
          onClick={closeAddModal}
        >
          <X size={18} />
        </button>
      </div>

      <form className="atlas-form" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label>
            Supplier name *
            <input
              name="name"
              required
              maxLength={85}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Meridian Freight"
            />
          </label>
          <label>
            Assessed service *
            <input
              name="service"
              required
              maxLength={100}
              value={service}
              onChange={(e) => setService(e.target.value)}
              placeholder="e.g. Shipment manifest signing"
            />
          </label>
        </div>

        <div className="form-grid">
          <label>
            Public hostname (optional)
            <input
              name="hostname"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              placeholder="e.g. example.com or csrc.nist.gov"
            />
          </label>
          <label>
            Business role (optional)
            <input
              name="role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Freight & logistics"
            />
          </label>
        </div>

        {hostname.trim() && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={fetchNow}
              onChange={(e) => setFetchNow(e.target.checked)}
            />
            <Globe size={15} />
            <span>
              Fetch live public TLS certificate evidence immediately after saving
            </span>
          </label>
        )}

        <div className="form-grid">
          <label>
            Dependent workflow (optional)
            <input
              name="workflowName"
              list="existing-workflows"
              value={workflowName}
              onChange={(e) => setWorkflowName(e.target.value)}
              placeholder="e.g. Customs Clearance"
            />
            <datalist id="existing-workflows">
              {data.workflows.map((w) => (
                <option key={w.id} value={w.name} />
              ))}
            </datalist>
          </label>
          <label>
            What does this supplier provide?
            <input
              name="linkLabel"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="e.g. Signs clearance manifests"
            />
          </label>
        </div>

        {data.suppliers.length > 0 && (
          <div className="form-grid">
            <label>
              Depends on upstream supplier (optional)
              <select
                value={dependsOnId}
                onChange={(e) => setDependsOnId(e.target.value)}
              >
                <option value="">None</option>
                {data.suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name} ({sup.service})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Upstream dependency label
              <input
                value={dependsOnLabel}
                onChange={(e) => setDependsOnLabel(e.target.value)}
                placeholder="e.g. Supplies route telemetry"
              />
            </label>
          </div>
        )}

        <details className="form-details">
          <summary>
            Initial assessment inputs (optional — blank fields stay Unknown)
          </summary>
          <div className="form-grid">
            <label>
              Algorithm
              <input
                value={algorithm}
                onChange={(e) => setAlgorithm(e.target.value)}
                placeholder="Unknown"
              />
            </label>
            <label>
              Crypto exposure (0–100)
              <input
                type="number"
                min={0}
                max={100}
                value={exposure}
                onChange={(e) => setExposure(e.target.value)}
                placeholder="Unknown"
              />
            </label>
            <label>
              Business criticality (0–100)
              <input
                type="number"
                min={0}
                max={100}
                value={criticality}
                onChange={(e) => setCriticality(e.target.value)}
                placeholder="Unknown"
              />
            </label>
            <label>
              Retention / confidentiality (years)
              <input
                type="number"
                min={0}
                max={999}
                value={years}
                onChange={(e) => setYears(e.target.value)}
                placeholder="Unknown"
              />
            </label>
          </div>
        </details>

        {phase !== "idle" && (
          <div
            className={`submission-beam phase-${phase}`}
            role="status"
            aria-live="polite"
          >
            <div className="beam-track">
              <span className="beam-pulse" />
            </div>
            <div className="beam-status">
              {phase === "success" ? (
                <Check size={16} />
              ) : phase === "error" ? (
                <AlertCircle size={16} />
              ) : (
                <Sparkles size={16} />
              )}
              <span>{phase === "error" ? errorMsg : statusMsg}</span>
            </div>
          </div>
        )}

        <div className="dialog-actions">
          {phase === "success" && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                const targetId = data.suppliers[data.suppliers.length - 1]?.id;
                resetForm();
                closeAddModal();
                if (targetId) navigateTo(`/suppliers/${targetId}`);
              }}
            >
              Open assessment
            </button>
          )}
          <button
            type="submit"
            className="btn-primary"
            disabled={phase === "saving" || phase === "fetching"}
          >
            {phase === "saving"
              ? "Saving supplier…"
              : phase === "fetching"
                ? "Fetching certificate…"
                : phase === "success"
                  ? "Saved"
                  : phase === "error"
                    ? "Retry save"
                    : (
                      <>
                        <Plus size={16} />
                        Save supplier
                      </>
                    )}
          </button>
        </div>
      </form>
    </dialog>
  );
}
