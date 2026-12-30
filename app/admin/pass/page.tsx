import PassTab from "../arrival/_tabs/PassTab";

export const metadata = { title: "출고패스" };

export default function AdminPassPage() {
  // 제목은 탭 메뉴와 같은 줄에 보여주므로 NoticesPage 안에서 그린다.
  return <PassTab />;
}
