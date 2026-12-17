import ExcelJS from "exceljs";
import { isAdmin } from "@/lib/admin-auth";
import {
  MATE_APPLICATION_GENDERS, MATE_GENDERS, MATE_REGION_PREFIXES, MATE_STATUSES, MATE_STYLES,
  formatMatePhone, mateAddressRegion, mateSnsHref, parseRound, seoulDate,
  type MateApplication, type MateApplicationFilters,
} from "@/lib/mate";
import { listMateApplications } from "@/lib/mate-server";

const noCache = { "Cache-Control": "private, no-store" };
const batchSize = 1000;
const maxRows = 20000;

function error(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: noCache });
}

// 지원자 목록 엑셀 다운로드: 선택한 기수의 전체 지원자(현재 필터 적용, 페이지 제한 없음)
export async function GET(request: Request) {
  if (!(await isAdmin())) return error("관리자 로그인이 필요합니다.", 403);
  const query = new URL(request.url).searchParams;
  const round = parseRound(query.get("round"));
  if (!round) return error("기수를 확인해 주세요.", 400);
  const statusParam = query.get("status") ?? "";
  const feedParam = query.get("feed") ?? "";
  const genderParam = query.get("gender") ?? "";
  const regionParam = query.get("region") ?? "";
  const status = Object.hasOwn(MATE_STATUSES, statusParam) ? statusParam : "";
  const filters: MateApplicationFilters = {
    pendingOnly: query.get("pending") === "1",
    feed: Object.hasOwn(MATE_STYLES, feedParam) ? feedParam as MateApplicationFilters["feed"] : undefined,
    gender: Object.hasOwn(MATE_APPLICATION_GENDERS, genderParam) ? genderParam as MateApplicationFilters["gender"] : undefined,
    region: Object.hasOwn(MATE_REGION_PREFIXES, regionParam) ? regionParam as MateApplicationFilters["region"] : undefined,
  };

  try {
    const applications: MateApplication[] = [];
    while (applications.length < maxRows) {
      const result = await listMateApplications(round, status, applications.length, batchSize, filters);
      if (result.error) throw result.error;
      const rows = result.data ?? [];
      applications.push(...rows);
      if (rows.length < batchSize) break;
    }

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(`${round}기 지원자`);
    sheet.columns = [
      { header: "번호", width: 7 }, { header: "이름", width: 14 }, { header: "인스타그램 아이디·블로그", width: 32 },
      { header: "피드 스타일", width: 18 }, { header: "성별", width: 8 }, { header: "연락처", width: 16 },
      { header: "키(cm)", width: 9 }, { header: "주소지 지역", width: 12 }, { header: "주소", width: 40 },
      { header: "심사 상태", width: 11 }, { header: "접수 일시(KST)", width: 20 }, { header: "지원 내용·비고", width: 50 },
    ];
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    const submitted = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });
    applications.forEach((item, index) => sheet.addRow([
      index + 1, item.name, mateSnsHref(item.sns_id), item.feed_styles.map((key) => MATE_STYLES[key]).join(", "),
      MATE_GENDERS[item.gender], formatMatePhone(item.phone), item.height_cm, mateAddressRegion(item.address),
      item.address, MATE_STATUSES[item.status], submitted.format(new Date(item.submitted_at)), item.message || "",
    ]));
    // 연락처가 숫자로 변환되지 않도록 텍스트 서식 지정
    sheet.getColumn(6).numFmt = "@";

    const buffer = await workbook.xlsx.writeBuffer();
    const filename = `워크업_메이트_${round}기_지원자_${seoulDate()}.xlsx`;
    return new Response(new Uint8Array(buffer), {
      headers: {
        ...noCache,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="mate-${round}-applicants.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return error("엑셀 파일을 만들지 못했습니다. 다시 시도해 주세요.", 500);
  }
}
