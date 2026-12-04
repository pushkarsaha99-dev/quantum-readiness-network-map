"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { emptyWorkspace, type WorkspaceData } from "../lib/model";

export type TransitionKind =
  | "overview-to-network"
  | "node-to-supplier"
  | "line-sweep"
  | "reverse";

export type NavTransition = {
  active: boolean;
  kind: TransitionKind;
  supplierName?: string;
  supplierColor?: string;
  seq: number;
};

type WorkspaceContextValue = {
  data: WorkspaceData;
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  setData: (next: WorkspaceData) => void;
  reducedMotion: boolean;
  toggleReducedMotion: () => void;
  navigateTo: (
    href: string,
    opts?: {
      kind?: TransitionKind;
      supplierName?: string;
      supplierColor?: string;
    },
  ) => void;
  transition: NavTransition;
  addModalOpen: boolean;
  openAddModal: () => void;
  closeAddModal: () => void;
  highlightActionId: string;
  setHighlightActionId: (id: string) => void;
  highlightNodeId: string;
  setHighlightNodeId: (id: string) => void;
  highlightLinkId: string;
  setHighlightLinkId: (id: string) => void;
  fetchingScan: boolean;
  setFetchingScan: (v: boolean) => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [data, setData] = useState<WorkspaceData>(emptyWorkspace);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [highlightActionId, setHighlightActionId] = useState("");
  const [highlightNodeId, setHighlightNodeId] = useState("");
  const [highlightLinkId, setHighlightLinkId] = useState("");
  const [fetchingScan, setFetchingScan] = useState(false);

  const [transition, setTransition] = useState<NavTransition>({
    active: false,
    kind: "line-sweep",
    seq: 0,
  });
  const navTimer = useRef<number | null>(null);
  const clearTimer = useRef<number | null>(null);
  const prevPath = useRef(pathname);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const savedPref = localStorage.getItem("qrnm.reducedMotion");
    setReducedMotion(savedPref === "1" ? true : mq.matches);
    const onChange = (e: MediaQueryListEvent) => {
      if (localStorage.getItem("qrnm.reducedMotion") === null) {
        setReducedMotion(e.matches);
      }
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const toggleReducedMotion = useCallback(() => {
    setReducedMotion((prev) => {
      const next = !prev;
      localStorage.setItem("qrnm.reducedMotion", next ? "1" : "0");
      return next;
    });
  }, []);

  const reload = useCallback(async () => {
    try {
      setError("");
      const res = await fetch("/api/workspace", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const json = (await res.json()) as WorkspaceData;
      setData(json);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load workspace data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Clear transition cleanly whenever pathname updates (including browser Back/Forward)
  useEffect(() => {
    if (prevPath.current !== pathname) {
      prevPath.current = pathname;
      if (clearTimer.current) clearTimeout(clearTimer.current);
      clearTimer.current = window.setTimeout(() => {
        setTransition((t) => ({ ...t, active: false }));
      }, 260);
    }
  }, [pathname]);

  useEffect(() => {
    const onPop = () => {
      if (navTimer.current) clearTimeout(navTimer.current);
      if (clearTimer.current) clearTimeout(clearTimer.current);
      gsap.killTweensOf(".route-veil, .route-sweep-line, .route-carry-node");
      setTransition((t) => ({
        active: !reducedMotion,
        kind: "reverse",
        seq: t.seq + 1,
      }));
      clearTimer.current = window.setTimeout(() => {
        setTransition((t) => ({ ...t, active: false }));
      }, 280);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (navTimer.current) clearTimeout(navTimer.current);
      if (clearTimer.current) clearTimeout(clearTimer.current);
    };
  }, [reducedMotion]);

  const navigateTo = useCallback(
    (
      href: string,
      opts?: {
        kind?: TransitionKind;
        supplierName?: string;
        supplierColor?: string;
      },
    ) => {
      if (href === pathname) return;
      if (navTimer.current) clearTimeout(navTimer.current);
      if (clearTimer.current) clearTimeout(clearTimer.current);
      gsap.killTweensOf(".route-veil, .route-sweep-line, .route-carry-node");

      if (reducedMotion) {
        router.push(href);
        return;
      }

      const inferredKind: TransitionKind =
        opts?.kind ||
        (pathname === "/" && href.startsWith("/network")
          ? "overview-to-network"
          : href.startsWith("/suppliers/")
            ? "node-to-supplier"
            : "line-sweep");

      setTransition((t) => ({
        active: true,
        kind: inferredKind,
        supplierName: opts?.supplierName,
        supplierColor: opts?.supplierColor,
        seq: t.seq + 1,
      }));

      navTimer.current = window.setTimeout(() => {
        router.push(href);
      }, 180);
      // Safety net so rapid navigation can never leave an overlay stuck
      clearTimer.current = window.setTimeout(() => {
        setTransition((t) => ({ ...t, active: false }));
      }, 650);
    },
    [pathname, reducedMotion, router],
  );

  return (
    <WorkspaceContext.Provider
      value={{
        data,
        loading,
        error,
        reload,
        setData,
        reducedMotion,
        toggleReducedMotion,
        navigateTo,
        transition,
        addModalOpen,
        openAddModal: () => setAddModalOpen(true),
        closeAddModal: () => setAddModalOpen(false),
        highlightActionId,
        setHighlightActionId,
        highlightNodeId,
        setHighlightNodeId,
        highlightLinkId,
        setHighlightLinkId,
        fetchingScan,
        setFetchingScan,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
