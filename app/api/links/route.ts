import { NextResponse } from "next/server";
import { getSessionActor } from "../../../lib/actor";
import {
  createLink,
  createWorkflow,
  deleteLink,
  getWorkspaceData,
  updateLink,
} from "../../../lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const from = String(body.from || "").trim();
    let to = String(body.to || "").trim();
    const newWorkflowName = String(body.newWorkflowName || "").trim();
    const label = String(body.label || "").trim();

    if (!from || (!to && !newWorkflowName) || !label) {
      return NextResponse.json(
        { error: "Source node, target node (or workflow name), and dependency label are required." },
        { status: 400 },
      );
    }

    if (newWorkflowName) {
      const wf = createWorkflow(newWorkflowName, String(body.workflowDescription || ""));
      to = wf.id;
    }

    if (from === to) {
      return NextResponse.json(
        { error: "A node cannot depend on itself." },
        { status: 400 },
      );
    }

    const actor = getSessionActor(req);
    const link = createLink(from, to, label, actor);
    return NextResponse.json(
      { link, workspace: getWorkspaceData() },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save dependency" },
      { status: 400 },
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") || "";
    if (!id) {
      return NextResponse.json({ error: "Link id is required." }, { status: 400 });
    }
    const ok = deleteLink(id, getSessionActor(req));
    if (!ok) {
      return NextResponse.json({ error: "Link not found." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, workspace: getWorkspaceData() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete link" },
      { status: 400 },
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const id = String(body.id || "").trim();
    const label = body.label !== undefined ? String(body.label).trim() : undefined;
    const to = body.to !== undefined ? String(body.to).trim() : undefined;
    const reason = String(body.reason || "Updated supplier relationship").trim();
    if (!id || (label !== undefined && !label)) {
      return NextResponse.json(
        { error: "Link id and non-empty label are required." },
        { status: 400 },
      );
    }
    const updated = updateLink(id, { label, to }, getSessionActor(req), reason);
    if (!updated) {
      return NextResponse.json({ error: "Link not found." }, { status: 404 });
    }
    return NextResponse.json({ link: updated, workspace: getWorkspaceData() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update link" },
      { status: 400 },
    );
  }
}
