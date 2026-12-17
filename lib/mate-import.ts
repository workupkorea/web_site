import { MATE_APPLICATION_GENDERS, MATE_STYLES, normalizeMatePhone, parseMateSns, MATE_SNS_ERROR, type MateApplication } from "./mate";

/** 운영 중 기수의 메이트 엑셀 등록. 항목은 신청 페이지와 같고, 지원 내용 자리에는 비고(선택)를 받는다. */
export const MATE_IMPORT_COLUMNS = ["인스타그램 아이디", "피드 스타일", "이름", "성별", "연락처", "키(cm)", "주소", "비고"] as const;
export const MATE_IMPORT_LIMIT = 200;

export type MateImportRow = Partial<Record<(typeof MATE_IMPORT_COLUMNS)[number], string>>;
export type MateImportMate = Pick<MateApplication, "sns_id" | "feed_styles" | "name" | "gender" | "phone" | "address" | "height_cm" | "message">;

function parseMateImportRow(row: MateImportRow): MateImportMate | string {
  const read = (column: (typeof MATE_IMPORT_COLUMNS)[number]) => String(row[column] ?? "").trim();

  const snsId = parseMateSns(read("인스타그램 아이디"));
  if (!snsId) return MATE_SNS_ERROR;

  // "아웃도어", "워크", "데일리"처럼 앞 단어만 적어도 인정한다.
  const styleText = read("피드 스타일");
  const style = Object.entries(MATE_STYLES).find(([, label]) => styleText === label || styleText === label.split(" ")[0])?.[0];
  if (!style) return "피드 스타일은 아웃도어, 워크, 데일리 중 하나로 입력해 주세요.";

  const name = read("이름");
  if (!name || name.length > 60) return "이름을 확인해 주세요.";

  const genderText = read("성별");
  const gender = Object.entries(MATE_APPLICATION_GENDERS).find(([, label]) => genderText === label || genderText === label[0])?.[0];
  if (!gender) return "성별은 남성 또는 여성으로 입력해 주세요.";

  // 엑셀이 숫자로 바꾸며 지운 휴대전화 앞자리 0을 되살린다.
  const phone = normalizeMatePhone(read("연락처")).replace(/^(1[016789]\d{7,8})$/, "0$1");
  if (!/^\d{8,15}$/.test(phone)) return "연락처를 확인해 주세요.";

  const height = read("키(cm)");
  if (!/^\d{2,3}(\.\d)?$/.test(height) || Number(height) < 50 || Number(height) > 260) return "키는 50~260 범위의 숫자로 입력해 주세요.";

  const address = read("주소");
  if (!address || address.length > 240) return "주소를 확인해 주세요. (240자까지)";

  const message = read("비고");
  if (message.length > 1500) return "비고는 1,500자까지 입력할 수 있습니다.";

  return {
    sns_id: snsId, feed_styles: [style as keyof typeof MATE_STYLES], name,
    gender: gender as keyof typeof MATE_APPLICATION_GENDERS, phone, address, height_cm: Number(height), message,
  };
}

export function parseMateImport(rows: MateImportRow[]) {
  const mates: MateImportMate[] = [];
  const errors: string[] = [];
  // 파일 안에서 아이디가 겹치면 처음 나온 행만 등록한다.
  const duplicates: string[] = [];
  const seen = new Set<string>();
  rows.forEach((row, index) => {
    const result = parseMateImportRow(row);
    const line = `${index + 2}행`;
    if (typeof result === "string") errors.push(`${line}: ${result}`);
    else if (seen.has(result.sns_id)) duplicates.push(`${line}: ${result.sns_id}`);
    else {
      seen.add(result.sns_id);
      mates.push(result);
    }
  });
  return { mates, errors, duplicates };
}
