import { NextResponse } from "next/server";
import { createWorkflow, getWorkspaceData } from "../../../lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json(
        { error: "Workflow name is required." },
        { status: 400 },
      );
    }
    const workflow = createWorkflow(name, String(body.description || ""));
    return NextResponse.json(
      { workflow, workspace: getWorkspaceData() },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create workflow" },
      { status: 400 },
    );
  }
}
