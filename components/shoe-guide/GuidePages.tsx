// 안전화 가이드 A3 페이지 렌더러. 편집기 미리보기와 인쇄 창이 같은 코드를 쓴다(훅 없음 → renderToStaticMarkup 가능).
import type { CSSProperties, ReactNode } from "react";
import {
  BLEED, CHIP, PAGE, chipLine1, countGuide, fillTokens, formatPrice, layoutProducts, sectionHeight, splitTag,
  type GuideConfig, type LaidPage, type ShoeItem,
} from "@/lib/shoe-guide";

export const GUIDE_CSS = `
.sg-root{--bg:#e7e6e3;--ink:#111;--mute:#555;--line:#111;--chip:#f6f5f3;color:var(--ink);font-family:Pretendard,"Pretendard Variable","Noto Sans KR","Malgun Gothic",sans-serif;letter-spacing:-.01em;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:geometricPrecision}
.sg-root *{box-sizing:border-box;margin:0;padding:0}
.sg-page{position:relative;width:${PAGE.w + 2 * BLEED}mm;height:${PAGE.h + 2 * BLEED}mm;background:var(--bg);overflow:hidden;page-break-after:always;break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sg-in{position:absolute;left:${BLEED}mm;top:${BLEED}mm;width:${PAGE.w}mm;height:${PAGE.h}mm}
.sg-guide{display:none;position:absolute;left:${BLEED}mm;top:${BLEED}mm;right:${BLEED}mm;bottom:${BLEED}mm;border:.2mm dashed #e5195e;pointer-events:none;z-index:50}
.sg-page:last-child{page-break-after:auto;break-after:auto}
.sg-head{position:absolute;left:${PAGE.marginX}mm;right:${PAGE.marginX}mm;top:11.7mm;height:3mm;line-height:3mm;display:flex;justify-content:space-between;align-items:center;font-size:6.5pt;font-weight:600;letter-spacing:0}
.sg-key{display:flex;gap:4mm;font-weight:500}
.sg-key b{font-weight:900;margin-right:1mm}
.sg-foot{position:absolute;left:${PAGE.marginX}mm;right:${PAGE.marginX}mm;top:407.1mm;height:3mm;line-height:3mm;display:flex;justify-content:space-between;font-size:6.2pt;color:var(--mute)}
.sg-foot span+span{font-size:6.5pt;font-weight:500}
/* 상품 페이지 — 원본 시안 실측 */
.sg-body{position:absolute;top:0;bottom:0}
.sg-tiers{position:absolute;top:28.8mm;left:0;right:0;display:flex}
.sg-tier-h h2{white-space:nowrap;line-height:16mm;font-weight:900;letter-spacing:-.045em;margin-left:-.4mm}
.sg-tier-h p{margin-top:.4mm;margin-left:1.6mm;height:4.6mm;line-height:4.6mm;font-size:10.5pt;font-weight:600;white-space:nowrap;letter-spacing:0}
.sg-tier-h p i{font-style:normal;color:#999;margin:0 2mm}
.sg-sec{box-sizing:border-box;position:absolute;left:0;right:0;padding-top:${CHIP.padTop}mm}
.sg-side{position:absolute;left:0;top:0;bottom:${CHIP.padBottom}mm;width:39.9mm;background:#2a2b2d;color:#f0efec;padding:0 6.4mm}
.sg-side .mark{position:relative;display:inline-block;margin-top:7.3mm;font-size:30pt;line-height:13.4mm;font-weight:900;letter-spacing:.1em}
.sg-side .mark sup{position:absolute;left:calc(100% + 1.3mm);top:.4mm;font-size:13pt;line-height:5.6mm;font-weight:900;letter-spacing:0}
.sg-side h3{margin-top:4.6mm;font-size:15pt;line-height:5.5mm;font-weight:900;letter-spacing:-.02em}
.sg-side p{margin-top:2.1mm;font-size:8.6pt;line-height:4.7mm;font-weight:700;letter-spacing:-.01em}
.sg-side em{display:block;margin-top:3.3mm;font-style:normal;font-size:7.4pt;line-height:3.4mm;font-weight:800}
.sg-grids{display:flex;gap:9mm}
.sg-grid{display:grid;gap:0;align-content:start}
.sg-chip{position:relative;box-sizing:border-box;border-right:.2mm solid #d3d2ce;border-bottom:.2mm solid #d3d2ce;height:var(--rowh,${CHIP.rowH}mm);background:var(--chip);overflow:hidden;padding:0 3mm}
.sg-chip .ph{position:relative;height:var(--phh,22.5mm);margin:0 -3mm;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:2.6mm 4mm}
.sg-chip .ph img{max-width:100%;max-height:100%;object-fit:contain}
.sg-chip .tx{padding:0}
.sg-chip .br{white-space:nowrap;overflow:hidden;margin-top:2.8mm;height:1.9mm;line-height:1.9mm;display:flex;align-items:center;gap:1.3mm;font-size:5.6pt;font-weight:800;letter-spacing:.01em;text-transform:uppercase;color:#55585c}
.sg-chip .br i{display:inline-block;width:1.9mm;height:1.9mm;flex:none}
.sg-chip .md{margin-top:1.5mm;min-height:4.2mm;line-height:4.2mm;font-size:10.2pt;font-weight:800;letter-spacing:-.03em;word-break:keep-all;overflow-wrap:anywhere}
.sg-chip .pr{display:flex;justify-content:space-between;align-items:baseline;margin-top:.6mm;height:3.2mm;line-height:3.2mm;padding-bottom:.25mm;box-sizing:content-box;border-bottom:.17mm solid #111;font-size:7.8pt;font-weight:700;letter-spacing:-.02em}
.sg-chip .pr span{font-size:6.4pt;font-weight:500;color:#444;letter-spacing:0}
.sg-chip .s1{margin-top:1.3mm;min-height:3.4mm;line-height:3.4mm;font-size:6.6pt;font-weight:700;word-break:keep-all;overflow-wrap:anywhere}
.sg-chip .s2{margin-top:.3mm;min-height:3.5mm;line-height:3.5mm;font-size:6.4pt;color:#3a3a3a;word-break:keep-all;overflow-wrap:anywhere}
.sg-chip .memo{display:none;position:absolute;left:1.6mm;right:1.6mm;bottom:1.6mm;z-index:3;padding:1.4mm 1.8mm;border-radius:1mm;background:#ffe36e;color:#3b2f00;font-size:7pt;line-height:3.4mm;white-space:pre-wrap;word-break:keep-all;box-shadow:0 .4mm 1.2mm rgba(0,0,0,.25)}
.sg-preview .sg-chip .memo{display:block}
.sg-chip .memo label{display:flex;gap:1.2mm;align-items:flex-start;cursor:pointer;font-weight:600}
.sg-chip .memo input{margin-top:.8mm;flex:none}
.sg-chip .memo input:disabled{cursor:not-allowed}
.sg-chip .badge{position:absolute;top:2mm;right:2.2mm;z-index:1;padding:.4mm 1.5mm;border-radius:2mm;background:#ecebe7;color:#444;font-size:5.8pt;font-weight:600;line-height:2.6mm;letter-spacing:0;white-space:nowrap}
.sg-chip ul{margin-top:.6mm;list-style:none;font-size:6.4pt;color:#161616}
.sg-chip li{min-height:3.7mm;line-height:3.7mm;word-break:keep-all;overflow-wrap:anywhere}
.sg-chip li:before{content:"+ ";color:#777}
.sg-chip ul b{font-weight:800}
.sg-chip.empty{background:transparent}
.sg-chip.lf{border-left:.2mm solid #d3d2ce}
/* 표지 — 원본 시안 실측 */
.sg-cover .logo{position:absolute;left:16mm;top:15.9mm;width:46mm;display:block}
.sg-cover .map{position:absolute;right:16mm;top:16.1mm;height:3mm;line-height:3mm;font-size:6.8pt;font-weight:700;letter-spacing:0}
.sg-cover .rule{position:absolute;left:16mm;right:16mm;top:34.1mm;border-top:.26mm solid #111}
.sg-cover .toc{position:absolute;left:16mm;top:39.9mm;width:124mm}
.sg-cover .toc div{height:13.5mm;padding-top:4.9mm;display:flex;font-size:12pt;line-height:4.8mm;border-bottom:.26mm solid #9e9c97;letter-spacing:0}
.sg-cover .toc b{width:40mm;font-weight:900}
.sg-cover .toc span{flex:1;font-weight:500;color:#444}
.sg-cover .toc strong{font-weight:700}
.sg-cover .intro{position:absolute;left:151.9mm;right:16mm;top:39.5mm;font-size:12.6pt;line-height:8.3mm;font-weight:600;text-align:justify;word-break:keep-all;letter-spacing:-.01em}
.sg-cover .big{position:absolute;left:14mm;top:224.7mm;font-weight:900;letter-spacing:-.06em;line-height:.919;white-space:pre-line}
/* 용어 정의 — 원본 시안 실측 */
.sg-gl .gt{position:absolute;left:7mm;top:11mm;height:7mm;line-height:7mm;font-size:19pt;font-weight:900;letter-spacing:-.03em}
.sg-gl .gbody{position:absolute;left:7mm;right:7mm;top:23mm;bottom:8mm;display:flex;flex-direction:column}
.sg-gs{flex:1 1 auto;display:flex;border-top:.26mm solid #111;margin-bottom:2.4mm}
.sg-gs .lab{flex:0 0 26mm;padding-top:1.8mm}
.sg-gs .lab b{display:block;font-size:15pt;font-weight:900;line-height:5.5mm}
.sg-gs .lab span{display:block;font-size:10.5pt;font-weight:800;line-height:4mm}
.sg-gs .lab em{display:block;margin-top:.2mm;font-style:normal;font-size:6.4pt;font-weight:600;color:#666;line-height:3mm}
.sg-gs .rows{flex:1;padding-top:2.4mm;display:flex;flex-direction:column}
.sg-gr{flex:1 1 auto;align-content:center;display:grid;grid-template-columns:34mm 1fr 1fr;gap:0 3mm;padding:.7mm 0 .6mm;border-bottom:.26mm solid #bab8b2;font-size:8.8pt;line-height:4.2mm;letter-spacing:-.02em}
.sg-gr:last-child{border-bottom:0}
.sg-gr b{font-weight:800}
.sg-gr span{font-weight:500;word-break:keep-all;letter-spacing:-.015em}
.sg-gr span+span{font-weight:400;color:#555;letter-spacing:-.04em}
.sg-spec-h{flex:none;margin-top:8mm;display:flex;align-items:baseline;gap:3mm;height:7mm;line-height:7mm;font-size:19pt;font-weight:900;letter-spacing:-.03em}
.sg-spec-h span{font-size:8.6pt;font-weight:600;color:#444;letter-spacing:0}
.sg-boxes{flex:none;display:grid;grid-template-columns:1fr 1fr;gap:5mm 6.8mm;margin-top:6mm}
.sg-box{border-top:.26mm solid #111}
.sg-box h4{padding:1.6mm 0 .8mm;height:7mm;line-height:4.4mm;font-size:10.5pt;font-weight:800;border-bottom:.26mm solid #bab8b2}
.sg-box h4 i{font-style:normal;font-weight:900;color:#ff550c;margin-right:1.1mm}
.sg-br{display:grid;grid-template-columns:25mm 50mm 1fr;padding:.8mm 0 .7mm;border-bottom:.26mm solid #bab8b2;font-size:8.6pt;line-height:4.2mm;letter-spacing:-.02em}
.sg-br:last-child{border-bottom:0}
.sg-br em{font-style:normal;font-weight:700;color:#555}
.sg-br b{font-weight:800}
.sg-br p{font-weight:500;word-break:keep-all}
`;

