import { readFile } from "node:fs/promises";
import path from "node:path";
import { ADMIN_GRADE, SUPER_ADMIN_GRADE, getPrintStudioMember } from "@/lib/admin-auth";
import { printOwnerKey } from "@/lib/print-studio";

export const dynamic = "force-dynamic";
export async function GET() {
  const member = await getPrintStudioMember();
  if (!member) return new Response("로그인 후 전단 스튜디오를 다시 열어 주세요.", { status: 401 });
  const source = await readFile(path.join(process.cwd(),"data/print-studio/editor.html"), "utf8");
  // 관리자에게만 모드 전환 옆에 "안전화 가이드" 탭을 끼워 넣는다. 누르면 이 화면 안에서 편집 화면이 열린다.
  // 편집기 원본(editor.html)은 외부 소스에서 생성되므로 서빙 시점에 주입한다.
  const isAdminMember = member.grade === ADMIN_GRADE || member.grade === SUPER_ADMIN_GRADE;
  const shoeGuideTab = '<button type="button" id="sgTab" aria-pressed="false">안전화 가이드</button>';
  const shoeGuideOverlay = `<div id="sgOverlay" style="display:none;position:fixed;left:0;right:0;bottom:0;top:64px;z-index:60;background:#fff"><iframe title="안전화 가이드" style="width:100%;height:100%;border:0" allow="clipboard-write"></iframe></div><script>(function(){var tab=document.getElementById("sgTab"),ov=document.getElementById("sgOverlay");if(!tab||!ov)return;var fr=ov.firstElementChild,prev=null,modes=document.querySelectorAll(".mode-switch button:not(#sgTab)");function place(){var t=document.querySelector(".topbar");if(t)ov.style.top=t.getBoundingClientRect().bottom+"px"}tab.addEventListener("click",function(){place();prev=document.querySelector(".mode-switch button[aria-pressed=true]:not(#sgTab)")||prev;if(!fr.getAttribute("src"))fr.setAttribute("src","/flyer-studio/guide");ov.style.display="block";modes.forEach(function(b){b.setAttribute("aria-pressed","false")});tab.setAttribute("aria-pressed","true")});modes.forEach(function(b){b.addEventListener("click",function(){ov.style.display="none";tab.setAttribute("aria-pressed","false");if(!document.querySelector(".mode-switch button[aria-pressed=true]")&&prev)prev.setAttribute("aria-pressed","true")})});document.addEventListener("click",function(e){if(ov.style.display!=="block")return;var b=e.target.closest&&e.target.closest("#exportBtn,#saveProject,#cloudSave");if(!b)return;e.preventDefault();e.stopImmediatePropagation();fr.contentWindow.postMessage({type:b.id==="exportBtn"?"sg-print":"sg-save"},location.origin)},true);var LB={sgSave:"가이드 저장",sgSave2:"가이드 저장"};function relabel(){var on=ov.style.display==="block";[["cloudSave","서버 저장","가이드 저장"],["saveProject","작업 저장","가이드 저장"]].forEach(function(a){var b=document.getElementById(a[0]);if(!b)return;if(b.dataset.orig===undefined)b.dataset.orig=b.lastChild.nodeType===3?b.lastChild.textContent:"";if(b.lastChild.nodeType===3)b.lastChild.textContent=on?a[2]:b.dataset.orig});var cs=document.getElementById("cloudSave")}tab.addEventListener("click",relabel);modes.forEach(function(b){b.addEventListener("click",function(){setTimeout(relabel,0)})});try{var gr=new URLSearchParams(parent.location.search).get("guideReq");if(gr){fr.setAttribute("src","/flyer-studio/guide?req="+encodeURIComponent(gr));tab.click()}}catch(e){}window.addEventListener("resize",place)})();</script>`;
  const html = isAdminMember
    ? source.replace("명함·쿠폰</button></div>", `명함·쿠폰</button>${shoeGuideTab}</div>`).replace("</body>", `${shoeGuideOverlay}</body>`)
    : source;
  return new Response(html.replace('data-owner="__PRINT_OWNER__"', `data-owner="${printOwnerKey(member.id)}"`), { headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"private, no-store", "Content-Security-Policy":"frame-ancestors 'self'; object-src 'none'; base-uri 'self'", "X-Robots-Tag":"noindex, nofollow" } });
}
