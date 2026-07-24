// UI 接線+中文播報(cricket3d;由 baseball3d main.js 換皮)
import "./styles.css";
import { CricketGame, GAME_MODES } from "./game.js";
import { AudioManager } from "./audio.js";
import { speakLine, setVoiceEnabled } from "./voice.js";
import { loadSettings, saveSettings } from "./storage.js";

const $ = (id) => document.getElementById(id);
const ui = {
  canvas: $("gameCanvas"),
  homeScore: $("homeScore"), awayScore: $("awayScore"),
  homeName: $("homeName"), awayName: $("awayName"),
  inningLabel: $("inningLabel"), modeLabel: $("modeLabel"),
  ckRuns: $("ckRuns"), ckWk: $("ckWk"), ckOvers: $("ckOvers"),
  pitchPanel: $("pitchPanel"), pitchHint: $("pitchHint"), pitchSel: $("pitchSel"),
  statusMessage: $("statusMessage"), commentaryBar: $("commentaryBar"),
  touchAction: $("touchAction"), touchControls: $("touchControls"),
  menuButton: $("menuButton"), audioButton: $("audioButton"),
  matchOverlay: $("matchOverlay"), overlayTitle: $("overlayTitle"), overlayText: $("overlayText"),
  overlayMenuButton: $("overlayMenuButton"), overlayReplayButton: $("overlayReplayButton"),
  homeScreen: $("homeScreen"), modeCardGrid: $("modeCardGrid"),
  difficultySelect: $("difficultySelect"), audioSelect: $("audioSelect"),
  pitchCountInput: $("pitchCountInput"), pitchCountLabel: $("pitchCountLabel"),
  inningsInput: $("inningsInput"), inningsLabel: $("inningsLabel"),
  targetRunsInput: $("targetRunsInput"), targetRunsLabel: $("targetRunsLabel"),
  startMatchButton: $("startMatchButton"), modeHint: $("modeHint"),
};

const settings = loadSettings();
const audio = new AudioManager();
let audioEnabled = settings.audioEnabled !== false;
audio.setEnabled(audioEnabled);

const game = new CricketGame({ canvas: ui.canvas });
if (typeof window !== "undefined") window.__cricket3d = game; // 開發/測試掛勾

let selectedMode = settings.modeId && GAME_MODES[settings.modeId] ? settings.modeId : "practice";
let selectedDifficulty = settings.difficulty || "easy";
ui.difficultySelect.value = selectedDifficulty;
ui.audioSelect.value = audioEnabled ? "on" : "off";

// ── 中文播報:字幕條+語音(隨機詞庫) ──
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
// spoken=實際唸出的句子(預烤 mp3 人聲;含比分等動態字的字幕只唸固定部分)
function pushCommentary(text, tone = "info", spoken = text) {
  const bar = ui.commentaryBar;
  if (!bar || !text) return;
  bar.hidden = false;
  bar.dataset.tone = tone;
  bar.textContent = text;
  bar.style.animation = "none";
  void bar.offsetWidth;
  bar.style.animation = "";
  speakLine(spoken);
}

function handleGameEvent(event) {
  const batting = game.battingTeam();
  const batterName = batting === "home"
    ? (game.modeId === "duel2p" ? "P1(藍)" : game.modeId === "pitchduel" ? "阿福" : "你")
    : (game.modeId === "duel2p" ? "P2(紅)" : "阿福");
  const tone = batting === "home" ? "hot" : "cool";
  switch (event.type) {
    case "match-start":
      audio.cheer();
      audio.startCrowd();
      audio.crowdCheer(0.8);
      game.cheerCrowd(0.8);
      pushCommentary(pick(["比賽開始!全場屏息以待!", "哨聲響起——來打板球吧!", "球員就位,比賽開始!"]));
      break;
    case "bowl":
      audio.pitchWhoosh();
      break;
    case "contact":
      audio.batCrack();
      break;
    case "dot":
      audio.catchPop();
      pushCommentary(pick(["穩穩守住,沒得分。", "這球守下來了!", "空手一球,沒關係!"]), "info", "");
      break;
    case "runs":
      audio.crowdCheer(0.4);
      pushCommentary(`跑 ${event.runs} 分!${batterName} 加分!`, tone, `跑${event.runs}分!`);
      break;
    case "four":
      audio.batCrack();
      audio.crowdCheer(0.9);
      game.cheerCrowd(0.9);
      pushCommentary(pick(["漂亮!球滾過界繩——FOUR,四分!", "強勁平擊——四分!", "穿越守備,四分到手!"]), tone, "四分!");
      break;
    case "six":
      audio.cheer();
      audio.crowdCheer(1.2);
      audio.crowdChant();
      game.cheerCrowd(1.3);
      audio.vibrate([80, 40, 120]);
      pushCommentary(pick(["飛越界繩——SIX,六分!", "又高又遠!這是一發六分!", "轟出去了!漂亮的六分!"]), tone, "六分!");
      break;
    case "caught":
      audio.catchPop();
      audio.buzz();
      audio.crowdCheer(0.6);
      pushCommentary(pick(["高飛球——被接殺了!出局!", "守備員穩穩接住,caught out!", "可惜,球被沒收——出局!"]), batting === "home" ? "cool" : "hot", "接殺出局!");
      break;
    case "bowled":
      audio.buzz();
      audio.crowdCheer(0.6);
      audio.vibrate([120, 40, 80]);
      pushCommentary(pick(["中柱門!橫木被打飛——bowled,出局!", "三柱門倒了!漂亮的一球!", "沒擋住!球直取柱門,出局!"]), batting === "home" ? "cool" : "hot", "中柱門!出局!");
      break;
    case "status":
      pushCommentary(event.text, "info", "");
      break;
    case "half":
      audio.catchPop();
      audio.crowdCheer(0.6);
      audio.crowdChant();
      pushCommentary(`${event.text}!攻守交換!`, "info", "換局!攻守交換!");
      break;
    case "match-end":
      audio.horn();
      audio.crowdCheer(1.3);
      audio.crowdChant();
      game.cheerCrowd(1.4);
      ui.overlayTitle.textContent = event.title;
      ui.overlayText.textContent = event.text;
      ui.matchOverlay.classList.add("visible");
      pushCommentary(event.title, "info", "比賽結束!");
      try { if (!['localhost','127.0.0.1'].includes(location.hostname)) {   // -done:玩完一局(t=本局秒數,/stats 使用次數與平均停留吃這個)
        var __dt = Math.round((Date.now() - (window.__matchT0 || Date.now())) / 1000);
        navigator.sendBeacon?.('https://hfpc-play-stats.summer09201017.workers.dev/api/ping?g=cricket3d-done&t=' + __dt);
      } } catch (_) {}
      break;
    default:
      break;
  }
}
game.onEvent = handleGameEvent;

