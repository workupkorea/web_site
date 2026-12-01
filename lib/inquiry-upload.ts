// 문의 첨부파일 업로드(클라이언트).
// 파일은 Vercel 함수(4.5MB 제한)를 거치지 않고 서명 URL로 Supabase Storage에 직접 올린다.
export async function uploadAttachments(files: File[], type?: "group_order"): Promise<{ path: string; name: string }[]> {
  const res = await fetch("/api/inquiries/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, files: files.map((f) => ({ name: f.name, size: f.size })) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "파일 업로드 준비에 실패했습니다.");
  const targets: { path: string; signedUrl: string }[] = data.files;
  await Promise.all(targets.map(async (t, i) => {
    const fd = new FormData();
    fd.append("cacheControl", "3600");
    fd.append("", files[i]);
    const up = await fetch(t.signedUrl, { method: "PUT", headers: { "x-upsert": "false" }, body: fd });
    if (!up.ok) throw new Error(`'${files[i].name}' 업로드에 실패했습니다. 다시 시도해 주세요.`);
  }));
  return targets.map((t, i) => ({ path: t.path, name: files[i].name }));
}
