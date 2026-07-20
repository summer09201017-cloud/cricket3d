# CLAUDE.md — 3D 板球 Cricket(cricket3d)

Vite + Three.js 打擊視角板球。2026-07-20 由 `baseball3d`(3D 棒球・主審視角)fork 換皮而成
(大表 B18,LA2028 運動,非聖經)。沿用底座的 Three 場景/HUD/PWA/播報管線與投打時機引擎。

## 檔案

| 檔 | 用途 |
|---|---|
| `src/game.js` | 全部遊戲邏輯:Three 場景(oval 草地/pitch 土道/三柱門/看台/人物)、狀態機(menu→ready→pitching→result→done)、跑分制規則、AI、雙鏡位相機 |
| `src/main.js` | UI 接線+中文播報(字幕條+人聲)+操作(鍵盤/觸控) |
| `src/voicePhrases.js` | 播報詞庫(固定句)+voiceKey(FNV-1a)——烤製與 runtime 共用 |
| `src/voice.js` | 人聲 runtime:mp3 優先,缺檔=只出字幕(★不用 Web Speech 機器聲) |
| `scripts/gen-voice.mjs` | msedge-tts 烤 mp3(zh-TW-YunJheNeural 雲哲男聲)→ public/voice/;累加式 |
| `src/audio.js` | 合成音效(擊球/接球/歡呼)+觀眾環境聲 |

## 關鍵設計(換皮自棒球)

- **座標**:打擊端三柱門≈原點,+z 朝 keeper/鏡頭、-z 朝 bowler 端(MOUND_Z -17.5)。中央 pitch 土道長條,兩端各一組三柱門 wicket(3 stump + 2 bail)。界繩 BOUNDARY_R 66m。
- **投打彈道**:bowler 助跑衝到 crease + 過肩擲球;球下墜→**彈地一次**(PITCH_KINDS.bounce 落點)→彈起飛向 batsman(`ballPos()`)。batsman 持**平板球棒**(blade+spine+handle,非圓棒)時機揮擊。
- **先擲命運再演軌跡**:`swing()` 按時機窗判 six/four/runs/caught/dot/miss,`launchBall()` 演球飛+落點(接殺一定飛向守備員手套;four 滾地奔界繩;six 飛越)。
- **計分=跑分制**:0/1/2/4/6 分;caught(接殺)/bowled(中柱門,`breakWicket()` 打飛橫木)=出局。局數簡化:N 球 或 N 直 overs(每直 6 球)+ `WICKETS_LIMIT` 3 wicket 換局;追分=先到目標分。
- **雙鏡位**:打擊近景 PLATE_CAM(投打)/全場高景 FIELD_CAM(擊出時)。V 鍵五視角;打擊半局鎖打擊視角(球飛向你才抓得準時機);選擇記 localStorage(ck3d-camview)。
- **人物臉部鐵則**:makePerson 頭上有眼睛+嘴巴(faceDir 控面向);板球白衣(白衣白褲),隊色只在帽+領口分辨攻守;batsman 加白護脛。
- **觀眾**:界繩後三層看台+InstancedMesh 540 顆有臉觀眾;cheerCrowd() 看台彈跳。

## 播報人聲鐵則

- 所有唸出的句子=預烤 mp3(雲哲);**絕不用 Web Speech fallback**。缺檔=只出字幕不唸。
- 動態字幕(含比分/人名)只唸固定部分:pushCommentary(text, tone, spoken)。
- 新增句子:src/voicePhrases.js PHRASES + `node scripts/gen-voice.mjs`(需網路;字串要跟 main.js 完全一致)。

## id / 統計 / SW

- psPing beacon id=`cricket3d`;閘門**只擋 localhost**(絕不用 netlify.app——CF 遷移後一律用 hostname 判斷)。
- SW CACHE_NAME=`cricket3d-nf1`(network-first);標題「3D 板球 Cricket」。

## 驗證

`npm run build` 綠;Playwright 用 `window.__cricket3d` 注入狀態截圖。headless 背景分頁 rAF 會節流——時鐘變慢是測試假象,截圖前先 bringToFront。
