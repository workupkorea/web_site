import Script from "next/script";
import { createAdminClient } from "@/lib/supabase-server";

interface PixelRow {
  platform: string;
  pixel_id: string;
  enabled: boolean;
}

async function getPixels(): Promise<PixelRow[]> {
  try {
    const sb = createAdminClient();
    const { data } = await sb.from("pixel_settings").select("platform, pixel_id, enabled");
    return data ?? [];
  } catch {
    return [];
  }
}

function px(p: PixelRow | undefined) {
  return p?.enabled && p.pixel_id.trim() ? p.pixel_id.trim() : null;
}

export default async function PixelManager() {
  const rows = await getPixels();
  const byPlatform = Object.fromEntries(rows.map(r => [r.platform, r]));

  const gtmId   = px(byPlatform.gtm);
  const ga4Id   = px(byPlatform.ga4);
  const metaId  = px(byPlatform.meta);
  const naverId = px(byPlatform.naver);
  const kakaoId = px(byPlatform.kakao);

  return (
    <>
      {/* ── Google Tag Manager ── */}
      {gtmId && (
        <>
          <Script id="gtm-head" strategy="afterInteractive">{`
            (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
            new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
            j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
            'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
            })(window,document,'script','dataLayer','${gtmId}');
          `}</Script>
          {/* 자바스크립트 비활성 환경 대응 — 구글 권장대로 <body> 최상단에 위치 */}
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`}
              height="0"
              width="0"
              style={{ display: "none", visibility: "hidden" }}
            />
          </noscript>
        </>
      )}

      {/* ── Google Analytics 4 (GTM 미사용 시 직접 삽입) ── */}
      {ga4Id && !gtmId && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga4Id}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">{`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${ga4Id}');
          `}</Script>
        </>
      )}

      {/* ── Meta (Facebook/Instagram) Pixel ── */}
      {metaId && (
        <Script id="meta-pixel" strategy="afterInteractive">{`
          !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
          n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
          t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
          document,'script','https://connect.facebook.net/en_US/fbevents.js');
          fbq('init', '${metaId}');
          fbq('track', 'PageView');
        `}</Script>
      )}

      {/* ── Naver 전환추적 ── */}
      {/* 라이브러리 로드 완료(onload) 후에 호출해야 첫 방문에서도 전송 누락이 없다 */}
      {naverId && (
        <Script id="naver-wcs" strategy="afterInteractive">{`
          (function(){
            var s=document.createElement('script');
            s.async=true;
            s.src='//wcs.naver.net/wcslog.js';
            s.onload=function(){
              window.wcs_add=window.wcs_add||{};
              window.wcs_add['wa']=${JSON.stringify(naverId)};
              if(window.wcs&&window.wcs_do) window.wcs_do();
            };
            document.head.appendChild(s);
          })();
        `}</Script>
      )}

      {/* ── Kakao Pixel ── */}
      {kakaoId && (
        <Script id="kakao-pixel" strategy="afterInteractive">{`
          (function(){
            var s=document.createElement('script');
            s.async=true;
            s.charset='UTF-8';
            s.src='//t1.kakaocdn.net/kas/static/kp.js';
            s.onload=function(){
              if(window.kakaoPixel) window.kakaoPixel(${JSON.stringify(kakaoId)}).pageView();
            };
            document.head.appendChild(s);
          })();
        `}</Script>
      )}
    </>
  );
}
