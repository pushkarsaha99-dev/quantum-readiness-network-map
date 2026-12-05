export const manufacturer = "Your Organization";
export const projectIdentity = {
  title: "Quantum-Readiness Network Map",
  tagline: "Find the weak links in a supplier network.",
  team: "TEAM HACKSMITH · CODERED’26 · UNISYS Track 05 · PS 03",
};

export const statusOptions = [
  "Live observation",
  "Manually verified",
  "Supplier-reported",
  "Estimated",
] as const;
export type EvidenceStatus = (typeof statusOptions)[number];

export const manualStatusOptions = [
  "Manually verified",
  "Supplier-reported",
  "Estimated",
] as const;

export const evidenceTypes = [
  "Questionnaire response",
  "Vendor documentation",
  "Inventory extract",
  "Migration plan",
  "Retention policy",
  "Sample certificate metadata",
] as const;
export type EvidenceType = (typeof evidenceTypes)[number];

export const domains = [
  "Cryptography",
  "Retention",
  "Criticality",
  "Milestones",
] as const;
export type Domain = (typeof domains)[number];

export type LiveCertMeta = {
  hostname: string;
  observedAt: string;
  source: string;
  keyAlgorithm: string;
  signatureAlgorithm: string;
  issuer: string;
  subject: string;
  validFrom: string;
  validTo: string;
  fingerprint256: string;
  serialNumber: string;
  fetchState: "fresh" | "stored" | "stale" | "unavailable" | "unconfigured";
  error?: string;
};

export const verificationStatuses = [
  "Pending",
  "Verified",
  "Rejected",
  "Superseded",
] as const;
export type VerificationStatus = (typeof verificationStatuses)[number];

export const readinessStatuses = [
  "Quantum-ready",
  "Insufficient verified evidence",
  "Assessment incomplete",
] as const;
export type ReadinessStatus = (typeof readinessStatuses)[number];

export const inputSources = [
  "observed evidence",
  "supplier-reported",
  "analyst judgment",
  "unknown",
] as const;
export type InputSource = (typeof inputSources)[number];

export type InputAttribution = {
  source: InputSource;
  rationale: string;
  supportingEvidenceId?: string;
};

export type SupplierInputMeta = {
  exposure?: InputAttribution;
  years?: InputAttribution;
  criticality?: InputAttribution;
  milestones?: InputAttribution;
  algorithm?: InputAttribution;
};

export type Evidence = {
  id: string;
  supplierId: string;
  type: EvidenceType;
  source: string;
  date: string;
  service: string;
  status: EvidenceStatus;
  domain: Domain;
  observation: string;
  endpoint?: string;
  liveMeta?: LiveCertMeta;
  createdAt?: string;
  submitterId: string;
  submitterName: string;
  identityVerified: boolean;
  submittedAtUtc: string;
  verificationStatus: VerificationStatus;
  reviewerId?: string;
  reviewerName?: string;
  reviewedAtUtc?: string;
  reviewerNote?: string;
  evidenceRef?: string;
  previousEvidenceId?: string;
};

export type Supplier = {
  id: string;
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
  evidence: Evidence[];
  readinessStatus: ReadinessStatus;
  readinessRationale: string;
  readinessUpdatedAt?: string;
  readinessUpdatedBy?: string;
  assessmentVersion: number;
  archived?: boolean;
  inputMeta?: SupplierInputMeta;
  createdAt?: string;
  updatedAt?: string;
};

export type Link = {
  id: string;
  from: string;
  to: string;
  label: string;
  createdAt?: string;
};

export type Workflow = {
  id: string;
  name: string;
  description: string;
  createdAt?: string;
};

export type Task = {
  id: string;
  supplierId: string;
  supplierName?: string;
  service: string;
  reason: string;
  gap: string;
  kind: string;
  owner: string;
  priority: string;
  due: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
};

export type RehearsalState = {
  supplierId: string;
  scenario: Scenario;
  ready: boolean;
  updatedAt?: string;
};

export type FetchConfigInfo = {
  tlsEnabled: boolean;
  authorizedHostsConfigured: boolean;
  authorizedHosts: string[];
  ctSourceConfigured: boolean;
};

