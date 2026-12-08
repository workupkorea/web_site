// /people-preview 전용 샘플 데이터. 실제 반영(2단계) 때 관리자 저장본으로 대체한다.

// 모형 간판 위에 얹는 글자. 위치·크기는 그림 대비 %, skew는 간판 기울기(도)
export type SceneSign = {
  text: string;
  x: number;
  y: number;
  size: number;
  skew: number;
  color: string;
  vertical?: boolean;
};

export type RegionWorker = {
  id: string;
  photo: string;
  job: string;
  quote: string;
  spot: string; // 촬영 위치 이름(지도 핀 설명)
  pin: { x: number; y: number }; // 지도 그림 위 위치(%)
  product?: { name: string; href: string };
  scene?: string; // 가게 근접 모형(글자 없는 정사각). 있으면 지도 자리에 크게 보여준다
  signs?: SceneSign[];
};

export type RegionEpisode = {
  slug: string;
  vol: number;
  area: string;
  title: string;
  intro: string;
  mapImage: string; // 글자 없는 정사각 일러스트 지도. 가장자리는 잘리므로 핀은 18~82% 안에 둔다
  workers: RegionWorker[];
  zoom?: number; // 자동 이동 확대 배율
};

// 인스타 게시물·릴스 주소 → 공식 임베드 주소. 형식이 아니면 null.
export function toEmbedUrl(url: string): string | null {
  const m = url.trim().match(/^https?:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/);
  if (!m) return null;
  const type = m[1] === "reels" ? "reel" : m[1];
  return `https://www.instagram.com/${type}/${m[2]}/embed/`;
}

export type FeedPost = {
  handle: string; // 인스타 계정 ID
  url: string; // 게시물·릴스 주소
  ratio: number; // 게시물의 세로/가로 비율(3:4 사진은 4/3)
  field?: string; // 분야(캠퍼, 패션 등). 확인된 것만 입력
};

const sortKey = (p: FeedPost) => p.handle.replace(/^[._]+/, "");

// 영상 페이지 기본 피드. 계정 ID 알파벳 순으로 보여준다.
export const PREVIEW_FEED: FeedPost[] = [
  { handle: "_sills_in_style_", ratio: 4 / 3, url: "https://www.instagram.com/p/Dfi7zrRFDb7/" },
  { handle: "bitnabro.clean", ratio: 5 / 4, url: "https://www.instagram.com/p/Dfo9lGJT0wt/" },
  { handle: "hold_ma_breath", ratio: 4 / 3, url: "https://www.instagram.com/p/DfqSPeLH6w4/" },
  { handle: "eumml6353", ratio: 5 / 4, url: "https://www.instagram.com/p/DfyBEu-R8sm/" },
  { handle: "maru._.camping", ratio: 4 / 3, url: "https://www.instagram.com/p/DfzJRDDknvO/" },
  { handle: "u_seri", ratio: 5 / 4, url: "https://www.instagram.com/p/DfrzVKTgVdy/" },
  { handle: "setea.zip", ratio: 5 / 4, url: "https://www.instagram.com/p/Dfw0M-fkkcS/" },
  { handle: "toryne_camping", ratio: 4 / 3, url: "https://www.instagram.com/p/Df6uqs7o_Gp/" },
  { handle: "photo_camper_", ratio: 4 / 3, url: "https://www.instagram.com/p/Df-vDZDk-vp/" },
  { handle: "_moon_ping", ratio: 4 / 3, url: "https://www.instagram.com/p/Df-s4OlE0R_/" },
].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));

const sample = (n: number, job: string, quote: string, spot: string, x: number, y: number): RegionWorker => ({
  id: `w${n}`,
  photo: `/people-preview/worker-${((n - 1) % 3) + 1}.svg`,
  job,
  quote,
  spot,
  pin: { x, y },
  product: { name: "착용 제품 (샘플)", href: "/products" },
});

