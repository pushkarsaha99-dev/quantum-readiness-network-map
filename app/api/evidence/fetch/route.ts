import { NextResponse } from "next/server";
import {
  addEvidence,
  getSupplierById,
  getWorkspaceData,
  updateSupplier,
} from "../../../../lib/db";
import { fetchPublicTlsEvidence } from "../../../../lib/tls-fetch";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const supplierId = String(body.supplierId || "").trim();
    const supplier = getSupplierById(supplierId);
    if (!supplier) {
      return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
    }

    const hostname = String(body.hostname ?? supplier.hostname ?? "").trim().toLowerCase();
    if (body.hostname !== undefined && hostname !== supplier.hostname) {
      updateSupplier(supplierId, { hostname });
    }

    const result = await fetchPublicTlsEvidence(hostname);
    if (!result.ok) {
      const status = result.state === "unconfigured" ? 412 : 502;
      return NextResponse.json(
        {
          ok: false,
          state: result.state,
          error: result.error,
          workspace: getWorkspaceData(),
        },
        { status },
      );
    }

    const { meta } = result;
    const evidence = addEvidence({
      supplierId,
      type: "Sample certificate metadata",
      source: meta.source,
      date: meta.observedAt.slice(0, 10),
      service: supplier.service,
      status: "Live observation",
      domain: "Cryptography",
      observation: `Observed X.509 certificate for ${meta.hostname}: public key ${meta.keyAlgorithm}, signature ${meta.signatureAlgorithm}, issuer ${meta.issuer}, valid until ${meta.validTo}. Certificate metadata covers this observed TLS endpoint only.`,
      endpoint: `${meta.hostname}:443`,
      liveMeta: meta,
    });

    return NextResponse.json({
      ok: true,
      state: "fresh",
      evidence,
      meta,
      workspace: getWorkspaceData(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        state: "unavailable",
        error: err instanceof Error ? err.message : "Live evidence fetch failed.",
      },
      { status: 500 },
    );
  }
}
