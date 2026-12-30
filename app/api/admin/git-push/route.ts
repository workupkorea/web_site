import { NextResponse } from "next/server";
import { execSync } from "child_process";
import { isAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const CWD = process.cwd();

function exec(cmd: string) {
  return execSync(cmd, { encoding: "utf8", cwd: CWD }).trim();
}

/** 처음 올리는 브랜치는 비교하거나 보낼 원격 브랜치(upstream)가 아직 없다. */
function hasUpstream() {
  try {
    exec("git rev-parse --abbrev-ref @{u}");
    return true;
  } catch {
    return false;
  }
}

export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "권한 없음" }, { status: 401 });
  }
  try {
    const branch  = exec("git branch --show-current");
    const status  = exec("git status --porcelain");
    // 원격 브랜치가 없으면 원격 어디에도 없는 커밋을 센다.
    const unpushed = hasUpstream() ? "@{u}..HEAD" : "HEAD --not --remotes";
    const ahead   = Number(exec(`git rev-list ${unpushed} --count`));
    const lastLog = exec("git log --oneline -1");

    // 최근 20개 커밋 로그 (sha, 메시지, 날짜, 작성자)
    const rawLog = exec(
      `git log -20 --pretty=format:"%H|%s|%ad|%an" --date=format:"%Y-%m-%d %H:%M"`
    );
    // 아직 push 안 된 sha 목록
    const unpushedRaw = exec(`git log ${unpushed} --pretty=format:%H`).split("\n").filter(Boolean);
    const unpushedSet = new Set(unpushedRaw);

    const commits = rawLog.split("\n").filter(Boolean).map(line => {
      const [sha, subject, date, author] = line.split("|");
      return { sha, subject, date, author, pushed: !unpushedSet.has(sha) };
    });

    return NextResponse.json({ ok: true, branch, status, ahead, lastLog, commits });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "권한 없음" }, { status: 401 });
  }
  try {
    const { message } = await req.json();
    if (!message?.trim()) {
      return NextResponse.json({ error: "커밋 메시지를 입력하세요" }, { status: 400 });
    }

    const status = exec("git status --porcelain");
    let committed = false;

    if (status) {
      exec("git add .");
      exec(`git commit -m "${message.replace(/"/g, '\\"')}"`);
      committed = true;
    }

    exec(hasUpstream() ? "git push" : "git push -u origin HEAD");

    const lastLog = exec("git log --oneline -1");
    return NextResponse.json({ ok: true, committed, lastLog });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
