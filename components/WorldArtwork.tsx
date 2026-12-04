"use client";
import { scenarioNames, type Scenario, type Supplier, type Link, type Workflow, traceRoutes } from "../lib/model";

export type WorldKey =
  | "supplier"
  | "evidence"
  | "network"
  | "migrate"
  | "assess"
  | "action";

export type WorldSpec = {
  key: WorldKey;
  index: number;
  step: string;
  label: string;
  watermark: string;
  bg: string;
  accent: string;
  ink: string;
  gradient: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  description: string;
};

export const worlds: WorldSpec[] = [
  {
    key: "supplier",
    index: 0,
    step: "01",
    label: "Add Supplier",
    watermark: "SUPPLIER",
    bg: "#201211",
    accent: "#EF6749",
    ink: "#F9D8BC",
    gradient:
      "radial-gradient(ellipse 68% 66% at 52% 48%, #471f1a 0%, #201211 54%, #110909 100%)",
    eyebrow: "01 / ADD SUPPLIER",
    title: "Add Supplier",
    subtitle: "Engrave every real vendor into your atlas.",
    description:
      "Start with a supplier name and assessed service. Attach a public hostname, workflow dependency, and upstream providers as your network grows.",
  },
  {
    key: "evidence",
    index: 1,
    step: "02",
    label: "Collect Evidence",
    watermark: "EVIDENCE",
    bg: "#0D2226",
    accent: "#45D8C8",
    ink: "#D8FFF5",
    gradient:
      "radial-gradient(ellipse 68% 66% at 52% 48%, #133c42 0%, #0D2226 54%, #071316 100%)",
    eyebrow: "02 / COLLECT EVIDENCE",
    title: "Collect Evidence",
    subtitle: "Inspect live TLS certificates without guessing internal claims.",
    description:
      "Run a server-side public TLS handshake on port 443 for authorized hostnames, or record dated questionnaires and retention policies.",
  },
  {
    key: "network",
    index: 2,
    step: "03",
    label: "Trace Impact",
    watermark: "NETWORK",
    bg: "#111A36",
    accent: "#5279FF",
    ink: "#CDD9FF",
    gradient:
      "radial-gradient(ellipse 68% 66% at 52% 48%, #1b2c5c 0%, #111A36 54%, #080d1d 100%)",
    eyebrow: "03 / TRACE IMPACT",
    title: "Trace Impact",
    subtitle: "Follow directed dependencies to affected workflows.",
    description:
      "See how a single legacy signing or key-exchange service propagates across suppliers and authorizes downstream business workflows.",
  },
  {
    key: "migrate",
    index: 3,
    step: "04",
    label: "Plan Migration",
    watermark: "MIGRATE",
    bg: "#180F2D",
    accent: "#A98AFE",
    ink: "#E8DDFF",
    gradient:
      "radial-gradient(ellipse 70% 68% at 52% 48%, #341d63 0%, #180F2D 54%, #0c0718 100%)",
    eyebrow: "04 / PLAN MIGRATION",
    title: "Plan Migration",
    subtitle: "Rehearse delays, PQC upgrades, and verifier handoffs.",
    description:
      "Compare baseline, a 24-month delay, or an immediate ML-DSA/PQC upgrade inside the suspended verification chamber while confidence stays anchored.",
  },
  {
    key: "assess",
    index: 4,
    step: "05",
    label: "Review Assessment",
    watermark: "ASSESS",
    bg: "#211B13",
    accent: "#D6AB61",
    ink: "#FFF1CD",
    gradient:
      "radial-gradient(ellipse 68% 66% at 52% 48%, #3e311d 0%, #211B13 54%, #120e09 100%)",
    eyebrow: "05 / REVIEW ASSESSMENT",
    title: "Review Assessment",
    subtitle: "Keep Risk, Readiness, and Confidence strictly separate.",
    description:
      "Inspect weighted score drivers and open evidence gaps. Unknown inputs remain visible instead of producing a false reassuring score.",
  },
  {
    key: "action",
    index: 5,
    step: "06",
    label: "Action Plan",
    watermark: "ACTION",
    bg: "#241416",
    accent: "#DE8A64",
    ink: "#FFE8D5",
    gradient:
      "radial-gradient(ellipse 68% 66% at 52% 48%, #472325 0%, #241416 54%, #130a0b 100%)",
    eyebrow: "06 / ACTION PLAN",
    title: "Action Plan",
    subtitle: "Commit copper-edged tasks linked to real evidence gaps.",
    description:
      "Create, prioritize, and track migration tasks, evidence requests, and compatibility checks persisted in your local SQLite ledger.",
  },
];

