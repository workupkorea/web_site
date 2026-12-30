import { join } from "node:path";
import ExcelJS, { type Worksheet } from "exceljs";
import { isAdmin } from "@/lib/admin-auth";
import { listMateActivities, listMateInvoiceStates, listMateShipments } from "@/lib/mate-activity-server";
import { MATE_SHIPPING_COST, mateResponseProducts, mateActivityLabel } from "@/lib/mate-activities";
import { formatMatePhone, parseRound, seoulDate } from "@/lib/mate";

type Cells = (string | number | null)[];
const noCache = { "Cache-Control": "private, no-store" };

function error(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: noCache });
}

function populate(sheet: Worksheet, first: number, width: number, records: Cells[], sampleNumber = first) {
  const sample = sheet.getRow(sampleNumber);
  const styles = Array.from({ length: width }, (_, index) => sample.getCell(index + 1).style);
  const height = sample.height;
  const lastRow = sheet.rowCount;
  for (let index = first; index <= lastRow; index++) {
    const row = sheet.getRow(index);
    row.values = [];
    delete (row as Partial<typeof row>).height;
  }
  for (const [index, record] of records.entries()) {
    const row = sheet.getRow(first + index);
    row.height = height;
    for (const [column, value] of record.entries()) {
      const cell = row.getCell(column + 1);
      cell.style = { ...styles[column] };
      cell.value = value === "" ? null : value;
    }
  }
}

export async function GET(request: Request) {
  if (!(await isAdmin())) return error("관리자 로그인이 필요합니다.", 403);
  const query = new URL(request.url).searchParams;
  const round = parseRound(query.get("round"));
  const activity = parseRound(query.get("activity"));
  if (!round || !activity) return error("회차를 확인해 주세요.", 400);

  try {
    const activities = await listMateActivities(round);
    if (activities.error) throw activities.error;
    const selected = activities.data?.find((item) => item.activity_no === activity);
    if (!selected) return error("등록된 회차를 찾지 못했습니다.", 404);
    // ids가 있으면 고른 사람만 내려받는다. 순서는 접수가 빠른 사람부터다.
    const ids = new Set((query.get("ids") ?? "").split(",").filter(Boolean));
    const states = await listMateInvoiceStates(round, activity);
    const respondedAt = (id?: string) => states?.rows.get(id ?? "")?.respondedAt ?? "";
    const shipments = (await listMateShipments(round, activity))
      .filter((item) => !ids.size || ids.has(item.application_id ?? ""))
      .sort((a, b) => respondedAt(a.application_id).localeCompare(respondedAt(b.application_id)));
    if (!shipments.length) return error("송장을 내려받을 참여 응답이 없습니다.", 404);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(join(process.cwd(), "public", "templates", "giveaway-invoice-template.xlsx"));
    const waybill = workbook.getWorksheet("엑셀파일 첫행-제목없음");
    if (!waybill) throw new Error("Invalid invoice template");
    // 템플릿의 선정 명단 시트는 빼고 송장 시트만 내려준다.
    workbook.removeWorksheet("1차선정");
    // 지운 시트를 가리키는 필터 이름이 남으면 엑셀이 복구 경고를 띄운다.
    workbook.definedNames.model = [];

    const deliveries: Cells[] = [];
    for (const shipment of shipments) {
      const { name, phone, address } = shipment.recipient;
      const phoneLabel = formatMatePhone(phone);
      const inventory = mateResponseProducts(shipment.product_name, shipment)
        .map((item) => [item.name, item.color, item.size].filter(Boolean).join("_") + "(1)").join(", ");
      deliveries.push([name, null, address, phoneLabel, phoneLabel, 1, MATE_SHIPPING_COST, "010", inventory]);
    }
    populate(waybill, 1, 9, deliveries, 2);

    const buffer = await workbook.xlsx.writeBuffer();
    const filename = `워크업_메이트_${round}기_${mateActivityLabel(selected).replace(/[\\/:*?"<>|]/g, "_")}_송장_${seoulDate()}.xlsx`;
    return new Response(new Uint8Array(buffer), {
      headers: {
        ...noCache,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="mate-${round}-activity-${activity}.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return error("송장 파일을 만들지 못했습니다. 다시 시도해 주세요.", 500);
  }
}
