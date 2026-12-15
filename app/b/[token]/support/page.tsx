import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PassPageShell from "../_components/PassPageShell";
import SupportForm from "./_components/SupportForm";
import { getOpenCampaign, getStoreApplication, getStoreByToken } from "@/lib/branch-support-server";
import { fmtWon, type SupportStatus } from "@/lib/branch-support";

type Props = { params: Promise<{ token: string }> };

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

export default async function BranchSupportPage({ params }: Props) {
  const { token } = await params;
  const store = await getStoreByToken(token);
  if (!store) notFound();
  const campaign = await getOpenCampaign();
  const application = campaign ? await getStoreApplication(campaign.id, store.id) : null;
  const canApply = campaign && (!application || application.status === "반려");

  return (
    <PassPageShell>
      <div className="w-full max-w-sm">
        <div className="mb-2 px-1 flex items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-bold text-[#303236] leading-snug">{campaign?.title ?? "SNS 마케팅 비용 지원"}</h1>
            <p className="text-[11px] text-gray-400 mt-0.5">{store.name}</p>
          </div>
          <a href={`/b/${token}`} className="inline-flex min-h-[44px] items-center px-4 rounded-lg text-[13.5px] font-bold border-2 border-[#303236] bg-[#303236] text-white hover:bg-[#444] whitespace-nowrap">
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
              <p className="text-[12px] font-bold text-[#E5541B] mb-1">
                {campaign.start_date.replaceAll("-", ".")} ~ {campaign.end_date.replaceAll("-", ".")}
              </p>
              <p className="text-[18px] font-extrabold text-[#303236]">지점당 {fmtWon(campaign.support_amount)} 1회 지원</p>
              {campaign.intro_text && (
                <p className="mt-3 whitespace-pre-line text-[13.5px] leading-relaxed text-[#303236]">{campaign.intro_text}</p>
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
                {application.pay_month && <p className="mt-2 text-[12.5px] text-gray-500">지급 반영 월: {application.pay_month}</p>}
                <dl className="mt-3 text-[12.5px] text-gray-500 space-y-0.5">
                  <div>인플루언서: @{application.influencer_handle} (팔로워 {application.followers.toLocaleString()}명)</div>
                  <div>촬영비: {fmtWon(application.cost)}</div>
                  <div>신청일: {application.created_at.slice(0, 10)}</div>
                </dl>
              </section>
            )}

            {canApply && (
              <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
                <h2 className="text-[14px] font-bold text-[#303236] mb-3">지원 신청</h2>
                <SupportForm token={token} campaign={campaign} />
              </section>
            )}
          </div>
        )}
      </div>
    </PassPageShell>
  );
}
