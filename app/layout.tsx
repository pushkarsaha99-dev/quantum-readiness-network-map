import type { Metadata } from "next";
import "@xyflow/react/dist/style.css";
import "./globals.css";
import { WorkspaceProvider } from "../components/WorkspaceProvider";

export const metadata: Metadata = {
  title: "QRNM — Quantum-Readiness Network Map",
  description:
    "Find the weak links in a supplier network. TEAM HACKSMITH · CODERED’26 · UNISYS Track 05 · PS 03.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <WorkspaceProvider>{children}</WorkspaceProvider>
      </body>
    </html>
  );
}
