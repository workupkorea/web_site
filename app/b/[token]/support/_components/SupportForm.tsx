"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  SUPPORT_ACCEPT_ATTR, SUPPORT_FILE_KINDS, SUPPORT_MAX_FILES_PER_KIND,
  fmtWon, validateApplicationInput, validateSupportFileMeta, type SupportCampaign, type SupportFile, type SupportFileKind,
} from "@/lib/branch-support";

const INPUT = "w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-[14px] text-[#303236] focus:outline-none focus:border-[#E5541B] focus:ring-1 focus:ring-[#E5541B]";
const LABEL = "block text-[12.5px] font-bold text-[#303236] mb-1";

type Props = { token: string; campaign: SupportCampaign; preview?: boolean };

export default function SupportForm({ token, campaign, preview = false }: Props) {
  const router = useRouter();
  const [handle, setHandle] = useState("");
  const [followers, setFollowers] = useState("");
  const [cost, setCost] = useState("");
  const [reelsUrl, setReelsUrl] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [files, setFiles] = useState<Record<SupportFileKind, File[]>>({ estimate: [], deposit: [], insight: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const num = (s: string) => Number(s.replace(/[^0-9]/g, "")) || 0;

  const pickFiles = (kind: SupportFileKind, list: FileList | null) => {
    if (!list) return;
    const next = [...files[kind], ...Array.from(list)].slice(0, SUPPORT_MAX_FILES_PER_KIND);
    for (const f of next) {
      const err = validateSupportFileMeta(f.name, f.size);
      if (err) { setError(err); return; }
    }
    setError("");
    setFiles({ ...files, [kind]: next });
  };
  const removeFile = (kind: SupportFileKind, idx: number) =>
    setFiles({ ...files, [kind]: files[kind].filter((_, i) => i !== idx) });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (preview) { setError("미리보기에서는 신청이 제출되지 않습니다."); return; }
    if (!handle.trim()) { setError("인플루언서 인스타그램 계정을 입력해 주세요."); return; }
    if (!/^https?:\/\//i.test(reelsUrl.trim())) { setError("업로드된 릴스 주소를 https://로 시작하는 주소로 입력해 주세요."); return; }

    // 서버와 같은 규칙으로 먼저 걸러 불필요한 업로드를 막는다(최종 검증은 서버가 다시 수행).
    const pre = SUPPORT_FILE_KINDS.flatMap((k) => files[k.key].map((f) => ({ kind: k.key, path: "", name: f.name, size: f.size })));
    const invalid = validateApplicationInput(campaign, { followers: num(followers), cost: num(cost), files: pre });
    if (invalid) { setError(invalid); return; }

    setBusy(true);
    try {
      const flat = SUPPORT_FILE_KINDS.flatMap((k) => files[k.key].map((file) => ({ kind: k.key, file })));
      const sign = await fetch(`/api/pass/${token}/support/upload-url`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: flat.map((x) => ({ kind: x.kind, name: x.file.name, size: x.file.size })) }),
      });
      const signed = await sign.json().catch(() => ({}));
      if (!sign.ok) throw new Error(signed.error ?? "파일 업로드 준비에 실패했습니다.");
      const targets: { path: string; signedUrl: string }[] = signed.files;
      await Promise.all(targets.map(async (t, i) => {
        const fd = new FormData();
        fd.append("cacheControl", "3600");
        fd.append("", flat[i].file);
        const up = await fetch(t.signedUrl, { method: "PUT", headers: { "x-upsert": "false" }, body: fd });
        if (!up.ok) throw new Error(`'${flat[i].file.name}' 업로드에 실패했습니다. 다시 시도해 주세요.`);
      }));
      const uploaded: SupportFile[] = targets.map((t, i) => ({
        kind: flat[i].kind, path: t.path, name: flat[i].file.name, size: flat[i].file.size,
      }));

      const res = await fetch(`/api/pass/${token}/support`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handle, followers: num(followers), cost: num(cost), reelsUrl, contactName, contactPhone, files: uploaded,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "신청에 실패했습니다.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "신청에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className={LABEL} htmlFor="sp-handle">인플루언서 인스타그램 계정 *</label>
        <input id="sp-handle" className={INPUT} value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="예: workup_official_kr" autoComplete="off" />
        <p className="mt-1 text-[11.5px] text-gray-400">@는 붙여도, 빼도 됩니다. 계정명만 입력해 주세요.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={LABEL} htmlFor="sp-followers">팔로워 수 *</label>
          <input id="sp-followers" className={INPUT} inputMode="numeric" value={followers}
            onChange={(e) => setFollowers(num(e.target.value) ? num(e.target.value).toLocaleString() : "")} placeholder="예: 12,000" />
        </div>
        <div>
          <label className={LABEL} htmlFor="sp-cost">촬영비(원) *</label>
          <input id="sp-cost" className={INPUT} inputMode="numeric" value={cost}
            onChange={(e) => setCost(num(e.target.value) ? num(e.target.value).toLocaleString() : "")} placeholder="예: 300,000" />
        </div>
      </div>
      <div>
        <label className={LABEL} htmlFor="sp-reels">업로드된 릴스 주소 *</label>
        <input id="sp-reels" className={INPUT} type="url" required value={reelsUrl} onChange={(e) => setReelsUrl(e.target.value)} placeholder="https://www.instagram.com/reel/..." />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={LABEL} htmlFor="sp-cname">담당자명</label>
          <input id="sp-cname" className={INPUT} value={contactName} onChange={(e) => setContactName(e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="sp-cphone">연락처</label>
          <input id="sp-cphone" className={INPUT} type="tel" inputMode="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="010-0000-0000" />
        </div>
      </div>

      <div className="space-y-3">
        <p className="text-[12.5px] font-bold text-[#303236]">증빙 첨부 * <span className="font-normal text-gray-400">(PDF·이미지, 파일당 10MB, 항목별 최대 {SUPPORT_MAX_FILES_PER_KIND}개)</span></p>
        {SUPPORT_FILE_KINDS.map((k) => (
          <div key={k.key} className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-[#303236]">{k.label}</p>
              <label className="inline-flex min-h-[44px] flex-shrink-0 items-center rounded-lg border border-[#303236] bg-white px-4 text-[13px] font-bold text-[#303236] cursor-pointer hover:bg-gray-100">
                파일 선택
                <input type="file" className="sr-only" multiple accept={SUPPORT_ACCEPT_ATTR}
                  onChange={(e) => { pickFiles(k.key, e.target.files); e.target.value = ""; }} />
              </label>
            </div>
            {files[k.key].length > 0 && (
              <ul className="mt-2 space-y-1">
                {files[k.key].map((f, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 text-[12.5px] text-gray-600">
                    <span className="truncate">{f.name}</span>
                    <button type="button" onClick={() => removeFile(k.key, i)} className="min-h-[44px] px-2 text-[12px] font-bold text-red-600 flex-shrink-0">삭제</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-600">{error}</p>}

      <button type="submit" disabled={busy}
        className="w-full min-h-[48px] rounded-xl bg-[#E5541B] text-[15px] font-bold text-white hover:bg-[#cf4a16] disabled:opacity-50 transition-colors">
        {busy ? "제출 중..." : "지원 신청하기"}
      </button>
      <p className="text-[11.5px] text-gray-400 text-center">제출 후에는 수정할 수 없습니다. 보완이 필요하면 본사에서 안내드립니다.</p>
    </form>
  );
}
