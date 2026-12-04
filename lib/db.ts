import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  Evidence,
  FetchConfigInfo,
  Link,
  RehearsalState,
  Scenario,
  Supplier,
  Task,
  Workflow,
  WorkspaceData,
} from "./model";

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
  `);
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
  };
}

function rowToSupplier(
  row: Record<string, unknown>,
  evidence: Evidence[],
): Supplier {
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
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function getWorkspaceData(): WorkspaceData {
  const db = getDb();
  const evRows = db
    .prepare("SELECT * FROM evidence ORDER BY date DESC, created_at DESC")
    .all() as Record<string, unknown>[];
  const evBySupplier = new Map<string, Evidence[]>();
  for (const r of evRows) {
    const ev = rowToEvidence(r);
    const list = evBySupplier.get(ev.supplierId) || [];
    list.push(ev);
    evBySupplier.set(ev.supplierId, list);
  }

  const supRows = db
    .prepare("SELECT * FROM suppliers ORDER BY created_at ASC")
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

  return {
    suppliers,
    links,
    workflows,
    actions,
    rehearsals,
    fetchConfig: getFetchConfig(),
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
  return getSupplierById(id)!;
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
  }>,
): Supplier | null {
  const existing = getSupplierById(id);
  if (!existing) return null;
  const db = getDb();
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
  };
  db.prepare(
    `UPDATE suppliers SET
      name = ?, hostname = ?, role = ?, service = ?, algorithm = ?,
      years = ?, criticality = ?, exposure = ?, milestones_json = ?,
      summary = ?, recommendation = ?, question = ?, updated_at = ?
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
    now,
    id,
  );
  return getSupplierById(id);
}

export function deleteSupplier(id: string): boolean {
  const db = getDb();
  db.prepare("DELETE FROM links WHERE from_id = ? OR to_id = ?").run(id, id);
  const info = db.prepare("DELETE FROM suppliers WHERE id = ?").run(id);
  return info.changes > 0;
}

export function createLink(fromId: string, toId: string, label: string): Link {
  const db = getDb();
  const now = new Date().toISOString();
  const id = "lnk-" + crypto.randomUUID().slice(0, 8);
  db.prepare(
    "INSERT INTO links (id, from_id, to_id, label, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(id, fromId, toId, label.trim(), now);
  return { id, from: fromId, to: toId, label: label.trim(), createdAt: now };
}

export function deleteLink(id: string): boolean {
  const db = getDb();
  const info = db.prepare("DELETE FROM links WHERE id = ?").run(id);
  return info.changes > 0;
}

export function addEvidence(
  item: Omit<Evidence, "id" | "createdAt"> & { id?: string },
): Evidence {
  const db = getDb();
  const now = new Date().toISOString();
  const id = item.id || "ev-" + crypto.randomUUID().slice(0, 8);
  db.prepare(
    `INSERT INTO evidence (
      id, supplier_id, type, source, date, service, status, domain,
      observation, endpoint, live_meta_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
  );
  return { ...item, id, createdAt: now };
}

export function createAction(
  task: Omit<Task, "id" | "createdAt" | "updatedAt"> & { id?: string },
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
  return {
    id,
    ...next,
    createdAt: String(row.created_at),
    updatedAt: now,
  };
}

export function deleteAction(id: string): boolean {
  const db = getDb();
  const info = db.prepare("DELETE FROM actions WHERE id = ?").run(id);
  return info.changes > 0;
}

export function upsertRehearsal(
  supplierId: string,
  scenario: Scenario,
  ready: boolean,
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
  return { supplierId, scenario, ready, updatedAt: now };
}
