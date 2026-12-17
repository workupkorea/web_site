"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MATE_APPLICATION_GENDERS, MATE_GENDERS, MATE_STYLES, MATE_SNS_LABEL, MATE_SNS_MAX, mateSnsText, normalizeMatePhone, formatMatePhone } from "@/lib/mate";
import { MATE_MAIN_PRODUCT, MATE_RANDOM_COLOR, mateRandomColor, mateActivityImagesOf, formatMateSize, mateDeadlineLabel, mateDeadlinePassed, mateActivityImageHref, type MatePortal, type MateProfile } from "@/lib/mate-activities";
import MateActivityImage from "./MateActivityImage";
import MateInfoText from "./MateInfoText";
import MatePhoneInput from "./MatePhoneInput";
import { MateActivityResult, MateParticipationHistory, type MateHistoryEntry } from "./MateParticipationHistory";

const card = "grid min-w-0 gap-3 border border-[#d6c5ad] bg-white p-3";
const cardTitle = "col-span-full -mx-1 w-full bg-[#efe3d1] px-2 py-1.5 text-sm font-extrabold text-[#4a3d2c]";
const panel = "rounded-sm border border-[#d9d7d0] bg-white";
const field = "min-h-11 w-full min-w-0 rounded-sm border border-[#bfbcb3] bg-white px-3 py-2 text-base font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#95501f]";
const button = "min-h-11 rounded-sm bg-[#221f1b] px-5 py-2 text-sm font-bold text-white hover:bg-[#484037] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#95501f] disabled:opacity-60";
const disclosure = "flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-sm font-bold hover:bg-[#f3f1ed] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#95501f] [&::-webkit-details-marker]:hidden";
type Activity = MatePortal["activities"][number];
type Save = (payload: object) => Promise<string | null>;

