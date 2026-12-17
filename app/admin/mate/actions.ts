"use server";
import { createMateShortLink } from "@/lib/mate-short-links";

export async function copyMateParticipantShortLink(round: number, id: string, version: number) {
  if (!(await isAdmin())) return { error: "관리자 로그인이 필요합니다." };
  if (!parseRound(String(round)) || !/^[0-9a-f-]{36}$/.test(id) || !Number.isInteger(version) || version < 0 || version >= 999999999) return { error: "링크 정보를 확인해 주세요." };
  const path = await createMateShortLink(round, id, version);
  return path ? { path } : { error: "짧은 링크를 만들지 못했습니다. 발급 상태를 확인해 주세요." };
}

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin-auth";
import { MATE_GENDERS, MATE_STATUSES, MATE_STYLES, parseRound, readMateField, seoulDate, type MateActionState } from "@/lib/mate";
import { changeMateApplication, changeMateApplications, checkMateImportIds, type MateImportStatus, deleteMateApplications, importSelectedMates, listMateRounds, recordMateLinkIssuance, storeMateRound, updateMateApplicationInfo, type MateApplicationInfo } from "@/lib/mate-server";
import { mateProfilePatch } from "@/lib/mate-profile";
import { MATE_IMPORT_LIMIT, parseMateImport, type MateImportRow } from "@/lib/mate-import";

const denied = { error: "관리자 로그인이 필요합니다." };
const failed = { error: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };

export async function saveMateRound(_: MateActionState, form: FormData): Promise<MateActionState> {
  if (!(await isAdmin())) return denied;
  const round = parseRound(form.get("round"));
  const activity = readMateField(form, "activity_period");
  const [starts, ends, announces, retention] = ["starts_on", "ends_on", "announces_on", "retain_through"].map((field) => readMateField(form, field));
  const quotas = ["outdoor_quota", "work_quota", "lifestyle_quota"].map((field) => readMateField(form, field));
  const published = form.get("published") === "yes";
  const dates = [starts, ends, announces, retention];
  const setDates = dates.filter(Boolean);

  if (!round || !activity || activity.length > 120) return { error: "회차와 활동 기간을 확인해 주세요." };
  if (setDates.some((date, index) => !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date
    || (index > 0 && date < setDates[index - 1]))) {
    return { error: "모집 시작일, 모집 종료일, 발표일, 활동 종료일 순으로 날짜를 입력해 주세요." };
  }
  if (published && dates.some((date) => !date)) return { error: "공개하려면 모집 일정과 활동 종료일을 입력해 주세요." };
  if (quotas.some((quota) => quota && !/^\d{1,4}$/.test(quota))) return { error: "모집 인원은 0~9,999 사이의 숫자로 입력해 주세요." };

  const record = {
    round,
    activity_period: activity,
    starts_on: starts || null,
    ends_on: ends || null,
    announces_on: announces || null,
    retain_through: retention || null,
    outdoor_quota: quotas[0] ? Number(quotas[0]) : null,
    work_quota: quotas[1] ? Number(quotas[1]) : null,
    lifestyle_quota: quotas[2] ? Number(quotas[2]) : null,
    published,
  };
  const create = form.get("mode") === "create";
  const result = await storeMateRound(record, create);
  if (result === "duplicate") return { error: "이미 등록된 회차입니다." };
  if (result !== "saved") return failed;
  revalidatePath("/admin/mate");
  if (create) redirect(`/admin/mate?round=${round}`);
  return { success: "모집 설정을 저장했습니다." };
}

