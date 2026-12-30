import type { CSSProperties } from "react";
import styles from "./PeopleMosaicHero.module.css";

const photos = [
  "gom00788", "gom00642", "gom00528", "gom00593", "gom00749",
  "gom00626", "gom00719", "gom00534", "gom00781", "gom00495",
  "gom00831", "gom00579", "gom00748", "gom00680", "gom00530",
  "gom00939", "gom00872", "gom00960", "gom00788", "gom00642",
];
// 화면의 먼 위치가 번갈아 채워지도록 타일마다 고정된 등장 순서를 둔다.
const desktopOrder = [0, 12, 5, 17, 8, 14, 3, 19, 10, 6, 16, 1, 13, 9, 18, 4, 15, 7, 11, 2];
const mobileOrder = [0, 11, 5, 14, 2, 16, 7, 12, 4, 17, 1, 9, 15, 6, 13, 3, 10, 8];

export default function PeopleMosaicHero({ label, title, intro }: { label: string; title: string; intro: string }) {
  return (
    <div className={styles.hero}>
      <div className={styles.grid} aria-hidden="true">
        {photos.map((photo, index) => (
          <div className={styles.tile} key={`${photo}-${index}`} style={{ "--order": desktopOrder[index], "--mobile-order": mobileOrder[index] ?? 0 } as CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/people-preview/bukseongno-stories/${photo}.webp`} alt="" loading={index < 8 ? "eager" : "lazy"} />
          </div>
        ))}
      </div>
      <div className={styles.shade} />
      <div className={styles.copy}>
        <span className={styles.rule} aria-hidden="true" />
        <p className={styles.eyebrow}>{label}</p>
        <h1>{title}</h1>
        <p className={`${styles.description} whitespace-pre-line`}>{intro}</p>
      </div>
    </div>
  );
}
