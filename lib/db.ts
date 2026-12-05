import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  AuditEvent,
  Evidence,
  FetchConfigInfo,
  Link,
  ReadinessStatus,
  RehearsalState,
  Scenario,
  ScoreSnapshot,
  ScoringConfig,
  Supplier,
  SupplierInputMeta,
  Task,
  VerificationStatus,
  Workflow,
  WorkspaceData,
} from "./model";
import { assess, evaluateReadinessGate } from "./model";
import type { SessionActor } from "./actor";

const DEFAULT_ACTOR: SessionActor = {
  userId: "local-user",
  displayName: "Local user",
  identityVerified: false,
};

function ensureColumn(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string,
) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as {
    name: string;
  }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

const globalForDb = globalThis as typeof globalThis & {
  __qrnmDb?: DatabaseSync;
};

function getDb(): DatabaseSync {
  if (globalForDb.__qrnmDb) return globalForDb.__qrnmDb;
  const dataDir = join(process.cwd(), "data");
  mkdirSync(dataDir, { recursive: true });
  const dbPath = process.env.QRNM_DB_PATH || join(dataDir, "qrnm.db");
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      hostname TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT '',
      service TEXT NOT NULL,
      algorithm TEXT NOT NULL DEFAULT 'Unknown',
      years INTEGER,
      criticality INTEGER,
      exposure INTEGER,
      milestones_json TEXT NOT NULL DEFAULT '[null,null,null,null]',
      summary TEXT NOT NULL DEFAULT '',
      recommendation TEXT NOT NULL DEFAULT '',
      question TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workflows (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS links (
      id TEXT PRIMARY KEY,
      from_id TEXT NOT NULL,
      to_id TEXT NOT NULL,
      label TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS evidence (
      id TEXT PRIMARY KEY,
      supplier_id TEXT NOT NULL,
      type TEXT NOT NULL,
      source TEXT NOT NULL,
      date TEXT NOT NULL,
      service TEXT NOT NULL,
      status TEXT NOT NULL,
      domain TEXT NOT NULL,
      observation TEXT NOT NULL,
      endpoint TEXT,
      live_meta_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS actions (
      id TEXT PRIMARY KEY,
      supplier_id TEXT NOT NULL,
      supplier_name TEXT NOT NULL DEFAULT '',
      service TEXT NOT NULL,
      reason TEXT NOT NULL,
      gap TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL,
      owner TEXT NOT NULL DEFAULT 'Unassigned',
      priority TEXT NOT NULL DEFAULT 'High',
      due TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS rehearsals (
      supplier_id TEXT PRIMARY KEY,
      scenario TEXT NOT NULL,
      ready INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS scoring_config (
      id TEXT PRIMARY KEY,
      formula_version TEXT NOT NULL DEFAULT 'Scoring formula v1',
      weights_json TEXT NOT NULL DEFAULT '[30,25,20,15,10]',
      updated_at TEXT NOT NULL,
      updated_by TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS score_snapshots (
      id TEXT PRIMARY KEY,
      supplier_id TEXT NOT NULL,
      assessment_version TEXT NOT NULL,
      formula_version TEXT NOT NULL,
      previous_score INTEGER,
      new_score INTEGER NOT NULL,
      confidence INTEGER NOT NULL,
      changed_inputs_json TEXT NOT NULL DEFAULT '[]',
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      identity_verified INTEGER NOT NULL DEFAULT 0,
      timestamp_utc TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      timestamp_utc TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      identity_verified INTEGER NOT NULL DEFAULT 0,
      event_type TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      supplier_id TEXT,
      before_summary TEXT NOT NULL DEFAULT '',
      after_summary TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      version_id TEXT NOT NULL DEFAULT ''
    );
  `);

  // Safe schema migrations preserving existing records
  ensureColumn(db, "suppliers", "readiness_status", "TEXT NOT NULL DEFAULT 'Assessment incomplete'");
  ensureColumn(db, "suppliers", "readiness_rationale", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "suppliers", "readiness_updated_at", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "suppliers", "readiness_updated_by", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "suppliers", "assessment_version", "INTEGER NOT NULL DEFAULT 1");
  ensureColumn(db, "suppliers", "archived", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "suppliers", "input_meta_json", "TEXT NOT NULL DEFAULT '{}'");

  ensureColumn(db, "evidence", "submitter_id", "TEXT NOT NULL DEFAULT 'local-user'");
  ensureColumn(db, "evidence", "submitter_name", "TEXT NOT NULL DEFAULT 'Local user'");
  ensureColumn(db, "evidence", "identity_verified", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "evidence", "submitted_at_utc", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "evidence", "verification_status", "TEXT NOT NULL DEFAULT 'Pending'");
  ensureColumn(db, "evidence", "reviewer_id", "TEXT");
  ensureColumn(db, "evidence", "reviewer_name", "TEXT");
  ensureColumn(db, "evidence", "reviewed_at_utc", "TEXT");
  ensureColumn(db, "evidence", "reviewer_note", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "evidence", "evidence_ref", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "evidence", "previous_evidence_id", "TEXT");

  // Backfill submitted_at_utc for pre-migration evidence rows
  db.exec(`
    UPDATE evidence SET submitted_at_utc = created_at WHERE submitted_at_utc = '';
    UPDATE evidence SET verification_status = 'Verified', reviewer_id = 'system-migration', reviewer_name = 'Pre-migration record', reviewed_at_utc = created_at
      WHERE status IN ('Live observation', 'Manually verified') AND verification_status = 'Pending' AND reviewer_id IS NULL;
  `);

  // Seed default scoring_config row if missing
  const cfg = db.prepare("SELECT id FROM scoring_config WHERE id = 'default'").get();
  if (!cfg) {
    db.prepare(
      "INSERT INTO scoring_config (id, formula_version, weights_json, updated_at, updated_by) VALUES ('default', 'Scoring formula v1', '[30,25,20,15,10]', ?, 'System')",
    ).run(new Date().toISOString());
  }

  globalForDb.__qrnmDb = db;
  return db;
}

export function getFetchConfig(): FetchConfigInfo {
  const tlsEnabled = process.env.QRNM_TLS_FETCH_ENABLED !== "false";
  const rawHosts = (process.env.QRNM_AUTHORIZED_HOSTS || "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  const ctSourceConfigured = Boolean(process.env.QRNM_CT_API_KEY?.trim());
  return {
    tlsEnabled,
    authorizedHostsConfigured: rawHosts.length > 0,
    authorizedHosts: rawHosts,
    ctSourceConfigured,
  };
}

function rowToEvidence(row: Record<string, unknown>): Evidence {
  return {
    id: String(row.id),
    supplierId: String(row.supplier_id),
    type: row.type as Evidence["type"],
    source: String(row.source),
    date: String(row.date),
    service: String(row.service),
    status: row.status as Evidence["status"],
    domain: row.domain as Evidence["domain"],
    observation: String(row.observation),
    endpoint: row.endpoint ? String(row.endpoint) : undefined,
    liveMeta: row.live_meta_json
      ? JSON.parse(String(row.live_meta_json))
      : undefined,
    createdAt: String(row.created_at),
    submitterId: String(row.submitter_id || "local-user"),
    submitterName: String(row.submitter_name || "Local user"),
    identityVerified: Number(row.identity_verified || 0) === 1,
    submittedAtUtc: String(row.submitted_at_utc || row.created_at),
    verificationStatus: (row.verification_status || "Pending") as VerificationStatus,
    reviewerId: row.reviewer_id ? String(row.reviewer_id) : undefined,
    reviewerName: row.reviewer_name ? String(row.reviewer_name) : undefined,
    reviewedAtUtc: row.reviewed_at_utc ? String(row.reviewed_at_utc) : undefined,
    reviewerNote: row.reviewer_note ? String(row.reviewer_note) : undefined,
    evidenceRef: row.evidence_ref ? String(row.evidence_ref) : undefined,
    previousEvidenceId: row.previous_evidence_id
      ? String(row.previous_evidence_id)
      : undefined,
  };
}

function rowToSupplier(
  row: Record<string, unknown>,
  evidence: Evidence[],
): Supplier {
  let inputMeta: SupplierInputMeta = {};
  try {
    inputMeta = JSON.parse(String(row.input_meta_json || "{}"));
  } catch {
    inputMeta = {};
  }
  return {
    id: String(row.id),
    name: String(row.name),
    hostname: String(row.hostname || ""),
    role: String(row.role || ""),
    service: String(row.service),
    algorithm: String(row.algorithm || "Unknown"),
    years: row.years === null ? null : Number(row.years),
    criticality: row.criticality === null ? null : Number(row.criticality),
    exposure: row.exposure === null ? null : Number(row.exposure),
    milestones: JSON.parse(String(row.milestones_json || "[null,null,null,null]")),
    summary: String(row.summary || ""),
    recommendation: String(row.recommendation || ""),
    question: String(row.question || ""),
    evidence,
    readinessStatus: (row.readiness_status || "Assessment incomplete") as ReadinessStatus,
    readinessRationale: String(row.readiness_rationale || ""),
    readinessUpdatedAt: row.readiness_updated_at
      ? String(row.readiness_updated_at)
      : undefined,
    readinessUpdatedBy: row.readiness_updated_by
      ? String(row.readiness_updated_by)
      : undefined,
    assessmentVersion: Number(row.assessment_version || 1),
    archived: Number(row.archived || 0) === 1,
    inputMeta,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function getScoringConfig(): ScoringConfig {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM scoring_config WHERE id = 'default'")
    .get() as Record<string, unknown> | undefined;
  if (!row) {
    return {
      formulaVersion: "Scoring formula v1",
      weights: [30, 25, 20, 15, 10],
      updatedAt: new Date().toISOString(),
      updatedBy: "System",
    };
  }
  return {
    formulaVersion: String(row.formula_version),
    weights: JSON.parse(String(row.weights_json || "[30,25,20,15,10]")),
    updatedAt: String(row.updated_at),
    updatedBy: String(row.updated_by),
  };
}

export function getWorkspaceData(): WorkspaceData {
  const db = getDb();
  const evRows = db
    .prepare("SELECT * FROM evidence ORDER BY submitted_at_utc DESC, created_at DESC")
    .all() as Record<string, unknown>[];
  const evBySupplier = new Map<string, Evidence[]>();
  for (const r of evRows) {
    const ev = rowToEvidence(r);
    const list = evBySupplier.get(ev.supplierId) || [];
    list.push(ev);
    evBySupplier.set(ev.supplierId, list);
  }

  const supRows = db
    .prepare("SELECT * FROM suppliers WHERE archived = 0 ORDER BY created_at ASC")
    .all() as Record<string, unknown>[];
  const suppliers = supRows.map((r) =>
    rowToSupplier(r, evBySupplier.get(String(r.id)) || []),
  );

  const workflowRows = db
    .prepare("SELECT * FROM workflows ORDER BY created_at ASC")
    .all() as Record<string, unknown>[];
  const workflows: Workflow[] = workflowRows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description || ""),
    createdAt: String(r.created_at),
  }));

  const linkRows = db
    .prepare("SELECT * FROM links ORDER BY created_at ASC")
    .all() as Record<string, unknown>[];
  const links: Link[] = linkRows.map((r) => ({
    id: String(r.id),
    from: String(r.from_id),
    to: String(r.to_id),
    label: String(r.label),
    createdAt: String(r.created_at),
  }));

  const actionRows = db
    .prepare("SELECT * FROM actions ORDER BY created_at DESC")
    .all() as Record<string, unknown>[];
  const actions: Task[] = actionRows.map((r) => ({
    id: String(r.id),
    supplierId: String(r.supplier_id),
    supplierName: String(r.supplier_name || ""),
    service: String(r.service),
    reason: String(r.reason),
    gap: String(r.gap || ""),
    kind: String(r.kind),
    owner: String(r.owner || "Unassigned"),
    priority: String(r.priority || "High"),
    due: String(r.due || ""),
    status: String(r.status || "Open"),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));

  const rehRows = db
    .prepare("SELECT * FROM rehearsals")
    .all() as Record<string, unknown>[];
  const rehearsals: Record<string, RehearsalState> = {};
  for (const r of rehRows) {
    rehearsals[String(r.supplier_id)] = {
      supplierId: String(r.supplier_id),
      scenario: String(r.scenario) as Scenario,
      ready: Number(r.ready) === 1,
      updatedAt: String(r.updated_at),
    };
  }

  const snapRows = db
    .prepare("SELECT * FROM score_snapshots ORDER BY timestamp_utc DESC LIMIT 200")
    .all() as Record<string, unknown>[];
  const scoreSnapshots: ScoreSnapshot[] = snapRows.map((r) => ({
    id: String(r.id),
    supplierId: String(r.supplier_id),
    assessmentVersion: String(r.assessment_version),
    formulaVersion: String(r.formula_version),
    previousScore: r.previous_score === null ? null : Number(r.previous_score),
    newScore: Number(r.new_score),
    confidence: Number(r.confidence),
    changedInputs: JSON.parse(String(r.changed_inputs_json || "[]")),
    actorId: String(r.actor_id),
    actorName: String(r.actor_name),
    identityVerified: Number(r.identity_verified || 0) === 1,
    timestampUtc: String(r.timestamp_utc),
    reason: String(r.reason || ""),
  }));

  const auditRows = db
    .prepare("SELECT * FROM audit_log ORDER BY timestamp_utc DESC LIMIT 300")
    .all() as Record<string, unknown>[];
  const auditLog: AuditEvent[] = auditRows.map((r) => ({
    id: String(r.id),
    timestampUtc: String(r.timestamp_utc),
    actorId: String(r.actor_id),
    actorName: String(r.actor_name),
    identityVerified: Number(r.identity_verified || 0) === 1,
    eventType: String(r.event_type),
    entityType: String(r.entity_type),
    entityId: String(r.entity_id),
    supplierId: r.supplier_id ? String(r.supplier_id) : undefined,
    beforeSummary: String(r.before_summary || ""),
    afterSummary: String(r.after_summary || ""),
    reason: String(r.reason || ""),
    versionId: String(r.version_id || ""),
  }));

  return {
    suppliers,
    links,
    workflows,
    actions,
    rehearsals,
    fetchConfig: getFetchConfig(),
    scoringConfig: getScoringConfig(),
    scoreSnapshots,
    auditLog,
  };
}

export function getSupplierById(id: string): Supplier | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM suppliers WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  const evRows = db
    .prepare(
      "SELECT * FROM evidence WHERE supplier_id = ? ORDER BY date DESC, created_at DESC",
    )
    .all(id) as Record<string, unknown>[];
  return rowToSupplier(row, evRows.map(rowToEvidence));
}

export function createWorkflow(name: string, description = ""): Workflow {
  const db = getDb();
  const cleanName = name.trim();
  const existing = db
    .prepare("SELECT * FROM workflows WHERE LOWER(name) = LOWER(?)")
    .get(cleanName) as Record<string, unknown> | undefined;
  if (existing) {
    return {
      id: String(existing.id),
      name: String(existing.name),
      description: String(existing.description || ""),
      createdAt: String(existing.created_at),
    };
  }
  const now = new Date().toISOString();
  const id = "wf-" + crypto.randomUUID().slice(0, 8);
  db.prepare(
    "INSERT INTO workflows (id, name, description, created_at) VALUES (?, ?, ?, ?)",
  ).run(id, cleanName, description.trim(), now);
  return { id, name: cleanName, description: description.trim(), createdAt: now };
}

export function appendAuditEvent(input: {
  actor?: SessionActor;
  eventType: string;
  entityType: string;
  entityId: string;
  supplierId?: string;
  beforeSummary?: string;
  afterSummary?: string;
  reason?: string;
  versionId?: string;
}): AuditEvent {
  const db = getDb();
  const actor = input.actor || DEFAULT_ACTOR;
  const id = "aud-" + crypto.randomUUID().slice(0, 10);
  const timestampUtc = new Date().toISOString();
  db.prepare(
    `INSERT INTO audit_log (
      id, timestamp_utc, actor_id, actor_name, identity_verified,
      event_type, entity_type, entity_id, supplier_id,
      before_summary, after_summary, reason, version_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    timestampUtc,
    actor.userId,
    actor.displayName,
    actor.identityVerified ? 1 : 0,
    input.eventType,
    input.entityType,
    input.entityId,
    input.supplierId || null,
    input.beforeSummary || "",
    input.afterSummary || "",
    input.reason || "",
    input.versionId || "",
  );
  return {
    id,
    timestampUtc,
    actorId: actor.userId,
    actorName: actor.displayName,
    identityVerified: actor.identityVerified,
    eventType: input.eventType,
    entityType: input.entityType,
    entityId: input.entityId,
    supplierId: input.supplierId,
    beforeSummary: input.beforeSummary || "",
    afterSummary: input.afterSummary || "",
    reason: input.reason || "",
    versionId: input.versionId || "",
  };
}

export function recordScoreSnapshot(input: {
  supplierId: string;
  previousScore: number | null;
  changedInputs: string[];
  actor?: SessionActor;
  reason: string;
}): ScoreSnapshot | null {
  const sup = getSupplierById(input.supplierId);
  if (!sup) return null;
  const db = getDb();
  const actor = input.actor || DEFAULT_ACTOR;
  const cfg = getScoringConfig();
  const linkRows = db.prepare("SELECT * FROM links").all() as Record<string, unknown>[];
  const links: Link[] = linkRows.map((r) => ({
    id: String(r.id),
    from: String(r.from_id),
    to: String(r.to_id),
    label: String(r.label),
  }));
  const wfRows = db.prepare("SELECT * FROM workflows").all() as Record<string, unknown>[];
  const workflows: Workflow[] = wfRows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description || ""),
  }));
  const a = assess(sup, links, workflows, new Date(), cfg.weights, cfg.formulaVersion);
  const id = "snap-" + crypto.randomUUID().slice(0, 10);
  const timestampUtc = new Date().toISOString();
  const assessmentVersion = `Assessment v${sup.assessmentVersion || 1}`;
  db.prepare(
    `INSERT INTO score_snapshots (
      id, supplier_id, assessment_version, formula_version,
      previous_score, new_score, confidence, changed_inputs_json,
      actor_id, actor_name, identity_verified, timestamp_utc, reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    sup.id,
    assessmentVersion,
    cfg.formulaVersion,
    input.previousScore,
    a.total,
    a.confidence,
    JSON.stringify(input.changedInputs),
    actor.userId,
    actor.displayName,
    actor.identityVerified ? 1 : 0,
    timestampUtc,
    input.reason,
  );
  return {
    id,
    supplierId: sup.id,
    assessmentVersion,
    formulaVersion: cfg.formulaVersion,
    previousScore: input.previousScore,
    newScore: a.total,
    confidence: a.confidence,
    changedInputs: input.changedInputs,
    actorId: actor.userId,
    actorName: actor.displayName,
    identityVerified: actor.identityVerified,
    timestampUtc,
    reason: input.reason,
  };
}

export function updateScoringConfig(
  weights: number[],
  actor: SessionActor = DEFAULT_ACTOR,
  reason = "Updated configurable heuristic weights",
): ScoringConfig {
  const db = getDb();
  const prev = getScoringConfig();
  const match = prev.formulaVersion.match(/v(\d+)$/i);
  const nextNum = match ? Number(match[1]) + 1 : 2;
  const nextVersion = `Scoring formula v${nextNum}`;
  const now = new Date().toISOString();
  db.prepare(
    "UPDATE scoring_config SET formula_version = ?, weights_json = ?, updated_at = ?, updated_by = ? WHERE id = 'default'",
  ).run(nextVersion, JSON.stringify(weights), now, actor.displayName);

  appendAuditEvent({
    actor,
    eventType: "scoring.formula_changed",
    entityType: "scoring_config",
    entityId: "default",
    beforeSummary: `${prev.formulaVersion} [${prev.weights.join(", ")}]`,
    afterSummary: `${nextVersion} [${weights.join(", ")}]`,
    reason,
    versionId: nextVersion,
  });

  // Record recalculated snapshot for every active supplier
  const supRows = db
    .prepare("SELECT id FROM suppliers WHERE archived = 0")
    .all() as { id: string }[];
  for (const row of supRows) {
    recordScoreSnapshot({
      supplierId: row.id,
      previousScore: null,
      changedInputs: ["formula_weights"],
      actor,
      reason: `Formula updated to ${nextVersion}: ${reason}`,
    });
  }
  return getScoringConfig();
}

export function createSupplier(input: {
  name: string;
  hostname?: string;
  role?: string;
  service: string;
  algorithm?: string;
  years?: number | null;
  criticality?: number | null;
  exposure?: number | null;
  milestones?: (boolean | null)[];
  summary?: string;
  recommendation?: string;
  question?: string;
  actor?: SessionActor;
}): Supplier {
  const db = getDb();
  const now = new Date().toISOString();
  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 28);
  const id = `${slug || "supplier"}-${crypto.randomUUID().slice(0, 6)}`;
  const milestones = input.milestones || [null, null, null, null];
  const recommendation =
    input.recommendation?.trim() ||
    `Verify ${input.service.trim()} cryptographic inventory and migration milestones.`;
  const question =
    input.question?.trim() ||
    `Which algorithms secure ${input.service.trim()}, how long are records retained, and what is the post-quantum migration schedule?`;

  db.prepare(
    `INSERT INTO suppliers (
      id, name, hostname, role, service, algorithm, years, criticality, exposure,
      milestones_json, summary, recommendation, question, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.name.trim(),
    (input.hostname || "").trim().toLowerCase(),
    (input.role || "").trim(),
    input.service.trim(),
    (input.algorithm || "").trim() || "Unknown",
    input.years ?? null,
    input.criticality ?? null,
    input.exposure ?? null,
    JSON.stringify(milestones),
    (input.summary || "").trim(),
    recommendation,
    question,
    now,
    now,
  );
  const created = getSupplierById(id)!;
  appendAuditEvent({
    actor: input.actor,
    eventType: "supplier.created",
    entityType: "supplier",
    entityId: id,
    supplierId: id,
    beforeSummary: "None",
    afterSummary: `${created.name} (${created.service}) · Assessment v1`,
    reason: "Supplier onboarded",
    versionId: "Assessment v1",
  });
  recordScoreSnapshot({
    supplierId: id,
    previousScore: null,
    changedInputs: ["initial_onboarding"],
    actor: input.actor,
    reason: "Initial supplier onboarding",
  });
  return created;
}

export function updateSupplier(
  id: string,
  patch: Partial<{
    name: string;
    hostname: string;
    role: string;
    service: string;
    algorithm: string;
    years: number | null;
    criticality: number | null;
    exposure: number | null;
    milestones: (boolean | null)[];
    summary: string;
    recommendation: string;
    question: string;
    inputMeta: SupplierInputMeta;
    archived: boolean;
  }>,
  actor: SessionActor = DEFAULT_ACTOR,
  reason = "Updated supplier details",
): Supplier | null {
  const existing = getSupplierById(id);
  if (!existing) return null;
  const db = getDb();
  const cfg = getScoringConfig();
  const linkRows = db.prepare("SELECT * FROM links").all() as Record<string, unknown>[];
  const links: Link[] = linkRows.map((r) => ({
    id: String(r.id),
    from: String(r.from_id),
    to: String(r.to_id),
    label: String(r.label),
  }));
  const prevAssess = assess(existing, links, [], new Date(), cfg.weights, cfg.formulaVersion);

  const now = new Date().toISOString();
  const next = {
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    hostname:
      patch.hostname !== undefined
        ? patch.hostname.trim().toLowerCase()
        : existing.hostname,
    role: patch.role !== undefined ? patch.role.trim() : existing.role,
    service:
      patch.service !== undefined ? patch.service.trim() : existing.service,
    algorithm:
      patch.algorithm !== undefined
        ? patch.algorithm.trim() || "Unknown"
        : existing.algorithm,
    years: patch.years !== undefined ? patch.years : existing.years,
    criticality:
      patch.criticality !== undefined ? patch.criticality : existing.criticality,
    exposure: patch.exposure !== undefined ? patch.exposure : existing.exposure,
    milestones:
      patch.milestones !== undefined ? patch.milestones : existing.milestones,
    summary:
      patch.summary !== undefined ? patch.summary.trim() : existing.summary,
    recommendation:
      patch.recommendation !== undefined
        ? patch.recommendation.trim()
        : existing.recommendation,
    question:
      patch.question !== undefined ? patch.question.trim() : existing.question,
    inputMeta:
      patch.inputMeta !== undefined
        ? { ...(existing.inputMeta || {}), ...patch.inputMeta }
        : existing.inputMeta || {},
    archived: patch.archived !== undefined ? patch.archived : Boolean(existing.archived),
  };

  const changedInputs: string[] = [];
  if (next.algorithm !== existing.algorithm) changedInputs.push("algorithm");
  if (next.exposure !== existing.exposure) changedInputs.push("exposure");
  if (next.years !== existing.years) changedInputs.push("years");
  if (next.criticality !== existing.criticality) changedInputs.push("criticality");
  if (JSON.stringify(next.milestones) !== JSON.stringify(existing.milestones)) {
    changedInputs.push("milestones");
  }

  const nextVersion =
    changedInputs.length > 0 ? (existing.assessmentVersion || 1) + 1 : existing.assessmentVersion || 1;
  const versionStr = `Assessment v${nextVersion}`;

  db.prepare(
    `UPDATE suppliers SET
      name = ?, hostname = ?, role = ?, service = ?, algorithm = ?,
      years = ?, criticality = ?, exposure = ?, milestones_json = ?,
      summary = ?, recommendation = ?, question = ?, input_meta_json = ?,
      assessment_version = ?, archived = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    next.name,
    next.hostname,
    next.role,
    next.service,
    next.algorithm,
    next.years,
    next.criticality,
    next.exposure,
    JSON.stringify(next.milestones),
    next.summary,
    next.recommendation,
    next.question,
    JSON.stringify(next.inputMeta),
    nextVersion,
    next.archived ? 1 : 0,
    now,
    id,
  );

  appendAuditEvent({
    actor,
    eventType: patch.archived ? "supplier.archived" : changedInputs.length > 0 ? "scoring.inputs_changed" : "supplier.updated",
    entityType: "supplier",
    entityId: id,
    supplierId: id,
    beforeSummary: `alg=${existing.algorithm}, exp=${existing.exposure ?? "Unknown"}, crit=${existing.criticality ?? "Unknown"}, years=${existing.years ?? "Unknown"}`,
    afterSummary: `alg=${next.algorithm}, exp=${next.exposure ?? "Unknown"}, crit=${next.criticality ?? "Unknown"}, years=${next.years ?? "Unknown"}`,
    reason,
    versionId: `${versionStr} · ${cfg.formulaVersion}`,
  });

  if (changedInputs.length > 0) {
    recordScoreSnapshot({
      supplierId: id,
      previousScore: prevAssess.total,
      changedInputs,
      actor,
      reason,
    });
  }

  return getSupplierById(id);
}

export function updateSupplierReadiness(
  id: string,
  readinessStatus: ReadinessStatus,
  rationale: string,
  actor: SessionActor = DEFAULT_ACTOR,
): { ok: true; supplier: Supplier } | { ok: false; reasons: string[] } {
  const existing = getSupplierById(id);
  if (!existing) {
    return { ok: false, reasons: ["Supplier not found."] };
  }
  const db = getDb();
  const linkRows = db.prepare("SELECT * FROM links").all() as Record<string, unknown>[];
  const links: Link[] = linkRows.map((r) => ({
    id: String(r.id),
    from: String(r.from_id),
    to: String(r.to_id),
    label: String(r.label),
  }));
  const gate = evaluateReadinessGate(existing, links);
  if (readinessStatus === "Quantum-ready" && !gate.eligible) {
    return { ok: false, reasons: gate.reasons };
  }
  const now = new Date().toISOString();
  const nextVersion = (existing.assessmentVersion || 1) + 1;
  db.prepare(
    `UPDATE suppliers SET
      readiness_status = ?, readiness_rationale = ?, readiness_updated_at = ?,
      readiness_updated_by = ?, assessment_version = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    readinessStatus,
    rationale.trim(),
    now,
    actor.displayName,
    nextVersion,
    now,
    id,
  );

  appendAuditEvent({
    actor,
    eventType: "readiness.changed",
    entityType: "supplier",
    entityId: id,
    supplierId: id,
    beforeSummary: existing.readinessStatus,
    afterSummary: `${readinessStatus} (evidence: ${gate.consideredEvidenceIds.join(", ") || "none"})`,
    reason: rationale.trim(),
    versionId: `Assessment v${nextVersion}`,
  });

  return { ok: true, supplier: getSupplierById(id)! };
}

export function deleteSupplier(
  id: string,
  actor: SessionActor = DEFAULT_ACTOR,
): boolean {
  const existing = getSupplierById(id);
  if (!existing) return false;
  const db = getDb();
  db.prepare("DELETE FROM links WHERE from_id = ? OR to_id = ?").run(id, id);
  const info = db.prepare("DELETE FROM suppliers WHERE id = ?").run(id);
  if (info.changes > 0) {
    appendAuditEvent({
      actor,
      eventType: "supplier.archived",
      entityType: "supplier",
      entityId: id,
      supplierId: id,
      beforeSummary: `${existing.name} (${existing.service})`,
      afterSummary: "Removed from active workspace",
      reason: "Supplier removed",
      versionId: `Assessment v${existing.assessmentVersion || 1}`,
    });
  }
  return info.changes > 0;
}

export function createLink(
  fromId: string,
  toId: string,
  label: string,
  actor: SessionActor = DEFAULT_ACTOR,
): Link {
  const db = getDb();
  const now = new Date().toISOString();
  const id = "lnk-" + crypto.randomUUID().slice(0, 8);
  db.prepare(
    "INSERT INTO links (id, from_id, to_id, label, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(id, fromId, toId, label.trim(), now);
  appendAuditEvent({
    actor,
    eventType: "link.created",
    entityType: "link",
    entityId: id,
    supplierId: fromId,
    beforeSummary: "None",
    afterSummary: `${fromId} -> ${toId} (${label.trim()})`,
    reason: "Dependency relationship created",
  });
  recordScoreSnapshot({
    supplierId: fromId,
    previousScore: null,
    changedInputs: ["downstream_relationship"],
    actor,
    reason: `Added relationship to ${toId}`,
  });
  return { id, from: fromId, to: toId, label: label.trim(), createdAt: now };
}

export function updateLink(
  id: string,
  patch: { label?: string; to?: string },
  actor: SessionActor = DEFAULT_ACTOR,
  reason = "Updated supplier relationship",
): Link | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM links WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  const fromId = String(row.from_id);
  const prevTo = String(row.to_id);
  const prevLabel = String(row.label);
  const nextTo = patch.to !== undefined ? patch.to.trim() : prevTo;
  const nextLabel = patch.label !== undefined ? patch.label.trim() : prevLabel;
  db.prepare("UPDATE links SET to_id = ?, label = ? WHERE id = ?").run(
    nextTo,
    nextLabel,
    id,
  );
  appendAuditEvent({
    actor,
    eventType: "link.updated",
    entityType: "link",
    entityId: id,
    supplierId: fromId,
    beforeSummary: `${fromId} -> ${prevTo} (${prevLabel})`,
    afterSummary: `${fromId} -> ${nextTo} (${nextLabel})`,
    reason,
  });
  recordScoreSnapshot({
    supplierId: fromId,
    previousScore: null,
    changedInputs: ["downstream_relationship"],
    actor,
    reason,
  });
  return {
    id,
    from: fromId,
    to: nextTo,
    label: nextLabel,
    createdAt: String(row.created_at),
  };
}

export function deleteLink(
  id: string,
  actor: SessionActor = DEFAULT_ACTOR,
): boolean {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM links WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  const info = db.prepare("DELETE FROM links WHERE id = ?").run(id);
  if (info.changes > 0 && row) {
    const fromId = String(row.from_id);
    appendAuditEvent({
      actor,
      eventType: "link.deleted",
      entityType: "link",
      entityId: id,
      supplierId: fromId,
      beforeSummary: `${fromId} -> ${String(row.to_id)} (${String(row.label)})`,
      afterSummary: "Removed",
      reason: "Dependency relationship removed",
    });
    recordScoreSnapshot({
      supplierId: fromId,
      previousScore: null,
      changedInputs: ["downstream_relationship"],
      actor,
      reason: `Removed relationship to ${String(row.to_id)}`,
    });
  }
  return info.changes > 0;
}

export function addEvidence(
  item: Omit<
    Evidence,
    | "id"
    | "createdAt"
    | "submitterId"
    | "submitterName"
    | "identityVerified"
    | "submittedAtUtc"
    | "verificationStatus"
  > & {
    id?: string;
    actor?: SessionActor;
    verificationStatus?: VerificationStatus;
    reviewerId?: string;
    reviewerName?: string;
    reviewedAtUtc?: string;
    reviewerNote?: string;
    evidenceRef?: string;
    previousEvidenceId?: string;
  },
): Evidence {
  const db = getDb();
  const now = new Date().toISOString();
  const id = item.id || "ev-" + crypto.randomUUID().slice(0, 8);
  const actor = item.actor || DEFAULT_ACTOR;
  const isLive = item.status === "Live observation";
  const verificationStatus: VerificationStatus =
    item.verificationStatus || (isLive ? "Verified" : "Pending");
  const reviewerId = isLive ? "system-tls-observer" : item.reviewerId || null;
  const reviewerName = isLive ? "System TLS Observer" : item.reviewerName || null;
  const reviewedAtUtc = isLive ? now : item.reviewedAtUtc || null;

  // If replacing/correcting an earlier record, mark old record Superseded without deleting it
  if (item.previousEvidenceId) {
    const prev = db
      .prepare("SELECT * FROM evidence WHERE id = ?")
      .get(item.previousEvidenceId) as Record<string, unknown> | undefined;
    if (prev) {
      db.prepare(
        "UPDATE evidence SET verification_status = 'Superseded', reviewer_note = CASE WHEN reviewer_note = '' THEN ? ELSE reviewer_note END WHERE id = ?",
      ).run(`Superseded by ${id}`, item.previousEvidenceId);
      appendAuditEvent({
        actor,
        eventType: "evidence.superseded",
        entityType: "evidence",
        entityId: item.previousEvidenceId,
        supplierId: item.supplierId,
        beforeSummary: `${String(prev.verification_status)} (${String(prev.source)})`,
        afterSummary: `Superseded by ${id}`,
        reason: `Replaced by new evidence ${id}`,
      });
    }
  }

  db.prepare(
    `INSERT INTO evidence (
      id, supplier_id, type, source, date, service, status, domain,
      observation, endpoint, live_meta_json, created_at,
      submitter_id, submitter_name, identity_verified, submitted_at_utc,
      verification_status, reviewer_id, reviewer_name, reviewed_at_utc,
      reviewer_note, evidence_ref, previous_evidence_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    item.supplierId,
    item.type,
    item.source.trim(),
    item.date,
    item.service.trim(),
    item.status,
    item.domain,
    item.observation.trim(),
    item.endpoint ? item.endpoint.trim() : null,
    item.liveMeta ? JSON.stringify(item.liveMeta) : null,
    now,
    actor.userId,
    actor.displayName,
    actor.identityVerified ? 1 : 0,
    now,
    verificationStatus,
    reviewerId,
    reviewerName,
    reviewedAtUtc,
    item.reviewerNote || "",
    item.evidenceRef || "",
    item.previousEvidenceId || null,
  );

  appendAuditEvent({
    actor,
    eventType: "evidence.submitted",
    entityType: "evidence",
    entityId: id,
    supplierId: item.supplierId,
    beforeSummary: item.previousEvidenceId ? `Replaces ${item.previousEvidenceId}` : "None",
    afterSummary: `${item.domain} · ${item.type} · ${verificationStatus}`,
    reason: `Submitted ${item.source.trim()}`,
  });

  return rowToEvidence(
    db.prepare("SELECT * FROM evidence WHERE id = ?").get(id) as Record<
      string,
      unknown
    >,
  );
}

export function verifyOrRejectEvidence(
  id: string,
  action: "verify" | "reject",
  actor: SessionActor = DEFAULT_ACTOR,
  reviewerNote = "",
): Evidence | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM evidence WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  const prevStatus = String(row.verification_status || "Pending");
  const nextStatus: VerificationStatus = action === "verify" ? "Verified" : "Rejected";
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE evidence SET
      verification_status = ?, reviewer_id = ?, reviewer_name = ?,
      reviewed_at_utc = ?, reviewer_note = ?
     WHERE id = ?`,
  ).run(
    nextStatus,
    actor.userId,
    actor.displayName,
    now,
    reviewerNote.trim(),
    id,
  );

  const supplierId = String(row.supplier_id);
  appendAuditEvent({
    actor,
    eventType: action === "verify" ? "evidence.verified" : "evidence.rejected",
    entityType: "evidence",
    entityId: id,
    supplierId,
    beforeSummary: prevStatus,
    afterSummary: nextStatus,
    reason: reviewerNote.trim() || (action === "verify" ? "Evidence verified" : "Evidence rejected"),
  });

  recordScoreSnapshot({
    supplierId,
    previousScore: null,
    changedInputs: ["evidence_verification"],
    actor,
    reason: `Evidence ${id} marked ${nextStatus}`,
  });

  return rowToEvidence(
    db.prepare("SELECT * FROM evidence WHERE id = ?").get(id) as Record<
      string,
      unknown
    >,
  );
}

export function createAction(
  task: Omit<Task, "id" | "createdAt" | "updatedAt"> & { id?: string },
  actor: SessionActor = DEFAULT_ACTOR,
): Task {
  const db = getDb();
  const now = new Date().toISOString();
  const id = task.id || "act-" + crypto.randomUUID().slice(0, 8);
  const sup = getSupplierById(task.supplierId);
  const supplierName = task.supplierName || sup?.name || "";
  db.prepare(
    `INSERT INTO actions (
      id, supplier_id, supplier_name, service, reason, gap, kind, owner,
      priority, due, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    task.supplierId,
    supplierName,
    task.service.trim(),
    task.reason.trim(),
    task.gap.trim(),
    task.kind,
    task.owner.trim() || "Unassigned",
    task.priority || "High",
    task.due || "",
    task.status || "Open",
    now,
    now,
  );
  appendAuditEvent({
    actor,
    eventType: "action.created",
    entityType: "action",
    entityId: id,
    supplierId: task.supplierId,
    beforeSummary: "None",
    afterSummary: `${task.priority || "High"} · ${task.kind}: ${task.reason.trim()}`,
    reason: "Remediation action created",
  });
  return {
    ...task,
    id,
    supplierName,
    createdAt: now,
    updatedAt: now,
  };
}

export function updateAction(
  id: string,
  patch: Partial<Omit<Task, "id" | "createdAt">>,
  actor: SessionActor = DEFAULT_ACTOR,
): Task | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM actions WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  const now = new Date().toISOString();
  const next = {
    supplierId: patch.supplierId ?? String(row.supplier_id),
    supplierName: patch.supplierName ?? String(row.supplier_name || ""),
    service: patch.service !== undefined ? patch.service.trim() : String(row.service),
    reason: patch.reason !== undefined ? patch.reason.trim() : String(row.reason),
    gap: patch.gap !== undefined ? patch.gap.trim() : String(row.gap || ""),
    kind: patch.kind ?? String(row.kind),
    owner: patch.owner !== undefined ? patch.owner.trim() : String(row.owner),
    priority: patch.priority ?? String(row.priority),
    due: patch.due !== undefined ? patch.due : String(row.due || ""),
    status: patch.status ?? String(row.status),
  };
  db.prepare(
    `UPDATE actions SET
      supplier_id = ?, supplier_name = ?, service = ?, reason = ?, gap = ?,
      kind = ?, owner = ?, priority = ?, due = ?, status = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    next.supplierId,
    next.supplierName,
    next.service,
    next.reason,
    next.gap,
    next.kind,
    next.owner,
    next.priority,
    next.due,
    next.status,
    now,
    id,
  );
  appendAuditEvent({
    actor,
    eventType: "action.updated",
    entityType: "action",
    entityId: id,
    supplierId: next.supplierId,
    beforeSummary: `${String(row.status)} (${String(row.priority)})`,
    afterSummary: `${next.status} (${next.priority})`,
    reason: "Action item updated",
  });
  return {
    id,
    ...next,
    createdAt: String(row.created_at),
    updatedAt: now,
  };
}

export function deleteAction(
  id: string,
  actor: SessionActor = DEFAULT_ACTOR,
): boolean {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM actions WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  const info = db.prepare("DELETE FROM actions WHERE id = ?").run(id);
  if (info.changes > 0 && row) {
    appendAuditEvent({
      actor,
      eventType: "action.deleted",
      entityType: "action",
      entityId: id,
      supplierId: String(row.supplier_id),
      beforeSummary: String(row.reason),
      afterSummary: "Deleted",
      reason: "Action item removed",
    });
  }
  return info.changes > 0;
}

export function upsertRehearsal(
  supplierId: string,
  scenario: Scenario,
  ready: boolean,
  actor: SessionActor = DEFAULT_ACTOR,
): RehearsalState {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO rehearsals (supplier_id, scenario, ready, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(supplier_id) DO UPDATE SET
       scenario = excluded.scenario,
       ready = excluded.ready,
       updated_at = excluded.updated_at`,
  ).run(supplierId, scenario, ready ? 1 : 0, now);
  appendAuditEvent({
    actor,
    eventType: "simulation.run",
    entityType: "rehearsal",
    entityId: supplierId,
    supplierId,
    beforeSummary: "Simulation",
    afterSummary: `${scenario} (verifier ready=${ready})`,
    reason: "Migration simulation run (not observed data)",
  });
  return { supplierId, scenario, ready, updatedAt: now };
}
