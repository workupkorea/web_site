"use client";
import { useEffect, useState } from "react";

export type NoticeTimeDefaults = { openTime: string; closeTime: string };

const FALLBACK: NoticeTimeDefaults = { openTime: "11:00", closeTime: "14:00" };

// 마감 관리(전체 공지 시간) 설정을 읽어 공지 등록 시 오픈·마감 시각의 기본값으로 쓴다.
export function useNoticeScheduleDefaults(): NoticeTimeDefaults | null {
  const [defaults, setDefaults] = useState<NoticeTimeDefaults | null>(null);
  useEffect(() => {
    fetch("/api/admin/site-settings/notice_schedule")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) =>
        setDefaults({ openTime: d?.openTime || FALLBACK.openTime, closeTime: d?.closeTime || FALLBACK.closeTime })
      )
      .catch(() => setDefaults(FALLBACK));
  }, []);
  return defaults;
}
