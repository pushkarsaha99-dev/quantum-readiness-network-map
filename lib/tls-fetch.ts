import dns from "node:dns/promises";
import tls from "node:tls";
import net from "node:net";
import crypto from "node:crypto";
import { getFetchConfig } from "./db";
import type { LiveCertMeta } from "./model";

export type TlsFetchResult =
  | { ok: true; meta: LiveCertMeta }
  | { ok: false; state: "unconfigured" | "unavailable"; error: string };

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.toLowerCase();
  if (clean.startsWith("::ffff:")) {
    return isPrivateOrReservedIp(clean.slice(7));
  }
  if (net.isIPv4(clean)) {
    const parts = clean.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 192 && b === 0) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    if (clean === "::1" || clean === "::") return true;
    if (clean.startsWith("fe80:") || clean.startsWith("fe9") || clean.startsWith("fea") || clean.startsWith("feb")) {
      return true;
    }
    if (clean.startsWith("fc") || clean.startsWith("fd")) return true;
    if (clean.startsWith("ff")) return true;
    return false;
  }
  return true;
}

function isBlockedHostname(host: string): boolean {
  if (!host || host.length > 253) return true;
  if (net.isIP(host) !== 0) return true;
  const blockedSuffixes = [
    "localhost",
    ".localhost",
    ".local",
    ".internal",
    ".arpa",
    ".lan",
    ".home",
    ".localdomain",
  ];
  if (
    blockedSuffixes.some((s) =>
      s.startsWith(".") ? host.endsWith(s) : host === s,
    )
  ) {
    return true;
  }
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host)) {
    return true;
  }
  return false;
}

function isHostAuthorized(host: string, allowlist: string[]): boolean {
  for (const pattern of allowlist) {
    if (pattern === "*") return true;
    if (pattern === host) return true;
    if (pattern.startsWith("*.")) {
      const suffix = pattern.slice(1);
      if (host.endsWith(suffix) && host.length > suffix.length) return true;
    }
  }
  return false;
}

function formatKeyAlgorithm(x509: crypto.X509Certificate): string {
  try {
    const key = x509.publicKey;
    const type = (key.asymmetricKeyType || "unknown").toUpperCase();
    const details = key.asymmetricKeyDetails as
      | { modulusLength?: number; namedCurve?: string }
      | undefined;
    if (details?.modulusLength) return `${type}-${details.modulusLength}`;
    if (details?.namedCurve) return `${type} (${details.namedCurve})`;
    return type;
  } catch {
    return "Unknown";
  }
}

export async function fetchPublicTlsEvidence(
  rawHostname: string,
): Promise<TlsFetchResult> {
  const host = rawHostname.trim().toLowerCase();
  if (!host) {
    return {
      ok: false,
      state: "unconfigured",
      error: "No public hostname configured for this supplier.",
    };
  }

  const config = getFetchConfig();
  if (!config.tlsEnabled) {
    return {
      ok: false,
      state: "unconfigured",
      error:
        "Not configured: live TLS inspection is disabled (QRNM_TLS_FETCH_ENABLED=false).",
    };
  }
  if (!config.authorizedHostsConfigured) {
    return {
      ok: false,
      state: "unconfigured",
      error:
        "Not configured: set QRNM_AUTHORIZED_HOSTS in .env.local to authorize public hostnames.",
    };
  }

  if (isBlockedHostname(host)) {
    return {
      ok: false,
      state: "unavailable",
      error: `Blocked host "${host}": local, private, or IP-literal destinations are outside the approved public scope.`,
    };
  }

  if (!isHostAuthorized(host, config.authorizedHosts)) {
    return {
      ok: false,
      state: "unavailable",
      error: `Blocked host "${host}": not listed in server QRNM_AUTHORIZED_HOSTS.`,
    };
  }

  let resolvedIp: string;
  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      return {
        ok: false,
        state: "unavailable",
        error: `DNS lookup returned no addresses for "${host}".`,
      };
    }
    if (records.some((r) => isPrivateOrReservedIp(r.address))) {
      return {
        ok: false,
        state: "unavailable",
        error: `Blocked destination: "${host}" resolved to a private, loopback, or reserved IP address.`,
      };
    }
    const ipv4 = records.find((r) => r.family === 4);
    resolvedIp = (ipv4 || records[0]).address;
  } catch (err) {
    return {
      ok: false,
      state: "unavailable",
      error: `DNS lookup failed for "${host}": ${err instanceof Error ? err.message : "Unknown error"}`,
    };
  }

  return await new Promise<TlsFetchResult>((resolve) => {
    let settled = false;
    const finish = (res: TlsFetchResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    const socket = tls.connect(
      {
        host: resolvedIp,
        port: 443,
        servername: host,
        rejectUnauthorized: false,
      },
      () => {
        try {
          const peer = socket.getPeerCertificate(true);
          if (!peer || !peer.raw) {
            socket.destroy();
            finish({
              ok: false,
              state: "unavailable",
              error: `No X.509 peer certificate returned by "${host}:443".`,
            });
            return;
          }
          const x509 = new crypto.X509Certificate(peer.raw);
          const observedAt = new Date().toISOString();
          const x509Ext = x509 as crypto.X509Certificate & {
            signatureAlgorithm?: string;
            signatureAlgorithmOid?: string;
          };
          const sigAlg =
            x509Ext.signatureAlgorithm ||
            x509Ext.signatureAlgorithmOid ||
            "Unknown";

          const meta: LiveCertMeta = {
            hostname: host,
            observedAt,
            source: "Public TLS Certificate Handshake (port 443)",
            keyAlgorithm: formatKeyAlgorithm(x509),
            signatureAlgorithm: sigAlg,
            issuer: x509.issuer.replace(/\n/g, ", "),
            subject: x509.subject.replace(/\n/g, ", "),
            validFrom: x509.validFrom,
            validTo: x509.validTo,
            fingerprint256: x509.fingerprint256,
            serialNumber: x509.serialNumber,
            fetchState: "fresh",
          };
          socket.end();
          finish({ ok: true, meta });
        } catch (err) {
          socket.destroy();
          finish({
            ok: false,
            state: "unavailable",
            error: `Certificate parsing error for "${host}": ${err instanceof Error ? err.message : "Unknown error"}`,
          });
        }
      },
    );

    socket.setTimeout(7000, () => {
      socket.destroy();
      finish({
        ok: false,
        state: "unavailable",
        error: `TLS handshake timed out after 7s connecting to "${host}:443".`,
      });
    });

    socket.on("error", (err) => {
      socket.destroy();
      finish({
        ok: false,
        state: "unavailable",
        error: `TLS connection failed for "${host}": ${err.message}`,
      });
    });
  });
}
