"use client";
import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, MotionConfig } from "framer-motion";
import gsap from "gsap";
import {
  Compass,
  GitBranch,
  FileSearch,
  ListChecks,
  Plus,
  Sparkles,
  Activity,
} from "lucide-react";
import { projectIdentity } from "../lib/model";
import { SceneBackdrop, type EnvMood } from "./SceneBackdrop";
import { useWorkspace } from "./WorkspaceProvider";
import { AddSupplierDialog } from "./AddSupplierDialog";
import { MagneticButton } from "./MotionPrimitives";

function BrandMark() {
  return (
    <svg className="atlas-mark" viewBox="0 0 42 38" aria-hidden="true">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="miter"
      >
        <path d="m5 29 9-21h11l-9 21z" />
        <path d="m16 29 9-21h10l-9 21z" />
        <path d="m11 19 18 15" />
      </g>
    </svg>
  );
}

export function AtlasShell({
  mood,
  children,
}: {
  mood: EnvMood;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const {
    data,
    reducedMotion,
    toggleReducedMotion,
    navigateTo,
    transition,
    openAddModal,
    fetchingScan,
  } = useWorkspace();

  const veilRef = useRef<HTMLDivElement>(null);
  const nodeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const veil = veilRef.current;
    const node = nodeRef.current;
    if (!transition.active || reducedMotion) {
      gsap.killTweensOf([veil, node]);
      return;
    }
    if (!veil) return;

    gsap.killTweensOf([veil, node]);
    gsap.fromTo(
      veil,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 0.16, ease: "power2.out" },
    );

    if (transition.kind === "node-to-supplier" && node) {
      gsap.fromTo(
        node,
        { autoAlpha: 0, y: 24, scale: 0.94 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 0.24, ease: "power3.out" },
      );
    }

    return () => {
      gsap.killTweensOf([veil, node]);
    };
  }, [transition.active, transition.seq, transition.kind, reducedMotion]);

  const firstSupplierId = data.suppliers[0]?.id;
  const assessmentHref = firstSupplierId
    ? `/suppliers/${firstSupplierId}`
    : "/suppliers";

  const navItems = [
    { label: "Overview", href: "/", match: (p: string) => p === "/", icon: Compass },
    {
      label: "3D Network",
      href: "/network",
      match: (p: string) => p.startsWith("/network"),
      icon: GitBranch,
    },
    {
      label: "Assessment",
      href: assessmentHref,
      match: (p: string) => p.startsWith("/suppliers"),
      icon: FileSearch,
    },
    {
      label: "Action Plan",
      href: "/actions",
      match: (p: string) => p.startsWith("/actions"),
      icon: ListChecks,
    },
  ];

  return (
    <MotionConfig reducedMotion={reducedMotion ? "always" : "never"}>
      <div className={`atlas-app mood-${mood}`}>
        <SceneBackdrop mood={mood} />

        <header className="atlas-header no-print">
          <div className="atlas-header-inner">
            <Link
              href="/"
              className="atlas-brand"
              onClick={(e) => {
                e.preventDefault();
                navigateTo("/", { kind: "reverse" });
              }}
            >
              <span className="brand-emblem">
                <BrandMark />
              </span>
              <div>
                <strong>QRNM</strong>
                <span>Quantum Intelligence</span>
              </div>
            </Link>

            <nav className="atlas-nav" aria-label="Primary navigation">
              {navItems.map(({ label, href, match, icon: Icon }) => {
                const active = match(pathname);
                return (
                  <Link
                    key={label}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={active ? "is-active" : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo(href, {
                        kind:
                          pathname === "/" && href === "/network"
                            ? "overview-to-network"
                            : href.startsWith("/suppliers/")
                              ? "node-to-supplier"
                              : "line-sweep",
                        supplierName: data.suppliers[0]?.name,
                      });
                    }}
                  >
                    {active && (
                      <motion.span
                        layoutId="atlas-nav-pill"
                        className="nav-active-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        aria-hidden="true"
                      />
                    )}
                    <Icon size={15} />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="atlas-header-actions">
              <div
                className={`telemetry-chip${fetchingScan ? " scanning" : ""}`}
                title="Live TLS handshake & persistence status"
              >
                <Activity size={13} />
                <span>
                  {fetchingScan
                    ? "Scanning TLS…"
                    : `${data.suppliers.length} node${data.suppliers.length === 1 ? "" : "s"}`}
                </span>
              </div>

              <button
                type="button"
                className="motion-toggle"
                aria-pressed={reducedMotion}
                title="Toggle reduced motion"
                onClick={toggleReducedMotion}
              >
                <Sparkles size={14} />
                <span>{reducedMotion ? "Motion: Reduced" : "Motion: Full"}</span>
              </button>

              <MagneticButton
                type="button"
                className="btn-primary header-add-btn"
                onClick={openAddModal}
              >
                <Plus size={15} />
                <span>Add supplier</span>
              </MagneticButton>
            </div>
          </div>
        </header>

        <motion.main
          key={pathname}
          className="atlas-main"
          initial={reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.main>

        <footer className="atlas-footer no-print">
          <div className="atlas-footer-inner">
            <div>
              <strong>{projectIdentity.title}</strong>
              <span> · {projectIdentity.tagline}</span>
            </div>
            <div className="atlas-footer-meta">{projectIdentity.team}</div>
          </div>
        </footer>

        {transition.active && !reducedMotion && (
          <div
            ref={veilRef}
            className={`route-veil active kind-${transition.kind}`}
            aria-hidden="true"
          >
            {transition.kind === "node-to-supplier" && transition.supplierName && (
              <div ref={nodeRef} className="route-carry-node">
                <span
                  className="carry-dot"
                  style={{ background: transition.supplierColor || "#a78bfa" }}
                />
                <b>{transition.supplierName}</b>
              </div>
            )}
          </div>
        )}

        <AddSupplierDialog />
      </div>
    </MotionConfig>
  );
}
