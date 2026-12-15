import MarketingSupportAdmin from "./MarketingSupportAdmin";

export const metadata = { title: "지점 마케팅 지원" };

export default function AdminMarketingSupportPage() {
  return (
    <>
      <div className="mb-3">
        <h1 className="text-xl font-bold text-slate-900">지점 마케팅 지원</h1>
        <p className="mt-1 text-sm text-slate-500">출고패스 화면에 노출되는 SNS(릴스) 마케팅 비용 지원 공지와 지점 신청을 관리합니다.</p>
      </div>
      <MarketingSupportAdmin />
    </>
  );
}
