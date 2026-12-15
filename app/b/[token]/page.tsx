import type { Metadata } from "next";
import DOMPurify from "isomorphic-dompurify";
import { notFound } from "next/navigation";
import { getPassContextByToken, getNoticeSchedule, getNoticeDateCounts } from "@/lib/notices";
import RefreshButton from "./_components/RefreshButton";
import NoticeViewToggle, { type NoticeItem } from "./_components/NoticeViewToggle";
import PassPageShell from "./_components/PassPageShell";
import DatePickerButton from "./_components/DatePickerButton";
import { getLatestCampaign, getOpenCampaign, getStoreApplication } from "@/lib/branch-support-server";
import { isAdmin } from "@/lib/admin-auth";
import { makeSampleApplication } from "@/lib/branch-support";

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ date?: string; preview?: string; sample?: string }> };

export const revalidate = 0;

function todayKstDate(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const ctx = await getPassContextByToken(token);
  return { title: ctx ? `${ctx.store.name} — 출고 패스` : "링크를 찾을 수 없음" };
}

export default async function BranchPassPage({ params, searchParams }: Props) {
  const { token } = await params;
  const { date, preview: previewParam, sample: sampleParam } = await searchParams;
  const todayKst = todayKstDate();
  const selectedDate = date && date !== todayKst ? date : undefined;

  const [ctx, schedule] = await Promise.all([
    getPassContextByToken(token, selectedDate),
    getNoticeSchedule(),
  ]);
  if (!ctx) notFound();

  const dateCounts = await getNoticeDateCounts(ctx.store.id);

  // 본사 SNS(릴스) 마케팅 비용 지원 공지 — 운영기간 중인 회차가 있을 때만 배너 노출
  // ?preview=1 은 관리자 전용 — 운영기간 전에도 배너 모습을 확인할 수 있다.
  const previewSupport = previewParam === "1" && (await isAdmin());
  const supportCampaign = previewSupport ? await getLatestCampaign() : await getOpenCampaign();
  const supportApp = !supportCampaign ? null : previewSupport
    ? makeSampleApplication(supportCampaign.id, ctx.store.id, sampleParam)
    : await getStoreApplication(supportCampaign.id, ctx.store.id);

  const items: NoticeItem[] = ctx.notices.map((card) => ({
    noticeId: card.notice.id,
    status: card.notice.status,
    productName: card.product?.name ?? "상품 정보 없음",
    badge: card.notice.badge,
    images: [card.product?.image_url, ...(card.product?.detail_image_urls ?? [])].filter(
      (u): u is string => Boolean(u)
    ),
    taglineHtml: card.product?.tagline ? DOMPurify.sanitize(card.product.tagline) : null,
    descriptionHtml: card.notice.description ? DOMPurify.sanitize(card.notice.description) : null,
    extraImages: card.notice.extraImages,
    imagePortrait: card.notice.imagePortrait,
    passStatus: card.passStatus,
    updatedAt: card.updatedAt,
    closeTime: card.notice.closeTime,
  }));

  return (
    <PassPageShell>
      <div className="w-full max-w-sm">
        {/* 지점명 + 새로고침 */}
        <div className="mb-2 px-1 flex items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-bold text-[#303236] leading-snug">{ctx.store.name}</h1>
            {ctx.store.manager_name && (
              <p className="text-[11px] text-gray-400 mt-0.5">{ctx.store.manager_name}님 반갑습니다</p>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <a
              href={`/b/${token}/history`}
              className="px-4 py-2 rounded-lg text-[13.5px] font-bold whitespace-nowrap border-2 border-[#303236] bg-[#303236] text-white hover:bg-[#444] hover:border-[#444] transition-colors"
            >
              패스현황
            </a>
            <RefreshButton />
          </div>
        </div>

        {supportCampaign && !(supportApp?.status === "지급완료" && supportApp.acknowledged_at) && (
          <a
            href={`/b/${token}/support${previewSupport ? `?preview=1${sampleParam ? `&sample=${encodeURIComponent(sampleParam)}` : ""}` : ""}`}
            className="mb-3 flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-[#E5541B]/30 bg-[#FFF4EE] px-4 py-3"
          >
            <span className="min-w-0">
              <span className="block text-[11px] font-bold text-[#E5541B]">본사 공지 · ~{supportCampaign.end_date.slice(5).replace("-", "/")}</span>
              <span className="block truncate text-[14px] font-bold text-[#303236]">{supportCampaign.title}</span>
              <span className="block text-[12px] text-gray-500">지점당 {supportCampaign.support_amount.toLocaleString()}원 지원</span>
            </span>
            <span className={`flex-shrink-0 rounded-full bg-[#E5541B] px-3 py-1.5 text-[12.5px] font-bold text-white ${supportApp?.status === "지급완료" ? "motion-safe:animate-pulse ring-4 ring-[#E5541B]/30" : ""}`}>
              {supportApp && supportApp.status !== "반려"
                ? (supportApp.status === "접수" ? "신청완료" : supportApp.status === "지급완료" ? "지급완료 확인" : supportApp.status)
                : "신청하기"}
            </span>
          </a>
        )}

        {/* 달력 — 항상 펼쳐져 상단에 고정 */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 px-3 py-2.5 mb-4">
          <DatePickerButton
            selectedDate={selectedDate ?? todayKst}
            todayKst={todayKst}
            markedDates={dateCounts}
          />
        </div>

        <div id="notices">
          <NoticeViewToggle
            items={items}
            token={token}
            closeTime={schedule.closeTime}
            emptyMessage={selectedDate ? `${selectedDate} 등록된 공지가 없습니다.` : "오늘 등록된 공지가 없습니다."}
            isHistorical={Boolean(selectedDate)}
          />
        </div>
      </div>
    </PassPageShell>
  );
}
