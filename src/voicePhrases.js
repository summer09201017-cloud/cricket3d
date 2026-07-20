// 播報詞庫(固定句,全部預烤 mp3)+key 函式——gen-voice.mjs 與 runtime voice.js 共用,
// 字串差一個字就對不上,新增句子改這裡再跑 node scripts/gen-voice.mjs。
export function voiceKey(text) {
  // FNV-1a(去空白)
  const s = String(text).replace(/\s+/g, "");
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h.toString(36);
}

// 板球播報固定句(動態字幕如「跑 N 分/比分」只唸這裡的固定部分)
export const PHRASES = [
  // 開賽
  "比賽開始!全場屏息以待!",
  "哨聲響起——來打板球吧!",
  "球員就位,比賽開始!",
  // 跑分
  "跑1分!",
  "跑2分!",
  "四分!",
  "六分!",
  // 出局
  "接殺出局!",
  "中柱門!出局!",
  // 換局/終場
  "換局!攻守交換!",
  "比賽結束!",
];
