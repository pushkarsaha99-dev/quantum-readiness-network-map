import { NextResponse } from "next/server";
import { deleteAction, getWorkspaceData, updateAction } from "../../../../lib/db";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    if (body.reason !== undefined && !String(body.reason).trim()) {
      return NextResponse.json(
        { error: "Action description cannot be empty." },
        { status: 400 },
      );
    }
    const updated = updateAction(id, body);
    if (!updated) {
      return NextResponse.json({ error: "Action not found." }, { status: 404 });
    }
    return NextResponse.json({ action: updated, workspace: getWorkspaceData() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update action" },
      { status: 400 },
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const ok = deleteAction(id);
  if (!ok) {
    return NextResponse.json({ error: "Action not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, workspace: getWorkspaceData() });
}
