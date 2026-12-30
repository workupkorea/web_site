"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Icon from "./Icon";

// 홈 화면에 추가(PWA standalone)해서 접속하면 브라우저 주소창·새로고침 UI가 없어
// 화면 안에 새로고침 버튼이 필요하다.
export default function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [showToast, setShowToast] = useState(false);
  const wasPending = useRef(false);

  // pending이 true → false로 바뀌는 시점(새로고침 완료)에만 안내를 띄운다.
  useEffect(() => {
    if (wasPending.current && !pending) {
      setShowToast(true);
      const t = setTimeout(() => setShowToast(false), 2000);
      wasPending.current = pending;
      return () => clearTimeout(t);
    }
    wasPending.current = pending;
  }, [pending]);

  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => startTransition(() => router.refresh())}
        disabled={pending}
        className="flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-full border border-[#F2ECE4] bg-white shadow-[0_8px_24px_-6px_rgba(45,42,38,0.06),0_2px_8px_-2px_rgba(45,42,38,0.03)] px-3 text-[13px] font-[600] text-[#2D2A26] disabled:opacity-50 transition-colors"
      >
        <Icon name="refresh" className={`text-[#FF6B4A] ${pending ? "animate-spin" : ""}`} />
        새로고침
      </button>
      {showToast && (
        <div className="absolute top-full right-0 mt-1.5 px-2.5 py-1.5 bg-[#303236] text-white text-[11.5px] font-semibold rounded-lg whitespace-nowrap shadow-lg z-20">
          새로고침 되었습니다
        </div>
      )}
    </div>
  );
}