function Chip({ it, color, k, rowH, phH, ts, lf, onMemo, memoLock }: { it: ShoeItem; color: string; k: number; rowH: number; phH: number; ts: number; lf: boolean; onMemo?: (id: string) => void; memoLock?: boolean }) {
  return (
    <div className={`sg-chip${lf ? " lf" : ""}`} style={{ ...(k < 1 ? { zoom: k } : {}), ["--rowh" as string]: `${rowH}mm`, ["--phh" as string]: `${phH}mm` }}>
      <div className="ph">{it.image && <img src={it.image} alt={`${it.brand} ${it.model}`} />}<span className="badge">{it.sizes}</span></div>
      {onMemo && it.memo && <div className="memo"><label><input type="checkbox" disabled={memoLock} title={memoLock ? "수정 요청 링크를 보낸 사람만 확인할 수 있습니다" : undefined} onChange={() => onMemo(it.id)} /><span>{it.memo}</span></label></div>}
      <div className="tx" style={ts !== 1 ? { width: `${100 / ts}%`, transform: `scale(${ts})`, transformOrigin: "0 0" } : undefined}>
      <div className="br"><i style={{ background: color }} />{it.brand}</div>
      <div className="md">{it.model}</div>
      <div className="pr">{formatPrice(it.price)}</div>
      <div className="s1">{chipLine1(it)}</div>
      <div className="s2">{it.material}</div>
      <ul>
        {it.tags.map((t, i) => {
          const { code, rest } = splitTag(t);
          return <li key={i}>{code && <b>{code} </b>}{rest}</li>;
        })}
      </ul>
      </div>
    </div>
  );
}

