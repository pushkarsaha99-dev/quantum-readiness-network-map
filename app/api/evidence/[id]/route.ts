import { NextResponse } from "next/server";
import { getSessionActor } from "../../../../lib/actor";
import { getWorkspaceData, verifyOrRejectEvidence } from "../../../../lib/db";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const action = body.action === "verify" ? "verify" : body.action === "reject" ? "reject" : null;
    if (!action) {
      return NextResponse.json(
        { error: "Action must be 'verify' or 'reject'." },
        { status: 400 },
      );
    }
    const reviewerNote = String(body.reviewerNote || "").trim();
    if (action === "reject" && !reviewerNote) {
      return NextResponse.json(
        { error: "A rejection reason is required when rejecting evidence." },
        { status: 400 },
      );
    }
    const actor = getSessionActor(req);
    const updated = verifyOrRejectEvidence(id, action, actor, reviewerNote);
    if (!updated) {
      return NextResponse.json({ error: "Evidence record not found." }, { status: 404 });
    }
    return NextResponse.json({ evidence: updated, workspace: getWorkspaceData() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to review evidence." },
      { status: 400 },
    );
  }
}
