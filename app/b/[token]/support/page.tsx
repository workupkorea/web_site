import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PassPageShell from "../_components/PassPageShell";
import SupportForm from "./_components/SupportForm";
import AckButton from "./_components/AckButton";
import { isAdmin } from "@/lib/admin-auth";
import { getLatestCampaign, getOpenCampaign, getStoreApplication, getStoreByToken } from "@/lib/branch-support-server";
import { fmtWon, makeSampleApplication, type SupportStatus } from "@/lib/branch-support";
import { kstDate } from "@/lib/kst";

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ preview?: string; sample?: string }> };

export const revalidate = 0;
export const metadata: Metadata = { title: "SNS 마케팅 비용 지원 신청", robots: { index: false } };

const STATUS_STYLE: Record<SupportStatus, string> = {
  접수: "bg-blue-50 text-blue-700",
  보완요청: "bg-amber-50 text-amber-700",
  승인: "bg-emerald-50 text-emerald-700",
  지급완료: "bg-gray-100 text-gray-700",
  반려: "bg-red-50 text-red-600",
};
const STATUS_HINT: Record<SupportStatus, string> = {
  접수: "신청이 접수되었습니다. 본사에서 증빙을 확인 중입니다.",
  보완요청: "증빙 보완이 필요합니다. 아래 안내를 확인하고 본사 마케팅팀에 문의해 주세요.",
  승인: "지원이 승인되었습니다. 익월 지원금 명세서에 반영됩니다.",
  지급완료: "지원금이 지급(명세서 반영)되었습니다.",
  반려: "신청이 반려되었습니다. 아래 사유를 확인하고 다시 신청할 수 있습니다.",
};

// 안내문 맨 앞 굵은 문장 — 코드에 고정. 관리자 안내문에 같은 문장이 첫 줄에 있으면 중복되지 않게 뺀다.
const INTRO_LEAD = "인스타그램(릴스) 홍보비를 지원합니다.";
const INTRO_LEGACY_LEAD = "본사에서 지점 인스타그램(릴스) 홍보비를 지원합니다.";

export default async function BranchSupportPage({ params, searchParams }: Props) {
  const { token } = await params;
  const { preview: previewParam, sample: sampleParam } = await searchParams;
  const store = await getStoreByToken(token);
  if (!store) notFound();
  // 미리보기(관리자 전용): 운영기간 전·비노출이어도 최신 회차를 보여주고, 신청은 막는다.
  const preview = previewParam === "1" && (await isAdmin());
  const campaign = preview ? await getLatestCampaign() : await getOpenCampaign();
  // 미리보기 + ?sample=<상태> 이면 그 상태의 가상 신청으로 "내 신청 현황"을 시뮬레이션한다(저장 안 함).
  const application = !campaign ? null : preview ? makeSampleApplication(campaign.id, store.id, sampleParam) : await getStoreApplication(campaign.id, store.id);
  const introBody = (campaign?.intro_text ?? "").replace(INTRO_LEGACY_LEAD, "").replace(INTRO_LEAD, "").trim();
  const canApply = campaign && (!application || application.status === "반려");

  return (
    <PassPageShell>
      <div className="w-full max-w-sm">
        {preview && (
          <p className="mb-2 rounded-lg bg-amber-100 px-3 py-2 text-[12.5px] font-bold text-amber-800">
            관리자 미리보기입니다. 실제 지점에는 운영기간에만 보이며, 여기서는 신청이 제출되지 않습니다.
          </p>
        )}
        <div className="mb-2 px-1 flex items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-bold text-[#303236] leading-snug">{campaign?.title ?? "SNS 마케팅 비용 지원"}</h1>
            <p className="text-[11px] text-gray-400 mt-0.5">{store.name}</p>
          </div>
          <a href={`/b/${token}${preview ? `?preview=1${sampleParam ? `&sample=${encodeURIComponent(sampleParam)}` : ""}` : ""}`} className="inline-flex min-h-[44px] items-center px-4 rounded-lg text-[13.5px] font-bold border-2 border-[#303236] bg-[#303236] text-white hover:bg-[#444] whitespace-nowrap">
            출고패스
          </a>
        </div>

        {!campaign ? (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 text-[14px] text-gray-500">
            현재 진행 중인 지원 신청이 없습니다.
          </div>
        ) : (
          <div className="space-y-4">
            <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
              <p className="text-[14px] font-extrabold leading-snug text-[#303236]">{INTRO_LEAD}</p>
              <p className="mt-0.5 text-[14px] font-extrabold leading-snug text-[#303236]">많은 참여 부탁드립니다.</p>
              <p className="mt-1.5 text-[13.5px] font-semibold text-[#E5541B]">
                지원기간 : {campaign.start_date.replaceAll("-", ".")} ~ {campaign.end_date.replaceAll("-", ".")}
              </p>
              {introBody && (
                <p className="mt-3 whitespace-pre-line text-[13.5px] leading-relaxed text-[#303236]">{introBody}</p>
              )}
              {campaign.contact_text && (
                <p className="mt-3 text-[12.5px] text-gray-500">문의: {campaign.contact_text}</p>
              )}
            </section>

            {application && (
              <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
                <div className="flex items-center gap-2 mb-2">
                  <h2 className="text-[14px] font-bold text-[#303236]">내 신청 현황</h2>
                  <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${STATUS_STYLE[application.status]}`}>{application.status}</span>
                </div>
                <p className="text-[13px] text-gray-600">{STATUS_HINT[application.status]}</p>
                {application.admin_memo && (
                  <p className="mt-2 rounded-lg bg-gray-50 px-3 py-2 text-[13px] text-[#303236] whitespace-pre-line">본사 안내: {application.admin_memo}</p>
                )}
                {application.status === "지급완료" && !application.acknowledged_at && <AckButton token={token} preview={preview} />}
                {application.pay_month && <p className="mt-2 text-[12.5px] text-gray-500">지급 반영 월: {application.pay_month}</p>}
                <dl className="mt-3 text-[12.5px] text-gray-500 space-y-0.5">
                  <div>인플루언서: @{application.influencer_handle} (팔로워 {application.followers.toLocaleString()}명)</div>
                  <div>촬영비: {fmtWon(application.cost)}</div>
                  <div>신청일: {kstDate(application.created_at)}</div>
                </dl>
              </section>
            )}

            {canApply && (
              <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
                <h2 className="text-[14px] font-bold text-[#303236] mb-3">지원 신청</h2>
                <SupportForm token={token} campaign={campaign} preview={preview} />
              </section>
            )}
          </div>
        )}
      </div>
    </PassPageShell>
  );
}
