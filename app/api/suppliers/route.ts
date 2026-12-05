import { NextResponse } from "next/server";
import { getSessionActor } from "../../../lib/actor";
import {
  createLink,
  createSupplier,
  createWorkflow,
  getWorkspaceData,
} from "../../../lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const service = String(body.service || "").trim();
    if (!name || !service) {
      return NextResponse.json(
        { error: "Supplier name and assessed service are required." },
        { status: 400 },
      );
    }

    const parseNum = (v: unknown, min: number, max: number) => {
      if (v === null || v === undefined || v === "") return null;
      const n = Number(v);
      if (Number.isNaN(n) || n < min || n > max) {
        throw new Error(`Numeric value must be between ${min} and ${max}.`);
      }
      return Math.round(n);
    };

    const criticality = parseNum(body.criticality, 0, 100);
    const exposure = parseNum(body.exposure, 0, 100);
    const years = parseNum(body.years, 0, 999);

    const actor = getSessionActor(req);
    const supplier = createSupplier({
      name,
      hostname: String(body.hostname || ""),
      role: String(body.role || ""),
      service,
      algorithm: String(body.algorithm || "Unknown"),
      years,
      criticality,
      exposure,
      milestones: Array.isArray(body.milestones)
        ? body.milestones
        : [null, null, null, null],
      summary: String(body.summary || ""),
      actor,
    });

    // Optional workflow linkage
    const workflowNamesList: string[] = Array.isArray(body.workflowNames)
      ? body.workflowNames.map((w: unknown) => String(w || "").trim()).filter(Boolean)
      : [];
    const createdLinks = [];
    for (const wfName of workflowNamesList) {
      const wf = createWorkflow(wfName);
      createdLinks.push(
        createLink(
          supplier.id,
          wf.id,
          String(body.linkLabel || `Supports ${wf.name}`),
        ),
      );
    }

    // Optional supplier-to-supplier relationship
    if (body.dependsOnSupplierId) {
      createdLinks.push(
        createLink(
          String(body.dependsOnSupplierId),
          supplier.id,
          String(body.dependsOnLabel || `Supplies input to ${supplier.name}`),
        ),
      );
    }
    if (body.feedsSupplierId) {
      createdLinks.push(
        createLink(
          supplier.id,
          String(body.feedsSupplierId),
          String(body.feedsLabel || `Supplies ${service}`),
        ),
      );
    }

    return NextResponse.json(
      { supplier, createdLinks, workspace: getWorkspaceData() },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save supplier" },
      { status: 400 },
    );
  }
}
