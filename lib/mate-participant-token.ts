import { createHmac, timingSafeEqual } from "node:crypto";

function sign(id: string, version: number) {
  const secret = process.env.MATE_LINK_SECRET || (process.env.NODE_ENV === "development"
    ? process.env.SUPABASE_SERVICE_ROLE_KEY || "mate-preview-local-only"
    : process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!secret) throw new Error("MATE_LINK_SECRET is unavailable");
  const payload = "workup-mate-participant-v1:" + id + (version ? "." + version : "");
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function mateParticipantPath(id: string, version: number) {
  const payload = Buffer.alloc(20);
  Buffer.from(id.replace(/-/g, ""), "hex").copy(payload, 0);
  payload.writeUInt32BE(version, 16);
  const signature = Buffer.from(sign(id, version), "base64url").subarray(0, 16);
  return "/m#" + Buffer.concat([payload, signature]).toString("base64url");
}

export function verifyMateParticipant(token: string) {
  if (/^[A-Za-z0-9_-]{48}$/.test(token)) {
    const packed = Buffer.from(token, "base64url");
    const hex = packed.subarray(0, 16).toString("hex");
    const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    const version = packed.readUInt32BE(16);
    if (version >= 999999999) return null;
    const expected = Buffer.from(sign(id, version), "base64url").subarray(0, 16);
    return timingSafeEqual(packed.subarray(20), expected) ? { id, version } : null;
  }
  // Keep previously shared long links valid.
  const match = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\.([1-9][0-9]{0,8}))?\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return null;
  const [, id, encodedVersion, signature] = match;
  const version = Number(encodedVersion ?? 0);
  return timingSafeEqual(Buffer.from(signature), Buffer.from(sign(id, version))) ? { id, version } : null;
}
