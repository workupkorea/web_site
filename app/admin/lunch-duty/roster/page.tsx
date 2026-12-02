import { getLunchRoster } from "@/lib/lunch-duty-server";
import RosterManager from "./RosterManager";

export const metadata = { title: "매장 근무 명단 관리" };
export const dynamic = "force-dynamic";

export default async function LunchDutyRosterPage() {
  const roster = await getLunchRoster();
  return <RosterManager roster={roster} />;
}
