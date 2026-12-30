// 일하는 사람들(/people) — 지역별 "편"으로 이어지는 시리즈.
// 글·사진은 관리자(/admin/main/contents?tab=people) 저장본(site_settings.people_street)이 우선, 없으면 아래 기본값.
// 지도는 편마다 코드로 넣는다. 편 id 가 STREET_MAP_IDS 에 있으면 지도 화면, 없으면 사진·글 화면으로 보인다.
// 인물의 pin 은 그 지도의 핀 번호(북성로는 BUKSEONGNO_REAL.workers 순서)라 관리자에서 바꾸지 않는다.

export type StreetPhoto = { url: string; hideOnMobile: boolean };
export type StreetStory = {
  id: string;
  pin?: number;
  spot: string;
  person: string;
  title: string;
  copy: string;
  photos: StreetPhoto[];
};
export type StreetEpisode = {
  id: string;
  vol: number;
  area: string;
  title: string;
  intro: string;
  published: boolean;
  stories: StreetStory[];
};
export type StreetConfig = { episodes?: StreetEpisode[] };

export const STREET_SECTION = "people_street";
export const STREET_MAP_IDS = new Set(["bukseongno"]);

export const volNumber = (vol: number) => String(vol).padStart(2, "0");
export const episodeLabel = (e: Pick<StreetEpisode, "vol" | "area">) => `STREET PROJECT ${volNumber(e.vol)}. ${e.area}`;
export const episodeSlug = (vol: number) => `vol-${vol}`;

// 가로 사진은 모바일의 세로 화면에서 인물이 잘리므로 첫 장만 모바일에서 숨긴다.
const photos = (...names: string[]): StreetPhoto[] =>
  names.map((name, i) => ({ url: `/people-preview/bukseongno-stories/${name}.webp`, hideOnMobile: i === 0 }));

export const BUKSEONGNO_EPISODE: StreetEpisode = {
  id: "bukseongno",
  vol: 1,
  area: "대구 북성로",
  title: "일하는 사람은 멋있다.",
  intro: "대구 북성로에서 자신의 자리를 지켜온 사람들.\n그들의 일과 일터를 기록합니다.",
  published: true,
  stories: [
    { id: "seonil", pin: 3, spot: "선일포금", person: "김학찬", title: "일하는 사람의 얼굴", copy: "작업장 안의 작은 움직임에도 하루의 무게가 담겨 있다. 우리는 그 자연스러운 순간을 기록한다.", photos: photos("gom00642", "gom00626", "gom00680") },
    { id: "gyeongmun", pin: 0, spot: "경문보링", person: "이병문", title: "손에 남은 기술", copy: "세월의 흔적이 남은 공구와 작업대. 오래 이어온 일에는 말보다 선명한 이야기가 있다.", photos: photos("gom00749", "gom00719", "gom00748") },
    { id: "okcheon", pin: 4, spot: "옥천정밀기어", person: "권영옥", title: "오래 지켜온 일의 자리", copy: "낡은 기계와 익숙한 손길이 함께 있는 작업장. 북성로의 시간은 이곳에서 오늘도 천천히 흐른다.", photos: photos("gom00593", "gom00534", "gom00579") },
    { id: "gyeongwoo", pin: 1, spot: "경우기계상사", person: "김욱동", title: "북성로에서 이어온 하루", copy: "가게를 채운 기계와 부품 사이에서 자신의 자리를 지켜온 사람. 그 일상의 모습이 북성로를 만든다.", photos: photos("gom00788", "gom00781", "gom00831") },
    { id: "daeryang", pin: 2, spot: "대량아이앤에스", person: "최우석", title: "손끝에 쌓인 시간", copy: "매일 같은 자리에서 도구를 다루고, 오늘의 일을 이어간다. 반복되는 하루 속에 자신만의 기술이 쌓인다.", photos: photos("gom00528", "gom00495", "gom00530") },
  ],
};

// 관리자용: 저장본이 없으면 1편 기본값. 빠진 값만 채우고 VOL 순으로 정렬한다.
export function normalizeEpisodes(config: StreetConfig | null | undefined): StreetEpisode[] {
  const saved = Array.isArray(config?.episodes) ? config.episodes.filter((e) => e?.id) : [];
  const list = saved.length ? saved : [BUKSEONGNO_EPISODE];
  return list
    .map((e) => ({ ...e, stories: (e.stories ?? []).map((s) => ({ ...s, photos: (s.photos ?? []).filter((p) => p?.url) })) }))
    .sort((a, b) => a.vol - b.vol);
}

// 고객용: 공개한 편만, 사진이 있는 인물만. 보여줄 인물이 없는 편은 숨긴다.
export function publishedEpisodes(config: StreetConfig | null | undefined): StreetEpisode[] {
  return normalizeEpisodes(config)
    .filter((e) => e.published)
    .map((e) => ({ ...e, stories: e.stories.filter((s) => s.photos.length) }))
    .filter((e) => e.stories.length);
}
