import { NextResponse } from "next/server";
import { getSessionActor } from "../../../lib/actor";
import { getWorkspaceData, upsertRehearsal } from "../../../lib/db";
import type { Scenario } from "../../../lib/model";

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const supplierId = String(body.supplierId || "").trim();
    const scenario = String(body.scenario || "") as Scenario;
    const ready = Boolean(body.ready);
    if (!supplierId || !scenario) {
      return NextResponse.json(
        { error: "Supplier ID and scenario are required." },
        { status: 400 },
      );
    }
    const rehearsal = upsertRehearsal(supplierId, scenario, ready, getSessionActor(req));
    return NextResponse.json({ rehearsal, workspace: getWorkspaceData() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save rehearsal" },
      { status: 400 },
    );
  }
}
