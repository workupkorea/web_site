import { NextResponse } from "next/server";
import { getOpenCampaign, getStoreApplication, getStoreByToken, submitApplication } from "@/lib/branch-support-server";
import type { SupportFile } from "@/lib/branch-support";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

// 지점 화면: 현재 열린 회차 + 이 지점의 신청 현황
export async function GET(_req: Request, { params }: Params) {
  const { token } = await params;
  const store = await getStoreByToken(token);
  if (!store) return NextResponse.json({ error: "유효하지 않은 링크입니다." }, { status: 404 });
  const campaign = await getOpenCampaign();
  const application = campaign ? await getStoreApplication(campaign.id, store.id) : null;
  return NextResponse.json({ campaign, application });
}

// 지점 화면: 신청 제출 (지점당 회차당 1건, 반려 시에만 재신청)
export async function POST(req: Request, { params }: Params) {
  const { token } = await params;
  const store = await getStoreByToken(token);
  if (!store) return NextResponse.json({ error: "유효하지 않은 링크입니다." }, { status: 404 });
  const campaign = await getOpenCampaign();
  if (!campaign) return NextResponse.json({ error: "현재 진행 중인 지원 신청이 없습니다." }, { status: 400 });

  const existing = await getStoreApplication(campaign.id, store.id);
  if (existing && existing.status !== "반려") {
    return NextResponse.json({ error: "이미 이번 회차에 신청한 지점입니다. (지점당 1회)" }, { status: 409 });
  }

  const b = await req.json().catch(() => ({}));
  try {
    const application = await submitApplication(campaign, store.id, {
      handle: String(b.handle ?? ""),
      followers: Number(b.followers),
      cost: Number(b.cost),
      reelsUrl: String(b.reelsUrl ?? ""),
      contactName: String(b.contactName ?? ""),
      contactPhone: String(b.contactPhone ?? ""),
      files: (Array.isArray(b.files) ? b.files : []) as SupportFile[],
    });
    return NextResponse.json({ application });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "처리 중 오류가 발생했습니다." }, { status: 400 });
  }
}
