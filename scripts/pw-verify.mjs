// Playwright 驗證:進場 + 投一球 + 打擊得分 + 出局,各截圖;0 pageerror。
// 用法:node scripts/pw-verify.mjs [url]  (預設 http://localhost:4317/)
// 需要 npx 快取的 playwright(見 createRequire base)。截圖存 scripts/shots/。
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const require = createRequire("C:/Users/HFP/AppData/Local/npm-cache/_npx/9833c18b2d85bc59/pkg.js");
const { chromium } = require("playwright");

const URL = process.argv[2] || "http://localhost:4317/";
const SHOTS = join(dirname(fileURLToPath(import.meta.url)), "shots");
mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const pageErrors = [];
const consoleErrors = [];

const CHROME = "C:/Users/HFP/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe";
const browser = await chromium.launch({ executablePath: CHROME });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (e) => pageErrors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });

const shot = async (name) => { await page.screenshot({ path: join(SHOTS, name) }); console.log("shot:", name); };
const state = () => page.evaluate(() => {
  const g = window.__cricket3d;
  return g ? { phase: g.phase, hasBall: !!g.ball, hasFly: !!g.hitFly, runs: g.score, wk: g.wicketsFallen, half: g.half } : null;
});

try {
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !!window.__cricket3d, { timeout: 10000 });
  await sleep(500);
  await shot("01-enter.png"); // 主選單(進場)

  // 開始「打擊練習」,加速 AI 投球
  await page.click("#startMatchButton");
  await page.waitForFunction(() => window.__cricket3d.phase === "ready" || window.__cricket3d.phase === "pitching", { timeout: 8000 });
  await page.evaluate(() => { window.__cricket3d.aiT = 0.15; });

  // 等第一球投出(bowler 助跑 + 過肩擲球)
  await page.waitForFunction(() => window.__cricket3d.phase === "pitching" && !!window.__cricket3d.ball, { timeout: 8000 });
  await sleep(250);
  await shot("02-bowl.png"); // 投球中(三柱門/batsman/平板球棒/HUD)

  // 打擊得分:把來球設為完美時機(攻柱門)並揮擊 → six
  await page.evaluate(() => {
    const g = window.__cricket3d;
    if (g.ball) { g.ball.tx = 0; g.ball.ty = 0.9; g.ball.isStrike = true; g.ball.t = g.ball.dur; }
    g.swing();
  });
  await page.waitForFunction(() => !!window.__cricket3d.hitFly, { timeout: 4000 }).catch(() => {});
  // 等球落地、跑分入帳(計分板顯示 6)
  await page.waitForFunction(() => window.__cricket3d.score.home > 0, { timeout: 6000 }).catch(() => {});
  await sleep(350);
  await shot("03-score-six.png"); // 擊出六分 + 計分板得分
  const afterScore = await state();

  // 出局:下一球攻柱門且放過不揮 → bowled(打飛橫木)
  await page.waitForFunction(() => window.__cricket3d.phase === "ready", { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => { window.__cricket3d.aiT = 0.15; });
  await page.waitForFunction(() => window.__cricket3d.phase === "pitching" && !!window.__cricket3d.ball, { timeout: 8000 });
  await page.evaluate(() => {
    const g = window.__cricket3d;
    g.ball.tx = 0; g.ball.ty = 0.45; g.ball.isStrike = true; g.ball.t = g.ball.dur; // 攻柱門
    g.take(); // 放過 → 中柱門
  });
  await sleep(1100);
  await shot("04-out-bowled.png"); // 中柱門出局(橫木被打飛)
  const afterOut = await state();

  console.log("afterScore:", JSON.stringify(afterScore));
  console.log("afterOut:", JSON.stringify(afterOut));
} finally {
  await sleep(200);
  await browser.close();
}

console.log("=== pageErrors:", pageErrors.length, JSON.stringify(pageErrors));
console.log("=== consoleErrors:", consoleErrors.length, JSON.stringify(consoleErrors));
process.exit(pageErrors.length ? 1 : 0);