export function MigrateHexagon({
  scenario,
  blocked,
  active,
  compact = false,
}: {
  scenario: Scenario;
  blocked: boolean;
  active: boolean;
  compact?: boolean;
}) {
  const isDelay = scenario === scenarioNames[1];
  const isMigrate = scenario === scenarioNames[2];
  return (
    <svg
      viewBox="0 0 420 340"
      className={`hex-chamber-svg${active ? " entered" : ""}${compact ? " compact" : ""}`}
      aria-label="Suspended verification chamber"
    >
      <defs>
        <radialGradient id="hex-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#A98AFE" stopOpacity="0.34" />
          <stop offset="70%" stopColor="#A98AFE" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#180F2D" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hex-shell" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2c1b52" />
          <stop offset="100%" stopColor="#140c26" />
        </linearGradient>
      </defs>

      <circle cx="156" cy="170" r="142" fill="url(#hex-glow)" />

      {/* Two luminous branches extending from the chamber */}
      <g fill="none" strokeWidth="2.4" strokeLinecap="round">
        {/* Upper branch: Delay */}
        <path
          id="hex-delay-path"
          d="M 222 132 C 266 106, 294 86, 354 86"
          stroke={isDelay ? "#F6AD55" : "#A98AFE44"}
          className={isDelay ? "branch-lit" : ""}
        />
        {/* Lower branch: PQC upgrade */}
        <path
          id="hex-pqc-path"
          d="M 222 208 C 266 234, 294 254, 354 254"
          stroke={isMigrate ? (blocked ? "#F59E0B" : "#68D391") : "#A98AFE44"}
          className={isMigrate ? "branch-lit" : ""}
        />
      </g>

      {/* Delay pulse */}
      {isDelay && (
        <circle r="5" fill="#F6AD55">
          <animateMotion
            dur="1.8s"
            repeatCount="indefinite"
            path="M 222 132 C 266 106, 294 86, 354 86"
          />
        </circle>
      )}

      {/* PQC upgrade pulse: stops at gate (288, 240) if verifier is blocked */}
      {isMigrate && (
        <circle r="5.5" fill={blocked ? "#FF6B6B" : "#68D391"}>
          <animateMotion
            dur="1.8s"
            repeatCount="indefinite"
            path={
              blocked
                ? "M 222 208 C 252 226, 272 238, 288 244"
                : "M 222 208 C 266 234, 294 254, 354 254"
            }
          />
        </circle>
      )}

      {/* Handoff verifier gate on PQC branch */}
      <g transform="translate(290 245)">
        <circle
          r="11"
          fill="#180F2D"
          stroke={isMigrate ? (blocked ? "#FF6B6B" : "#68D391") : "#A98AFE66"}
          strokeWidth="2"
        />
        {isMigrate && blocked ? (
          <path d="M-4 -4 L4 4 M4 -4 L-4 4" stroke="#FF6B6B" strokeWidth="2" />
        ) : (
          <path
            d="M-4 0 L-1 3 L4 -3"
            fill="none"
            stroke={isMigrate ? "#68D391" : "#A98AFE88"}
            strokeWidth="1.8"
          />
        )}
      </g>

      {/* Branch Labels */}
      <g fontFamily="ui-monospace, monospace" fontSize="11" fontWeight="600">
        <rect
          x="320"
          y="64"
          width="82"
          height="26"
          rx="6"
          fill="#1b122f"
          stroke={isDelay ? "#F6AD55" : "#A98AFE55"}
        />
        <text x="361" y="81" textAnchor="middle" fill={isDelay ? "#FDE68A" : "#E8DDFF"}>
          Delay
        </text>

        <rect
          x="306"
          y="238"
          width="102"
          height="26"
          rx="6"
          fill="#1b122f"
          stroke={isMigrate ? (blocked ? "#FF6B6B" : "#68D391") : "#A98AFE55"}
        />
        <text
          x="357"
          y="255"
          textAnchor="middle"
          fill={isMigrate ? (blocked ? "#FECACA" : "#BBF7D0") : "#E8DDFF"}
        >
          PQC upgrade
        </text>
      </g>

      {/* Suspended Hexagon Chamber */}
      <g transform="translate(156 170)" className="hex-chamber-body">
        <polygon
          points="0,-84 73,-42 73,42 0,84 -73,42 -73,-42"
          fill="url(#hex-shell)"
          stroke="#A98AFE"
          strokeWidth="2.4"
          pathLength="100"
          className="hex-draw-outline"
        />
        <polygon
          points="0,-64 55,-32 55,32 0,64 -55,32 -55,-32"
          fill="none"
          stroke="#E8DDFF"
          strokeOpacity="0.32"
          strokeDasharray="3 5"
        />
        {/* Inner signature seal */}
        <circle
          r="26"
          fill="#221440"
          stroke={isMigrate ? (blocked ? "#FF6B6B" : "#68D391") : "#E8DDFF"}
          strokeWidth="1.8"
        />
        <path
          d="M-11 2 L-3 10 L12 -8"
          fill="none"
          stroke="#E8DDFF"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <text
          y="46"
          textAnchor="middle"
          fill="#E8DDFF"
          fontSize="9.5"
          fontFamily="ui-monospace, monospace"
          letterSpacing="1.2"
        >
          VERIFICATION SEAL
        </text>
      </g>
    </svg>
  );
}

