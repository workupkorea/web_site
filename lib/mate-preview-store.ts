import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { seoulDate, type MateApplication, type MateRound } from "./mate";
import type { MateActivity, MateActivityProgress, MateAssignment, MateResponse } from "./mate-activities";
import type { MateComment, MateRating } from "./mate-ratings";

const file = join(process.cwd(), "generated", "mate-preview.json");

type Preview = {
  shortLinks?: { code: string; application_id: string; link_version: number }[];
  rounds: MateRound[];
  applications: MateApplication[];
  activities: (MateActivity & { product_image_webp?: string | null; product_images_webp?: Record<string, string> })[];
  responses: MateResponse[];
  assignments?: (MateAssignment & { round: number })[];
  ratings?: (MateRating & { round: number })[];
  comments?: (MateComment & { round: number })[];
  responseEdits?: { round: number; activity_no: number; actor_name: string; summary: string; created_at: string; target_id: string }[];
  activityAnalyses?: (MateActivityProgress & { round: number })[];
};

function dateAfter(today: string, days: number) {
  const date = new Date(today + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function defaultRound(): MateRound {
  const today = seoulDate();
  return {
    round: 3,
    activity_period: "2026FW 시즌부터 2027SS 시즌까지",
    starts_on: today,
    ends_on: dateAfter(today, 30),
    announces_on: dateAfter(today, 37),
    retain_through: dateAfter(today, 90),
    outdoor_quota: null,
    work_quota: null,
    lifestyle_quota: null,
    published: true,
  };
}

export function readMatePreview(): Preview {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Preview;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const preview: Preview = { rounds: [defaultRound()], applications: [], activities: [], responses: [] };
  writeMatePreview(preview);
  return preview;
}

// The local server uses synchronous reads and atomic replacement for mutations.
export function writeMatePreview(preview: Preview) {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = file + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temporary, JSON.stringify(preview, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
}