game.onHud = (s) => {
  const isBalls = s.modeId === "practice" || s.modeId === "pitchduel";
  const isRace = s.modeId === "racerun";
  ui.homeName.textContent = s.modeId === "duel2p" ? "P1" : "你";
  ui.awayName.textContent = s.p2Label;
  ui.homeScore.textContent = String(s.rawScore.home);
  ui.awayScore.textContent = String(s.rawScore.away);
  if (isBalls) {
    ui.inningLabel.textContent = `第 ${Math.min(s.ballLimit, s.ballsInInnings + 1)}/${s.ballLimit} 球`;
  } else if (isRace) {
    ui.inningLabel.textContent = `目標 ${s.targetRuns} 分`;
  } else {
    ui.inningLabel.textContent = s.half === "top" ? "上半局" : "下半局";
  }
  ui.modeLabel.textContent = s.modeLabel;
  // 板球狀態:本局得分 / 出局(wicket)/ overs
  const battingTeam = s.half === "top" ? "home" : "away";
  ui.ckRuns.textContent = String(s.rawScore[battingTeam]);
  ui.ckWk.textContent = `${s.wickets} / ${s.wicketsLimit}`;
  ui.ckOvers.textContent = `${s.oversText} 直`;
  ui.statusMessage.textContent = s.message;
  ui.pitchPanel.hidden = !s.humanBowling || s.phase === "done" || s.phase === "menu";
  ui.pitchSel.textContent = s.pitchSel;
  ui.touchAction.textContent = s.humanBowling ? "投球!" : "揮擊!";
};

