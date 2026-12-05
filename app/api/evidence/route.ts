import { NextResponse } from "next/server";
import { getSessionActor } from "../../../lib/actor";
import { addEvidence, getSupplierById, getWorkspaceData } from "../../../lib/db";
import type { Domain, EvidenceStatus, EvidenceType } from "../../../lib/model";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const supplierId = String(body.supplierId || "").trim();
    const source = String(body.source || "").trim();
    const service = String(body.service || "").trim();
    const observation = String(body.observation || "").trim();
    const date = String(body.date || new Date().toISOString().slice(0, 10)).trim();

    if (!supplierId || !source || !service || !observation) {
      return NextResponse.json(
        { error: "Supplier, source, assessed service, and observation are required." },
        { status: 400 },
      );
    }
    const supplier = getSupplierById(supplierId);
    if (!supplier) {
      return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
    }

    const actor = getSessionActor(req);
    const evidence = addEvidence({
      supplierId,
      type: (body.type || "Questionnaire response") as EvidenceType,
      source,
      date,
      service,
      status: (body.status || "Supplier-reported") as EvidenceStatus,
      domain: (body.domain || "Cryptography") as Domain,
      observation,
      endpoint: body.endpoint ? String(body.endpoint).trim() : undefined,
      evidenceRef: body.evidenceRef ? String(body.evidenceRef).trim() : undefined,
      previousEvidenceId: body.previousEvidenceId
        ? String(body.previousEvidenceId).trim()
        : undefined,
      actor,
    });

    return NextResponse.json(
      { evidence, workspace: getWorkspaceData() },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save evidence" },
      { status: 400 },
    );
  }
}
