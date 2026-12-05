import { NextResponse } from "next/server";
import { getSessionActor } from "../../../../lib/actor";
import {
  deleteSupplier,
  getSupplierById,
  getWorkspaceData,
  updateSupplier,
  updateSupplierReadiness,
} from "../../../../lib/db";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const supplier = getSupplierById(id);
  if (!supplier) {
    return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
  }
  return NextResponse.json({ supplier, workspace: getWorkspaceData() });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const actor = getSessionActor(req);

    if (body.readinessStatus !== undefined) {
      const rationale = String(body.readinessRationale || "").trim();
      if (!rationale) {
        return NextResponse.json(
          { error: "A rationale is required when changing readiness status." },
          { status: 400 },
        );
      }
      const gateRes = updateSupplierReadiness(
        id,
        body.readinessStatus,
        rationale,
        actor,
      );
      if (!gateRes.ok) {
        return NextResponse.json(
          { error: gateRes.reasons[0], reasons: gateRes.reasons },
          { status: 422 },
        );
      }
      return NextResponse.json({
        supplier: gateRes.supplier,
        workspace: getWorkspaceData(),
      });
    }

    if (body.name !== undefined && !String(body.name).trim()) {
      return NextResponse.json(
        { error: "Supplier name cannot be empty." },
        { status: 400 },
      );
    }
    if (body.service !== undefined && !String(body.service).trim()) {
      return NextResponse.json(
        { error: "Assessed service cannot be empty." },
        { status: 400 },
      );
    }

    // Enforce rationale for analyst-judgment risk inputs
    const hasRiskInputChange =
      body.exposure !== undefined ||
      body.years !== undefined ||
      body.criticality !== undefined ||
      body.milestones !== undefined ||
      body.algorithm !== undefined;
    const hasNonEmptyInput =
      (body.exposure !== undefined && body.exposure !== null) ||
      (body.years !== undefined && body.years !== null) ||
      (body.criticality !== undefined && body.criticality !== null) ||
      (Array.isArray(body.milestones) && body.milestones.some((m: unknown) => m !== null)) ||
      (body.algorithm !== undefined && String(body.algorithm).trim().toLowerCase() !== "unknown");

    const reason = String(body.reason || "").trim();
    if (hasRiskInputChange && hasNonEmptyInput && !reason) {
      return NextResponse.json(
        { error: "Analyst-judgment or risk-input changes require a recorded rationale." },
        { status: 400 },
      );
    }

    const updated = updateSupplier(id, body, actor, reason || "Updated supplier details");
    if (!updated) {
      return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
    }
    return NextResponse.json({ supplier: updated, workspace: getWorkspaceData() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update supplier" },
      { status: 400 },
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const ok = deleteSupplier(id, getSessionActor());
  if (!ok) {
    return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, workspace: getWorkspaceData() });
}