export async function updateMateApplication(_: MateActionState, form: FormData): Promise<MateActionState> {
  if (!(await isAdmin())) return denied;
  const round = parseRound(form.get("round"));
  const id = readMateField(form, "id");
  const status = readMateField(form, "status");
  if (!round || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return failed;

  if (!Object.hasOwn(MATE_STATUSES, status)) return failed;
  const nextStatus = status as keyof typeof MATE_STATUSES;
  if (!(await changeMateApplication(round, id, nextStatus))) return failed;
  revalidatePath("/admin/mate");
  return { success: "심사 상태를 저장했습니다." };
}
export async function saveMateApplicationInfo(_: MateActionState, form: FormData): Promise<MateActionState> {
  if (!(await isAdmin())) return denied;
  const round = parseRound(form.get("round"));
  const id = readMateField(form, "id");
  if (!round || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return failed;

  const patch = mateProfilePatch(Object.fromEntries(["name", "sns_id", "phone", "address", "height_cm"]
    .map((field) => [field, readMateField(form, field)])));
  const gender = readMateField(form, "gender");
  const styles = form.getAll("feed_styles").map(String).filter((style) => Object.hasOwn(MATE_STYLES, style));
  const message = readMateField(form, "message");
  if (!patch || !Object.hasOwn(MATE_GENDERS, gender)) return { error: "이름, 아이디, 연락처, 주소, 키를 확인해 주세요." };
  if (!styles.length) return { error: "피드 스타일을 하나 이상 선택해 주세요." };
  if (message.length > 1500) return { error: "지원 내용·비고는 1,500자까지 입력할 수 있습니다." };

  const result = await updateMateApplicationInfo(round, id, {
    ...(patch as Pick<MateApplicationInfo, "name" | "sns_id" | "phone" | "address" | "height_cm">),
    gender: gender as MateApplicationInfo["gender"], feed_styles: styles as MateApplicationInfo["feed_styles"], message,
  });
  if (result === "duplicate") return { error: "같은 기수에서 사용 중인 인스타그램 아이디입니다." };
  if (result !== "saved") return failed;
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/activities/[round]/[activity]", "page");
  return { success: "지원 정보를 저장했습니다." };
}

export async function setMateSelection(round: number, ids: string[], selected: boolean): Promise<MateActionState> {
  if (!(await isAdmin())) return denied;
  if (!parseRound(String(round)) || typeof selected !== "boolean" || !Array.isArray(ids) || !ids.length || ids.length > MATE_IMPORT_LIMIT
    || ids.some((id) => typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))) {
    return { error: "지원자를 다시 선택해 주세요." };
  }
  const { count, error } = await changeMateApplications(round, [...new Set(ids)], selected ? "selected" : "reviewing");
  if (error) return failed;
  revalidatePath("/admin/mate");
  return { success: selected ? `${count}명을 선정했습니다.` : `${count}명의 선정을 취소했습니다.` };
}

export async function importMates(round: number, rows: MateImportRow[]): Promise<MateActionState> {
  if (!(await isAdmin())) return denied;
  if (!parseRound(String(round)) || !Array.isArray(rows) || !rows.length || rows.length > MATE_IMPORT_LIMIT
    || rows.some((row) => !row || typeof row !== "object")) {
    return { error: `한 번에 1~${MATE_IMPORT_LIMIT}명까지 등록할 수 있습니다.` };
  }
  const { mates, errors, duplicates } = parseMateImport(rows);
  if (errors.length) return { error: errors[0] };

  const cohort = (await listMateRounds(round, false)).data?.[0];
  if (!cohort?.retain_through || cohort.retain_through < seoulDate()) {
    return { error: "활동 종료일이 없거나 지난 기수입니다. 모집 설정의 활동 종료일을 확인해 주세요." };
  }
  const result = await importSelectedMates(round, cohort.retain_through, mates);
  if (!result) return failed;
  revalidatePath("/admin/mate");
  const unchanged = mates.length - result.added - result.selected;
  const skipped = duplicates.length ? `, 파일 안 중복 ${duplicates.length}건 제외` : "";
  return { success: `신규 ${result.added}명 등록, 기존 지원자 ${result.selected}명 선정 처리, 이미 선정 ${unchanged}명${skipped}` };
}

/** 엑셀 미리보기에서 아이디별 등록 상태(신규 / 기존 지원자 / 이미 선정)를 알려 준다. */
export async function checkMateImport(round: number, rows: MateImportRow[]): Promise<{ error: string } | { statuses: Record<string, MateImportStatus> }> {
  if (!(await isAdmin())) return denied;
  if (!parseRound(String(round)) || !Array.isArray(rows) || !rows.length || rows.length > MATE_IMPORT_LIMIT
    || rows.some((row) => !row || typeof row !== "object")) {
    return { error: `한 번에 1~${MATE_IMPORT_LIMIT}명까지 등록할 수 있습니다.` };
  }
  const statuses = await checkMateImportIds(round, parseMateImport(rows).mates.map((mate) => mate.sns_id));
  return statuses ? { statuses } : failed;
}

export async function removeMateApplications(round: number, ids: string[]): Promise<MateActionState> {
  if (!(await isAdmin())) return denied;
  if (!parseRound(String(round)) || !Array.isArray(ids) || !ids.length || ids.length > 25
    || ids.some((id) => typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))) {
    return { error: "삭제할 지원서를 다시 선택해 주세요." };
  }

  const { count, error } = await deleteMateApplications(round, [...new Set(ids)]);
  if (error) return { error: "선택한 지원서를 삭제하지 못했습니다." };
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/activities");
  return { success: `지원서 ${count ?? 0}건을 삭제했습니다.` };
}
export async function issueMateParticipantLink(round: number, id: string, version: number, reissue: boolean): Promise<MateActionState> {
  if (!(await isAdmin())) return denied;
  if (!parseRound(String(round)) || typeof id !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)
    || !Number.isInteger(version) || version < 0 || version >= 999999999 || typeof reissue !== "boolean") {
    return { error: "선정자 정보를 다시 확인해 주세요." };
  }
  if (!(await recordMateLinkIssuance(round, id, version, reissue))) {
    return { error: "링크 상태가 변경되었거나 활동이 종료되었습니다. 목록을 새로고침해 주세요." };
  }
  revalidatePath("/admin/mate");
  revalidatePath("/admin/mate/activities/[round]/[activity]", "page");
  return { success: reissue ? "새 개인 링크를 발급했습니다." : "개인 링크를 발급했습니다." };
}
