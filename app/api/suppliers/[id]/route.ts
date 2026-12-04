import { NextResponse } from "next/server";
import {
  deleteSupplier,
  getSupplierById,
  getWorkspaceData,
  updateSupplier,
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
    const updated = updateSupplier(id, body);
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
  const ok = deleteSupplier(id);
  if (!ok) {
    return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, workspace: getWorkspaceData() });
}