export const REGION_EPISODES: RegionEpisode[] = [
  {
    slug: "bukseongno",
    vol: 1,
    area: "대구 북성로",
    title: "북성로 공구골목에서 일하는 사람들",
    intro: "오래된 목조 상가에 공구가 빼곡한 골목. 오늘도 손을 움직이는 사람들을 만났습니다.",
    mapImage: "/people-preview/map-bukseongno-v2.webp",
    workers: [
      sample(1, "공구상 대표", "주머니 위치 하나가 하루의 동선을 바꿔요.", "공구 상가", 24, 63),
      sample(2, "철공 기술자", "불티가 튀는 자리라 원단부터 확인합니다.", "철공 작업장", 45, 50),
      sample(3, "철물점 사장", "하루 종일 앉았다 일어나니 신축성부터 봅니다.", "철물 골목", 73, 30),
      sample(4, "배관 자재상", "먼지 많은 일일수록 잘 털리는 옷이 좋아요.", "자재 골목", 33, 30),
      sample(5, "배달 기사", "짐을 싣고 내리려면 어깨가 편해야 해요.", "큰길", 74, 71),
    ],
  },
  // 편 이동 확인용 샘플
  {
    slug: "mullae",
    vol: 2,
    area: "문래동",
    title: "문래동에서 일하는 사람들",
    intro: "쇳소리가 나는 골목에서 하루를 여는 사람들을 만났습니다.",
    mapImage: "/people-preview/map-mullae.svg",
    workers: [
      sample(1, "금속 가공", "불티가 튀는 자리라 원단부터 확인합니다.", "철공 골목", 26, 44),
      sample(2, "용접사", "팔을 들어도 당기지 않아야 해요.", "공업사 거리", 66, 28),
      sample(3, "설비 기사", "수납이 많으면 사다리를 덜 오르내립니다.", "문래역 방향", 77, 70),
    ],
  },
];

// 아래 순서 = BUKSEONGNO_REAL.workers 순서
const BUKSEONGNO_SCENES: { file: string; signs: SceneSign[] }[] = [
  { file: "gyeongmun", signs: [{ text: "경문보링", x: 63.1, y: 40.6, size: 2.6, skew: -28, color: "#fff" }] },
  { file: "gyeongwoo", signs: [{ text: "경우기계상사", x: 59.1, y: 22.9, size: 5.7, skew: 19.9, color: "#26262b" }] },
  {
    file: "daeryang-v2",
    signs: [
      { text: "대량아이앤에스", x: 44.1, y: 21.1, size: 7, skew: -14.8, color: "#d8574a" },
      { text: "대량아이앤에스", x: 15.1, y: 66, size: 3.1, skew: -27, color: "#d8574a", vertical: true },
      { text: "대량아이앤에스", x: 79.9, y: 49, size: 2.9, skew: 6, color: "#d8574a", vertical: true },
    ],
  },
  {
    file: "seonil-v2",
    signs: [
      { text: "선일포금", x: 65.6, y: 44.6, size: 5, skew: -9.1, color: "#1f2a5c" },
      { text: "선일포금", x: 92.8, y: 45, size: 2.4, skew: 10, color: "#1f2a5c", vertical: true },
    ],
  },
  { file: "okcheon", signs: [{ text: "옥천정밀기어", x: 50.7, y: 23.2, size: 5, skew: -21, color: "#1d63a8" }] },
];

// 북성로 실제 촬영지 시안(?v=real). 핀은 실제 좌표 기준이며 직업·멘트는 확정 전 임시값.
// 성함·연락처는 공개 동의 전이라 넣지 않는다.
export const BUKSEONGNO_REAL: RegionEpisode = {
  ...REGION_EPISODES[0],
  mapImage: "/people-preview/map-bukseongno-realistic.webp",
  zoom: 2.4,
  workers: [
    sample(1, "보링 가공", "불티가 튀는 자리라 원단부터 확인합니다.", "경문보링", 16, 61),
    sample(2, "기계 상사", "주머니 위치 하나가 하루의 동선을 바꿔요.", "경우기계상사", 36, 50),
    sample(3, "산업 자재", "먼지 많은 일일수록 잘 털리는 옷이 좋아요.", "대량아이앤에스", 69, 40),
    sample(4, "포금 소재", "하루 종일 앉았다 일어나니 신축성부터 봅니다.", "선일포금", 66, 32),
    sample(5, "기어 제작", "팔을 들어도 당기지 않아야 해요.", "옥천정밀기어", 79, 37),
  ].map((w, i) => ({
    ...w,
    scene: `/people-preview/shop-${BUKSEONGNO_SCENES[i].file}.webp`,
    signs: BUKSEONGNO_SCENES[i].signs,
  })),
};

// 최신 편이 앞에 오지 않아도 vol 기준으로 정렬해 쓴다.
export const EPISODES_BY_VOL = [...REGION_EPISODES].sort((a, b) => a.vol - b.vol);
export const LATEST_EPISODE = EPISODES_BY_VOL[EPISODES_BY_VOL.length - 1];

export const volLabel = (vol: number) => `VOL.${String(vol).padStart(2, "0")}`;
