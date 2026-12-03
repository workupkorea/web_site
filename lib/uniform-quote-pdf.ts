// 유니폼 예상 견적서 PDF — 브라우저에서 만든다(서버 저장 없음). 버튼을 누를 때만 import 한다.
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatWon, formatWonRange, uniformDiscountedPrice } from "./uniform";
import { isCustomItem, type UniformCartSummary } from "./uniform-cart";

export type UniformSupplier = { companyName: string; bizNo: string; ceo: string; address: string; phone: string };

// 사이트에서 이미 쓰는 Pretendard(OFL)의 TTF. PDF에 한글을 넣는 데 필요하다.
// 글꼴 부분 포함(subset)은 이 글꼴에서 글자가 빠지는 문제가 있어 전체를 넣는다.
const FONT_BASE = "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/public/static/alternative";

// 문맥 대체(calt·clig)를 켜 두면 숫자 사이의 -, ~, : 등이 벌어지고 복사 시 다른 문자로 바뀐다.
const FONT_OPTIONS = { subset: false, features: { calt: false, clig: false } };

const PAGE = { width: 595.28, height: 841.89, margin: 48 };
const RIGHT = PAGE.width - PAGE.margin;
const WIDTH = RIGHT - PAGE.margin;
const INK = rgb(0.07, 0.07, 0.07);
const MUTED = rgb(0.42, 0.43, 0.45);
const LINE = rgb(0.88, 0.89, 0.9);
const BOX = rgb(0.965, 0.965, 0.968);

// 사이즈 표의 열: x 는 정렬 기준점
const COLUMNS = [
  { label: "사이즈", x: PAGE.margin + 6, align: "left" },
  { label: "수량", x: PAGE.margin + 116, align: "right" },
  { label: "개당 단가", x: PAGE.margin + 206, align: "right" },
  { label: "커스텀 비용(개당)", x: PAGE.margin + 335, align: "right" },
  { label: "금액", x: RIGHT - 6, align: "right" },
] as const;

type Align = "left" | "right";
type TextOptions = { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; align?: Align };

const pad = (n: number) => String(n).padStart(2, "0");
const formatDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** 한 달 뒤 같은 날. 해당 날짜가 없으면 그 달의 마지막 날 */
function oneMonthLater(date: Date) {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 2, 0).getDate();
  return new Date(date.getFullYear(), date.getMonth() + 1, Math.min(date.getDate(), lastDay));
}

async function loadFont(weight: "Regular" | "Bold") {
  const response = await fetch(`${FONT_BASE}/Pretendard-${weight}.ttf`);
  if (!response.ok) throw new Error("글꼴을 불러오지 못했습니다.");
  return response.arrayBuffer();
}