export type ScoringConfig = {
  formulaVersion: string;
  weights: number[];
  updatedAt: string;
  updatedBy: string;
};

export type ScoreSnapshot = {
  id: string;
  supplierId: string;
  assessmentVersion: string;
  formulaVersion: string;
  previousScore: number | null;
  newScore: number;
  confidence: number;
  changedInputs: string[];
  actorId: string;
  actorName: string;
  identityVerified: boolean;
  timestampUtc: string;
  reason: string;
};

export type AuditEvent = {
  id: string;
  timestampUtc: string;
  actorId: string;
  actorName: string;
  identityVerified: boolean;
  eventType: string;
  entityType: string;
  entityId: string;
  supplierId?: string;
  beforeSummary: string;
  afterSummary: string;
  reason: string;
  versionId: string;
};

export type WorkspaceData = {
  suppliers: Supplier[];
  links: Link[];
  workflows: Workflow[];
  actions: Task[];
  rehearsals: Record<string, RehearsalState>;
  fetchConfig: FetchConfigInfo;
  scoringConfig: ScoringConfig;
  scoreSnapshots: ScoreSnapshot[];
  auditLog: AuditEvent[];
};

export const emptyWorkspace: WorkspaceData = {
  suppliers: [],
  links: [],
  workflows: [],
  actions: [],
  rehearsals: {},
  fetchConfig: {
    tlsEnabled: true,
    authorizedHostsConfigured: false,
    authorizedHosts: [],
    ctSourceConfigured: false,
  },
  scoringConfig: {
    formulaVersion: "Scoring formula v1",
    weights: [30, 25, 20, 15, 10],
    updatedAt: "",
    updatedBy: "System",
  },
  scoreSnapshots: [],
  auditLog: [],
};

export const weights = [30, 25, 20, 15, 10];
export const factorNames = [
  "Cryptographic exposure",
  "Sensitivity & lifetime",
  "Business criticality",
  "Migration readiness gap",
  "Downstream network impact",
];

export function downstream(id: string, relations: Link[]): Link[] {
  const seen = new Set([id]);
  const queue = [id];
  const result: Link[] = [];
  for (let i = 0; i < queue.length; i++) {
    for (const edge of relations.filter((e) => e.from === queue[i])) {
      result.push(edge);
      if (!seen.has(edge.to)) {
        seen.add(edge.to);
        queue.push(edge.to);
      }
    }
  }
  return result;
}

export function traceRoutes(
  id: string,
  relations: Link[],
  workflows: Workflow[],
): { paths: string[][]; workflows: Workflow[]; edges: Link[] } {
  const wfMap = new Map(workflows.map((w) => [w.id, w]));
  const paths: string[][] = [];
  const usedEdgeIds = new Set<string>();

  function walk(node: string, path: string[], edgeAcc: Link[]) {
    if (wfMap.has(node)) {
      paths.push(path);
      edgeAcc.forEach((e) => usedEdgeIds.add(e.id));
      return;
    }
    const outgoing = relations.filter((e) => e.from === node);
    if (outgoing.length === 0 && path.length > 1) {
      paths.push(path);
      edgeAcc.forEach((e) => usedEdgeIds.add(e.id));
      return;
    }
    for (const edge of outgoing) {
      if (!path.includes(edge.to)) {
        walk(edge.to, [...path, edge.to], [...edgeAcc, edge]);
      }
    }
  }

  walk(id, [id], []);
  const reachedWorkflowIds = new Set(
    paths.map((p) => p[p.length - 1]).filter((nid) => wfMap.has(nid)),
  );
  return {
    paths,
    workflows: workflows.filter((w) => reachedWorkflowIds.has(w.id)),
    edges: relations.filter((e) => usedEdgeIds.has(e.id)),
  };
}

export function affectedWorkflowNames(
  id: string,
  relations: Link[],
  workflows: Workflow[],
): string[] {
  return traceRoutes(id, relations, workflows).workflows.map((w) => w.name);
}

