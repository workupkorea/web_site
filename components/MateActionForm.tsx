"use client";

import { startTransition, useActionState, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { MateActionState } from "@/lib/mate";

type Props = {
  action: (state: MateActionState, form: FormData) => Promise<MateActionState>;
  className?: string;
  /** 함수로 넘기면 저장 버튼 묶음(controls)을 원하는 위치에 직접 배치한다. */
  children: ReactNode | ((controls: ReactNode, formId: string) => ReactNode);
  buttonClassName: string;
  submitLabel: string;
  successContent?: ReactNode;
  submitLeading?: ReactNode;
  submitTitle?: ReactNode;
  preview?: boolean;
  /** 저장 버튼을 폼 밖으로 옮길 때 연결용으로 직접 지정하는 id */
  formId?: string;
};

export default function MateActionForm({ action, children, className, buttonClassName, submitLabel, successContent, submitLeading, submitTitle, preview = false, formId: givenFormId }: Props) {
  const [state, dispatch, pending] = useActionState(action, {});
  const generatedId = useId();
  const formId = givenFormId ?? generatedId;
  // 입력을 바꿨지만 아직 저장하지 않았으면 저장 버튼을 반짝여 알린다.
  // 폼 값(숨은 입력 포함) 전체를 처음 값과 비교하므로 어디를 바꿔도 감지한다.
  const [dirty, setDirty] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const baseline = useRef<string | null>(null);
  const snapshot = useCallback(() => {
    const form = formRef.current;
    return form ? JSON.stringify([...new FormData(form).entries()].map(([key, value]) => [key, typeof value === "string" ? value : ""])) : null;
  }, []);
  const check = useCallback(() => {
    requestAnimationFrame(() => {
      const now = snapshot();
      if (now === null) return;
      if (baseline.current === null) baseline.current = now;
      else setDirty(now !== baseline.current);
    });
  }, [snapshot]);
  useEffect(check);
  useEffect(() => {
    if (!state.success) return;
    requestAnimationFrame(() => { baseline.current = snapshot(); setDirty(false); });
  }, [state, snapshot]);
  if (state.success && successContent) {
    return <div role="status" className={className}><strong>{state.success}</strong>{successContent}</div>;
  }

  const submit = <button type="submit" form={formId} disabled={pending || preview} className={dirty && !pending ? buttonClassName + " animate-pulse !border-orange-600 !bg-orange-500 !text-white shadow-[0_0_0_4px_#fed7aa]" : buttonClassName}>
    {pending ? "처리 중…" : submitLabel}
  </button>;

  const controls = submitLeading ? <div className="flex flex-wrap items-center justify-end gap-3">{submitLeading}{submit}</div> : submit;

  const placed = typeof children === "function";
  const content = typeof children === "function" ? children(controls, formId) : children;

  return (
    <form id={formId} ref={formRef} className={className} action={dispatch}
      onInput={check} onChange={check} onClickCapture={check} onSubmit={(event) => {
      event.preventDefault();
      if (preview) return;
      const data = new FormData(event.currentTarget);
      startTransition(() => dispatch(data));
    }}>
      {submitTitle && <div className="flex flex-wrap items-center justify-between gap-2">{submitTitle}{controls}</div>}
      {preview ? <fieldset disabled className="contents">{content}</fieldset> : content}
      {!submitTitle && !placed && controls}
      {state.error && <p role="alert" className="text-sm font-medium text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm font-medium text-green-800">{state.success}</p>}
    </form>
  );
}