export async function createUniformQuotePdf({ summary, custom, supplier, rulesConfirmed, issuedAt = new Date() }: {
  summary: UniformCartSummary;
  custom: boolean;
  supplier: UniformSupplier;
  rulesConfirmed: boolean;
  issuedAt?: Date;
}): Promise<Blob> {
  const [regularBytes, boldBytes] = await Promise.all([loadFont("Regular"), loadFont("Bold")]);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(regularBytes, FONT_OPTIONS);
  const bold = await doc.embedFont(boldBytes, FONT_OPTIONS);
  doc.setTitle(`워크업 단체복 예상 견적서 ${formatDate(issuedAt)}`);
  doc.setAuthor(supplier.companyName);

  let page: PDFPage = doc.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.height - PAGE.margin; // 다음 내용을 그릴 위쪽 위치

  const fontOf = (isBold?: boolean): PDFFont => (isBold ? bold : regular);
  const text = (value: string, x: number, baseline: number, { size = 9, bold: isBold, color = INK, align = "left" }: TextOptions = {}) => {
    const font = fontOf(isBold);
    const left = align === "right" ? x - font.widthOfTextAtSize(value, size) : x;
    page.drawText(value, { x: left, y: baseline, size, font, color });
  };
  const line = (at: number, thickness = 0.7, color = LINE, from = PAGE.margin, to = RIGHT) =>
    page.drawLine({ start: { x: from, y: at }, end: { x: to, y: at }, thickness, color });

  /** 폭을 넘으면 띄어쓰기에서, 띄어쓰기가 없으면 글자 단위로 줄을 나눈다. */
  const wrap = (value: string, width: number, size = 9, isBold = false) => {
    const font = fontOf(isBold);
    const lines: string[] = [];
    let current = "";
    for (const char of value.replace(/\s+/g, " ").trim()) {
      if (font.widthOfTextAtSize(current + char, size) <= width) {
        current += char;
        continue;
      }
      const space = current.lastIndexOf(" ");
      if (char !== " " && space > 0) {
        lines.push(current.slice(0, space));
        current = current.slice(space + 1) + char;
      } else {
        lines.push(current);
        current = char === " " ? "" : char;
      }
    }
    if (current) lines.push(current);
    return lines;
  };

  const newPage = () => {
    page = doc.addPage([PAGE.width, PAGE.height]);
    y = PAGE.height - PAGE.margin;
  };
  const ensure = (height: number) => {
    if (y - height < PAGE.margin) newPage();
  };

  // ── 머리 ──
  text("WORKUP UNIFORM", PAGE.margin, y - 22, { size: 15, bold: true });
  text("견 적 서", RIGHT, y - 22, { size: 26, bold: true, align: "right" });
  y -= 36;
  line(y, 2, INK);
  y -= 24;

  // ── 발급 정보 / 공급자 ──
  const half = WIDTH / 2 - 12;
  const supplierX = PAGE.margin + WIDTH / 2 + 12;
  const issueLines = [
    `발급일 ${formatDate(issuedAt)}`,
    `유효기간 ${formatDate(oneMonthLater(issuedAt))}까지 (발급일로부터 1개월)`,
    "이 견적서는 저장되지 않아 다시 조회할 수 없습니다.",
    custom ? "구분: 커스텀 상품" : "구분: 일반 상품",
  ].flatMap((value) => wrap(value, half));
  issueLines.forEach((value, i) => text(value, PAGE.margin, y - i * 15));

  text("공급자", supplierX, y, { size: 8, color: MUTED });
  text(supplier.companyName, supplierX, y - 18, { size: 13, bold: true });
  const supplierLines = [
    `사업자등록번호 ${supplier.bizNo}`,
    `대표자 ${supplier.ceo}`,
    ...wrap(supplier.address, half),
    `고객센터 ${supplier.phone}`,
  ];
  supplierLines.forEach((value, i) => text(value, supplierX, y - 36 - i * 15));
  y -= Math.max(issueLines.length * 15, 36 + supplierLines.length * 15) + 14;

  // ── 상품별 요약 ──
  for (const row of summary.rows) {
    const nameLines = wrap(row.product.name, WIDTH - 140, 11, true);
    const detailLines = [
      [row.product.sku && `품번 ${row.product.sku}`, row.item.color && `색상 ${row.item.color}`].filter(Boolean).join(" · "),
      isCustomItem(row.item) ? `커스텀: ${row.method.name}${row.designs.length ? ` (${row.designs.length}곳)` : " (디자인 미설정, 1곳 기준)"}` : "커스텀 없음",
      ...row.designs,
    ].filter(Boolean).flatMap((value) => wrap(value, WIDTH - 28, 8.5));
    const height = 18 + nameLines.length * 15 + detailLines.length * 13 + 30;
    ensure(height + 8);
    page.drawRectangle({ x: PAGE.margin, y: y - height, width: WIDTH, height, color: BOX });
    let at = y - 20;
    text(`상품가 장당 ${formatWon(row.product.price)}`, RIGHT - 14, at, { size: 8.5, color: MUTED, align: "right" });
    for (const value of nameLines) { text(value, PAGE.margin + 14, at, { size: 11, bold: true }); at -= 15; }
    for (const value of detailLines) { text(value, PAGE.margin + 14, at, { size: 8.5, color: MUTED }); at -= 13; }
    line(at + 4, 0.7, LINE, PAGE.margin + 14, RIGHT - 14);
    text(`총 ${row.quantity.toLocaleString("ko-KR")}벌 · ${summary.discountLabel} ${row.rate}%`, PAGE.margin + 14, at - 11, { size: 8.5, color: MUTED });
    y -= height + 8;
  }

  // ── 사이즈별 내역 ──
  const tableHeader = () => {
    for (const column of COLUMNS) text(column.label, column.x, y - 12, { bold: true, align: column.align });
    y -= 20;
    line(y, 1.6, INK);
  };
  y -= 12;
  ensure(70);
  tableHeader();
  for (const row of summary.rows) {
    const sizes = Object.entries(row.item.quantities).filter(([, quantity]) => quantity > 0);
    if (sizes.length === 0) continue;
    const goods = uniformDiscountedPrice(row.product.price, row.rate);
    const feeMin = row.unitMin - goods;
    const feeMax = row.unitMax - goods;
    const groupName = wrap([row.product.name, row.item.color, row.method.name].filter(Boolean).join(" / "), WIDTH - 12, 8.5, true);
    const groupHeight = groupName.length * 13 + 8;
    if (y - groupHeight - 22 < PAGE.margin) { newPage(); tableHeader(); }
    page.drawRectangle({ x: PAGE.margin, y: y - groupHeight, width: WIDTH, height: groupHeight, color: BOX });
    groupName.forEach((value, i) => text(value, PAGE.margin + 6, y - 14 - i * 13, { size: 8.5, bold: true }));
    y -= groupHeight;
    for (const [size, quantity] of sizes) {
      if (y - 22 < PAGE.margin) { newPage(); tableHeader(); }
      const values = [
        size,
        `${quantity.toLocaleString("ko-KR")}벌`,
        formatWon(goods),
        feeMax > 0 ? formatWonRange(feeMin, feeMax) : "-",
        formatWonRange(row.unitMin * quantity, row.unitMax * quantity),
      ];
      values.forEach((value, i) => text(value, COLUMNS[i].x, y - 15, { bold: i === 0 || i === 4, align: COLUMNS[i].align }));
      y -= 22;
      line(y);
    }
  }

  // ── 합계 ──
  ensure(130);
  const labelX = PAGE.margin + WIDTH * 0.46;
  const amounts: [string, string][] = [
    ["상품 금액", formatWon(summary.goods)],
    [summary.discountLabel, summary.discount > 0 ? `-${formatWon(summary.discount)}` : formatWon(0)],
    ["커스텀 가공비", formatWonRange(summary.feeMin, summary.feeMax)],
  ];
  y -= 8;
  for (const [label, value] of amounts) {
    text(label, labelX + 6, y - 14, { size: 9.5 });
    text(value, RIGHT - 6, y - 14, { size: 9.5, align: "right" });
    y -= 20;
  }
  y -= 6;
  line(y, 1.4, INK, labelX, RIGHT);
  text("총 예상 금액", labelX + 6, y - 24, { size: 11, bold: true });
  text(formatWonRange(summary.totalMin, summary.totalMax), RIGHT - 6, y - 25, { size: 14, bold: true, align: "right" });
  text("부가세 포함 여부는 상담 후 확정", RIGHT - 6, y - 40, { size: 8, color: MUTED, align: "right" });
  y -= 56;

  // ── 안내 ──
  const notes = [
    "본 견적서는 확정 견적이 아닌 예상 견적이며, 유효기간 안에서도 재고 상황에 따라 상품과 납기가 변동될 수 있습니다.",
    "커스텀 가공비는 로고 크기·위치·도수와 시안에 따라 정해지며, 상담 후 금액이 확정됩니다.",
    ...(rulesConfirmed ? [] : ["할인율과 커스텀 가공비는 확정 전 예시 값입니다."]),
    "본 견적서는 참고 문서이며 발급 자체가 주문이나 결제를 구속하지 않습니다.",
  ].map((value) => wrap(`· ${value}`, WIDTH, 8));
  ensure(notes.flat().length * 13 + 24);
  line(y);
  y -= 18;
  for (const value of notes.flat()) { text(value, PAGE.margin, y, { size: 8, color: MUTED }); y -= 13; }

  const pages = doc.getPages();
  if (pages.length > 1) {
    pages.forEach((each, i) => {
      page = each;
      text(`${i + 1} / ${pages.length}`, RIGHT, 24, { size: 8, color: MUTED, align: "right" });
    });
  }

  const bytes = await doc.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}