export type FactorDetail = {
  name: string;
  weight: number;
  inputValue: number;
  contribution: number;
  source: InputSource;
  rationale: string;
  supportingEvidenceId?: string;
  isUnknown: boolean;
};

export type ReadinessGateResult = {
  eligible: boolean;
  suggestedStatus: ReadinessStatus;
  reasons: string[];
  consideredEvidenceIds: string[];
};

export function evaluateReadinessGate(
  s: Supplier,
  relations: Link[],
  asOf = new Date(),
): ReadinessGateResult {
  const reasons: string[] = [];
  const serviceLower = s.service.trim().toLowerCase();
  const inScope = s.evidence.filter(
    (e) => !e.endpoint && e.service.trim().toLowerCase() === serviceLower,
  );
  const verified = inScope.filter(
    (e) =>
      e.verificationStatus === "Verified" &&
      e.status !== "Estimated" &&
      e.status !== "Supplier-reported" &&
      Boolean(e.source?.trim()) &&
      Boolean(e.date?.trim()) &&
      Boolean(e.reviewerId?.trim()) &&
      !isEvidenceStale(e.date, asOf),
  );
  const consideredEvidenceIds = verified.map((e) => e.id);

  // 1. Verified cryptographic functions & algorithms
  const cryptoVerified = verified.filter((e) => e.domain === "Cryptography");
  const cryptoPending = inScope.some(
    (e) => e.domain === "Cryptography" && e.verificationStatus === "Pending",
  );
  if (s.algorithm.trim().toLowerCase() === "unknown" || cryptoVerified.length === 0) {
    reasons.push(
      cryptoPending
        ? "Not marked ready: cryptographic algorithm evidence is pending verification."
        : "Not marked ready: verified cryptographic algorithm evidence is missing for this service.",
    );
  }

  // 2. Clear scope & PQC implementation / migration evidence (migration plan alone does NOT qualify)
  const implVerified = verified.filter(
    (e) =>
      e.type !== "Migration plan" &&
      (e.domain === "Milestones" || e.domain === "Cryptography") &&
      (s.milestones[3] === true ||
        /ml-dsa|ml-kem|pqc|post-quantum|fips\s*20[345]|deployed/i.test(e.observation)),
  );
  const hasOnlyPlan =
    implVerified.length === 0 &&
    inScope.some((e) => e.type === "Migration plan");
  const implPending = inScope.some(
    (e) => e.domain === "Milestones" && e.verificationStatus === "Pending",
  );
  if (s.milestones[3] !== true || implVerified.length === 0) {
    if (hasOnlyPlan) {
      reasons.push(
        "Not marked ready: a migration plan is not evidence of deployed post-quantum readiness.",
      );
    } else if (implPending) {
      reasons.push(
        "Not marked ready: implementation evidence is pending verification.",
      );
    } else {
      reasons.push(
        "Not marked ready: verified post-quantum implementation and deployment evidence is missing.",
      );
    }
  }

  // 3. Interoperability / compatibility evidence where downstream links exist
  const hasDownstream = relations.some((l) => l.from === s.id);
  if (hasDownstream) {
    const interopVerified = verified.some((e) =>
      /interop|compatib|handoff|verifier|ml-dsa|pqc/i.test(e.observation),
    );
    if (!interopVerified && s.milestones[2] !== true) {
      reasons.push(
        "Not marked ready: verified interoperability or compatibility evidence is required for downstream dependencies.",
      );
    }
  }

  // 4. Stale / rejected / unverified check
  if (inScope.some((e) => e.verificationStatus === "Verified" && isEvidenceStale(e.date, asOf))) {
    reasons.push(
      "Not marked ready: verified service evidence is stale (>30 days old) and must be refreshed.",
    );
  }

  const eligible = reasons.length === 0;
  const suggestedStatus: ReadinessStatus = eligible
    ? "Quantum-ready"
    : verified.length > 0
      ? "Insufficient verified evidence"
      : "Assessment incomplete";

  return { eligible, suggestedStatus, reasons, consideredEvidenceIds };
}

