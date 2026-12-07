import { NextResponse } from "next/server";
import { OPT_OUT_COOKIE } from "@/lib/excluded-ip";

const MAX_AGE_SEC = 60 * 60 * 24 * 400; // 브라우저가 허용하는 쿠키 최대 기간

// GET /api/track/opt-out — 이 기기를 통계에서 제외. ?off=1 이면 다시 포함. (본인 브라우저에만 적용)
export function GET(req: Request) {
  const off = new URL(req.url).searchParams.get("off") === "1";
  const message = off ? "이 기기를 다시 통계에 포함합니다." : "이 기기는 이제 통계에 집계되지 않습니다.";
  const res = new NextResponse(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><p style="font:18px sans-serif;padding:24px">${message}</p>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
  res.cookies.set(OPT_OUT_COOKIE, "1", { path: "/", maxAge: off ? 0 : MAX_AGE_SEC, sameSite: "lax", httpOnly: true });
  return res;
}
