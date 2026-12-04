import { NextResponse } from "next/server";
import { createAction, getSupplierById, getWorkspaceData } from "../../../lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const supplierId = String(body.supplierId || "").trim();
    const service = String(body.service || "").trim();
    const reason = String(body.reason || "").trim();

    if (!supplierId || !service || !reason) {
      return NextResponse.json(
        { error: "Supplier, affected service, and action description are required." },
        { status: 400 },
      );
    }
    const supplier = getSupplierById(supplierId);
    if (!supplier) {
      return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
    }

    const action = createAction({
      supplierId,
      supplierName: supplier.name,
      service,
      reason,
      gap: String(body.gap || supplier.question || "").trim(),
      kind: String(body.kind || "Migration task"),
      owner: String(body.owner || "Unassigned"),
      priority: String(body.priority || "High"),
      due: String(body.due || ""),
      status: String(body.status || "Open"),
    });

    return NextResponse.json(
      { action, workspace: getWorkspaceData() },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save action" },
      { status: 400 },
    );
  }
}
