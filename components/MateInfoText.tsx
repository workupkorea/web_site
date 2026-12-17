import type { ReactNode } from "react";

/** 제품 설명의 간단한 서식: "## 제목", "- 목록", "**굵게**". 그 외는 그대로 줄바꿈해 보여 준다. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={index}>{part.slice(2, -2)}</strong> : part);
}

export default function MateInfoText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`break-words ${className}`}>
      {text.split("\n").map((line, index) => {
        if (line.startsWith("## ")) return <p key={index} className="mt-2 text-base font-extrabold leading-snug text-[#26221d]">{inline(line.slice(3))}</p>;
        if (line.startsWith("- ")) return <p key={index} className="pl-4 -indent-3 before:mr-1 before:content-['•']">{inline(line.slice(2))}</p>;
        return <p key={index} className="min-h-[1em]">{inline(line)}</p>;
      })}
    </div>
  );
}
