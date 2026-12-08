// 출고패스 마감 후 내부 공유용 엑셀 — 상품별 블록(바코드·단가·입수량) + 우측 노란 집계 칸.
import type { Workbook, Cell } from "exceljs";

export type ShareSku = { barcode: string; name: string; supply: number; price: number; cost: number; qty: number };
export type ShareBlock = {
  title: string;
  skus: ShareSku[];
  storeCount: number; // 출고지점
  arrivalQty: number; // 총입고수량 (0이면 "입력필요")
  consignment: boolean; // 위탁 — 총입고수량~소진율 칸을 합쳐 안내 문구를 넣는다
};

const SUMMARY_HEADERS = ["출고지점", "총출고수량", "매입가", "총금액", "총입고수량", "총매입가", "소진율"];
const COLUMN_WIDTHS = [17, 50, 11, 11, 9, 11, 13, 11, 15, 13, 15, 10];
const YELLOW = "FFFFF2B3"; // 집계 칸
const DARK = "FF303236"; // 표 머리글
const GRAY = "FFF3F4F6"; // 합계 행

const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });
const thin = { style: "thin" as const, color: { argb: "FFBFBFBF" } };
const border = { top: thin, left: thin, bottom: thin, right: thin };

function style(cell: Cell, opts: { fmt?: string; align?: "left" | "center" | "right"; bg?: string; white?: boolean; bold?: boolean; size?: number } = {}) {
  cell.border = border;
  cell.alignment = { vertical: "middle", horizontal: opts.align ?? "right", indent: opts.align === "center" ? 0 : 1 };
  cell.font = { name: "맑은 고딕", size: opts.size ?? 11, bold: opts.bold, color: { argb: opts.white ? "FFFFFFFF" : "FF000000" } };
  if (opts.fmt) cell.numFmt = opts.fmt;
  if (opts.bg) cell.fill = fill(opts.bg);
}

export function buildShareSheet(wb: Workbook, blocks: ShareBlock[], date: string) {
  const ws = wb.addWorksheet("출고현황", {
    views: [{ state: "frozen", ySplit: 1, showGridLines: false }],
    pageSetup: {
      paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:1",
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });
  ws.columns = COLUMN_WIDTHS.map((width) => ({ width }));

  const head = ws.getRow(1);
  head.height = 30;
  ws.mergeCells(1, 1, 1, 5);
  head.getCell(1).value = `출고 현황 ${date}`;
  head.getCell(1).font = { name: "맑은 고딕", size: 16, bold: true };
  head.getCell(1).alignment = { vertical: "middle" };
  SUMMARY_HEADERS.forEach((label, i) => {
    const cell = head.getCell(6 + i);
    cell.value = label;
    style(cell, { align: "center", bg: YELLOW, bold: true });
  });

  let r = 2;
  for (const b of blocks) {
    const top = r;

    ws.mergeCells(r, 1, r, 5);
    ws.getCell(r, 1).value = b.title;
    style(ws.getCell(r, 1), { align: "left", bold: true, size: 13 });
    ws.getRow(r).height = 26;
    r++;

    ["바코드", "상품명", "공급가", "판매가", "입수량"].forEach((label, i) => {
      const cell = ws.getCell(r, 1 + i);
      cell.value = label;
      style(cell, { align: "center", bg: DARK, white: true, bold: true });
    });
    r++;

    const first = r;
    for (const s of b.skus) {
      const values = [s.barcode, s.name, s.supply, s.price, s.qty];
      values.forEach((v, i) => {
        const cell = ws.getCell(r, 1 + i);
        cell.value = v;
        ws.getRow(r).height = 19;
        style(cell, { align: i === 1 ? "left" : i === 0 || i === 4 ? "center" : "right", fmt: i >= 2 ? "#,##0" : undefined });
      });
      r++;
    }
    const last = r - 1;

    const qtySum = b.skus.reduce((a, s) => a + s.qty, 0);
    const supplySum = b.skus.reduce((a, s) => a + s.supply * s.qty, 0);
    const sumRow = r;
    ws.mergeCells(sumRow, 1, sumRow, 2);
    ws.getCell(sumRow, 1).value = "합 계";
    style(ws.getCell(sumRow, 1), { align: "center", bg: GRAY, bold: true });
    ws.getCell(sumRow, 3).value = { formula: `SUMPRODUCT(C${first}:C${last},E${first}:E${last})`, result: supplySum };
    style(ws.getCell(sumRow, 3), { fmt: "#,##0", bg: GRAY, bold: true });
    style(ws.getCell(sumRow, 4), { bg: GRAY });
    ws.getCell(sumRow, 5).value = { formula: `SUM(E${first}:E${last})`, result: qtySum };
    style(ws.getCell(sumRow, 5), { align: "center", fmt: "#,##0", bg: GRAY, bold: true });

    // 우측 집계 — 수식으로 넣어 엑셀에서 입수량·지점수를 고쳐도 다시 계산된다.
    const cost = b.skus[0]?.cost ?? 0;
    const outQty = b.storeCount * qtySum;
    const has = b.arrivalQty > 0;
    const summary = [
      b.storeCount,
      { formula: `F${top}*E${sumRow}`, result: outQty },
      cost,
      { formula: `G${top}*H${top}`, result: outQty * cost },
      has ? b.arrivalQty : "입력필요",
      { formula: `IF(ISNUMBER(J${top}),J${top}*H${top},"")`, result: has ? b.arrivalQty * cost : "" },
      { formula: `IF(ISNUMBER(J${top}),G${top}/J${top},"")`, result: has ? outQty / b.arrivalQty : "" },
    ];
    // 위탁은 앞 4칸만 채우고 나머지 3칸(J~L)은 하나로 합친다.
    summary.slice(0, b.consignment ? 4 : 7).forEach((v, i) => {
      const col = 6 + i;
      ws.mergeCells(top, col, sumRow, col);
      const cell = ws.getCell(top, col);
      cell.value = v;
      style(cell, { align: "center", bg: YELLOW, fmt: i === 6 ? "0%" : "#,##0", bold: i === 6 });
    });
    if (b.consignment) {
      ws.mergeCells(top, 10, sumRow, 12);
      const cell = ws.getCell(top, 10);
      cell.value = "위탁제품으로 동일";
      style(cell, { align: "center", bg: YELLOW });
    }
    // 상품 사이에 좁은 빈 줄
    ws.getRow(r + 1).height = 8;
    r += 2;
  }
  return ws;
}