function ActivityCard({ round, activity, profile, save }: { round: number; activity: Activity; profile: MateProfile; save: Save }) {
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState(activity.response?.choice ?? "");
  const [size, setSize] = useState(activity.response?.size ?? "");
  const [color, setColor] = useState(activity.response?.color ?? "");
  const pick = activity.pick;
  const sizes = pick ? [] : activity.size_options ?? [];
  const colors = pick ? [] : activity.color_options ?? [];
  const products = pick ? [] : activity.additional_products ?? [];
  const [chosen, setChosen] = useState<string[]>(pick?.picked ?? []);
  const optionProducts = pick ? pick.products.filter((product) => chosen.includes(product.id)) : products;
  const [reason, setReason] = useState(activity.response?.decline_reason ?? "");
  const expired = mateDeadlinePassed(activity.response_deadline, new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }));
  const [extra, setExtra] = useState<Record<string, { size: string; color: string }>>(() => {
    const saved: Record<string, { size: string; color: string }> = Object.fromEntries(
      (activity.response?.additional_selections ?? []).map((entry) => [entry.product_id, { size: entry.size, color: entry.color ?? "" }]));
    // 고르는 회차는 첫 번째로 고른 제품의 옵션이 size/color에 저장되어 있다.
    if (pick?.picked[0] && activity.response?.size) saved[pick.picked[0]] = { size: activity.response.size, color: activity.response.color ?? "" };
    return saved;
  });
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pick && choice === "yes" && chosen.length !== pick.count) { setMessage(`제품을 ${pick.count}개 선택해 주세요.`); return; }
    setPending(true);
    const selections = optionProducts.map((product) => ({
      product_id: product.id, size: extra[product.id]?.size,
      color: mateRandomColor(product.color_options) ? MATE_RANDOM_COLOR : product.color_options.length ? extra[product.id]?.color : null,
    }));
    const error = await save({ type: "response", activity_no: activity.activity_no, choice, reason: choice === "no" ? reason : undefined, size, color: mateRandomColor(colors) ? MATE_RANDOM_COLOR : colors.length ? color : null,
      ...(pick ? { picks: choice === "yes" ? selections : undefined } : { additional_selections: choice === "yes" ? selections : [] }),
    });
    setMessage(error ?? "응답을 제출했습니다.");
    if (!error) setEditing(false);
    setPending(false);
  }

  const productImages = (productId: string, name: string, caption: boolean) => {
    const versions = mateActivityImagesOf(activity, productId);
    return versions.length ? <div className="space-y-2">
      {caption && <p className="text-sm font-bold">{name}</p>}
      {versions.map((version) => <MateActivityImage key={version} url={mateActivityImageHref(round, activity.activity_no, version)} alt={name} />)}
    </div> : null;
  };

  const optionFields = (product: { id: string; name: string; size_options: string[]; color_options: string[] }, inline: boolean) => {
    const current = extra[product.id] ?? { size: "", color: "" };
    function select(patch: Partial<typeof current>) {
      setExtra((previous) => ({ ...previous, [product.id]: { ...(previous[product.id] ?? current), ...patch } }));
    }
    return (
      <fieldset key={product.id} aria-label={product.name} className={inline ? `grid min-w-0 gap-3 pb-3 ${product.color_options.length ? "grid-cols-2" : ""}` : `${card} ${product.color_options.length ? "grid-cols-2" : ""}`}>
        {!inline && <p className={cardTitle}>{product.name}</p>}
        <label className="grid gap-1 text-sm font-bold"><span className="sr-only">사이즈</span>
          {product.size_options.length ? <select aria-label={product.name + " 사이즈"} className={field}
            value={product.size_options.includes(current.size) ? current.size : ""} onChange={(event) => select({ size: event.target.value })} required>
            <option value="">사이즈 선택</option>
            {product.size_options.map((option) => <option key={option} value={option}>{formatMateSize(option)}</option>)}
          </select> : <input aria-label={product.name + " 사이즈"} className={field} value={current.size}
            onChange={(event) => select({ size: event.target.value })} maxLength={60} required />}
        </label>
        {mateRandomColor(product.color_options) && <p className="self-center text-sm text-[#645b51]">컬러는 랜덤으로 발송됩니다.</p>}
        {product.color_options.length > 0 && !mateRandomColor(product.color_options) && <label className="grid gap-1 text-sm font-bold"><span className="sr-only">컬러</span>
          <select aria-label={product.name + " 컬러"} className={field} value={product.color_options.includes(current.color) ? current.color : ""}
            onChange={(event) => select({ color: event.target.value })} required>
            <option value="">컬러 선택</option>
            {product.color_options.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>}
      </fieldset>
    );
  };

  const status = activity.response?.result_instagram_url ? "결과물 제출 완료"
    : activity.response?.choice === "yes" ? "참여 응답 완료" : activity.response?.choice === "no" ? "불참 응답 완료" : expired ? "미응답" : "응답 필요";
  const response = activity.response;
  // 제출한 응답을 제품명·사이즈·컬러 목록으로 만든다. 고르는 회차는 고른 제품 순서대로.
  const submittedItems: { name: string; size: string; color: string }[] = !response || response.choice !== "yes" ? [] : pick
    ? pick.picked.map((id, index) => {
      const name = pick.products.find((product) => product.id === id)?.name ?? "";
      const found = index === 0 ? response : response.additional_selections?.find((item) => item.product_id === id);
      return { name, size: found?.size ?? "", color: found?.color ?? "" };
    })
    : [{ name: activity.product_name, size: response.size ?? "", color: response.color ?? "" },
      ...(response.additional_selections ?? []).map((item) => ({ name: item.product_name, size: item.size ?? "", color: item.color ?? "" }))];
  const heading = <>
    <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
      <span className="shrink-0 bg-[#26221d] px-2 py-1 text-xs leading-none font-bold text-white tabular-nums">{activity.activity_no}회차</span>
      <span className="min-w-0 break-words text-xl leading-snug font-extrabold tracking-tight">{pick ? `제품 ${pick.products.length}개 중 ${pick.count}개 선택` : activity.product_name}</span>
    </span>
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold before:size-1.5 before:rounded-full before:bg-current ${status === "응답 필요"
      ? "text-[#883a12]" : "text-[#645b51]"}`}>{status}</span>
  </>;
  const content = (
    <div className="border-t border-[#e5e1d9] px-4 py-4">
      {activity.response_deadline && <p className={`mt-3 px-3 py-2 text-sm font-bold ${expired ? "bg-[#f1ece4] text-[#7a6d5c]" : "bg-[#fff1e3] text-[#9b4a10]"}`}>
        {expired ? `응답 접수가 ${mateDeadlineLabel(activity.response_deadline)}에 마감되었습니다.` : `${mateDeadlineLabel(activity.response_deadline)}까지 응답해 주세요.`}
      </p>}
      {activity.response && !editing ? <div className="mt-4 space-y-3">
        <div className="border border-[#e0b98f] bg-[#fdf6ec] p-3">
          <p className="text-xs font-extrabold tracking-wide text-[#9b4a10]">제출한 응답</p>
          {activity.response.choice === "no"
            ? <p className="mt-2 text-sm"><strong>불참</strong>{activity.response.decline_reason ? ` · ${activity.response.decline_reason}` : ""}</p>
            : <ul className="mt-2 space-y-1.5 text-sm">
              {submittedItems.map((item) => <li key={item.name}>
                <strong>{item.name}</strong>
                <span className="text-[#645b51]"> · {[item.size ? formatMateSize(item.size) : "", item.color].filter(Boolean).join(" ")}</span>
              </li>)}
            </ul>}
        </div>
        {activity.response.choice === "yes" && <dl className="border border-[#e0dcd3] bg-[#f7f5ef] p-3 text-sm">
          <dt className="text-xs font-extrabold tracking-wide text-[#645b51]">배송지</dt>
          <dd className="mt-2 break-words">{profile.name} · {formatMatePhone(profile.phone)}</dd>
          <dd className="break-words">{profile.address}</dd>
        </dl>}
        {!expired && <div className="flex justify-end"><button type="button" onClick={() => setEditing(true)}
          className="min-h-11 rounded-sm border border-[#bfbcb3] bg-white px-4 text-sm font-bold hover:bg-[#f3f1ed]">응답 수정</button></div>}
      </div> : <form onSubmit={submit} className="space-y-4 [&:not(:first-child)]:mt-4">
        <div className="space-y-3 border border-[#e0b98f] bg-[#fdf6ec] p-3">
          <p className="text-xs font-extrabold tracking-wide text-[#9b4a10]">응답 입력</p>
          <fieldset>
            <legend className="text-sm font-bold">참여 여부</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {([["yes", "참여"], ["no", "불참"]] as const).map(([value, label]) => (
                <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2 border border-[#d8d4cb] px-3 text-sm font-semibold has-[:checked]:border-[#9b5020] has-[:checked]:bg-[#f9eee1]">
                  <input type="radio" name="choice" className="accent-[#221f1b]" checked={choice === value} onChange={() => setChoice(value)} required />{label}
                </label>
              ))}
            </div>
          </fieldset>
          {choice === "yes" && !pick && <div className={`${card} ${colors.length ? "grid-cols-2" : ""}`}>
            {products.length > 0 && <p className={cardTitle}>{activity.product_name}</p>}
            <label className="grid gap-1 text-sm font-bold"><span className="sr-only">사이즈</span>
              {sizes.length ? <select className={field} value={sizes.includes(size) ? size : ""} onChange={(event) => setSize(event.target.value)} required>
                <option value="">사이즈 선택</option>
                {sizes.map((option) => <option key={option} value={option}>{formatMateSize(option)}</option>)}
              </select> : <input className={field} value={size} onChange={(event) => setSize(event.target.value)}
                maxLength={60} placeholder="예: L, 260" required />}
            </label>
            {mateRandomColor(colors) && <p className="self-center text-sm text-[#645b51]">컬러는 랜덤으로 발송됩니다.</p>}
            {colors.length > 0 && !mateRandomColor(colors) && <label className="grid gap-1 text-sm font-bold"><span className="sr-only">컬러</span>
              <select className={field} value={colors.includes(color) ? color : ""} onChange={(event) => setColor(event.target.value)} required>
                <option value="">컬러 선택</option>
                {colors.map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>}
          </div>}
          {choice === "yes" && !pick && optionProducts.map((product) => optionFields(product, false))}
          {choice === "no" && <label className="grid gap-1 text-sm font-bold">불참 사유
            <textarea className={field} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} rows={3} required placeholder="불참하시는 이유를 간단히 적어 주세요." />
          </label>}
          {choice === "yes" && pick && <fieldset className="grid gap-2">
            <legend className="mb-1 p-0 text-sm font-bold">제품 선택 · {pick.count}개</legend>
            {pick.products.map((product) => {
              const on = chosen.includes(product.id);
              return <div key={product.id} className="grid gap-2 border border-[#d8d4cb] px-3 has-[input:checked]:border-[#9b5020] has-[input:checked]:bg-[#f9eee1]">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
                  {pick.count === 1
                    ? <input type="radio" name={`pick-${activity.activity_no}`} className="accent-[#221f1b]" checked={on} onChange={() => setChosen([product.id])} />
                    : <input type="checkbox" className="accent-[#221f1b]" checked={on} disabled={!on && chosen.length >= pick.count}
                      onChange={(event) => setChosen(event.target.checked ? [...chosen, product.id] : chosen.filter((id) => id !== product.id))} />}
                  {product.name}
                </label>
                {productImages(product.id, product.name, false)}
                {on && optionFields(product, true)}
              </div>;
            })}
            <p className="text-xs text-[#645b51]">{pick.count === 1 ? "한 가지를 골라 주세요." : `${chosen.length}/${pick.count}개 선택`}</p>
          </fieldset>}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {message && <p role="status" className="mr-auto text-sm">{message}</p>}
            <button className={button} disabled={pending || expired}>{expired ? "응답 마감" : "응답 제출"}</button>
          </div>
        </div>
        {(mateActivityImagesOf(activity, null).length > 0 || activity.product_info || activity.product_url || (!pick && (products.length > 0 || mateActivityImagesOf(activity, MATE_MAIN_PRODUCT).length > 0))) &&
        <div className="space-y-3 border border-[#e0dcd3] bg-[#f7f5ef] p-3">
          <p className="text-xs font-extrabold tracking-wide text-[#645b51]">제품 안내</p>
          {mateActivityImagesOf(activity, null).map((version) => <MateActivityImage key={version}
            url={mateActivityImageHref(round, activity.activity_no, version)} alt={activity.product_name} />)}
          {activity.product_info && <MateInfoText text={activity.product_info} className="text-sm leading-relaxed text-[#5e554a]" />}
          {activity.product_url && <a href={activity.product_url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4">제품 정보 열기</a>}
          {!pick && <>
            {productImages(MATE_MAIN_PRODUCT, activity.product_name, products.length > 0)}
            {products.length > 0 && <ul aria-label="추가 제공 제품" className="list-none space-y-3 text-sm">
              {products.map((product) => <li key={product.id}>
                <p>{product.product_url
                  ? <a href={product.product_url} target="_blank" rel="noreferrer" className="font-bold underline">{product.name}</a>
                  : <strong>{product.name}</strong>}</p>
                {productImages(product.id, product.name, false)}
              </li>)}
            </ul>}
          </>}
        </div>}
      </form>}
      {activity.response?.choice === "yes" && <MateActivityResult activity={activity} save={save} />}
    </div>
  );
  return <section className={`${panel} shadow-[0_10px_25px_-23px_#403b32]`}>
    <h3 className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t-2 border-[#ed6d0f] bg-[#f7f5ef] px-4 py-4">{heading}</h3>
    {content}
  </section>;
}

function ProfileForm({ profile, save, bare = false }: { profile: MateProfile; save: Save; bare?: boolean }) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const previous = { ...profile, feed_styles: profile.feed_styles.length === 1 ? profile.feed_styles[0] : "", height_cm: String(profile.height_cm) };
    const patch = Object.fromEntries(Object.entries(values).filter(([name, value]) => {
      if (name === "phone") return normalizeMatePhone(String(value)) !== profile.phone;
      if ((name === "gender" || name === "feed_styles") && !value) return false;
      return String(value).trim() !== previous[name as keyof typeof previous];
    }));
    if (!Object.keys(patch).length) {
      setMessage("수정한 항목이 없습니다.");
      return;
    }
    setPending(true);
    const error = await save({ type: "profile", profile: patch });
    setMessage(error ?? "수정한 정보를 저장했습니다.");
    setPending(false);
  }

  return (
    <details open={bare || undefined} className="group bg-white">
      <summary className={`rounded-sm ${disclosure}${bare ? " hidden" : ""}`}>
        내 기본 정보 확인·수정
        <span aria-hidden="true" className="size-2 shrink-0 rotate-45 border-r border-b border-[#63574b] group-open:rotate-[225deg]" />
      </summary>
      <div className="border-t border-[#e5e1d9] p-4">
      <p className="text-sm text-[#5e554a]">바뀐 항목만 수정해 주세요.</p>
      <form onSubmit={submit} className="mt-3 grid gap-3">
        <label className="grid gap-1 text-sm font-bold">이름<input className={field} name="name" defaultValue={profile.name} maxLength={60} required /></label>
        <label className="grid gap-1 text-sm font-bold">{MATE_SNS_LABEL}<input className={field} name="sns_id" defaultValue={profile.sns_id} maxLength={MATE_SNS_MAX} required /></label>
        <label className="grid gap-1 text-sm font-bold">연락처<MatePhoneInput className={field} initial={profile.phone} /></label>
        <label className="grid gap-1 text-sm font-bold">키 (cm)<input className={field} name="height_cm" type="number" min={50} max={260} step="0.1" defaultValue={profile.height_cm} required /></label>
        <label className="grid gap-1 text-sm font-bold">주소<input className={field} name="address" defaultValue={profile.address} maxLength={240} required /></label>
        <label className="grid gap-1 text-sm font-bold">성별
          <select name="gender" className={field} defaultValue={Object.hasOwn(MATE_APPLICATION_GENDERS, profile.gender) ? profile.gender : ""}>
            {!Object.hasOwn(MATE_APPLICATION_GENDERS, profile.gender) && <option value="">{MATE_GENDERS[profile.gender]} (현재)</option>}
            {Object.entries(MATE_APPLICATION_GENDERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">피드 스타일
          <select name="feed_styles" className={field} defaultValue={profile.feed_styles.length === 1 ? profile.feed_styles[0] : ""}>
            {profile.feed_styles.length !== 1 && <option value="">{profile.feed_styles.map((style) => MATE_STYLES[style]).join(", ")} (현재)</option>}
            {Object.entries(MATE_STYLES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <div className="space-y-2">
          <button className={button} disabled={pending}>수정한 정보 저장</button>
          {message && <p role="status" className="text-sm">{message}</p>}
        </div>
      </form>
      </div>
    </details>
  );
}

function readToken() {
  return window.location.hash.slice(1);
}

export default function MateParticipantPortal() {
  const [portal, setPortal] = useState<MatePortal | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<"history" | "profile" | null>(null);

  useEffect(() => {
    let active = true;
    async function refresh() {
      const token = readToken();
      if (!token) {
        setPortal(null);
        setError("담당자에게 받은 개인 링크로 접속해 주세요.");
        return;
      }
      try {
        const response = await fetch("/api/mate/participation", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        const data = await response.json();
        if (!active || readToken() !== token) return;
        if (!response.ok) {
          if (response.status === 403) setPortal(null);
          setError(data.error);
          return;
        }
        setError("");
        setPortal(data);
      } catch {
        if (active && readToken() === token) setError("개인 활동 페이지를 불러오지 못했습니다.");
      }
    }
    void refresh();
    function refreshVisible() {
      if (document.visibilityState === "visible") void refresh();
    }
    function switchLink() {
      setPortal(null);
      setError("");
      void refresh();
    }
    const timer = window.setInterval(refreshVisible, 30000);
    window.addEventListener("focus", refreshVisible);
    window.addEventListener("hashchange", switchLink);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refreshVisible);
      window.removeEventListener("hashchange", switchLink);
    };
  }, []);

  async function save(payload: object) {
    const token = readToken();
    try {
      const response = await fetch("/api/mate/participation", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) return result.error || "저장하지 못했습니다.";
      if (readToken() === token) {
        setPortal((current) => {
          if (!current) return current;
          if (result.profile) return { ...current, profile: { ...current.profile, ...result.profile } };
          const active = current.activities.find((activity) => activity.activity_no === result.activity_no);
          if (!active) return current;
          const response = { ...active.response, ...result.response };
          const history = [...current.history.filter((entry) => entry.activity_no !== active.activity_no),
            { activity_no: active.activity_no, product_name: active.product_name, response }]
            .sort((a, b) => b.activity_no - a.activity_no);
          return {
            ...current, history,
            activities: current.activities.map((activity) => activity.activity_no === active.activity_no ? { ...activity, response } : activity),
          };
        });
      }
      return null;
    } catch {
      return "저장 상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.";
    }
  }

  const latest = portal?.activities[0];
  const historyByRound = new Map<number, MateHistoryEntry>(portal?.history.map((entry) => [entry.activity_no, entry]));
  for (const activity of portal?.activities ?? []) {
    if (activity === latest && !activity.closed_at) continue;
    const saved = historyByRound.get(activity.activity_no);
    historyByRound.set(activity.activity_no, {
      activity_no: activity.activity_no,
      product_name: activity.product_name,
      product_info: activity.product_info,
      product_url: activity.product_url,
      response: saved?.response ?? activity.response,
    });
  }
  const history = [...historyByRound.values()].sort((a, b) => b.activity_no - a.activity_no);
  return (
    <main className="min-h-screen bg-[#f4f2ed] text-[#221f1b]">
      {portal && <header className="border-b border-[#40372e] bg-[#221f1b] text-[#fbf8f1]">
        <div className="mx-auto flex max-w-[30rem] flex-wrap items-center justify-between gap-x-5 gap-y-3 px-4 py-5">
          <div className="min-w-0">
            <h1 className="text-[1.8rem] leading-[1.05] font-black tracking-[-0.055em]">
              WORKUP MATE <span className="whitespace-nowrap text-[#ff9c55]">{portal.round}기</span>
            </h1>
            <p className="mt-2 break-words text-sm text-[#d8d1c5]"><strong className="font-semibold text-[#fbf8f1]">{mateSnsText(portal.profile.sns_id)}</strong>님, 함께해 주셔서 감사합니다.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-3 border border-[#6b5f50] bg-[#2d2821] px-3 py-2">
              <p className="text-[11px] font-bold tracking-[0.13em] text-[#e6b58d]">MATE NO.</p>
              <p aria-label={`메이트 번호 ${portal.mate_no}`} className="font-mono text-sm font-semibold tabular-nums tracking-[0.06em]">{portal.mate_no}</p>
            </div>
            {([["history", "참여 이력"], ["profile", "정보 수정"]] as const).map(([key, label]) =>
              <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(view === key ? null : key)}
                className={`min-h-11 border px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff9c55] ${view === key
                  ? "border-[#ff9c55] bg-[#ff9c55] text-[#221f1b]" : "border-[#6b5f50] bg-[#2d2821] text-[#fbf8f1] hover:bg-[#3a342b]"}`}>{label}</button>)}
          </div>
        </div>
      </header>}
      <div className="mx-auto max-w-[30rem] space-y-4 px-4 py-5">
        {!portal && <h1 className="text-3xl font-black">WORKUP MATE</h1>}
        {error && <p role="alert" className={`p-4 ${panel}`}>{error}</p>}
        {!portal && !error && <p role="status">활동 정보를 불러오는 중입니다.</p>}
        {portal && <div className="grid items-start gap-5">
          {view && <div className={`min-w-0 ${panel}`}>
            {view === "history" ? <MateParticipationHistory history={history} bare /> : <ProfileForm profile={portal.profile} save={save} bare />}
          </div>}
          <section aria-labelledby="mate-portal-activities" className="min-w-0 space-y-2.5">
            <h2 id="mate-portal-activities" className="mb-3 text-[1.4rem] font-extrabold tracking-[-0.035em]">활동 회차</h2>
            {latest && !latest.closed_at
              ? <ActivityCard round={portal.round} activity={latest} profile={portal.profile} save={save} key={latest.activity_no} />
              : <p className={`p-4 ${panel}`}>현재 응답할 수 있는 활동 회차가 없습니다.</p>}
          </section>
        </div>}
      </div>
    </main>
  );
}
