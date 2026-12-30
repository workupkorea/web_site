"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type NoticeStatus = "대기" | "진행중" | "마감";

const STATUS_PILL: Record<NoticeStatus, string> = {
  대기: "bg-gray-100 text-gray-500",
  진행중: "bg-emerald-100 text-emerald-700",
  마감: "bg-amber-100 text-amber-700",
};

const STATUS_DOT: Record<NoticeStatus, string> = { 대기: "bg-gray-400", 진행중: "bg-emerald-500", 마감: "bg-amber-500" };

const MENU_WIDTH = 128;
const MENU_HEIGHT = 144;

const OPTIONS: NoticeStatus[] = ["대기", "진행중", "마감"];

// 공지 상태를 직접 바꿀 수 있는 드롭다운 — 실수로 잘못 만든/오픈한 공지를 바로잡을 때 쓴다.
export default function NoticeStatusSelect({
  noticeId,
  status,
  onChanged,
}: {
  noticeId: string;
  status: NoticeStatus;
  onChanged: (status: NoticeStatus, data: { opened_at: string | null; closed_at: string | null }) => void;
}) {
  const [saving, setSaving] = useState(false);
  // 표 안에서 잘리지 않도록 메뉴는 화면 좌표(fixed)로 body 에 띄운다. null 이면 닫힘.
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = menuPos !== null;

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    const close = () => setMenuPos(null);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !triggerRef.current?.contains(t)) close();
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const toggle = () => {
    if (open) return setMenuPos(null);
    const r = triggerRef.current!.getBoundingClientRect();
    const below = r.bottom + 4 + MENU_HEIGHT <= window.innerHeight;
    setMenuPos({
      top: below ? r.bottom + 4 : r.top - 4 - MENU_HEIGHT,
      left: Math.min(Math.max(8, r.left + r.width / 2 - MENU_WIDTH / 2), window.innerWidth - MENU_WIDTH - 8),
    });
  };

  const closeMenu = () => {
    setMenuPos(null);
    triggerRef.current?.focus();
  };

  const onMenuKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      closeMenu();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    }
  };

  const handleChange = async (next: NoticeStatus) => {
    if (next === status || saving) return;
    // 마감된 공지를 다시 열 때는 개별 마감 시각을 함께 받는다 — 없으면 이미 지난 전체 마감 시각을 따라
    // 상태는 "진행중"인데 지점 화면에서는 계속 마감으로 보인다.
    let closeTime: string | undefined;
    if (status === "마감" && next === "진행중") {
      const input = window.prompt("다시 열 공지의 오늘 마감 시각을 입력하세요 (예: 18:00)", "18:00");
      if (input === null) return;
      const value = input.trim();
      if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(value)) {
        alert("마감 시각은 18:00 형식으로 입력해 주세요.");
        return;
      }
      closeTime = value.padStart(5, "0");
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/notices/${noticeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(closeTime ? { status: next, close_time: closeTime } : { status: next }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error ?? "상태 변경에 실패했습니다.");
        return;
      }
      onChanged(next, { opened_at: data.opened_at, closed_at: data.closed_at });
    } catch {
      alert("네트워크 오류로 상태 변경에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative inline-block" onClick={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        disabled={saving}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`공지 상태: ${status}`}
        className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full pl-3 pr-2.5 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gray-400 disabled:opacity-50 max-lg:h-11 ${STATUS_PILL[status]}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />
        {saving ? "변경 중" : status}
        <svg className="h-3 w-3 opacity-60" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {menuPos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            onKeyDown={onMenuKey}
            style={{ top: menuPos.top, left: menuPos.left, width: MENU_WIDTH }}
            className="fixed z-[60] rounded-lg border border-gray-200 bg-white p-1 shadow-lg"
          >
            {OPTIONS.map((o) => (
              <button
                key={o}
                type="button"
                role="menuitemradio"
                aria-checked={o === status}
                onClick={() => {
                  closeMenu();
                  handleChange(o);
                }}
                className={`flex h-11 w-full items-center gap-2 rounded-md px-3 text-[13px] hover:bg-gray-50 focus-visible:bg-gray-100 focus-visible:outline-none ${o === status ? "bg-gray-100 font-bold text-gray-900" : "font-medium text-gray-600"}`}
              >
                <span className={`h-2 w-2 rounded-full ${STATUS_DOT[o]}`} />
                {o}
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
