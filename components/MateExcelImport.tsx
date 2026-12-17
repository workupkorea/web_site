"use client";

import { useState, useTransition, type ChangeEvent } from "react";
import { checkMateImport, importMates } from "@/app/admin/mate/actions";
import type { MateImportStatus } from "@/lib/mate-server";
import { MATE_STYLES } from "@/lib/mate";
import { MATE_IMPORT_COLUMNS, MATE_IMPORT_LIMIT, parseMateImport, type MateImportRow } from "@/lib/mate-import";

const button = "inline-flex min-h-11 cursor-pointer items-center rounded-md border border-slate-300 bg-white px-3 text-sm font-bold hover:bg-slate-50 disabled:opacity-50 md:min-h-9";

export default function MateExcelImport({ round }: { round: number }) {
  const [rows, setRows] = useState<MateImportRow[]>([]);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const [statuses, setStatuses] = useState<Record<string, MateImportStatus>>({});
  const { mates, errors, duplicates } = parseMateImport(rows);
  const count = (status: MateImportStatus) => mates.filter((mate) => statuses[mate.sns_id] === status).length;

  async function downloadTemplate() {
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[...MATE_IMPORT_COLUMNS]]), "메이트");
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
      ["항목", "입력 방법"],
      ["피드 스타일", Object.values(MATE_STYLES).join(" / ") + " (앞 단어만 입력 가능)"],
      ["성별", "남성 또는 여성"],
      ["비고", "선택 입력. 지원 내용 자리에 저장됩니다."],
      ["그 외", "모두 필수입니다. 첫 번째 시트의 2행부터 입력해 주세요."],
    ]), "작성 안내");
    XLSX.writeFile(book, `워크업메이트_${round}기_등록양식.xlsx`);
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setRows([]);
    setMessage("");
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer());
      const parsed = XLSX.utils.sheet_to_json<MateImportRow>(book.Sheets[book.SheetNames[0]], { defval: "", raw: false });
      if (!parsed.length) setMessage("입력된 행이 없습니다.");
      else if (parsed.length > MATE_IMPORT_LIMIT) setMessage(`한 번에 ${MATE_IMPORT_LIMIT}명까지 등록할 수 있습니다.`);
      else {
        setRows(parsed);
        setStatuses({});
        // 이미 등록된 아이디인지 미리 확인해 보여 준다.
        const checked = await checkMateImport(round, parsed);
        if ("error" in checked) setMessage(checked.error);
        else setStatuses(checked.statuses);
      }
    } catch {
      setMessage("파일을 읽지 못했습니다. 엑셀 파일인지 확인해 주세요.");
    }
    input.value = "";
  }

  function save() {
    startTransition(async () => {
      try {
        const result = await importMates(round, rows);
        setMessage(result.error ?? result.success ?? "");
        if (result.success) {
          setRows([]);
          setStatuses({});
        }
      } catch {
        setMessage("등록 결과를 확인하지 못했습니다. 목록을 새로고침해 주세요.");
      }
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} onClick={downloadTemplate}>양식 내려받기</button>
        <label className={button + " focus-within:outline-2 focus-within:outline-blue-800"}>엑셀 파일 선택
          <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={readFile} disabled={pending} />
        </label>
        {rows.length > 0 && <button type="button" disabled={pending || errors.length > 0} onClick={save}
          className="inline-flex min-h-11 items-center rounded-md bg-blue-800 px-3 text-sm font-bold text-white disabled:opacity-50 md:min-h-9">
          {pending ? "등록 중…" : `${mates.length}명 등록`}
        </button>}
      </div>
      {message && <p role="status" className="text-sm font-semibold">{message}</p>}
      {errors.length > 0 && <ul role="alert" className="max-h-40 list-disc overflow-y-auto pl-5 text-sm text-red-700">
        {errors.map((error) => <li key={error}>{error}</li>)}
      </ul>}
      {duplicates.length > 0 && <p role="status" className="text-sm text-amber-800">
        파일 안에서 아이디가 겹친 {duplicates.length}건은 처음 나온 행만 등록합니다. ({duplicates.join(", ")})
      </p>}
      {mates.length > 0 && Object.keys(statuses).length > 0 && <p role="status" className="text-sm">
        신규 <strong>{count("new")}명</strong> · 기존 지원자 <strong>{count("applicant")}명</strong>(선정 처리) · 이미 선정 <strong>{count("selected")}명</strong>
      </p>}
      {mates.length > 0 && <div className="max-h-64 overflow-auto rounded-md border border-slate-200">
        <table className="w-full whitespace-nowrap text-left text-sm" aria-label="등록 미리보기">
          <thead className="bg-slate-50"><tr><th scope="col" className="px-2 py-1.5">등록 여부</th>{MATE_IMPORT_COLUMNS.map((column) => <th key={column} scope="col" className="px-2 py-1.5">{column}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-200">
            {mates.map((mate) => <tr key={mate.sns_id}>
              <td className="px-2 py-1.5 font-semibold">{{ new: "신규", applicant: "기존 지원자", selected: "이미 선정" }[statuses[mate.sns_id]] ?? "확인 중"}</td>
              {[mate.sns_id, MATE_STYLES[mate.feed_styles[0]], mate.name, mate.gender === "male" ? "남성" : "여성", mate.phone, mate.height_cm, mate.address, mate.message || "—"]
                .map((value, index) => <td key={index} className="max-w-64 truncate px-2 py-1.5">{value}</td>)}
            </tr>)}
          </tbody>
        </table>
      </div>}
    </div>
  );
}
