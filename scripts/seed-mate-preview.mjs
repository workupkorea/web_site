// 로컬(npm run dev) 메이트 화면 테스트용 가상 데이터. 운영 DB는 건드리지 않는다.
// 실행: npm run mate:seed — 기존 generated/mate-preview.json은 백업해 두고 새로 만든다.
import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const file = join(dirname(fileURLToPath(import.meta.url)), "..", "generated", "mate-preview.json");
const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

function day(offset) {
  const date = new Date(today + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
const time = (offset) => `${day(offset)}T03:00:00.000Z`;

const rounds = [
  [1, -400, -370, -10],
  [2, -120, -90, 60],
  [3, -7, 23, 120],
].map(([round, starts, ends, retain]) => ({
  round, activity_period: `테스트 ${round}기 활동 기간`, starts_on: day(starts), ends_on: day(ends),
  announces_on: day(ends + 7), retain_through: day(retain),
  outdoor_quota: 10, work_quota: 10, lifestyle_quota: 10, published: true,
}));

const surnames = ["김", "이", "박", "최", "정", "강", "조", "윤", "장", "임"];
const givenNames = ["하준", "서연", "도윤", "지우", "시우", "하은", "예준", "수아"];
const addresses = ["서울특별시 마포구", "경기도 성남시 분당구", "부산광역시 해운대구", "대전광역시 유성구", "광주광역시 북구", "강원특별자치도 원주시"];
const styles = ["outdoor", "work", "lifestyle"];

const applications = [];
function addApplicants(round, count, statusFor) {
  for (let index = 0; index < count; index++) {
    const no = applications.length + 1;
    const suffix = String(no).padStart(2, "0");
    applications.push({
      id: randomUUID(), round: round.round,
      // 7명 중 1명은 블로그 주소로 지원한 경우
      sns_id: no % 7 === 0 ? `https://blog.naver.com/mate-demo-${suffix}` : `mate.demo.${suffix}`,
      feed_styles: [styles[index % styles.length]],
      name: surnames[no % surnames.length] + givenNames[no % givenNames.length],
      gender: index % 2 ? "female" : "male",
      phone: `0100000${String(no).padStart(4, "0")}`,
      address: `${addresses[index % addresses.length]} 가상솔길 ${no}`,
      height_cm: 160 + (no % 25),
      message: "로컬 테스트용 가상 지원서입니다. 착용 후기를 남기고 싶습니다.",
      status: statusFor(index),
      submitted_at: time(-7 + (round.round - 3) * 110 - (index % 5)),
      retain_through: round.retain_through,
      link_version: 0,
    });
  }
}

const [ended, operating, recruiting] = rounds;
addApplicants(ended, 8, () => "selected");
for (const app of applications) app.result_consent_at = time(-20);
addApplicants(operating, 32, () => "selected");
addApplicants(recruiting, 40, (index) => ["received", "received", "reviewing", "not_selected", "selected"][index % 5]);

const activities = [];
const assignments = [];
const responses = [];
const ratings = [];
const comments = [];

function addActivity(round, activity_no, product_name, { published = true, closed = false } = {}) {
  activities.push({
    round: round.round, activity_no, product_name, product_info: "로컬 테스트용 가상 활동 회차입니다.", product_url: null,
    size_options: ["M", "L", "XL", "2XL"], color_options: ["블랙", "네이비"], source_code: `DEMO-${round.round}${activity_no}`,
    unit_cost: 15000 + activity_no * 1000, additional_products: [], published, closed_at: closed ? time(-30) : null,
  });
  if (!published) return;
  const roster = applications.filter((app) => app.round === round.round && app.status === "selected");
  // 마지막 몇 명은 빼 두어 "인원 추가"를 시험할 수 있게 한다.
  roster.slice(0, roster.length > 10 ? -6 : roster.length).forEach((app, index) => {
    const key = { round: round.round, activity_no, application_id: app.id };
    assignments.push({ ...key, product_ids: ["main"] });
    if (index % 5 === 4) return; // 미응답
    const choice = index % 5 === 3 ? "no" : "yes";
    const submitted = choice === "yes" && (closed || index % 3 === 0);
    responses.push({
      ...key, choice, size: choice === "yes" ? "L" : null, color: choice === "yes" ? "블랙" : null, updated_at: time(-40),
      ...(submitted ? { result_instagram_url: `https://www.instagram.com/p/Demo${round.round}${activity_no}x${index}/`, result_submitted_at: time(-35) } : {}),
    });
    if (submitted && index % 2 === 0) ratings.push({ ...key, score: 3 + (index % 3) });
    if (submitted && index % 4 === 0) comments.push({ ...key, comment: "착용컷이 잘 나왔습니다. (테스트)" });
  });
}

addActivity(ended, 1, "테스트 우븐 재킷", { closed: true });
addActivity(ended, 2, "테스트 카라 티셔츠", { closed: true });
addActivity(operating, 1, "테스트 후리스 집업", { closed: true });
addActivity(operating, 2, "테스트 작업 팬츠");
addActivity(operating, 3, "테스트 안전화", { published: false });

mkdirSync(dirname(file), { recursive: true });
if (existsSync(file)) {
  const backup = file.replace(/\.json$/, `.backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  copyFileSync(file, backup);
  console.log(`기존 데이터 백업: ${backup}`);
}
writeFileSync(file, JSON.stringify({ rounds, applications, activities, responses, assignments, ratings, comments }, null, 2) + "\n");
console.log(`가상 데이터 생성: 기수 ${rounds.length}개, 지원자 ${applications.length}명, 활동 회차 ${activities.length}개`);
