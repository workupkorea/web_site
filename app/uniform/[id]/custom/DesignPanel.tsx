"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent } from "react";
import styles from "./editor.module.css";
import {
  UNIFORM_FILE_EXT,
  UNIFORM_FILE_MAX_MB,
  UNIFORM_FONTS,
  UNIFORM_MAX_COLORS,
  UNIFORM_METHOD_SPECS,
  UNIFORM_TEXT_MAX,
  UNIFORM_THREAD_COLORS,
  validateUniformFile,
  type UniformCustomMethodId,
  type UniformDesign,
} from "@/lib/uniform-design";
import { saveUniformFile } from "@/lib/uniform-files";

const EMPTY_COLOR = { name: "", part: "" };

type Props = {
  methodId: UniformCustomMethodId;
  positionId: string;
  positionName: string;
  onCancel: () => void;
  onApply: (design: UniformDesign) => void;
};

export default function DesignPanel({ methodId, positionId, positionName, onCancel, onApply }: Props) {
  const spec = UNIFORM_METHOD_SPECS[methodId];
  const [kind, setKind] = useState<UniformDesign["kind"]>("image");
  const [specChecked, setSpecChecked] = useState(false);
  const [rightsChecked, setRightsChecked] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const fileName = file?.name ?? "";
  const [fileError, setFileError] = useState("");
  const [text, setText] = useState("");
  const [fontId, setFontId] = useState(UNIFORM_FONTS[0].id);
  const [sizeId, setSizeId] = useState(spec.sizes[0].id);
  const [colorCount, setColorCount] = useState(1);
  const [colors, setColors] = useState<UniformDesign["colors"]>([EMPTY_COLOR]);
  const [similarChecked, setSimilarChecked] = useState(false);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  const fileEnabled = specChecked && rightsChecked;
  const chosenColors = spec.usesColors ? Array.from({ length: colorCount }, (_, i) => colors[i] ?? EMPTY_COLOR) : [];
  const missing =
    kind === "image" && !fileEnabled ? "규격 확인과 권리 확인에 동의해 주세요"
    : kind === "image" && !fileName ? "로고 파일을 선택해 주세요"
    : kind === "text" && !text.trim() ? "문구를 입력해 주세요"
    : chosenColors.some((c) => !c.name) ? "색상을 선택해 주세요"
    : !similarChecked ? "유사 색상 가공 안내에 동의해 주세요"
    : "";

  const pickFile = (picked?: File) => {
    if (!picked || !fileEnabled) return;
    const error = validateUniformFile(picked.name, picked.size);
    setFileError(error ?? "");
    setFile(error ? null : picked);
  };

  const apply = async () => {
    setSaving(true);
    // 저장하지 못하면 파일명만 남기고, 견적함에서 따로 보내도록 안내한다.
    const fileId = kind === "image" && file ? await saveUniformFile(file) : null;
    onApply({
      positionId, kind, sizeId,
      fileName: kind === "image" ? fileName : "",
      ...(fileId ? { fileId } : {}),
      text: kind === "text" ? text.trim() : "",
      fontId,
      colors: chosenColors.map((c) => ({ name: c.name, part: c.part.trim() })),
    });
  };

  const drop = (event: DragEvent) => {
    event.preventDefault();
    pickFile(event.dataTransfer.files[0]);
  };

  const setColor = (index: number, next: Partial<UniformDesign["colors"][number]>) =>
    setColors(Array.from({ length: Math.max(colorCount, colors.length) }, (_, i) => ({ ...(colors[i] ?? EMPTY_COLOR), ...(i === index ? next : {}) })));

  return (
    <section ref={panelRef} tabIndex={-1} className={styles.panel} aria-labelledby="uniform-design-title">
      <header>
        <h2 id="uniform-design-title"><em>3단계</em>{positionName} 디자인 선택</h2>
        <button type="button" onClick={onCancel} aria-label="닫기">✕</button>
      </header>

      <fieldset>
        <legend>새길 내용 <small>로고 파일을 올리거나 문구를 직접 입력합니다</small></legend>
        <div className={styles.choices}>
          {([["image", "이미지 첨부", "로고 파일 업로드 필요"], ["text", "텍스트 입력", "문구 입력 및 폰트 선택 필요"]] as const).map(([value, title, desc]) => (
            <label key={value} className={kind === value ? styles.selected : undefined}>
              <input type="radio" name="uniform-kind" checked={kind === value} onChange={() => setKind(value)} />
              <span><strong>{title}</strong><small>{desc}</small></span>
            </label>
          ))}
        </div>
        <p className={styles.hint}>로고·문구의 저작권 및 상표권에 대한 책임은 주문 고객에게 있습니다. <Link href="/terms" target="_blank">이용약관 보기</Link></p>
      </fieldset>

      {kind === "image" ? (
        <div className={styles.upload}>
          <label className={styles.check}>
            <input type="checkbox" checked={specChecked} onChange={(event) => setSpecChecked(event.target.checked)} />
            <span>
              입고 데이터 규격({UNIFORM_FILE_EXT.join(" · ").toUpperCase()}, {UNIFORM_FILE_MAX_MB}MB 미만, 실제 크기 기준)을 확인했습니다. 확인과 동의 후 파일 선택이 활성화됩니다.
              <small>컬러 CMYK 또는 Pantone · 해상도 300dpi 이상</small>
              <small>타사 브랜드 로고, 캐릭터, 스포츠팀 엠블럼, 공공기관 표장 등은 올릴 수 없습니다.</small>
            </span>
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={rightsChecked} onChange={(event) => setRightsChecked(event.target.checked)} />
            <span>(필수) 사용하는 로고·이미지의 권리를 보유했거나 사용 권한을 확보했으며, 제3자의 상표권·저작권을 침해하지 않음을 확인합니다. 회사는 견적·시안·제작·납품 목적으로 해당 파일을 이용하며, 권리 침해가 확인되거나 이의가 제기되면 제작을 중단하거나 주문을 취소할 수 있습니다.</span>
          </label>
          <div className={styles.drop} data-disabled={!fileEnabled} onDragOver={(event) => event.preventDefault()} onDrop={drop}>
            <p>{fileName || "로고 파일을 선택하거나 끌어다 놓으세요"}</p>
            <label>
              {fileName ? "파일 바꾸기" : "파일 선택"}
              <input
                type="file" disabled={!fileEnabled} accept={UNIFORM_FILE_EXT.map((ext) => `.${ext}`).join(",")}
                onChange={(event) => { pickFile(event.target.files?.[0]); event.target.value = ""; }}
              />
            </label>
          </div>
          {fileError && <p className={styles.error} role="alert">{fileError}</p>}
          <p className={styles.hint}>파일명에 가공 위치를 포함해 주세요. 예: 로고_왼쪽가슴.ai</p>
        </div>
      ) : (
        <div className={styles.textInput}>
          <label>
            새길 문구
            <input type="text" maxLength={UNIFORM_TEXT_MAX} value={text} placeholder={`${UNIFORM_TEXT_MAX}자 이내`} onChange={(event) => setText(event.target.value)} />
          </label>
          <label>
            글꼴
            <select value={fontId} onChange={(event) => setFontId(event.target.value)}>
              {UNIFORM_FONTS.map((font) => <option key={font.id} value={font.id}>{font.name}</option>)}
            </select>
          </label>
          <p style={{ fontFamily: UNIFORM_FONTS.find((f) => f.id === fontId)?.family }}>{text || "문구 미리보기"}</p>
        </div>
      )}

      <fieldset>
        <legend>크기 <small>규격 외 자유 크기 조절은 지원하지 않습니다</small></legend>
        <div className={styles.choices}>
          {spec.sizes.map((size) => (
            <label key={size.id} className={sizeId === size.id ? styles.selected : undefined}>
              <input type="radio" name="uniform-size" checked={sizeId === size.id} onChange={() => setSizeId(size.id)} />
              <span><strong>{size.label}</strong><small>{size.desc}</small></span>
            </label>
          ))}
        </div>
      </fieldset>

      {spec.usesColors && (
        <>
          <fieldset>
            <legend>도수 <small>도수만큼 색상을 지정할 수 있습니다</small></legend>
            <div className={styles.choices}>
              {Array.from({ length: UNIFORM_MAX_COLORS }, (_, i) => i + 1).map((count) => (
                <label key={count} className={colorCount === count ? styles.selected : undefined}>
                  <input type="radio" name="uniform-color-count" checked={colorCount === count} onChange={() => setColorCount(count)} />
                  <span><strong>{count}도</strong><small>색상 {count}가지 지정</small></span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>색상 지정 <small>적용할 부분을 함께 적어 주세요 · 지정 색상은 생산 공정상 근사색으로 마감됩니다</small></legend>
            {chosenColors.map((color, index) => (
              <div key={index} className={styles.colorBox}>
                <p><strong>색상 {index + 1}번</strong> {color.name || "미지정"}</p>
                <div role="radiogroup" aria-label={`색상 ${index + 1}번`}>
                  {UNIFORM_THREAD_COLORS.map((item) => (
                    <button
                      type="button" role="radio" key={item.name} aria-checked={color.name === item.name} aria-label={item.name} title={item.name}
                      onClick={() => setColor(index, { name: item.name })}
                    >
                      <i style={{ background: item.hex }} />
                    </button>
                  ))}
                </div>
                <input type="text" maxLength={40} value={color.part} placeholder="적용 부분 (예: 디자인 전체)" aria-label={`색상 ${index + 1}번 적용 부분`} onChange={(event) => setColor(index, { part: event.target.value })} />
                {!color.name && <p className={styles.error}>색상을 선택해 주세요</p>}
              </div>
            ))}
          </fieldset>
        </>
      )}

      <div className={styles.consent}>
        <label>
          <input type="checkbox" checked={similarChecked} onChange={(event) => setSimilarChecked(event.target.checked)} />
          <span>상품 색상과 가공 색상이 비슷한 경우에도 가공 진행에 동의합니다. 예: 블랙 상품 + 네이비 가공, 화이트 상품 + 베이지 가공</span>
        </label>
      </div>

      <div className={styles.footer}>
        <button type="button" onClick={onCancel}>취소</button>
        <button
          type="button" disabled={!!missing || saving}
          onClick={apply}
        >
          {missing || "이 위치에 적용"}
        </button>
      </div>
    </section>
  );
}
