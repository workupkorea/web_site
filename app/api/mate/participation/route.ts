import { parseRound } from "@/lib/mate";
import { mateInstagramResultUrl, type MateProductSelectionInput } from "@/lib/mate-activities";
import { mateProfilePatch } from "@/lib/mate-profile";
import { loadMatePortal, MateActivityClosedError, MateAlreadySubmittedError, MateDeadlinePassedError, mateParticipantForRequest, saveMateResponse, submitMateActivityResult, updateMateProfile } from "@/lib/mate-activity-server";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", Vary: "Authorization" } });
}

const invalidLink = () => json({ error: "사용할 수 없는 개인 링크입니다. 워크업 담당자에게 문의해 주세요." }, 403);
const unavailable = () => json({ error: "정보를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요." }, 500);

export async function GET(request: Request) {
  try {
    const participant = await mateParticipantForRequest(request);
    if (!participant) return invalidLink();
    return json(await loadMatePortal(participant));
  } catch {
    return unavailable();
  }
}

function productSelections(input: unknown): MateProductSelectionInput[] | null {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > 19) return null;
  const selections: MateProductSelectionInput[] = [];
  const ids = new Set<string>();
  for (const element of input) {
    if (!element || typeof element !== "object") return null;
    const id = typeof element.product_id === "string" ? element.product_id : "";
    const size = typeof element.size === "string" ? element.size.trim() : "";
    const color = typeof element.color === "string" ? element.color.trim() || null : null;
    if (!(id === "main" || /^[0-9a-f-]{36}$/.test(id)) || !size || size.length > 60 || (color && color.length > 60) || ids.has(id)) return null;
    ids.add(id);
    selections.push({ product_id: id, size, color });
  }
  return selections;
}

export async function PATCH(request: Request) {
  try {
    const participant = await mateParticipantForRequest(request);
    if (!participant) return invalidLink();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return json({ error: "입력 내용을 확인해 주세요." }, 400);

    if (body.type === "profile") {
      const patch = mateProfilePatch(body.profile);
      if (!patch) return json({ error: "수정한 개인정보를 확인해 주세요." }, 400);
      const result = await updateMateProfile(participant, patch);
      if (result === "duplicate") return json({ error: "같은 기수에서 사용 중인 인스타그램 아이디입니다." }, 409);
      return result === "saved" ? json({ ok: true, profile: patch }) : invalidLink();
    }

    const activity = parseRound(String(body.activity_no ?? ""));
    if (body.type === "result") {
      const url = typeof body.instagram_url === "string" ? mateInstagramResultUrl(body.instagram_url.trim()) : null;
      if (!activity || !url) return json({ error: "인스타그램 게시물 또는 릴스 링크를 확인해 주세요." }, 400);
      const result_submitted_at = await submitMateActivityResult(participant, activity, url);
      if (!result_submitted_at) return json({ error: "참여 응답을 저장한 공개 회차에 결과물을 제출할 수 있습니다." }, 409);
      return json({ ok: true, activity_no: activity, response: { result_instagram_url: url, result_submitted_at } });
    }

    if (body.type !== "response" || !activity || (body.choice !== "yes" && body.choice !== "no")) {
      return json({ error: "참여 여부를 선택해 주세요." }, 400);
    }
    const size = body.choice === "yes" && typeof body.size === "string" ? body.size.trim() : null;
    // 고르는 회차는 고른 제품별 옵션(picks)으로 받으므로 기본 사이즈는 없다.
    if (body.choice === "yes" && body.picks === undefined && (!size || size.length > 60)) return json({ error: "사이즈를 입력해 주세요." }, 400);
    const color = body.choice === "yes" && typeof body.color === "string" ? body.color.trim() || null : null;
    if (color && color.length > 60) return json({ error: "컬러를 확인해 주세요." }, 400);
    const additional = body.choice === "yes" ? productSelections(body.additional_selections) : [];
    if (!additional) return json({ error: "추가 제품의 사이즈와 컬러를 확인해 주세요." }, 400);
    const picks = body.choice === "yes" && body.picks !== undefined ? productSelections(body.picks) : null;
    if (body.choice === "yes" && body.picks !== undefined && !picks) return json({ error: "선택한 제품의 사이즈와 컬러를 확인해 주세요." }, 400);
    const reason = body.choice === "no" && typeof body.reason === "string" ? body.reason.trim() : null;
    if (body.choice === "no" && (!reason || reason.length > 300)) return json({ error: "불참 사유를 입력해 주세요. (300자 이내)" }, 400);
    const response = await saveMateResponse(participant, activity, body.choice, size, color, additional, reason, picks);
    return response ? json({ ok: true, activity_no: activity, response })
      : json({ error: "공개 여부나 제품 옵션이 변경되었습니다. 화면을 새로고침해 주세요." }, 409);
  } catch (error) {
    if (error instanceof MateAlreadySubmittedError) return json({ error: "이미 제출했습니다. 수정이 필요하면 워크업 담당자에게 문의해 주세요." }, 409);
    if (error instanceof MateDeadlinePassedError) return json({ error: "접수 기한이 지났습니다. 문의가 필요하면 워크업 담당자에게 연락해 주세요." }, 409);
    if (error instanceof MateActivityClosedError) return json({ error: "종료된 회차입니다. 응답과 결과물은 참여 이력에서 확인할 수 있습니다." }, 409);
    return unavailable();
  }
}
