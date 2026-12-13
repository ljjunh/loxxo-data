// GitHub cron이 몇 시간씩 늦거나 아예 안 돌아서(2026-12-12 1254회 14시간 넘게 미수집),
// 추첨 직후 Cloudflare가 정시에 수집 워크플로를 실행시킨다.
// 이미 이번 주 회차가 들어와 있으면 아무것도 안 한다. 수집 자체는 GitHub Actions가 그대로 함.
const REPO = "ljjunh/loxxo-data";
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DRAW_MINUTES = 20 * 60 + 35; // 토 20:35 KST 추첨

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(run(env));
  },
};

async function run(env) {
  const expected = lastDrawDate(new Date());
  const res = await fetch(
    `https://raw.githubusercontent.com/${REPO}/main/latest.json`,
    { cf: { cacheTtl: 0 } }
  );
  if (!res.ok) throw new Error(`latest.json ${res.status}`);
  const latest = await res.json();

  if (latest.drawDate >= expected) {
    console.log(`수집됨 (${latest.latestRound}회, ${latest.drawDate})`);
    return;
  }

  const dispatch = await fetch(
    `https://api.github.com/repos/${REPO}/actions/workflows/collect.yml/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "loxxo-collect-trigger",
      },
      body: JSON.stringify({ ref: "main" }),
    }
  );
  if (!dispatch.ok) {
    throw new Error(`실행 요청 실패 ${dispatch.status}: ${await dispatch.text()}`);
  }
  console.log(`수집 실행 요청 (기대 ${expected}, 현재 ${latest.drawDate})`);
}

// 지금(KST) 기준 가장 최근에 추첨이 끝난 토요일 "YYYY-MM-DD"
function lastDrawDate(now) {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  const minutes = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  let daysBack = (kst.getUTCDay() + 1) % 7; // 토=0, 일=1, … 금=6
  if (daysBack === 0 && minutes < DRAW_MINUTES) daysBack = 7;
  return new Date(kst.getTime() - daysBack * DAY_MS).toISOString().slice(0, 10);
}
