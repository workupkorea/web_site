/**
 * IH Workspace 공통 헤더 — 제목 / 우측 Action.
 * Phase 2에서는 action 버튼을 실제 기능과 연결하지 않는다(시각적 자리만 확보).
 */
export default function IHPageHeader({
  title,
  actionLabel,
}: {
  breadcrumb: string[];
  title: string;
  description?: string;
  actionLabel?: string;
}) {
  return (
    <div className="mb-6 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
      </div>

      {actionLabel && (
        <button
          type="button"
          title="다음 Phase에서 연결됩니다"
          className="flex-shrink-0 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[14px] font-semibold px-4 py-2 shadow-sm transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
