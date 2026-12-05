import { NextResponse } from "next/server";
import { getSessionActor } from "../../../lib/actor";
import { getWorkspaceData, updateScoringConfig } from "../../../lib/db";

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const weights: number[] | null = Array.isArray(body.weights)
      ? body.weights.map((w: unknown) => Number(w))
      : null;
    if (
      !weights ||
      weights.length !== 5 ||
      weights.some((w: number) => Number.isNaN(w) || w < 0 || w > 100)
    ) {
      return NextResponse.json(
        { error: "Weights must be 5 numbers between 0 and 100." },
        { status: 400 },
      );
    }
    const sum = weights.reduce((a, b) => a + b, 0);
    if (sum !== 100) {
      return NextResponse.json(
        { error: `Configurable weights must sum to 100% (currently ${sum}%).` },
        { status: 400 },
      );
    }
    const reason = String(body.reason || "").trim();
    if (!reason) {
      return NextResponse.json(
        { error: "A rationale is required when changing scoring weights." },
        { status: 400 },
      );
    }
    const actor = getSessionActor(req);
    const scoringConfig = updateScoringConfig(weights, actor, reason);
    return NextResponse.json({ scoringConfig, workspace: getWorkspaceData() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update scoring config." },
      { status: 400 },
    );
  }
}
