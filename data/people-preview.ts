// /people-preview 전용 샘플 데이터. 실제 반영(2단계) 때 관리자 저장본으로 대체한다.

export type RegionWorker = {
  id: string;
  photo: string;
  job: string;
  quote: string;
  spot: string; // 촬영 위치 이름(지도 핀 설명)
  pin: { x: number; y: number }; // 지도 그림 위 위치(%)
  product?: { name: string; href: string };
};

export type RegionEpisode = {
  slug: string;
  vol: number;
  area: string;
  title: string;
  intro: string;
  mapImage: string; // 글자 없는 정사각 일러스트 지도. 가장자리는 잘리므로 핀은 18~82% 안에 둔다
  workers: RegionWorker[];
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
    slug: "seongsu",
    vol: 1,
    area: "성수동",
    title: "성수동에서 일하는 사람들",
    intro: "공장과 공방, 새 가게가 한 골목에 있는 동네. 오늘도 손을 움직이는 사람들을 만났습니다.",
    mapImage: "/people-preview/map-seongsu.svg",
    workers: [
      sample(1, "수제화 장인", "발에 맞는 신발처럼, 몸에 맞는 옷이 오래갑니다.", "수제화 골목", 21, 34),
      sample(2, "목공방 대표", "주머니 위치 하나가 하루의 동선을 바꿔요.", "공방 거리", 46, 52),
      sample(3, "자동차 정비사", "무릎을 많이 꿇으니 신축성부터 봅니다.", "정비소 길", 78, 30),
      sample(4, "인테리어 시공", "먼지 많은 현장일수록 잘 털리는 옷이 좋아요.", "연무장길", 67, 68),
      sample(5, "카페 로스터", "앞치마 안쪽 옷도 편해야 오래 서 있죠.", "서울숲 입구", 18, 72),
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

// 최신 편이 앞에 오지 않아도 vol 기준으로 정렬해 쓴다.
export const EPISODES_BY_VOL = [...REGION_EPISODES].sort((a, b) => a.vol - b.vol);
export const LATEST_EPISODE = EPISODES_BY_VOL[EPISODES_BY_VOL.length - 1];

export const volLabel = (vol: number) => `VOL.${String(vol).padStart(2, "0")}`;