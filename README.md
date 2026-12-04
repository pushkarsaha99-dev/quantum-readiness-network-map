# Quantum-Readiness Network Map

**Find the weak links in a supplier network.**

TEAM HACKSMITH · CODERED’26 · UNISYS Track 05 · PS 03

## Architecture & Persistence

The workspace starts **empty** with no seeded suppliers or fictional fixture scores. All suppliers, dependency links, business workflows, evidence records, rehearsal settings, and action items persist in a local SQLite database (`data/qrnm.db`) using Node.js built-in `node:sqlite`.

### Routes
- `/` — **Overview** (Ember & ultraviolet): sculptural empty state (`Add your first supplier`), live workspace mini-atlas once populated, and a GSAP ScrollTrigger path with a scroll-scrubbed rotating arrowhead linking `Add supplier → Collect evidence → Trace impact → Plan migration`.
- `/network` — **Network** (Petrol teal & silver): full-canvas interactive dependency graph with touch/drag spring physics, independent risk colours, animated directed impact trace, workflow linking, and mobile list view.
- `/suppliers/[id]` — **Supplier Assessment** (Violet & cool white): technical case file with live TLS certificate fetch, manual evidence ledger, weighted risk breakdown, evidence gap surfacing, and migration rehearsal simulation.
- `/actions` — **Action Plan** (Copper & warm graphite): engraved worklist with priority/status filters, full CRUD, saved-row highlight trace, and print/PDF export.

## Configuring Live Evidence Fetching

Copy `.env.example` to `.env.local` (already included for local verification) and set:

```dotenv
# Enable or disable built-in public TLS certificate handshake inspector
QRNM_TLS_FETCH_ENABLED=true

# Comma-separated authorized public hostnames (supports *.domain.tld or * for any public non-private host)
QRNM_AUTHORIZED_HOSTS=example.com,csrc.nist.gov,www.nist.gov,cloudflare.com

# Optional external Certificate Transparency API credential (shows "Not configured" when unset)
QRNM_CT_API_KEY=
```

Security scope:
- Local, private, loopback, link-local, metadata, and IP-literal targets (`localhost`, `127.0.0.1`, `10.x`, `172.16-31.x`, `192.168.x`, `169.254.x`, `::1`, `.local`, `.internal`) are blocked before any socket opens, including via DNS resolution checks.
- Live TLS certificate observations report the observed endpoint’s X.509 certificate metadata only (`hostname`, `observation time`, `source`, `key algorithm`, `signature algorithm`, `issuer`, `expiry`) and are kept separate from internal algorithm or protocol claims.

## Run locally

Requires Node.js 22.13+ or 24 and npm. From `c:\Users\pushk\Downloads\qrnm`:

```powershell
npm run build
npm start
```

Or in development mode:

```powershell
npm run dev
```

Open `http://127.0.0.1:3100`.
