import { randomBytes } from "node:crypto";
import { createAdminClient } from "./supabase-server";
import { localMatePreview } from "./mate-server";
import { readMatePreview, writeMatePreview } from "./mate-preview-store";
import { seoulDate } from "./mate";
import { mateParticipantPath } from "./mate-participant-token";

type ShortLink = { code: string; application_id: string; link_version: number };

export async function createMateShortLink(round: number, id: string, version: number) {
  const code = randomBytes(12).toString("base64url");
  if (localMatePreview) {
    const preview = readMatePreview();
    const app = preview.applications.find((person) => person.id === id && person.round === round);
    if (!app?.link_issued_at || (app.link_version ?? 0) !== version || app.retain_through < seoulDate()) return null;
    preview.shortLinks ??= [];
    const existing = preview.shortLinks.find((link) => link.application_id === id && link.link_version === version);
    if (existing) return `/m/${existing.code}`;
    preview.shortLinks.push({ code, application_id: id, link_version: version });
    writeMatePreview(preview);
    return `/m/${code}`;
  }
  const db = createAdminClient();
  const app = await db.from("mate_applications").select("id").eq("id", id).eq("round", round)
    .eq("link_version", version).not("link_issued_at", "is", null).gte("retain_through", seoulDate()).maybeSingle();
  if (app.error || !app.data) return null;
  const saved = await db.from("mate_short_links").upsert({ code, application_id: id, link_version: version },
    { onConflict: "application_id,link_version", ignoreDuplicates: true });
  if (saved.error) return null;
  const found = await db.from("mate_short_links").select("code").eq("application_id", id).eq("link_version", version).maybeSingle();
  return !found.error && found.data ? `/m/${found.data.code}` : null;
}

export async function resolveMateShortLink(code: string) {
  if (!/^[A-Za-z0-9_-]{16}$/.test(code)) return null;
  if (localMatePreview) {
    const preview = readMatePreview();
    const link = preview.shortLinks?.find((item) => item.code === code);
    const app = link && preview.applications.find((person) => person.id === link.application_id);
    return app?.link_issued_at && app.retain_through >= seoulDate() && (app.link_version ?? 0) === link?.link_version
      ? mateParticipantPath(app.id, link.link_version) : null;
  }
  const db = createAdminClient();
  const found = await db.from("mate_short_links").select("code,application_id,link_version").eq("code", code).maybeSingle();
  const link = found.data as ShortLink | null;
  if (found.error || !link) return null;
  const app = await db.from("mate_applications").select("id").eq("id", link.application_id)
    .eq("link_version", link.link_version).not("link_issued_at", "is", null).gte("retain_through", seoulDate()).maybeSingle();
  return !app.error && app.data ? mateParticipantPath(link.application_id, link.link_version) : null;
}