export function assess(
  s: Supplier,
  relations: Link[],
  workflows: Workflow[] = [],
  asOf = new Date(),
  customWeights: number[] = weights,
  formulaVersion = "Scoring formula v1",
) {
  const activeWeights =
    Array.isArray(customWeights) && customWeights.length === 5
      ? customWeights
      : weights;
  const path = downstream(s.id, relations);
  const unknowns = [
    s.exposure === null,
    s.years === null,
    s.criticality === null,
    s.milestones.some((v) => v === null),
    false,
  ];
  const hasKnownMilestones = s.milestones.some((v) => v !== null);
  const readiness = hasKnownMilestones
    ? s.milestones.filter((v) => v === true).length * 25
    : 0;
  const impact = Math.min(100, new Set(path.map((e) => e.to)).size * 25);

  const factors = [
    s.exposure ?? 65,
    s.years === null ? 65 : Math.min(100, 25 + s.years * 4),
    s.criticality ?? 65,
    unknowns[3] ? 65 : 100 - readiness,
    impact,
  ];
  const contributions = factors.map((n, i) => (n * activeWeights[i]) / 100);

  // Only Verified, non-superseded, non-rejected, service-wide items count toward evidence coverage & confidence.
  const items = domains
    .map(
      (d) =>
        [...s.evidence]
          .filter(
            (e) =>
              e.domain === d &&
              e.service.toLowerCase() === s.service.toLowerCase() &&
              !e.endpoint &&
              e.verificationStatus === "Verified" &&
              e.observation.trim().toLowerCase() !== "unknown",
          )
          .sort((a, b) => b.date.localeCompare(a.date))[0],
    )
    .filter(Boolean);

  const meta = s.inputMeta || {};
  const attrList = [
    meta.exposure,
    meta.years,
    meta.criticality,
    meta.milestones,
    {
      source: (path.length > 0 ? "observed evidence" : "unknown") as InputSource,
      rationale: `${path.length} downstream dependency link(s) mapped in network.`,
    },
  ];
  const factorDetails: FactorDetail[] = factorNames.map((name, i) => {
    const isUnk = unknowns[i];
    const attr = attrList[i];
    return {
      name,
      weight: activeWeights[i],
      inputValue: factors[i],
      contribution: contributions[i],
      source: isUnk ? "unknown" : attr?.source || "analyst judgment",
      rationale: isUnk
        ? "Provisional heuristic (65/100) applied because input is Unknown."
        : attr?.rationale || "No rationale recorded.",
      supportingEvidenceId: attr?.supportingEvidenceId,
      isUnknown: isUnk,
    };
  });

  const coverage = items.length * 25;
  const qualityMap: Record<EvidenceStatus, number> = {
    "Live observation": 100,
    "Manually verified": 100,
    "Supplier-reported": 60,
    Estimated: 30,
  };
  const quality = items.length
    ? items.reduce((n, e) => n + (qualityMap[e.status] ?? 30), 0) / items.length
    : 0;

  const freshness = items.length
    ? items.reduce((n, e) => {
        const parsed = Date.parse(e.date);
        const ageDays = Number.isNaN(parsed)
          ? 999
          : (asOf.getTime() - parsed) / 86400000;
        return n + (ageDays <= 180 ? 100 : 50);
      }, 0) / items.length
    : 0;

  const penalty = unknowns.filter(Boolean).length * 8;
  const confidence = Math.max(
    0,
    Math.round(quality * 0.4 + coverage * 0.4 + freshness * 0.2 - penalty),
  );

  const gaps: string[] = [];
  if (unknowns[0] || s.algorithm.trim().toLowerCase() === "unknown") {
    gaps.push("Internal cryptographic algorithm or exposure intensity is Unknown.");
  }
  if (unknowns[1]) {
    gaps.push("Retention or confidentiality lifetime requirement is Unknown.");
  }
  if (unknowns[2]) {
    gaps.push("Business criticality score is Unknown.");
  }
  if (unknowns[3]) {
    gaps.push("One or more migration readiness milestones are Unknown.");
  }
  if (items.length === 0) {
    gaps.push(
      "No service-wide evidence recorded yet (certificate metadata covers endpoints only).",
    );
  }
  if (workflows.length > 0 && affectedWorkflowNames(s.id, relations, workflows).length === 0) {
    gaps.push("No downstream business workflow linked to this supplier yet.");
  }

  return {
    total: Math.round(contributions.reduce((a, b) => a + b, 0)),
    factors,
    contributions,
    factorDetails,
    formulaVersion,
    assessmentVersion: `Assessment v${s.assessmentVersion || 1}`,
    lastCalculatedAt: s.updatedAt || s.createdAt || asOf.toISOString(),
    readiness,
    readinessKnown: hasKnownMilestones,
    confidence,
    coverage,
    quality,
    freshness,
    penalty,
    unknowns,
    gaps,
    path,
  };
}

