// 안전화 가이드 초기 데이터 — 기존 인쇄물(WORKUP_안전화가이드_A3x4_261215.pdf)의 50개 모델·용어·소재 스펙.
// 관리자가 /admin/shoe-guide 에서 처음 저장하기 전까지만 기본값으로 쓰이고, 저장 이후에는 DB 저장본이 우선한다.
import type { GlossarySection, ShoeItem, SpecBox } from "./shoe-guide";

export const SEED_ITEMS: ShoeItem[] = [
 {
  "id": "s01",
  "brand": "SAFETY JOGGER",
  "model": "유콘",
  "price": 37800,
  "sizes": "230~300",
  "grade": "경작업용",
  "inch": 4,
  "closure": "슬립온",
  "material": "플라스틱캡 · 케블라",
  "tags": [
   "[SRC] 미끄럼방지",
   "메탈프리"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s01.jpg",
  "hidden": false
 },
 {
  "id": "s02",
  "brand": "SAFETY JOGGER",
  "model": "데저트",
  "price": 43900,
  "sizes": "230~300",
  "grade": "경작업용",
  "inch": 4,
  "closure": "크록스",
  "material": "플라스틱캡 · 없음",
  "tags": [
   "[SRC] 미끄럼방지",
   "[ESD] 정전기인증"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s02.jpg",
  "hidden": false
 },
 {
  "id": "s03",
  "brand": "VENTURA",
  "model": "VT-001",
  "price": 38800,
  "sizes": "230~300",
  "grade": "경작업용",
  "inch": 4,
  "closure": "끈",
  "material": "스틸캡 · 케블라",
  "tags": [
   "고탄성 니트 갑피",
   "고무창"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s03.jpg",
  "hidden": false
 },
 {
  "id": "s04",
  "brand": "MUNDO",
  "model": "MD-004",
  "price": 34900,
  "sizes": "230~300",
  "grade": "경작업용",
  "inch": 4,
  "closure": "끈",
  "material": "스틸캡 · 케블라",
  "tags": [
   "가죽·메쉬 복합"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s04.jpg",
  "hidden": false
 },
 {
  "id": "s05",
  "brand": "VENTURA",
  "model": "MD-403",
  "price": 35900,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "끈",
  "material": "스틸캡 · 케블라",
  "tags": [
   "가죽·메쉬 복합"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s05.jpg",
  "hidden": false
 },
 {
  "id": "s06",
  "brand": "MUNDO",
  "model": "MD-402W",
  "price": 35900,
  "sizes": "230~300",
  "grade": "경작업용",
  "inch": 4,
  "closure": "끈",
  "material": "스틸캡 · 케블라",
  "tags": [
   "방한화"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s06.jpg",
  "hidden": false
 },
 {
  "id": "s07",
  "brand": "SAFETY JOGGER",
  "model": "고비EH",
  "price": 58800,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "끈",
  "material": "플라스틱캡 · 케블라",
  "tags": [
   "[절연] 절연인증(EH)",
   "[SRC] 미끄럼방지"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s07.jpg",
  "hidden": false
 },
 {
  "id": "s08",
  "brand": "VENTURA",
  "model": "VT-011",
  "price": 46800,
  "sizes": "230~300",
  "grade": "경작업용",
  "inch": 4,
  "closure": "다이얼",
  "material": "플라스틱캡 · 케블라",
  "tags": [
   "메탈프리",
   "[논슬립] 미끄럼방지"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s08.jpg",
  "hidden": false
 },
 {
  "id": "s09",
  "brand": "VENTURA",
  "model": "VT-501",
  "price": 48900,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "슬립온",
  "material": "스틸캡 · 케블라",
  "tags": [
   "스웨이드 소가죽"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s09.jpg",
  "hidden": false
 },
 {
  "id": "s10",
  "brand": "VENTURA",
  "model": "VT-402D",
  "price": 54500,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "다이얼",
  "material": "스틸캡 · 케블라",
  "tags": [
   "소가죽+메쉬"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s10.jpg",
  "hidden": false
 },
 {
  "id": "s11",
  "brand": "VENTURA",
  "model": "VT-005",
  "price": 53900,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "다이얼",
  "material": "스틸캡 · 케블라",
  "tags": [
   "가죽·메쉬 복합"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s11.jpg",
  "hidden": false
 },
 {
  "id": "s12",
  "brand": "VENTURA",
  "model": "VT-011W",
  "price": 48900,
  "sizes": "230~300",
  "grade": "경작업용",
  "inch": 4,
  "closure": "다이얼",
  "material": "플라스틱캡 · 케블라",
  "tags": [
   "방한화",
   "메탈프리",
   "[논슬립] 미끄럼방지"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s12.jpg",
  "hidden": false
 },
 {
  "id": "s13",
  "brand": "VENTURA",
  "model": "VT-501W",
  "price": 49800,
  "sizes": "230~290",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "슬립온",
  "material": "스틸캡 · 케블라",
  "tags": [
   "방한화"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s13.jpg",
  "hidden": false
 },
 {
  "id": "s14",
  "brand": "VENTURA",
  "model": "VT-006W",
  "price": 51900,
  "sizes": "230~300",
  "grade": "경작업용",
  "inch": 4,
  "closure": "다이얼",
  "material": "스틸캡 · 케블라",
  "tags": [
   "방한화"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s14.jpg",
  "hidden": false
 },
 {
  "id": "s15",
  "brand": "VOWZ",
  "model": "VZ-502",
  "price": 43800,
  "sizes": "235~295",
  "grade": "보통작업용",
  "inch": 5,
  "closure": "끈",
  "material": "스틸캡 · 철판",
  "tags": [
   "[논슬립] 세제1등급"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s15.jpg",
  "hidden": false
 },
 {
  "id": "s16",
  "brand": "VOWZ",
  "model": "VZ-502D",
  "price": 49300,
  "sizes": "235~295",
  "grade": "보통작업용",
  "inch": 5,
  "closure": "다이얼",
  "material": "스틸캡 · 철판",
  "tags": [
   "[논슬립] 세제1등급"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s16.jpg",
  "hidden": false
 },
 {
  "id": "s17",
  "brand": "SAFETY JOGGER",
  "model": "베스트보이",
  "price": 35800,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "끈",
  "material": "스틸캡 · 철판",
  "tags": [
   "[SRC] 미끄럼방지",
   "[ESD] 정전기"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s17.jpg",
  "hidden": false
 },
 {
  "id": "s18",
  "brand": "MUNDO",
  "model": "MD-005",
  "price": 35900,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "끈",
  "material": "스틸캡 · 케블라",
  "tags": [
   "[논슬립] 미끄럼방지"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s18.jpg",
  "hidden": false
 },
 {
  "id": "s19",
  "brand": "MUNDO",
  "model": "MD-602W",
  "price": 36900,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "끈",
  "material": "스틸캡 · 케블라",
  "tags": [
   "방한화"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s19.jpg",
  "hidden": false
 },
 {
  "id": "s20",
  "brand": "VENTURA",
  "model": "VT-701",
  "price": 54500,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "슬립온",
  "material": "스틸캡 · 케블라",
  "tags": [
   "스웨이드 소가죽"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s20.jpg",
  "hidden": false
 },
 {
  "id": "s21",
  "brand": "VENTURA",
  "model": "VT-061",
  "price": 54900,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "다이얼",
  "material": "스틸캡 · 케블라",
  "tags": [
   "가죽·메쉬 복합"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s21.jpg",
  "hidden": false
 },
 {
  "id": "s22",
  "brand": "VENTURA",
  "model": "VT-502D",
  "price": 58500,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "다이얼",
  "material": "스틸캡 · 케블라",
  "tags": [
   "소가죽+메쉬",
   "안정적 발목 지지"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s22.jpg",
  "hidden": false
 },
 {
  "id": "s23",
  "brand": "VENTURA",
  "model": "VT-502PF",
  "price": 58800,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "다이얼",
  "material": "스틸캡 · 케블라",
  "tags": [
   "[WR] 완전방수(멤브레인)"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s23.jpg",
  "hidden": false
 },
 {
  "id": "s24",
  "brand": "SAFETY JOGGER",
  "model": "헤라클레스",
  "price": 27900,
  "sizes": "240~290",
  "grade": "보통작업용",
  "inch": 7,
  "closure": "안전장화",
  "material": "스틸캡 · 철판",
  "tags": [
   "[WR] 완전방수",
   "[SRC] 미끄럼방지"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s24.jpg",
  "hidden": false
 },
 {
  "id": "s25",
  "brand": "SAFETY JOGGER",
  "model": "잭맨",
  "price": 65500,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "부츠",
  "material": "플라스틱캡 · 케블라",
  "tags": [
   "[SRC] 미끄럼방지",
   "[ESD] 정전기인증",
   "메탈프리"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s25.jpg",
  "hidden": false
 },
 {
  "id": "s26",
  "brand": "GRBD",
  "model": "GS-401",
  "price": 69000,
  "sizes": "240~290",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "다이얼",
  "material": "스틸캡 · 케블라",
  "tags": [
   "[논슬립] 미끄럼방지"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s26.jpg",
  "hidden": false
 },
 {
  "id": "s27",
  "brand": "SAFETY JOGGER",
  "model": "샌디LOW",
  "price": 74900,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "다이얼",
  "material": "플라스틱캡 · 케블라",
  "tags": [
   "[SRC] 미끄럼방지",
   "[ESD] 정전기",
   "메탈프리"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s27.jpg",
  "hidden": false
 },
 {
  "id": "s28",
  "brand": "HESTY",
  "model": "FOUR1",
  "price": 85800,
  "sizes": "235~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "다이얼",
  "material": "플라스틱캡 · 방검지",
  "tags": [
   "[논슬립] 미끄럼방지",
   "메탈프리"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s28.jpg",
  "hidden": false
 },
 {
  "id": "s29",
  "brand": "SAFETY JOGGER",
  "model": "샌디MID",
  "price": 77900,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 5,
  "closure": "다이얼",
  "material": "플라스틱캡 · 케블라",
  "tags": [
   "[SRC] 미끄럼방지",
   "[ESD] 정전기",
   "메탈프리"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s29.jpg",
  "hidden": false
 },
 {
  "id": "s30",
  "brand": "GRBD",
  "model": "GS-501",
  "price": 72000,
  "sizes": "240~290",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "다이얼",
  "material": "스틸캡 · 케블라",
  "tags": [
   "[논슬립] 미끄럼방지"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s30.jpg",
  "hidden": false
 },
 {
  "id": "s31",
  "brand": "DEWALT",
  "model": "가온",
  "price": 77000,
  "sizes": "245~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "끈",
  "material": "스틸캡 · 케블라",
  "tags": [
   "WR 생활방수",
   "천연가죽 갑피"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s31.jpg",
  "hidden": false
 },
 {
  "id": "s32",
  "brand": "SAFETY JOGGER",
  "model": "아사마MID",
  "price": 79800,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "다이얼",
  "material": "플라스틱캡 · 케블라",
  "tags": [
   "[SRC] 미끄럼방지",
   "[ESD] 정전기인증"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s32.jpg",
  "hidden": false
 },
 {
  "id": "s33",
  "brand": "HESTY",
  "model": "SIX1",
  "price": 86900,
  "sizes": "235~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "다이얼",
  "material": "플라스틱캡 · 방검지",
  "tags": [
   "[논슬립] 미끄럼방지",
   "메탈프리",
   "소프트PU 인솔"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s33.jpg",
  "hidden": false
 },
 {
  "id": "s34",
  "brand": "HESTY",
  "model": "SIX3",
  "price": 86900,
  "sizes": "235~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "다이얼",
  "material": "플라스틱캡 · 방검지",
  "tags": [
   "[논슬립] 미끄럼방지",
   "메탈프리",
   "가죽·메쉬 복합"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s34.jpg",
  "hidden": false
 },
 {
  "id": "s35",
  "brand": "DEWALT",
  "model": "오클랜드4",
  "price": 92000,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "끈",
  "material": "스틸캡 · 케블라",
  "tags": [
   "EVA·고무창"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s35.jpg",
  "hidden": false
 },
 {
  "id": "s36",
  "brand": "DEWALT",
  "model": "프로라이트4",
  "price": 107000,
  "sizes": "245~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "끈",
  "material": "알루미늄캡 · 케블라",
  "tags": [
   "천연가죽 갑피",
   "EVA·고무창"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s36.jpg",
  "hidden": false
 },
 {
  "id": "s37",
  "brand": "DEWALT",
  "model": "제네바4",
  "price": 116000,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "다이얼",
  "material": "스틸캡 · 케블라",
  "tags": [
   "보아 다이얼",
   "Action Nubuck 가죽",
   "EVA·고무창"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s37.jpg",
  "hidden": false
 },
 {
  "id": "s38",
  "brand": "DEWALT",
  "model": "크립톤",
  "price": 97000,
  "sizes": "230~300",
  "grade": "보통작업용",
  "inch": 4,
  "closure": "다이얼",
  "material": "스틸캡 · 케블라",
  "tags": [
   "경량작업화"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s38.jpg",
  "hidden": false
 },
 {
  "id": "s39",
  "brand": "UNIKHAN",
  "model": "UK-G36",
  "price": 90000,
  "sizes": "240~290",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "끈+지퍼",
  "material": "플라스틱캡 · 방검지",
  "tags": [
   "[WR] 완전방수",
   "[논슬립] 미끄럼방지",
   "메탈프리"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s39.jpg",
  "hidden": false
 },
 {
  "id": "s40",
  "brand": "DEWALT",
  "model": "오클랜드2",
  "price": 94000,
  "sizes": "240~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "끈",
  "material": "스틸캡 · 케블라",
  "tags": [
   "경량 synthetic 갑피",
   "EVA·고무창"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s40.jpg",
  "hidden": false
 },
 {
  "id": "s41",
  "brand": "UNIKHAN",
  "model": "UK-G26",
  "price": 98000,
  "sizes": "240~270",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "끈+지퍼",
  "material": "플라스틱캡 · 방검지",
  "tags": [
   "[WR] 완전방수",
   "[논슬립] 미끄럼방지",
   "메탈프리"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s41.jpg",
  "hidden": false
 },
 {
  "id": "s42",
  "brand": "DEWALT",
  "model": "라돈2",
  "price": 100000,
  "sizes": "245~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "끈",
  "material": "스틸캡 · 케블라",
  "tags": [
   "천연가죽 갑피",
   "내구성 강화 통고무창"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s42.jpg",
  "hidden": false
 },
 {
  "id": "s43",
  "brand": "UNIKHAN",
  "model": "UG-39",
  "price": 108000,
  "sizes": "240~290",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "다이얼",
  "material": "토캡 스틸 내답판 방검지",
  "tags": [
   "[WR] 완전방수",
   "[논슬립] 미끄럼방지"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s43.jpg",
  "hidden": false
 },
 {
  "id": "s44",
  "brand": "DEWALT",
  "model": "프로라이트6",
  "price": 110000,
  "sizes": "245~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "끈",
  "material": "알루미늄캡 · 케블라",
  "tags": [
   "천연가죽 갑피",
   "발목 지지 강화"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s44.jpg",
  "hidden": false
 },
 {
  "id": "s45",
  "brand": "DEWALT",
  "model": "제네바5",
  "price": 119000,
  "sizes": "245~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "다이얼",
  "material": "스틸캡 · 케블라",
  "tags": [
   "Action Nubuck 가죽",
   "EVA·고무창"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s45.jpg",
  "hidden": false
 },
 {
  "id": "s46",
  "brand": "UNIKHAN",
  "model": "UG-38",
  "price": 125000,
  "sizes": "240~290",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "다이얼",
  "material": "스틸캡 · 방검지",
  "tags": [
   "[WR] 완전방수",
   "[논슬립] 미끄럼방지"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s46.jpg",
  "hidden": false
 },
 {
  "id": "s47",
  "brand": "DEWALT",
  "model": "핸더슨6",
  "price": 140000,
  "sizes": "245~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "끈",
  "material": "알루미늄캡 · 케블라",
  "tags": [
   "[WR] 완전방수",
   "천연가죽 갑피"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s47.jpg",
  "hidden": false
 },
 {
  "id": "s48",
  "brand": "DEWALT",
  "model": "톨레도",
  "price": 155000,
  "sizes": "245~300",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "끈",
  "material": "스틸캡 · 케블라",
  "tags": [
   "[절연] 절연인증",
   "[WR] 완전방수",
   "Action Nubuck 가죽"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s48.jpg",
  "hidden": false
 },
 {
  "id": "s49",
  "brand": "UNIKHAN",
  "model": "ET-G601",
  "price": 215000,
  "sizes": "240~270",
  "grade": "보통작업용",
  "inch": 6,
  "closure": "다이얼",
  "material": "스틸캡 · 방검지",
  "tags": [
   "[고어텍스]엑스트라가드",
   "[WR] 완전방수"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s49.jpg",
  "hidden": false
 },
 {
  "id": "s50",
  "brand": "SAFETY JOGGER",
  "model": "노르딕",
  "price": 114000,
  "sizes": "240~290",
  "grade": "보통작업용",
  "inch": 7,
  "closure": "안전부츠",
  "material": "스틸캡 · 케블라",
  "tags": [
   "[WR] 완전방수",
   "[SRC] 미끄럼방지",
   "방한화"
  ],
  "image": "https://images.workupkorea.com/shoe-guide/seed-s50.jpg",
  "hidden": false
 }
];

export const SEED_GLOSSARY: GlossarySection[] = [
 {
  "no": "1",
  "title": "부위별 명칭",
  "sub": "",
  "rows": [
   {
    "term": "토우캡 (선심)",
    "easy": "무거운 물건이 발에 떨어져도 다치지 않게 발가락에 씌워둔 단단한 '발가락 헬멧'입니다.",
    "meaning": "무거운 물건이 떨어졌을 때 발가락이 으깨지지 않도록 지켜주는 보호 캡입니다."
   },
   {
    "term": "내답판 (방검창)",
    "easy": "뾰족한 못을 밟아도 발을 찔리지 않게 막아주는 발바닥 '철방패'입니다.",
    "meaning": "현장에서 못이나 날카로운 유리를 밟아도 발바닥을 뚫고 들어오지 못하게 막아주는 보호 창입니다."
   },
   {
    "term": "갑피 (Upper)",
    "easy": "신발이 입고 있는 '겉옷'입니다. 가죽인지 천인지에 따라 쾌적함과 용도가 달라집니다.",
    "meaning": "신발의 지붕이자 발등을 덮는 겉감입니다. 소재에 따라 통기성과 방수 기능이 결정됩니다."
   },
   {
    "term": "아웃솔 (겉창)",
    "easy": "미끄럼을 방지하고 바닥을 꽉 잡아주는 '자동차 타이어' 역할을 합니다.",
    "meaning": "땅바닥과 직접 닿는 가장 바깥쪽 밑창으로 미끄럼을 방지합니다."
   },
   {
    "term": "미드솔 (중창)",
    "easy": "발이 덜 피곤하도록 충격을 흡수해 주는 '마시멜로 쿠션' 역할을 합니다.",
    "meaning": "발바닥과 아웃솔 사이에 들어가는 층으로 걸을 때 푹신함을 제공합니다."
   },
   {
    "term": "인솔 (깔창)",
    "easy": "땀을 흡수하고 발의 피로를 줄여주는 '기본 깔창'입니다.",
    "meaning": "신발 안에서 발이 직접 닿는 깔창입니다."
   }
  ]
 },
 {
  "no": "2",
  "title": "사용 재질",
  "sub": "",
  "rows": [
   {
    "term": "스틸 (강철)",
    "easy": "무겁고 겨울에 발이 시릴 수 있지만 가장 확실하고 튼튼한 '무쇠 헬멧(방패)'입니다.",
    "meaning": "가장 전통적이고 튼튼한 강철 소재로 충격에 매우 강합니다."
   },
   {
    "term": "알루미늄",
    "easy": "철보다는 가벼운 금속으로 만들어진 '가벼운 헬멧'입니다.",
    "meaning": "스틸과 유사한 강도를 지니면서도 무게가 더 가벼운 경량 금속 소재입니다."
   },
   {
    "term": "컴포지트",
    "easy": "쇠가 아니라서 가볍고 겨울에 발이 덜 시린 '플라스틱 헬멧'입니다. (메탈프리)",
    "meaning": "금속이 아닌 플라스틱/유리섬유 소재입니다. 가볍고 단열성이 뛰어나며 금속탐지기에 걸리지 않습니다."
   },
   {
    "term": "케블라",
    "easy": "운동화처럼 부드럽게 구부러지면서도 뾰족한 못은 뚫지 못하는 '천 방패'입니다.",
    "meaning": "방탄조끼를 만드는 특수 섬유 소재로 유연하면서도 관통을 방지합니다."
   },
   {
    "term": "EVA",
    "easy": "발이 아프지 않게 충격을 푹신하게 흡수해 주는 가벼운 '마시멜로' 같은 소재입니다.",
    "meaning": "가볍고 충격 흡수력이 뛰어난 스펀지 형태의 쿠션 소재입니다."
   },
   {
    "term": "TPU",
    "easy": "신발이 잘 닳지 않고 튼튼하게 모양을 유지하도록 돕는 '젤리 케이스' 같은 소재입니다.",
    "meaning": "고무의 탄성과 플라스틱의 내구성을 모두 갖춘 튼튼한 소재로 형태 변형이 적습니다."
   },
   {
    "term": "특수 고무",
    "easy": "뜨거운 곳이나 기름진 바닥에서도 안 미끄러지게 꽉 잡아주는 튼튼한 타이어 소재입니다.",
    "meaning": "열과 마모에 강하며 미끄러움을 잘 잡아주는 바닥재입니다."
   },
   {
    "term": "천연 소가죽",
    "easy": "불꽃이 튀어도 잘 타지 않아서 용접 작업이나 아주 험한 현장에 추천합니다.",
    "meaning": "질기고 내구성이 뛰어나며 열과 불꽃에 강한 천연 가죽 소재입니다."
   },
   {
    "term": "메쉬 / 플라이니트",
    "easy": "바람이 잘 통하고 가벼워서 실내나 가벼운 물류 현장에서 쾌적하게 신기 좋습니다.",
    "meaning": "통기성이 우수한 섬유 조직으로 가볍고 쾌적한 착용감을 제공합니다."
   }
  ]
 },
 {
  "no": "3",
  "title": "국내 인증",
  "sub": "KCs",
  "rows": [
   {
    "term": "경작업용",
    "easy": "가벼운 물건만 취급하는 곳에서 신는 가장 기본적인 안전화입니다.",
    "meaning": "식당이나 가벼운 물류창고 등 경량물이 떨어질 위험이 있는 곳에 적합한 안전화 등급입니다."
   },
   {
    "term": "보통작업용",
    "easy": "현장에서 가장 흔하게 많이 신는 표준 안전화입니다.",
    "meaning": "일반적인 건설 현장이나 기계 공장 등에서 가장 널리 쓰이는 표준 등급입니다."
   },
   {
    "term": "중작업용",
    "easy": "무거운 철근 등이 쿵쿵 떨어지는 아주 험하고 위험한 현장용입니다.",
    "meaning": "광산이나 중공업 등 무거운 중량물이 떨어질 위험이 높은 험한 현장에 적합합니다."
   }
  ]
 },
 {
  "no": "4",
  "title": "국제 인증",
  "sub": "ISO",
  "rows": [
   {
    "term": "S1",
    "easy": "기본적으로 발가락을 보호해주고 정전기를 막아주는 유럽 기준 안전화입니다.",
    "meaning": "토우캡, 뒷굽 충격흡수, 정전기 방지 기능이 기본 포함된 국제 안전화 등급입니다."
   },
   {
    "term": "S2",
    "easy": "기본 안전화 기능에 비 오는 날에도 젖지 않게 '생활 방수'가 추가된 제품입니다.",
    "meaning": "S1 등급의 모든 기능에 생활 방수 기능이 추가된 등급입니다."
   },
   {
    "term": "S3",
    "easy": "방수도 되고 발바닥에 못도 안 뚫리는 제일 완벽한 '풀옵션' 안전화입니다.",
    "meaning": "S2 등급의 모든 기능에 못 찔림을 막아주는 내답판이 추가된 최고 안전 등급입니다."
   }
  ]
 },
 {
  "no": "5",
  "title": "미끄럼방지",
  "sub": "",
  "rows": [
   {
    "term": "1등급 / 2등급",
    "easy": "숫자가 작을수록(1등급) 미끄러운 바닥에서 안 넘어지게 더 꽉 잡아줍니다.",
    "meaning": "국내 기준 미끄럼 방지 등급으로 1등급이 2등급보다 미끄러움 방지 성능이 우수합니다."
   },
   {
    "term": "SRC",
    "easy": "물이나 기름이 있는 바닥에서도 안 넘어지는 제일 훌륭한 타이어(밑창)를 썼다는 뜻입니다.",
    "meaning": "세제물(SRA)과 기름(SRB) 바닥 테스트를 모두 통과한 국제 최고 수준의 논슬립 등급입니다."
   }
  ]
 },
 {
  "no": "6",
  "title": "특수 기능",
  "sub": "",
  "rows": [
   {
    "term": "방한(보온)",
    "easy": "겨울 야외 현장에서 발이 꽁꽁 얼지 않게 따뜻하게 감싸주는 겨울 전용 기능입니다.",
    "meaning": "겨울철이나 냉동창고 등에서 발의 체온을 유지할 수 있도록 방한재(털 등)를 덧댄 기능입니다."
   },
   {
    "term": "완전방수",
    "easy": "장화처럼 물웅덩이를 밟아도 양말이 절대 젖지 않는 철벽 방수 기능입니다.",
    "meaning": "물웅덩이나 비 오는 환경에서 신발 내부로 물이 전혀 스며들지 않도록 차단하는 기능입니다."
   },
   {
    "term": "생활방수",
    "easy": "이슬이 맺힌 풀밭이나 가벼운 빗속에서 신기 좋은 발수 코팅 제품입니다.",
    "meaning": "가벼운 비나 물 튀김 정도를 튕겨내어 신발이 쉽게 젖지 않도록 보호하는 기능입니다."
   },
   {
    "term": "내열(용접)",
    "easy": "발밑이 뜨겁거나 용접 불꽃이 튀어도 신발이 녹아내리지 않는 든든한 내열 기능입니다.",
    "meaning": "뜨거운 바닥이나 불꽃이 튀는 환경에서 아웃솔이나 갑피가 녹거나 타지 않도록 견디는 기능입니다."
   },
   {
    "term": "절연(전기)",
    "easy": "전기를 다루는 작업 시 찌릿찌릿 감전되지 않도록 전기를 딱 끊어주는 기능입니다.",
    "meaning": "감전 위험이 있는 현장에서 전기가 몸으로 흐르지 못하도록 전기를 차단해 주는 기능입니다."
   },
   {
    "term": "정전기방지",
    "easy": "반도체 공장이나 인화성 물질이 있는 곳에서 스파크(불꽃)가 튀지 않게 해주는 기능입니다.",
    "meaning": "몸에 쌓인 미세한 정전기를 바닥으로 흘려보내 전자부품 손상이나 화재(스파크)를 막는 기능입니다."
   },
   {
    "term": "메탈프리",
    "easy": "쇳덩어리가 1도 안 들어가서 금속 탐지기에 안 걸리고, 훨씬 가벼우며 겨울에 덜 시린 안전화입니다.",
    "meaning": "금속 소재(스틸 토우캡 등)를 전혀 사용하지 않고 강화 플라스틱/케블라 등으로만 만든 제품입니다."
   }
  ]
 }
];

export const SEED_SPEC_DESC = "WORKUP 안전화 핵심 소재 스펙 가이드 · 안전화 4대 핵심 구성 요소(아웃솔 · 갑피 · 토캡 · 내답판) 소재 특성 및 제품 스펙";

export const SEED_SPEC_BOXES: SpecBox[] = [
 {
  "no": "1",
  "title": "아웃솔 (Outsole) 소재 비교",
  "rows": [
   {
    "label": "초경량 / 쿠션",
    "name": "EVA 베이스 (EVA + 고무 창)",
    "text": "매우 가볍고 푹신하여 초경량 스니커즈형 안전화에 사용. 단독 사용 불가하여 바닥면에 고무 패드 필수 결합."
   },
   {
    "label": "표준 / 보급형",
    "name": "PU (폴리우레탄)",
    "text": "충격 흡수가 좋고 기름에 강함(내유성). 단가가 저렴해 가장 대중적. 습기에 오래 방치 시 가수분해 발생."
   },
   {
    "label": "고열 / 중작업",
    "name": "고무 (Rubber)",
    "text": "무게가 무겁지만 고열(300도)을 견디고 논슬립 성능이 압도적임. 건설용 중작업화/논슬립 특수화에 적용."
   },
   {
    "label": "프리미엄 내마모",
    "name": "TPU (열가소성 폴리우레탄)",
    "text": "고무의 유연성과 플라스틱의 강한 내구성 결합. 마모가 거의 없음. 단가가 비싸 최고급 프리미엄 제품에 적용."
   }
  ]
 },
 {
  "no": "2",
  "title": "갑피 (Upper) 소재 비교",
  "rows": [
   {
    "label": "초경량 통기",
    "name": "플라이니트 (Flyknit / 니트)",
    "text": "양말처럼 발에 밀착되어 통기성과 착화감이 압도적. 최신 초경량 스니커즈형 적용, 오염/수분에 취약."
   },
   {
    "label": "인조가죽 / 방수",
    "name": "마이크로파이버 (초극세사 인조가죽)",
    "text": "천연가죽 단점 보완. 가볍고 물/기름에 강함. 고급 안전화, 주방화, 방수화 적용."
   },
   {
    "label": "통풍 / 가성비",
    "name": "메쉬 (Mesh / 망사)",
    "text": "구멍이 뚫려있어 통풍 최고, 원가 저렴. 가성비 여름용/경량화 적용. KPU/TPU와 결합 사용."
   },
   {
    "label": "복합 몰딩",
    "name": "KPU / TPU 몰딩",
    "text": "통기성 좋은 메쉬 위에 플라스틱 뼈대 캐스팅. 통풍+외부 충격 보호 동시 충족. 트레킹화 스타일 적용."
   },
   {
    "label": "고강도 중작업",
    "name": "천연 소가죽 (액션가죽 포함)",
    "text": "방어력/내열성 최고 수준. 무겁고 통풍 안되나 용접/건설 현장용 중작업화에 필수."
   }
  ]
 },
 {
  "no": "3",
  "title": "토캡 (Toe cap) 소재 비교",
  "rows": [
   {
    "label": "표준 / 가성비",
    "name": "스틸 (Steel)",
    "text": "가장 대중적이고 저렴하며 방어력이 뛰어남. 단점은 무겁고 열전도율이 높음. 기본 가성비 안전화에 적용."
   },
   {
    "label": "비금속 / 경량",
    "name": "복합소재 (Composite)",
    "text": "스틸보다 가볍고 열전도율이 낮아 겨울에 유리함. 비금속 (Metal-Free)으로 금속탐지기 통과 가능. 프리미엄 경량화에 주로 적용."
   },
   {
    "label": "고강도 / 슬림",
    "name": "유리섬유 (Fiberglass)",
    "text": "복합소재보다 더 얇고 강도가 뛰어나며 가벼움. 신발 앞코 디자인을 날렵하게 뺄 수 있어 최신 스니커즈형 안전화에 많이 사용됨."
   },
   {
    "label": "초경량 / 슬림",
    "name": "알루미늄 (Aluminum)",
    "text": "스틸보다 30~50% 가볍고 얇아서 앞코가 뭉툭해지는 것을 막아줌. 단가가 높고 열전도율이 있음. 고가형 스니커즈 안전화에 사용."
   }
  ]
 },
 {
  "no": "4",
  "title": "내답판 (Anti-penetration plate) 소재 비교",
  "rows": [
   {
    "label": "중작업 / 고방어",
    "name": "스틸 (Steel Plate)",
    "text": "철판. 가장 저렴하고 못 찔림 방어력이 확실함. 무겁고 뻣뻣하여 착화감이 떨어짐. 건설현장 등 중작업화에 사용."
   },
   {
    "label": "비금속 / 초경량",
    "name": "방탄천 (Kevlar / 텍스타일)",
    "text": "아라미드/케블라 섬유 소재. 철판보다 가볍고 유연하여 발의 피로도를 크게 줄여줌. 비금속(Metal-Free) 소재. 최근 출시되는 초경량 안전화의 표준 소재."
   }
  ]
 }
];
