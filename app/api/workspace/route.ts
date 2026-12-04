import { NextResponse } from "next/server";
import { getWorkspaceData } from "../../../lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = getWorkspaceData();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load workspace" },
      { status: 500 },
    );
  }
}