// ── 選單 ──
function persist() {
  saveSettings({ modeId: selectedMode, difficulty: selectedDifficulty, audioEnabled });
}
// 球數/直數(overs)輸入:依模式顯示;預設只是預設,玩家可改(量值通則)
function syncCountInputs() {
  const isOvers = selectedMode === "match3" || selectedMode === "duel2p";
  const isRace = selectedMode === "racerun";
  ui.pitchCountInput.hidden = isOvers || isRace; ui.pitchCountLabel.hidden = isOvers || isRace;
  ui.inningsInput.hidden = !isOvers; ui.inningsLabel.hidden = !isOvers;
  ui.targetRunsInput.hidden = !isRace; ui.targetRunsLabel.hidden = !isRace;
  if (!isOvers && !isRace) ui.pitchCountInput.value = String(selectedMode === "pitchduel" ? (settings.pitchduelCount || 6) : (settings.practiceCount || 10));
}
const MODE_HINTS = {
  practice: "球彈起、飛到最大時揮擊:空白鍵/Enter/點畫面。攻柱門的球別放過,不然中柱門出局!",
  pitchduel: "你當 bowler:W/S 高低、A/D 左右(攻柱門 vs 引誘線外)、Q/E 換球種、空白鍵投球——騙過阿福!",
  match3: "各打一局:上半你打、下半你投。跑分多的贏!失 3 個 wicket 或投滿直數就換局。",
  duel2p: "P1 打擊(Enter 揮擊)/P2 投球(WASD+QE+空白鍵),換局攻守交換!",
  racerun: "追分!在失去 3 個 wicket 前打到目標分。大棒 four、six 一發翻盤!",
};
ui.modeCardGrid.addEventListener("click", (e) => {
  const card = e.target.closest(".mode-card");
  if (!card) return;
  audio.unlock(); audio.uiTap();
  selectedMode = card.dataset.mode;
  syncCountInputs();
  for (const c of ui.modeCardGrid.querySelectorAll(".mode-card")) c.classList.toggle("selected", c === card);
  ui.modeHint.textContent = MODE_HINTS[selectedMode];
  persist();
});
ui.difficultySelect.addEventListener("change", (e) => { selectedDifficulty = e.target.value; persist(); });
ui.audioSelect.addEventListener("change", (e) => {
  audio.unlock();
  audioEnabled = e.target.value === "on";
  audio.setEnabled(audioEnabled);
  setVoiceEnabled(audioEnabled);
  ui.audioButton.textContent = audioEnabled ? "音效開啟" : "音效靜音";
  persist();
});
syncCountInputs();
ui.startMatchButton.addEventListener("click", () => {
  window.__matchT0 = Date.now();   // -done beacon 用:本局開始時間
  audio.unlock(); audio.uiTap();
  const pitchCount = Math.max(1, Math.min(30, parseInt(ui.pitchCountInput.value, 10) || 10));
  const innings = Math.max(1, Math.min(9, parseInt(ui.inningsInput.value, 10) || 2));
  const targetRuns = Math.max(1, Math.min(60, parseInt(ui.targetRunsInput.value, 10) || 12));
  if (selectedMode === "practice") settings.practiceCount = pitchCount;
  if (selectedMode === "pitchduel") settings.pitchduelCount = pitchCount;
  saveSettings({ ...settings, modeId: selectedMode, difficulty: selectedDifficulty, audioEnabled });
  game.applyPresentation({ difficulty: selectedDifficulty, modeId: selectedMode, pitchCount, innings, targetRuns });
  ui.homeScreen.classList.remove("visible");
  ui.matchOverlay.classList.remove("visible");
  game.startMatch();
});
ui.menuButton.addEventListener("click", () => {
  audio.uiTap();
  audio.stopCrowd();
  game.phase = "menu";
  ui.matchOverlay.classList.remove("visible");
  ui.homeScreen.classList.add("visible");
});
ui.overlayMenuButton.addEventListener("click", () => {
  audio.uiTap();
  ui.matchOverlay.classList.remove("visible");
  ui.homeScreen.classList.add("visible");
});
ui.overlayReplayButton.addEventListener("click", () => {
  audio.uiTap();
  ui.matchOverlay.classList.remove("visible");
  game.startMatch();
});
ui.audioButton.addEventListener("click", () => {
  audio.unlock();
  audioEnabled = !audioEnabled;
  audio.setEnabled(audioEnabled);
  setVoiceEnabled(audioEnabled);
  ui.audioButton.textContent = audioEnabled ? "音效開啟" : "音效靜音";
  ui.audioSelect.value = audioEnabled ? "on" : "off";
  persist();
});

// ── 操作:鍵盤 ──
window.addEventListener("keydown", (e) => {
  if (e.target && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  if (game.phase === "menu" || game.phase === "done") return;
  audio.unlock();
  const humanBowling = game.humanBowling();
  if (e.code === "Space") {
    if (humanBowling) game.humanPitch();
    else game.swing();
  }
  if (e.code === "Enter" && !e.repeat) game.swing(); // 打者(對決 P1/雙人打擊方)
  if (e.code === "KeyV" && !e.repeat) game.cycleCamView();
  if (humanBowling && game.phase === "ready") {
    if (e.code === "KeyW" || e.code === "ArrowUp") game.moveAim(-1, 0);
    if (e.code === "KeyS" || e.code === "ArrowDown") game.moveAim(1, 0);
    if (e.code === "KeyA" || e.code === "ArrowLeft") game.moveAim(0, -1);
    if (e.code === "KeyD" || e.code === "ArrowRight") game.moveAim(0, 1);
    if (e.code === "KeyQ" && !e.repeat) game.cycleKind(-1);
    if (e.code === "KeyE" && !e.repeat) game.cycleKind(1);
  }
});

// ── 操作:觸控/滑鼠 ──
$("cameraButton").addEventListener("click", () => {
  game.cycleCamView();
});
ui.touchAction.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  audio.unlock();
  if (game.humanBowling()) game.humanPitch();
  else game.swing();
});
ui.canvas.addEventListener("pointerdown", () => {
  audio.unlock();
  if (game.phase === "menu" || game.phase === "done") return;
  if (!game.humanBowling()) game.swing();
});

// PWA
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}


// ── 真實停留 -dwell(07-25 廣佈:開頁到離開單發回報,手機安全;/stats 真實平均+最近一次)──
(function () {
  if (["localhost", "127.0.0.1"].includes(location.hostname)) return;
  var _dwT0 = Date.now(), _dwSent = false;
  function _dwLeave() {
    if (_dwSent) return; _dwSent = true;
    var s = Math.round((Date.now() - _dwT0) / 1000);
    if (s >= 3 && s <= 1800 && navigator.sendBeacon)
      navigator.sendBeacon("https://hfpc-play-stats.summer09201017.workers.dev/api/ping?g=cricket3d-dwell&t=" + s);
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") _dwLeave(); });
  window.addEventListener("pagehide", _dwLeave);
})();