export function WorldArtwork({
  worldKey,
  suppliers,
  links,
  workflows,
  selectedSupplier,
  savedPulse,
  liveFetchPulse,
  traceActive,
  scenario,
  blocked,
  assessTab,
  actionSavedPulse,
}: {
  worldKey: WorldKey;
  suppliers: Supplier[];
  links: Link[];
  workflows: Workflow[];
  selectedSupplier: Supplier | null;
  savedPulse: boolean;
  liveFetchPulse: boolean;
  traceActive: boolean;
  scenario: Scenario;
  blocked: boolean;
  assessTab: "Risk" | "Readiness" | "Confidence";
  actionSavedPulse: boolean;
}) {
  if (worldKey === "supplier") {
    return (
      <div className="world-art-stack">
        <svg viewBox="0 0 420 340" className="world-svg">
          {/* Connector terminals & animated connection toward empty port */}
          <g className="art-depth-bg" stroke="#EF6749" strokeOpacity="0.3" fill="none">
            <circle cx="210" cy="170" r="134" strokeDasharray="3 8" />
            <path d="M40 170 H110 M310 170 H380" strokeDasharray="4 6" />
          </g>
          <g className="art-depth-mid">
            {/* Connection from node toward empty port */}
            <path
              d="M262 170 C295 170, 310 170, 344 170"
              fill="none"
              stroke={savedPulse ? "#68D391" : "#EF6749"}
              strokeWidth="2.5"
              pathLength="100"
              className="draw-on-enter"
            />
            <circle
              cx="352"
              cy="170"
              r="11"
              fill="#201211"
              stroke={savedPulse ? "#68D391" : "#F9D8BC"}
              strokeWidth="2"
              strokeDasharray={savedPulse ? undefined : "3 3"}
            />
            {/* Dimensional Supplier Node with Engraved ID Plate */}
            <rect
              x="126"
              y="108"
              width="136"
              height="124"
              rx="22"
              fill="#2b1715"
              stroke="#EF6749"
              strokeWidth="2.4"
              className="soft-shadow"
            />
            <rect
              x="144"
              y="128"
              width="100"
              height="34"
              rx="6"
              fill="#170c0b"
              stroke="#F9D8BC55"
            />
            <text
              x="194"
              y="149"
              textAnchor="middle"
              fill="#F9D8BC"
              fontFamily="ui-monospace, monospace"
              fontSize="12"
              fontWeight="700"
            >
              {selectedSupplier ? selectedSupplier.name.slice(0, 12).toUpperCase() : "SUP-NEW"}
            </text>
            <text
              x="194"
              y="194"
              textAnchor="middle"
              fill="#EF6749"
              fontSize="11"
              fontFamily="ui-monospace, monospace"
            >
              NODE TERMINAL
            </text>
          </g>
          {/* Foreground floating objects */}
          <g className="art-depth-fg float-slow">
            <rect x="64" y="72" width="112" height="28" rx="14" fill="#321b18" stroke="#EF674988" />
            <text x="120" y="90" textAnchor="middle" fill="#F9D8BC" fontSize="10.5" fontFamily="ui-monospace, monospace">
              SERVICE TAG
            </text>
            <rect x="242" y="248" width="124" height="28" rx="14" fill="#321b18" stroke="#F9D8BC66" />
            <text x="304" y="266" textAnchor="middle" fill="#F9D8BC" fontSize="10.5" fontFamily="ui-monospace, monospace">
              HOSTNAME LABEL
            </text>
          </g>
        </svg>
      </div>
    );
  }

  if (worldKey === "evidence") {
    return (
      <div className="world-art-stack">
        <svg viewBox="0 0 420 340" className="world-svg">
          <g className="art-depth-bg" stroke="#45D8C8" strokeOpacity="0.22" fill="none">
            <rect x="74" y="38" width="272" height="264" rx="14" strokeDasharray="3 7" />
          </g>
          <g className="art-depth-mid">
            {/* Floating Certificate with Folded Edge & Embossed Seal */}
            <path
              d="M126 58 H258 L296 96 V278 H126 Z"
              fill="#112b30"
              stroke="#45D8C8"
              strokeWidth="2.2"
              className="soft-shadow"
            />
            <path d="M258 58 V96 H296 Z" fill="#1b444b" stroke="#45D8C8" strokeWidth="1.5" />
            <line x1="150" y1="112" x2="254" y2="112" stroke="#D8FFF5" strokeOpacity="0.6" strokeWidth="2" />
            <line x1="150" y1="138" x2="238" y2="138" stroke="#45D8C8" strokeOpacity="0.45" strokeWidth="2" />
            <line x1="150" y1="164" x2="262" y2="164" stroke="#45D8C8" strokeOpacity="0.45" strokeWidth="2" />
            {/* Embossed Seal */}
            <circle cx="250" cy="224" r="26" fill="#0d2226" stroke="#45D8C8" strokeWidth="2" />
            <circle cx="250" cy="224" r="18" fill="none" stroke="#D8FFF5" strokeDasharray="2 3" />
            <text x="250" y="228" textAnchor="middle" fill="#D8FFF5" fontSize="9.5" fontFamily="ui-monospace, monospace">
              X.509
            </text>
            {/* Scanning light sweep */}
            <rect
              x="128"
              y="72"
              width="166"
              height="18"
              fill="#45D8C8"
              fillOpacity={liveFetchPulse ? "0.35" : "0.16"}
              className="cert-scan-strip"
            />
          </g>
          <g className="art-depth-fg float-slow">
            <rect x="52" y="198" width="122" height="28" rx="6" fill="#0e2a2f" stroke="#45D8C888" />
            <text x="113" y="216" textAnchor="middle" fill="#D8FFF5" fontSize="10" fontFamily="ui-monospace, monospace">
              TIMESTAMP STRIP
            </text>
            <rect x="248" y="42" width="118" height="26" rx="6" fill="#0e2a2f" stroke="#D8FFF566" />
            <text x="307" y="59" textAnchor="middle" fill="#D8FFF5" fontSize="10" fontFamily="ui-monospace, monospace">
              PORT 443 SOURCE
            </text>
          </g>
        </svg>
      </div>
    );
  }

  if (worldKey === "network") {
    const traced = selectedSupplier
      ? traceRoutes(selectedSupplier.id, links, workflows)
      : { paths: [], workflows: [], edges: [] };
    return (
      <div className="world-art-stack">
        <svg viewBox="0 0 420 340" className="world-svg">
          <g className="art-depth-bg" stroke="#5279FF" strokeOpacity="0.24" fill="none">
            <ellipse cx="210" cy="170" rx="165" ry="96" transform="rotate(-8 210 170)" />
            <ellipse cx="210" cy="170" rx="115" ry="66" transform="rotate(-8 210 170)" strokeDasharray="4 6" />
          </g>
          <g className="art-depth-mid">
            <path
              d="M112 170 C168 170, 200 104, 286 104"
              fill="none"
              stroke={traceActive ? "#F59E0B" : "#5279FF"}
              strokeWidth="2.5"
              pathLength="100"
              className="draw-on-enter"
            />
            <path
              d="M112 170 C168 170, 200 236, 286 236"
              fill="none"
              stroke={traceActive ? "#F59E0B" : "#5279FF88"}
              strokeWidth="2.2"
              pathLength="100"
              className="draw-on-enter"
            />
            {traceActive && (
              <>
                <circle r="5" fill="#FBBF24">
                  <animateMotion dur="1.4s" repeatCount="indefinite" path="M112 170 C168 170, 200 104, 286 104" />
                </circle>
                <circle r="5" fill="#FBBF24">
                  <animateMotion dur="1.6s" repeatCount="indefinite" path="M112 170 C168 170, 200 236, 286 236" />
                </circle>
              </>
            )}
            <circle cx="102" cy="170" r="28" fill="#131f42" stroke="#5279FF" strokeWidth="2.5" />
            <text x="102" y="174" textAnchor="middle" fill="#CDD9FF" fontSize="10" fontFamily="ui-monospace, monospace">
              {selectedSupplier ? selectedSupplier.name.slice(0, 8) : "NODE"}
            </text>
            <rect x="286" y="88" width="106" height="32" rx="8" fill="#152248" stroke={traceActive ? "#F59E0B" : "#5279FF"} />
            <text x="339" y="108" textAnchor="middle" fill="#CDD9FF" fontSize="10.5">
              {traced.workflows[0]?.name.slice(0, 14) || "Workflow 01"}
            </text>
            <rect x="286" y="220" width="106" height="32" rx="8" fill="#152248" stroke={traceActive ? "#F59E0B" : "#5279FF"} />
            <text x="339" y="240" textAnchor="middle" fill="#CDD9FF" fontSize="10.5">
              {traced.workflows[1]?.name.slice(0, 14) || "Workflow 02"}
            </text>
          </g>
        </svg>
      </div>
    );
  }

  if (worldKey === "migrate") {
    return (
      <div className="world-art-stack">
        <MigrateHexagon scenario={scenario} blocked={blocked} active={true} />
      </div>
    );
  }

  if (worldKey === "assess") {
    return (
      <div className="world-art-stack">
        <svg viewBox="0 0 420 340" className="world-svg">
          <g className="art-depth-mid">
            {/* Three separated dossier tabs for Risk, Readiness, Confidence */}
            {[
              { name: "Confidence", y: 76, x: 118, active: assessTab === "Confidence" },
              { name: "Readiness", y: 118, x: 102, active: assessTab === "Readiness" },
              { name: "Risk", y: 160, x: 86, active: assessTab === "Risk" },
            ].map((tab) => (
              <g
                key={tab.name}
                transform={`translate(${tab.x} ${tab.y})`}
                className={tab.active ? "dossier-tab active" : "dossier-tab"}
              >
                <rect
                  width="228"
                  height="112"
                  rx="10"
                  fill={tab.active ? "#332819" : "#211b13"}
                  stroke={tab.active ? "#D6AB61" : "#D6AB6155"}
                  strokeWidth={tab.active ? "2.2" : "1.3"}
                />
                <text x="16" y="28" fill="#FFF1CD" fontSize="12" fontFamily="ui-monospace, monospace" fontWeight="700">
                  {tab.name.toUpperCase()}
                </text>
                <line x1="16" y1="44" x2="206" y2="44" stroke="#D6AB6144" />
                <line x1="16" y1="68" x2="176" y2="68" stroke="#FFF1CD33" strokeWidth="3" />
              </g>
            ))}
          </g>
        </svg>
      </div>
    );
  }

  // 06 / Action Plan
  return (
    <div className="world-art-stack">
      <svg viewBox="0 0 420 340" className="world-svg">
        <g className="art-depth-mid">
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${92 + i * 16} ${78 + i * 48})`}>
              <rect
                width="228"
                height="62"
                rx="8"
                fill={i === 2 && actionSavedPulse ? "#3c2123" : "#281719"}
                stroke={i === 2 && actionSavedPulse ? "#68D391" : "#DE8A64"}
                strokeWidth={i === 2 ? "2" : "1.4"}
              />
              <line x1="16" y1="24" x2="148" y2="24" stroke="#FFE8D5" strokeOpacity="0.65" strokeWidth="2" />
              <line x1="16" y1="42" x2="196" y2="42" stroke="#DE8A64" strokeOpacity="0.45" strokeWidth="1.5" />
              <path d="M228 31 H272" stroke="#DE8A64" strokeDasharray="3 4" />
              <circle cx="276" cy="31" r="4" fill="#DE8A64" />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
