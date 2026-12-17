import { resolveMateShortLink } from "@/lib/mate-short-links";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" };
  try {
    const path = await resolveMateShortLink((await params).code);
    if (!path) return new Response("사용할 수 없는 링크입니다. 워크업 담당자에게 문의해 주세요.", { status: 404, headers });
    return new Response(null, { status: 307, headers: { ...headers, Location: new URL(path, request.url).href } });
  } catch {
    return new Response("링크를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.", { status: 503, headers });
  }
}