export const level = (n: number) =>
  n >= 75 ? "High" : n >= 45 ? "Moderate" : "Low";

export const certainty = (n: number) =>
  n >= 75 ? "High" : n >= 45 ? "Moderate" : "Low";

export const incomplete = (s: Supplier) =>
  s.exposure === null ||
  s.years === null ||
  s.criticality === null ||
  s.milestones.includes(null) ||
  s.evidence.filter(
    (e) =>
      (e.status === "Manually verified" || e.status === "Live observation") &&
      e.service.toLowerCase() === s.service.toLowerCase() &&
      !e.endpoint,
  ).length === 0;

export const scenarioNames = [
  "Current assessment",
  "Delay by 24 months",
  "Migrate to ML-DSA / PQC",
] as const;
export type Scenario = (typeof scenarioNames)[number];

export function rehearse(
  s: Supplier,
  plan: Scenario,
  ready: boolean,
  relations: Link[],
  workflows: Workflow[] = [],
) {
  const base = assess(s, relations, workflows);
  const path = downstream(s.id, relations);
  const migrating = plan === scenarioNames[2];
  const delayed = plan === scenarioNames[1];
  const baseMonths = s.milestones[3] === true ? 0 : 12;
  const months = migrating ? 0 : baseMonths + (delayed ? 24 : 0);

  const simFactors = [...base.factors];
  if (migrating) {
    simFactors[0] = Math.min(simFactors[0], 20);
    simFactors[3] = Math.min(simFactors[3], 15);
  }
  const simTotal = Math.round(
    simFactors.reduce((acc, v, i) => acc + (v * weights[i]) / 100, 0),
  );

  const directDependents = path.filter((e) => e.from === s.id);
  const hasSupplierHop = directDependents.some(
    (e) => !workflows.some((w) => w.id === e.to) && e.to !== "org",
  );
  const blocked = migrating && hasSupplierHop && !ready;
  const affectedNames = affectedWorkflowNames(s.id, relations, workflows);

  return {
    isSimulation: true as const,
    baseTotal: base.total,
    simTotal,
    delta: simTotal - base.total,
    confidence: base.confidence,
    months,
    baseMonths,
    blocked,
    affected: affectedNames,
    path,
    historicalConcern:
      s.years !== null && s.years > 0
        ? `Existing records or signatures still carry a ${s.years}-year retention / confidentiality obligation separate from new traffic.`
        : "Record retention lifetime is Unknown; verify archival verification or confidentiality needs separately.",
    message: blocked
      ? `Simulated PQC handoff is blocked: downstream partner${directDependents.length > 1 ? "s" : ""} cannot validate the upgraded format yet.`
      : migrating
        ? "Simulated PQC migration lowers modeled cryptographic and readiness exposure while keeping observed evidence confidence unchanged."
        : delayed
          ? "Delaying migration extends the modeled legacy-use window by 24 months. Timing carries 0% score weight."
          : "Baseline reflects current modeled inputs and observed evidence.",
  };
}

export function isEvidenceStale(dateStr: string, asOf = new Date()): boolean {
  const parsed = Date.parse(dateStr);
  if (Number.isNaN(parsed)) return true;
  return (asOf.getTime() - parsed) / 86400000 > 30;
}

export const riskColors: Record<string, string> = {
  High: "#ff6b6b",
  Moderate: "#f6ad55",
  Low: "#68d391",
  Unknown: "#c4b5fd",
};