// 원본 시안(A3) 실측: 칸 피치 33.3mm(단독 페이지)·30mm(두 가격대 공유), 칩 간격 2.4mm, 가격대 사이 9mm, 사이드바 39.9mm
const CHIP_GAP = 0, TIER_GAP = 9, SIDE_W = 39.9, OUTER_MARGIN = 6, INNER_MARGIN = 3, TITLE_MM = 16.23;

function ProductPage({ lp, c, no, first, counts, onMemo, memoLock }: { lp: LaidPage; c: GuideConfig; no: number; first: boolean; counts: ReturnType<typeof countGuide>; onMemo?: (id: string) => void; memoLock?: boolean }) {
  const colorOf = (b: string) => c.brandColors[b.toUpperCase()] ?? c.brandColors[b] ?? "#8a8a85";
  // 2·3쪽은 펼침면: 가운데(안쪽) 여백은 최소로, 바깥쪽은 조금 더 둔다. 짝수쪽은 오른쪽이 안쪽, 홀수쪽은 왼쪽이 안쪽.
  const left = no % 2 === 0 ? OUTER_MARGIN : INNER_MARGIN;
  const RIGHT_MARGIN = no % 2 === 0 ? INNER_MARGIN : OUTER_MARGIN;
  const sideW = lp.shared ? 0 : SIDE_W + CHIP_GAP;
  const avail = PAGE.w - left - RIGHT_MARGIN - sideW;
  const totalCols = lp.tiers.reduce((sum, t) => sum + t.tier.cols, 0);
  const colW = (avail - TIER_GAP * (lp.tiers.length - 1) + CHIP_GAP * lp.tiers.length) / totalCols; // 가용 가로폭을 칩이 모두 채운다
  const gridW = (cols: number) => colW * cols - CHIP_GAP;
  // 가격대 제목은 한 페이지에서 같은 크기(좁은 열에 맞춰 줄임)
  const titleMm = Math.min(TITLE_MM, ...lp.tiers.map((t) => (lp.shared ? gridW(t.tier.cols) : avail + sideW) / (Math.max(t.tier.name.length, 1) * 0.66)));
  const heights = lp.sections.map((s) => sectionHeight(s.rows, lp.scale, lp.rowH + lp.extra));
  const tops = heights.map((_, i) => PAGE.bodyTop + heights.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <section className="sg-page"><div className="sg-in">
      {no % 2 === 1 && c.legend.length > 0 && (
        <div className="sg-head" style={{ left: `${left}mm`, right: `${RIGHT_MARGIN}mm`, top: "3.6mm", justifyContent: "flex-end" }}>
          <span className="sg-key"><span>KEY</span>{c.legend.map((l) => <span key={l.code}><b>{l.code}</b>{l.text}</span>)}</span>
        </div>
      )}
      <div className="sg-body" style={{ left: `${left}mm`, right: `${RIGHT_MARGIN}mm` }}>
        <div className="sg-tiers" style={{ gap: `${TIER_GAP}mm`, top: "6mm" }}>
          {lp.tiers.map((t) => (
            <div key={t.tier.key} className="sg-tier-h" style={{ width: lp.shared ? `${gridW(t.tier.cols)}mm` : undefined }}>
              <h2 style={{ fontSize: `${titleMm}mm` }}>{t.tier.name}</h2>
              <p>{t.tier.sub}<i>/</i>{t.tier.range}<i>/</i>{counts.byTier[t.tier.key]}개 제품</p>
            </div>
          ))}
        </div>
        {lp.sections.map((s, si) => {
          const style: CSSProperties = { top: `${tops[si]}mm`, height: `${heights[si]}mm`, borderTop: ".26mm solid #111" }; // 모든 구간 위에 검정 선, 구간 사이는 간격
          return (
            <div key={si} className="sg-sec" style={style}>
              {!lp.shared && (
                <div className="sg-side">
                  <div className="mark">{s.group.mark}<sup>″</sup></div>
                  <h3>{s.group.label}</h3>
                  <p>{s.group.line1}<br />{s.group.line2}</p>
                  <em>{counts.byGroup[s.group.key]}개 제품</em>
                </div>
              )}
              <div className="sg-grids" style={{ marginLeft: `${sideW}mm`, gap: `${TIER_GAP}mm` }}>
                {lp.tiers.map((t, ti) => (
                  <div key={t.tier.key} className="sg-grid" style={{ width: `${gridW(t.tier.cols)}mm`, gridTemplateColumns: `repeat(${t.tier.cols}, 1fr)` }}>
                    {s.cells[ti].map((it, ci) => <Chip key={it.id} lf={ci % t.tier.cols === 0} it={it} color={colorOf(it.brand)} k={lp.scale} rowH={lp.rowH + lp.extra} phH={lp.phH} ts={lp.ts} onMemo={onMemo} memoLock={memoLock} />)}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div><div className="sg-guide" /></section>
  );
}

function Cover({ c, counts, logo }: { c: GuideConfig; counts: ReturnType<typeof countGuide>; logo: string }) {
  const tiers = [...c.tiers].sort((a, b) => a.min - b.min).filter((t) => counts.byTier[t.key] > 0);
  const lines = c.coverTitle.split("\n");
  const maxLen = Math.max(...lines.map((l) => l.length), 1);
  const size = Math.min(100.96, 292 / (maxLen * 0.84)); // mm: 원본은 3글자 100.96mm(286pt)
  return (
    <section className="sg-page sg-cover"><div className="sg-in">
      <img className="logo" src={logo} alt="WORKUP" />
      <div className="map">{fillTokens(c.mapLabel, c, counts)}</div>
      <div className="rule" />
      <div className="toc">
        {tiers.map((t) => <div key={t.key}><b>{t.name}</b><span>{t.range}</span><strong>{counts.byTier[t.key]}</strong></div>)}
      </div>
      <p className="intro">{fillTokens(c.coverIntro, c, counts)}</p>
      <div className="big" style={{ fontSize: `${size}mm` }}>{c.coverTitle}</div>
    </div><div className="sg-guide" /></section>
  );
}

function Glossary({ c }: { c: GuideConfig }) {
  return (
    <section className="sg-page sg-gl"><div className="sg-in">
      <div className="gt">{c.glossaryTitle}</div>
      <div className="gbody">
        {c.glossary.map((g) => (
          <div key={g.no + g.title} className="sg-gs" style={{ flexGrow: Math.max(1, g.rows.length) }}>
            <div className="lab"><span>{g.title}</span>{g.sub && <em>{g.sub}</em>}</div>
            <div className="rows">
              {g.rows.map((r, i) => (
                <div key={i} className="sg-gr"><b>{r.term}</b><span>{r.meaning}</span><span>{r.easy}</span></div>
              ))}
            </div>
          </div>
        ))}
        {c.specBoxes.length > 0 && (
          <>
            <div className="sg-spec-h">{c.specTitle}<span>{c.specDesc}</span></div>
            <div className="sg-boxes">
              {c.specBoxes.map((b) => (
                <div key={b.title} className="sg-box">
                  <h4><i>{b.no}</i>{b.title.replace(/^\d+\s*/, "")}</h4>
                  {b.rows.map((r, i) => (
                    <div key={i} className="sg-br"><em>{r.label}</em><b>{r.name}</b><p>{r.text}</p></div>
                  ))}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div><div className="sg-guide" /></section>
  );
}

export const DEFAULT_LOGO_SRC = "/images/logo_black.png";

// onMemo를 넘기면(미리보기 전용) 메모가 칩에 노란 쪽지로 뜬다. 인쇄에서는 넘기지 않으므로 나오지 않는다.
export function GuidePages({ config, logoSrc = DEFAULT_LOGO_SRC, onMemo, memoLock }: { config: GuideConfig; logoSrc?: string; onMemo?: (id: string) => void; memoLock?: boolean }): ReactNode {
  const counts = countGuide(config);
  const pages = layoutProducts(config);
  return (
    <div className="sg-root">
      <Cover c={config} counts={counts} logo={logoSrc} />
      {pages.map((lp, i) => <ProductPage key={i} lp={lp} c={config} no={i + 2} first={i === 0} counts={counts} onMemo={onMemo} memoLock={memoLock} />)}
      <Glossary c={config} />
    </div>
  );
}

export function pageCount(config: GuideConfig): number {
  return layoutProducts(config).length + 2;
}
