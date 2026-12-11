/**
 * Validation for user-supplied RSS addresses. The server fetches these, so the
 * address must be a plain public https URL: no credentials, no IP literals, no
 * localhost or internal names, no unusual ports.
 */
export function validateFeedUrl(input: string): { ok: true; url: string } | { ok: false; reason: string } {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return { ok: false, reason: "not_a_url" };
  }
  if (u.protocol !== "https:") return { ok: false, reason: "https_only" };
  if (u.username || u.password) return { ok: false, reason: "credentials" };
  if (u.port && u.port !== "443") return { ok: false, reason: "port" };
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.includes(".")) return { ok: false, reason: "internal_host" };
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(":") || /^\[/.test(host)) return { ok: false, reason: "ip_literal" };
  if (/(^|\.)(localhost|local|internal|lan|home|corp|intranet|test|invalid|example)$/.test(host)) return { ok: false, reason: "internal_host" };
  return { ok: true, url: u.toString() };
}
