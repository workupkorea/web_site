"use client";
import type { ReactNode } from "react";
import { playClickSound } from "@/lib/sound";

// 지점 출고 패스 화면(매장 직원용)에서만 모든 버튼 클릭 시 짧은 클릭음을 재생한다.
// stopPropagation을 쓰는 버튼(개별 카드 등)도 놓치지 않도록 캡처 단계에서 감지한다.
export default function PassPageShell({ children }: { children: ReactNode }) {
  return (
    <main
      className="min-h-screen bg-[#FFFDF9] sm:bg-[#F1EDE6] flex justify-center"
      onClickCapture={(e) => {
        if ((e.target as HTMLElement)?.closest("button")) playClickSound();
      }}
    >
      {/* PC에서도 휴대폰 화면처럼 보이도록 가운데 칸에 바깥 선을 두른다 */}
      <div className="flex w-full max-w-[424px] justify-center bg-[#FFFDF9] px-5 pt-4 pb-10 sm:border-x sm:border-[#E6DCD0]">
        {children}
      </div>
    </main>
  );
}
