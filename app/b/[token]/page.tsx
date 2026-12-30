import type { Metadata } from "next";
import DOMPurify from "isomorphic-dompurify";
import { notFound } from "next/navigation";
import { getPassContextByToken, getNoticeSchedule, getNoticeDateCounts } from "@/lib/notices";
import RefreshButton from "./_components/RefreshButton";
import Icon from "./_components/Icon";
import NoticeViewToggle, { type NoticeItem } from "./_components/NoticeViewToggle";
import PassPageShell from "./_components/PassPageShell";
import DatePickerButton from "./_components/DatePickerButton";
import { getLatestCampaign, getOpenCampaign, getStoreApplication } from "@/lib/branch-support-server";
import { isAdmin } from "@/lib/admin-auth";
import { makeSampleApplication } from "@/lib/branch-support";
import { makeDemoItems } from "./demo";

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ date?: string; preview?: string; sample?: string; demo?: string }> };

export const revalidate = 0;

function todayKstDate(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const ctx = await getPassContextByToken(token);
  return { title: ctx ? `${ctx.store.name} — 출고 패스` : "링크를 찾을 수 없음" };
}

// 지점명 아래 한 줄 인사말 — 화면을 열거나 새로고침할 때마다 하나를 고른다.
const GREETINGS = [
  "오늘도 좋은 하루 보내세요",
  "늘 애써주셔서 고맙습니다",
  "웃는 일이 많은 하루 되세요",
  "오늘 매장에 반가운 손님이 가득하길",
  "따뜻한 커피 한 잔과 함께 시작해요",
  "수고한 만큼 좋은 일이 생길 거예요",
  "오늘도 덕분에 든든합니다",
  "잠깐의 기지개, 잊지 마세요",
];
const pickGreeting = () => GREETINGS[Math.floor(Math.random() * GREETINGS.length)];

export default async function BranchPassPage({ params, searchParams }: Props) {
  const { token } = await params;
  const { date, preview: previewParam, sample: sampleParam, demo: demoParam } = await searchParams;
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
  // 화면 확인용 임의 데이터(?demo=1). 개발 서버에서만 동작하며, 버튼을 눌러도 저장하지 않는다.
  const demo = process.env.NODE_ENV !== "production" && demoParam === "1";
  if (demo) items.splice(0, items.length, ...(await makeDemoItems(token, Object.keys(dateCounts))));

  return (
    <PassPageShell>
      <div className="w-full max-w-sm">
        {/* 지점명 + 새로고침. 아래 요약 줄이 없으면(지난 날짜·공지 없음) 여기서 선을 긋는다 */}
        <header className={`flex items-center justify-between gap-2 pt-1 pb-1 ${selectedDate || items.length === 0 ? "mb-4" : ""}`}>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFF0EC]"><Icon name="store" className="!h-5 !w-5 text-[#FF6B4A]" /></span>
              <h1 className="line-clamp-2 break-keep text-[17px] font-[700] leading-tight tracking-tight text-[#2D2A26]">{ctx.store.name.replace(/^워크업\s*/, "")}</h1>
            </div>
            <p className="mt-1 break-keep text-[12px] text-[#7A736C]">{pickGreeting()}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <a
              href={`/b/${token}/history`}
              className="flex min-h-[44px] items-center whitespace-nowrap rounded-full border border-[#F2ECE4] bg-white shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)] px-3 text-[13px] font-[600] text-[#2D2A26]"
            >
              패스현황
            </a>
            <RefreshButton />
          </div>
        </header>

        <div id="notices">
          <NoticeViewToggle
            items={items}
            token={token}
            closeTime={schedule.closeTime}
            emptyMessage={selectedDate ? `${selectedDate} 등록된 공지가 없습니다.` : "오늘 등록된 공지가 없습니다."}
            isHistorical={Boolean(selectedDate)}
          >
            {supportCampaign && !(supportApp?.status === "지급완료" && supportApp.acknowledged_at) && (
              <a
                href={`/b/${token}/support${previewSupport ? `?preview=1${sampleParam ? `&sample=${encodeURIComponent(sampleParam)}` : ""}` : ""}`}
                className="mb-4 flex min-h-[64px] items-center justify-between gap-3 rounded-[24px] bg-[#FFF0EC] p-3.5 shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white"><Icon name="megaphone" className="text-[#FF6B4A]" /></span>
                  <span className="truncate text-[13px] font-medium text-[#2D2A26]">{supportCampaign.title}</span>
                </span>
                <span className={`flex min-h-[40px] shrink-0 items-center rounded-full bg-[#FF6B4A] px-4 text-[13px] font-[700] text-white shadow-[0_6px_16px_-4px_rgba(255,107,74,0.35)] ${supportApp?.status === "지급완료" ? "motion-safe:animate-pulse ring-4 ring-[#FF6B4A]/30" : ""}`}>
                  {supportApp && supportApp.status !== "반려"
                    ? (supportApp.status === "접수" ? "신청완료" : supportApp.status === "지급완료" ? "지급완료 확인" : supportApp.status)
                    : "신청하기"}
                </span>
              </a>
            )}

            {/* 달력 — 평소에는 한 주, 펼치면 한 달 */}
            <div className="mb-4 rounded-[24px] border border-[#F2ECE4] bg-white shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)] px-3.5 pt-2 pb-3.5">
              <DatePickerButton
                selectedDate={selectedDate ?? todayKst}
                todayKst={todayKst}
                markedDates={dateCounts}
              />
            </div>
          </NoticeViewToggle>
        </div>
      </div>
    </PassPageShell>
  );
}
