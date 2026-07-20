// 🏏 3D 板球 Cricket・打擊視角(cricket3d)——由 baseball3d(主審視角棒球)fork 換皮。
// 2026-07-20 換皮範圍(大表 B18,LA2028 運動,非聖經):
//   ① 場地=橢圓草地 oval + 中央長條 pitch 土道;本壘/壘包 → 三柱門 wicket(3 stump+橫木 bail)兩端各一。
//   ② 投打=保留底座「先擲命運再演軌跡」+ 時機窗判定;bowler 助跑 + 過肩擲球(球彈地一次=板球特色),
//      batsman 持平板球棒(flat bat)時機揮擊。
//   ③ 計分=跑分制:0/1/2/4/6 分(打遠/過邊界=4 滾地 or 6 飛越);被接殺 caught / 中柱門 bowled = 出局。
//      局數制簡化:N 球(練習/投球挑戰)或 N 直 overs + 3 wicket(對戰);搶分=先得目標分。
// ★人物臉部鐵則:bowler/batsman/野手/keeper 都有眼睛與嘴巴;板球白衣(隊色只在帽+領口,分辨攻守)。

import * as THREE from "three";

export const DIFFICULTY_LABELS = {
  kids: "幼兒",
  child: "兒童",
  easy: "入門",
  normal: "標準",
  hard: "職業",
};

// window=時機窗倍率(越大越好打);durMul=球速倍率(越大越慢);ballRate=AI 投手偏線外(wide)率;
// kinds=AI bowler 會用的球種;aiBat=AI 打者(你投球時):chase 追打線外率、swing 好球出棒率、dist 結果分布
export const DIFFICULTY_PRESETS = {
  kids:   { window: 2.2,  durMul: 1.35, ballRate: 0.18, kinds: ["slow"],                                      aiBat: { chase: 0.4,  swing: 0.82, dist: { six: 0.02, four: 0.16, runs: 0.5 } } },
  child:  { window: 1.7,  durMul: 1.2,  ballRate: 0.25, kinds: ["slow", "fast"],                              aiBat: { chase: 0.3,  swing: 0.88, dist: { six: 0.03, four: 0.2,  runs: 0.5 } } },
  easy:   { window: 1.35, durMul: 1.1,  ballRate: 0.3,  kinds: ["fast", "slow", "offspin"],                   aiBat: { chase: 0.22, swing: 0.92, dist: { six: 0.04, four: 0.23, runs: 0.48 } } },
  normal: { window: 1.0,  durMul: 1.0,  ballRate: 0.32, kinds: ["fast", "slow", "offspin", "legcutter"],      aiBat: { chase: 0.16, swing: 0.95, dist: { six: 0.05, four: 0.26, runs: 0.46 } } },
  hard:   { window: 0.8,  durMul: 0.92, ballRate: 0.35, kinds: ["fast", "slow", "offspin", "legcutter", "yorker"], aiBat: { chase: 0.1,  swing: 0.97, dist: { six: 0.07, four: 0.29, runs: 0.42 } } },
};

// dur=飛行秒數;brkX=途中橫向偏折(公尺,轉/切);bounce=彈地點(0..1 飛行分數);late=快到 batsman 才折(難讀)
export const PITCH_KINDS = {
  fast:      { label: "🔥 快速球", dur: 1.0,  brkX: 0,    bounce: 0.66, late: false },
  slow:      { label: "🐢 慢速球", dur: 1.6,  brkX: 0,    bounce: 0.58, late: false },
  offspin:   { label: "🌀 指旋球", dur: 1.3,  brkX: 0.34, bounce: 0.6,  late: false },
  legcutter: { label: "⚡ 切球",   dur: 1.12, brkX: 0.42, bounce: 0.64, late: true },
  yorker:    { label: "🎯 快滾球", dur: 1.05, brkX: 0,    bounce: 0.86, late: true },
};

export const GAME_MODES = {
  practice:  { id: "practice",  label: "打擊練習", pitches: 10 },
  pitchduel: { id: "pitchduel", label: "投球挑戰", pitches: 6 },
  match3:    { id: "match3",    label: "短局對戰", innings: 2 },
  racerun:   { id: "racerun",   label: "追分挑戰", innings: 1, targetRuns: 12 },
  duel2p:    { id: "duel2p",    label: "雙人同機", innings: 2 },
};

// ── 場地幾何(公尺,batsman 端 wicket≈原點,+z 朝 keeper/鏡頭,-z 朝 bowler 端) ──
const MOUND_Z = -17.5;            // bowler 端 crease
const RELEASE = { x: 0.2, y: 1.85, z: MOUND_Z + 0.7 };
const STRIKER_WICKET_Z = 0.28;    // 打擊端三柱門(在 batsman 身後、鏡頭前)
const BOWLER_WICKET_Z = MOUND_Z;  // 投球端三柱門
const PITCH_HALF_W = 1.5;         // 中央土道半寬
const BOUNDARY_R = 66;            // 界繩(打過=邊界分)
const BALLS_PER_OVER = 6;
const WICKETS_LIMIT = 3;          // 兒童簡化:每局 3 wicket 即換局
// 好球帶=柱門前的擊球判定區(3D):寬 0.78m、高 0.42~1.3m
const ZONE = { x0: -0.39, x1: 0.39, y0: 0.42, y1: 1.3 };
const ZW = ZONE.x1 - ZONE.x0, ZH = ZONE.y1 - ZONE.y0;
// 5×5 瞄準格(投球模式):內 3×3=柱門線上、外圈=線外(wide)
const GRID_C = [ZONE.x0 - 0.26, ZONE.x0 + ZW / 6, 0, ZONE.x1 - ZW / 6, ZONE.x1 + 0.26];
const GRID_R = [ZONE.y1 + 0.26, ZONE.y1 - ZH / 6, (ZONE.y0 + ZONE.y1) / 2, ZONE.y0 + ZH / 6, ZONE.y0 - 0.26];
const COL_LABEL = ["⬅⬅ 左線外", "左區", "中柱", "右區", "➡➡ 右線外"];
const ROW_LABEL = ["⬆⬆ 過高", "上區", "中柱", "下區", "⬇⬇ 快滾"];
// 中柱門判定(三 stump 的寬度與高度):落在此=直取柱門,漏擊=bowled
const STUMP = { x: 0.14, y0: 0.1, y1: 0.75 };
// 時機窗(秒,乘 difficulty.window)
const WIN = { perfect: 0.08, good: 0.19 };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pickFrom = (arr) => arr[Math.floor(Math.random() * arr.length)];

// 兩個鏡位:打擊近景(投打)/全場高景(擊出、跑分——看得到 pitch、界繩、守備、觀眾)
const PLATE_CAM = { pos: new THREE.Vector3(0, 2.3, 3.6), look: new THREE.Vector3(0, 1.05, -12) };
const FIELD_CAM = { pos: new THREE.Vector3(0, 16.5, 17), look: new THREE.Vector3(0, 0, -26) };
// 視角五檔:打擊半局鎖打擊近景(球飛向你才抓得準時機);投球/AI 打擊半局可 V 切
const BOWLER_CAM = { pos: new THREE.Vector3(0.9, 2.35, -21.3), look: new THREE.Vector3(0, 1.0, 0.6) };
const TOP_CAM = { pos: new THREE.Vector3(0, 33, -7.5), look: new THREE.Vector3(0, 0, -17) };
const LEFT_CAM = { pos: new THREE.Vector3(-27, 9, -13), look: new THREE.Vector3(0, 0.8, -13) };
const RIGHT_CAM = { pos: new THREE.Vector3(27, 9, -13), look: new THREE.Vector3(0, 0.8, -13) };
const CAM_VIEWS = [
  { cam: PLATE_CAM, name: "打擊視角" },
  { cam: BOWLER_CAM, name: "投球端視角" },
  { cam: TOP_CAM, name: "高空俯瞰" },
  { cam: LEFT_CAM, name: "左側視角" },
  { cam: RIGHT_CAM, name: "右側視角" },
];

export class CricketGame {
  constructor({ canvas }) {
    this.canvas = canvas;
    this.onEvent = () => {};
    this.onHud = () => {};
    this.modeId = "practice";
    this.difficulty = "easy";
    this.phase = "menu"; // menu → ready → pitching → result → done
    this.message = "選擇模式後開始比賽。";
    this._raf = 0;
    this._clock = new THREE.Clock();
    this.anims = []; // {obj, from, to, t, dur, onDone?}
    this.setupScene();
    this.resetMatchState();
    this.render();
  }

  // ───────────────────────── 場景 ─────────────────────────
  setupScene() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1c2a4a);
    this.scene.fog = new THREE.Fog(0x1c2a4a, 90, 190);

    this.camera = new THREE.PerspectiveCamera(56, 1, 0.1, 400);
    this.camera.position.set(0, 2.3, 3.6);
    this.camera.lookAt(0, 1.05, -12);
    this.cameraShake = 0;
    this.camView = 0;
    try {
      const saved = Number(localStorage.getItem("ck3d-camview"));
      if ([0, 1, 2, 3, 4].includes(saved)) this.camView = saved;
    } catch { /* 私密模式等 */ }

    const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x27401f, 1.05);
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xfff2d8, 1.15);
    dir.position.set(-30, 60, 20);
    this.scene.add(dir);

    this.buildField();
    this.buildZone();
    this.buildPlayers();

    // 球:紅色板球(白縫線一圈=赤道縫)
    const ballTex = (() => {
      const cv = document.createElement("canvas");
      cv.width = 256; cv.height = 128;
      const c = cv.getContext("2d");
      c.fillStyle = "#a11c1c"; // 板球紅
      c.fillRect(0, 0, 256, 128);
      // 赤道白縫線(橫向一圈)+ 齒紋
      c.strokeStyle = "#f0ece0";
      c.lineWidth = 4;
      c.beginPath(); c.moveTo(0, 64); c.lineTo(256, 64); c.stroke();
      c.lineWidth = 2;
      for (let x = 0; x <= 256; x += 10) {
        c.beginPath(); c.moveTo(x, 58); c.lineTo(x, 70); c.stroke();
      }
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = THREE.RepeatWrapping;
      return t;
    })();
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 24, 24),
      new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.4 }),
    );
    this.ballMesh.visible = false;
    this.scene.add(this.ballMesh);

    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  buildField() {
    // 橢圓外野草地(板球 oval)——大圓盤 + 深淺相間割草環
    const grass = new THREE.Mesh(
      new THREE.CircleGeometry(BOUNDARY_R + 12, 64),
      new THREE.MeshStandardMaterial({ color: 0x2e6b3c, roughness: 1 }),
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.02;
    this.scene.add(grass);
    // 割草環(明暗交替,板球場感)
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(10 + i * 11, 10 + i * 11 + 5.5, 64),
        new THREE.MeshStandardMaterial({ color: i % 2 ? 0x347a44 : 0x2a6338, roughness: 1 }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.015;
      this.scene.add(ring);
    }

    // 中央 pitch 土道(長條;22 碼縮小版)
    const pitch = new THREE.Mesh(
      new THREE.BoxGeometry(PITCH_HALF_W * 2, 0.04, Math.abs(BOWLER_WICKET_Z - STRIKER_WICKET_Z) + 4),
      new THREE.MeshStandardMaterial({ color: 0xc2a878, roughness: 1 }),
    );
    pitch.position.set(0, 0.01, (BOWLER_WICKET_Z + STRIKER_WICKET_Z) / 2);
    this.scene.add(pitch);
    // 兩端 crease 白線
    const creaseMat = new THREE.MeshBasicMaterial({ color: 0xf5f5f0 });
    for (const z of [STRIKER_WICKET_Z - 1.2, BOWLER_WICKET_Z + 1.2]) {
      const crease = new THREE.Mesh(new THREE.PlaneGeometry(PITCH_HALF_W * 2, 0.12), creaseMat);
      crease.rotation.x = -Math.PI / 2;
      crease.position.set(0, 0.03, z);
      this.scene.add(crease);
    }

    // 三柱門 wicket ×2(3 stump + 橫木 bail)
    this.strikerWicket = this.makeWicket(STRIKER_WICKET_Z);
    this.bowlerWicket = this.makeWicket(BOWLER_WICKET_Z);
    this.scene.add(this.strikerWicket, this.bowlerWicket);

    // 界繩(白色細環,標邊界)
    const rope = new THREE.Mesh(
      new THREE.TorusGeometry(BOUNDARY_R, 0.16, 8, 96),
      new THREE.MeshStandardMaterial({ color: 0xf2efe4, roughness: 0.7 }),
    );
    rope.rotation.x = -Math.PI / 2;
    rope.position.y = 0.16;
    this.scene.add(rope);

    // 觀眾看台(界繩後三層)+人群
    this.crowdGroup = new THREE.Group();
    const standMat = new THREE.MeshStandardMaterial({ color: 0x3a4255, roughness: 1, side: THREE.DoubleSide });
    for (let tier = 0; tier < 3; tier++) {
      const r = BOUNDARY_R + 3 + tier * 4;
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, 2.6, 48, 1, true, Math.PI * 0.72, Math.PI * 0.56),
        standMat,
      );
      stand.position.y = 2.6 + tier * 2.4;
      this.crowdGroup.add(stand);
    }
    // 觀眾臉部鐵則:膚色頭+彩衣身+眼白/瞳孔+嘴;環形看台逐人朝向球場中央
    const palette = [0xffd24a, 0xe05040, 0x38a9ff, 0x5ad06a, 0xf2d8b0, 0xd7a6ff, 0xff9a62];
    const skins = [0xf2c89a, 0xe6b183, 0xd9a06f];
    const N_CROWD = 540;
    const cHeads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 8, 8), new THREE.MeshStandardMaterial({ roughness: 0.9 }), N_CROWD);
    const cTorsos = new THREE.InstancedMesh(new THREE.BoxGeometry(0.56, 0.7, 0.38), new THREE.MeshStandardMaterial({ roughness: 1 }), N_CROWD);
    const cEyes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.076, 6, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), N_CROWD * 2);
    const cPupils = new THREE.InstancedMesh(new THREE.SphereGeometry(0.038, 5, 5), new THREE.MeshStandardMaterial({ color: 0x1a1a1a }), N_CROWD * 2);
    const cMouths = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 6), new THREE.MeshStandardMaterial({ color: 0x8a2e2e }), N_CROWD);
    const cDummy = new THREE.Object3D();
    const cPick = (a) => a[Math.floor(Math.random() * a.length)];
    const cPut = (inst, idx, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) => {
      cDummy.position.set(x, y, z);
      cDummy.rotation.set(0, ry, 0);
      cDummy.scale.set(sx, sy, sz);
      cDummy.updateMatrix();
      inst.setMatrixAt(idx, cDummy.matrix);
    };
    for (let i = 0; i < N_CROWD; i++) {
      const tier = i % 3;
      const r = BOUNDARY_R + 3 + tier * 4 + rand(-0.8, 0.8);
      const phi = rand(-Math.PI / 4 * 0.95, Math.PI / 4 * 0.95);
      const x = Math.sin(phi) * r;
      const z = -Math.cos(phi) * r;
      const y = 4.1 + tier * 2.4 + rand(-0.2, 0.2);
      const rh = Math.hypot(x, z) || 1;
      const fx = -x / rh, fz = -z / rh; // 朝球場中央
      const px = -fz, pz = fx;          // 側向
      const yaw = Math.atan2(fx, fz);
      cPut(cHeads, i, x, y, z);
      cHeads.setColorAt(i, new THREE.Color(cPick(skins)));
      cPut(cTorsos, i, x, y - 0.7, z, 1, 1, 1, yaw);
      cTorsos.setColorAt(i, new THREE.Color(cPick(palette)));
      cPut(cEyes, i * 2, x + fx * 0.28 + px * 0.15, y + 0.08, z + fz * 0.28 + pz * 0.15);
      cPut(cEyes, i * 2 + 1, x + fx * 0.28 - px * 0.15, y + 0.08, z + fz * 0.28 - pz * 0.15);
      cPut(cPupils, i * 2, x + fx * 0.35 + px * 0.15, y + 0.08, z + fz * 0.35 + pz * 0.15);
      cPut(cPupils, i * 2 + 1, x + fx * 0.35 - px * 0.15, y + 0.08, z + fz * 0.35 - pz * 0.15);
      if (i % 2 === 0) cPut(cMouths, i, x + fx * 0.31, y - 0.13, z + fz * 0.31, 1.8, 0.45, 0.5, yaw);
      else cPut(cMouths, i, x + fx * 0.32, y - 0.12, z + fz * 0.32, 0.8, 1.0, 0.8, yaw);
    }
    for (const inst of [cHeads, cTorsos, cEyes, cPupils, cMouths]) inst.instanceMatrix.needsUpdate = true;
    if (cHeads.instanceColor) cHeads.instanceColor.needsUpdate = true;
    if (cTorsos.instanceColor) cTorsos.instanceColor.needsUpdate = true;
    this.crowd = cHeads;
    this.crowdGroup.add(cHeads, cTorsos, cEyes, cPupils, cMouths);
    this.scene.add(this.crowdGroup);
    this.crowdCheerT = 0;

    // 後方大計分板(板球:總分/wicket/overs)
    this.sbCanvas = document.createElement("canvas");
    this.sbCanvas.width = 1024; this.sbCanvas.height = 384;
    this.sbCtx = this.sbCanvas.getContext("2d");
    this.sbTexture = new THREE.CanvasTexture(this.sbCanvas);
    const sbMat = new THREE.MeshBasicMaterial({ map: this.sbTexture });
    const sb = new THREE.Mesh(new THREE.PlaneGeometry(46, 17.25), sbMat);
    sb.position.set(0, 16, -84);
    this.scene.add(sb);
    const sbPole = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 8, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x3a4255 }),
    );
    sbPole.position.set(0, 5, -84.5);
    this.scene.add(sbPole);

    // 夜賽燈塔(裝飾)
    const lightMat = new THREE.MeshStandardMaterial({ color: 0x8a8f9a });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe9a0 });
    for (const sx of [-44, 44]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 22, 8), lightMat);
      pole.position.set(sx, 11, -44);
      this.scene.add(pole);
      const bulbs = new THREE.Mesh(new THREE.BoxGeometry(6, 2.4, 0.8), bulbMat);
      bulbs.position.set(sx, 23, -44);
      this.scene.add(bulbs);
    }
  }

  // 三柱門:3 支 stump + 頂端 2 根橫木 bail(可被打飛=bowled)
  makeWicket(z) {
    const g = new THREE.Group();
    g.position.set(0, 0, z);
    const stumpMat = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.6 });
    const bailMat = new THREE.MeshStandardMaterial({ color: 0xd8c49a, roughness: 0.5 });
    const H = 0.71;
    for (const dx of [-0.12, 0, 0.12]) {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, H, 10), stumpMat);
      stump.position.set(dx, H / 2, 0);
      g.add(stump);
    }
    const bails = [];
    for (const bx of [-0.06, 0.06]) {
      const bail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.02, 0.024), bailMat);
      bail.position.set(bx, H + 0.015, 0);
      bail.userData.home = bail.position.clone();
      g.add(bail);
      bails.push(bail);
    }
    g.userData.bails = bails;
    return g;
  }

  breakWicket() {
    // bowled:橫木(bail)被打飛,四散落地
    const bails = this.strikerWicket.userData.bails;
    for (const bail of bails) {
      const home = bail.userData.home;
      this.anims.push({
        obj: bail,
        from: bail.position.clone(),
        to: new THREE.Vector3(home.x + rand(-0.5, 0.5), 0.03, home.z + rand(0.2, 0.7)),
        t: 0, dur: 0.5,
      });
    }
    this.cameraShake = Math.max(this.cameraShake, 0.22);
  }

  resetWicket() {
    if (!this.strikerWicket) return;
    for (const bail of this.strikerWicket.userData.bails) bail.position.copy(bail.userData.home);
  }

  buildZone() {
    // 擊球判定區(半透明)+選格準星(投球模式)
    this.zoneGroup = new THREE.Group();
    const frameMat = new THREE.LineBasicMaterial({ color: 0xffe070, transparent: true, opacity: 0.9 });
    const gridMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 });
    const mkLine = (pts, mat) => {
      const gg = new THREE.BufferGeometry().setFromPoints(pts);
      return new THREE.Line(gg, mat);
    };
    const { x0, x1, y0, y1 } = ZONE;
    this.zoneGroup.add(
      mkLine([
        new THREE.Vector3(x0, y0, 0), new THREE.Vector3(x1, y0, 0),
        new THREE.Vector3(x1, y1, 0), new THREE.Vector3(x0, y1, 0),
        new THREE.Vector3(x0, y0, 0),
      ], frameMat),
    );
    for (let i = 1; i <= 2; i++) {
      const gx = x0 + ((x1 - x0) * i) / 3;
      const gy = y0 + ((y1 - y0) * i) / 3;
      this.zoneGroup.add(mkLine([new THREE.Vector3(gx, y0, 0), new THREE.Vector3(gx, y1, 0)], gridMat));
      this.zoneGroup.add(mkLine([new THREE.Vector3(x0, gy, 0), new THREE.Vector3(x1, gy, 0)], gridMat));
    }
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(x1 - x0, y1 - y0),
      new THREE.MeshBasicMaterial({ color: 0xffe070, transparent: true, opacity: 0.06 }),
    );
    fill.position.set(0, (y0 + y1) / 2, 0);
    this.zoneGroup.add(fill);
    this.zoneGroup.position.z = STRIKER_WICKET_Z - 0.5; // 判定區在柱門前一點
    this.scene.add(this.zoneGroup);

    this.crosshair = new THREE.Mesh(
      new THREE.RingGeometry(0.055, 0.085, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe070, transparent: true, opacity: 0.95 }),
    );
    this.crosshair.visible = false;
    this.scene.add(this.crosshair);
  }

  // 小人(★臉部鐵則:眼睛+嘴巴;板球白衣=白衣白褲,隊色只在帽+領口以分辨攻守)
  // faceDir=頭面向 +z(朝鏡頭) or -z(朝 bowler);pads=batsman 護具簡化(白護脛)
  makePerson(teamColor, { faceDir = 1, scale = 1, pads = false } = {}) {
    const g = new THREE.Group();
    const jersey = new THREE.MeshStandardMaterial({ color: 0xf3f0e6, roughness: 0.85 }); // 白衣
    const pants = new THREE.MeshStandardMaterial({ color: 0xece9dd, roughness: 0.9 });   // 白褲
    const accent = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.7 }); // 領口(隊色)
    const capMat = new THREE.MeshStandardMaterial({ color: teamColor });                 // 帽(隊色)
    const skin = new THREE.MeshStandardMaterial({ color: 0xf2d8b0, roughness: 0.7, emissive: 0x8a7355, emissiveIntensity: 0.5 });
    const dark = new THREE.MeshBasicMaterial({ color: 0x2a2018 });
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf0eee4, roughness: 0.85 }); // 白鞋
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x2b2119, roughness: 0.85 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0xfbfaf4, roughness: 0.7 });

    const mkLimb = ({ upperMat, lowerMat, upperLen, lowerLen, upperR, lowerR, end, thumbSide = 1, pad = false }) => {
      const pivot = new THREE.Group();
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(upperR, upperLen, 4, 8), upperMat);
      upper.position.y = -upperLen / 2;
      pivot.add(upper);
      const joint = new THREE.Group();
      joint.position.y = -upperLen;
      pivot.add(joint);
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(lowerR, lowerLen, 4, 8), lowerMat);
      lower.position.y = -lowerLen / 2;
      joint.add(lower);
      if (pad) { // batsman 護脛(白護具,包在小腿前)
        const shin = new THREE.Mesh(new THREE.BoxGeometry(lowerR * 2.6, lowerLen * 0.95, lowerR * 1.4), padMat);
        shin.position.set(0, -lowerLen / 2, lowerR * 0.9);
        joint.add(shin);
      }
      if (end === "foot") {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(lowerR * 2.1, lowerR, lowerR * 3.4), shoeMat);
        foot.position.set(0, -lowerLen - lowerR * 0.4, lowerR * 0.9);
        joint.add(foot);
      } else {
        const r = lowerR;
        const hand = new THREE.Group();
        hand.position.y = -lowerLen - r * 0.2;
        const palm = new THREE.Mesh(new THREE.BoxGeometry(r * 2.2, r * 1.7, r * 1.0), skin);
        palm.position.y = -r * 0.85;
        hand.add(palm);
        for (let fi = 0; fi < 4; fi += 1) {
          const finger = new THREE.Mesh(new THREE.BoxGeometry(r * 0.44, r * 1.25, r * 0.55), skin);
          finger.position.set((fi - 1.5) * r * 0.54, -r * 2.1, 0);
          finger.rotation.x = 0.14;
          hand.add(finger);
        }
        const thumb = new THREE.Mesh(new THREE.BoxGeometry(r * 0.5, r * 1.0, r * 0.55), skin);
        thumb.position.set(thumbSide * r * 1.3, -r * 0.95, r * 0.1);
        thumb.rotation.z = thumbSide * -0.55;
        hand.add(thumb);
        joint.add(hand);
      }
      return { pivot, joint };
    };

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.76, 0.32), jersey);
    chest.position.y = 1.42;
    // 隊色領口(一道)
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.34), accent);
    collar.position.y = 1.76;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.2, 12), skin);
    neck.position.y = 1.88;
    const waist = new THREE.Group();
    waist.position.y = 1.16;
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.3, 0.27), jersey);
    belly.position.y = -0.05;
    const hip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.27), pants);
    hip.position.y = -0.26;
    waist.add(belly, hip);

    const head = new THREE.Group();
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 18), skin);
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), skin);
    earL.scale.set(0.45, 1, 0.8);
    earL.position.set(-0.245, -0.01, 0);
    const earR = earL.clone();
    earR.position.x = 0.245;
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.265, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), hairMat);
    hairCap.position.y = 0.01;
    hairCap.rotation.x = -0.22;
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.255, 16, 8, Math.PI, Math.PI, Math.PI * 0.35, Math.PI * 0.22), hairMat);
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), white); eL.position.set(-0.09, 0.06, 0.21);
    const eR = eL.clone(); eR.position.x = 0.09;
    const pL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), dark); pL.position.set(-0.09, 0.06, 0.25);
    const pR = pL.clone(); pR.position.x = 0.09;
    const bL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), dark); bL.position.set(-0.09, 0.14, 0.22); bL.rotation.z = 0.18;
    const bR = bL.clone(); bR.position.x = 0.09; bR.rotation.z = -0.18;
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 8, 14, Math.PI), dark);
    mouth.position.set(0, -0.08, 0.21);
    mouth.rotation.z = Math.PI;
    head.add(skull, earL, earR, hairCap, hairBack, eL, eR, pL, pR, bL, bR, mouth);
    head.position.y = 2.12;
    // 隊色板球帽(蓋在髮上)+帽簷
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.275, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), capMat);
    cap.position.y = 0.03;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.03, 12, 1, false, -Math.PI / 2, Math.PI), capMat);
    brim.position.set(0, 0.05, 0.24);
    head.add(cap, brim);
    head.rotation.y = faceDir === 1 ? 0 : Math.PI;

    const legLimbL = mkLimb({ upperMat: pants, lowerMat: pants, upperLen: 0.40, lowerLen: 0.38, upperR: 0.09, lowerR: 0.072, end: "foot", pad: pads });
    legLimbL.pivot.position.set(-0.15, 1.0, 0);
    legLimbL.joint.rotation.x = 0.08;
    const legLimbR = mkLimb({ upperMat: pants, lowerMat: pants, upperLen: 0.40, lowerLen: 0.38, upperR: 0.09, lowerR: 0.072, end: "foot", pad: pads });
    legLimbR.pivot.position.set(0.15, 1.0, 0);
    legLimbR.joint.rotation.x = 0.08;
    if (faceDir === -1) {
      legLimbL.pivot.rotation.y = Math.PI;
      legLimbR.pivot.rotation.y = Math.PI;
    }
    const armLimbL = mkLimb({ upperMat: jersey, lowerMat: skin, upperLen: 0.27, lowerLen: 0.26, upperR: 0.07, lowerR: 0.058, end: "hand", thumbSide: 1 });
    armLimbL.pivot.position.set(-0.4, 1.72, 0);
    armLimbL.joint.rotation.x = -0.25;
    const armLimbR = mkLimb({ upperMat: jersey, lowerMat: skin, upperLen: 0.27, lowerLen: 0.26, upperR: 0.07, lowerR: 0.058, end: "hand", thumbSide: -1 });
    armLimbR.pivot.position.set(0.4, 1.72, 0);
    armLimbR.joint.rotation.x = -0.25;

    g.add(chest, collar, neck, waist, head, armLimbL.pivot, armLimbR.pivot, legLimbL.pivot, legLimbR.pivot);
    g.scale.setScalar(scale * 0.62);
    g.userData = { head, armR: armLimbR.pivot, armL: armLimbL.pivot, jerseyMats: [capMat, accent] };
    return g;
  }

  buildPlayers() {
    // bowler(面向鏡頭 +z,從 bowler 端擲球)
    this.bowlerMesh = this.makePerson(0xc83a3a, { faceDir: 1 });
    this.bowlerMesh.position.set(0, 0.4, BOWLER_WICKET_Z);
    this.scene.add(this.bowlerMesh);

    // batsman(站打擊端,面向 bowler -z;持平板球棒+護脛)
    this.batterMesh = this.makePerson(0x2a5ac8, { faceDir: -1, pads: true });
    this.batSide = 1; // 1=右打/-1=左打——每個打席隨機
    this.batterMesh.position.set(0.55, 0, -0.15);
    // 平板球棒(flat bat):長方形刀身 blade + 背脊 spine + 握把 handle(★不是圓棒)
    this.bat = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0xe6cf9c, roughness: 0.55 });
    const grip = new THREE.MeshStandardMaterial({ color: 0x30302f, roughness: 0.9 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.3, 10), grip);
    handle.position.y = 0.95;
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.05), wood);
    shoulder.position.y = 0.74;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.58, 0.04), wood); // 平板刀身
    blade.position.y = 0.4;
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.03), wood);    // 背脊
    spine.position.set(0, 0.4, -0.03);
    this.bat.add(handle, shoulder, blade, spine);
    this.batPivot = new THREE.Group();
    this.batPivot.add(this.bat);
    this.scene.add(this.batPivot);
    this.scene.add(this.batterMesh);
    this.swingT = 0;
    this.swingPlaneY = 0.9;
    this.buildDefense();
  }

  // 套用打擊區(左/右打):側身面向 bowler,頭轉向來球
  applyBatSide(side) {
    this.batSide = side;
    this.batterMesh.position.set(0.55 * side, 0, -0.15);
    this.batterMesh.rotation.y = (Math.PI / 2) * side * 0.92;
    const head = this.batterMesh.userData.head;
    if (head) head.rotation.y = -side * 2.2;
  }

  buildDefense() {
    // wicket-keeper(蹲在打擊端柱門後,面向 bowler;漏擊/接殺由他處理)
    this.keeperMesh = this.makePerson(0xc83a3a, { faceDir: -1, scale: 0.95 });
    this.keeperMesh.scale.y = 0.68; // 蹲
    // 站柱門後偏一側,不擋住三柱門(讓打擊視角看得見 stump)
    this.keeperMesh.position.set(-0.95, 0, 1.7);
    this.scene.add(this.keeperMesh);

    // 守備員(自動守備演出用;顏色隨守備方換)——板球環形守備位
    this.fielders = [];
    const spots = [
      [10, -8], [-9, -10], [14, -20], [-15, -22],  // 內環
      [-26, -40], [0, -52], [26, -40],             // 外環
    ];
    for (const [x, z] of spots) {
      const f = this.makePerson(0xc83a3a, { faceDir: 1, scale: 0.96 });
      f.position.set(x, 0, z);
      f.userData.home = new THREE.Vector3(x, 0, z);
      this.fielders.push(f);
      this.scene.add(f);
    }
  }

  setTeamColors() {
    // 你打擊=打者藍帽/守備紅帽;AI(阿福)打擊=打者紅帽/守備藍帽(白衣不變,只換帽+領口)
    const BLUE = 0x2a5ac8, RED = 0xc83a3a;
    const batting = this.humanBatting() ? BLUE : RED;
    const fielding = batting === BLUE ? RED : BLUE;
    const paint = (mesh, color) => {
      for (const m of mesh.userData.jerseyMats || []) m.color.setHex(color);
    };
    paint(this.batterMesh, batting);
    paint(this.bowlerMesh, fielding);
    paint(this.keeperMesh, fielding);
    for (const f of this.fielders) paint(f, fielding);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ───────────────────────── 比賽狀態 ─────────────────────────
  resetMatchState() {
    this.score = { home: 0, away: 0 };         // 兩隊總跑分
    this.wicketsFallen = { home: 0, away: 0 };  // 兩隊落球數(顯示 45/2)
    this.wickets = 0;      // 本局已失 wicket
    this.runs = 0;         // 本局跑分(冗餘,方便)
    this.ballsInInnings = 0; // 本局已投球數
    this.ballsBowled = 0;    // 累計投球數
    this.inning = 1;
    this.half = "top";     // top=主隊(你/P1)打擊
    this.ball = null;
    this.hitFly = null;
    this.aiPlan = null;
    this.aiT = 0;
    this.aimRow = 2;
    this.aimCol = 2;
    this.pitchKindIdx = 0;
    this.resultT = 0;
    this.stars = 0;
    this._missPending = null;
    this._missDone = false;
    this.queueHalfSwitch = false;
    this.resetWicket();
  }

  get preset() { return DIFFICULTY_PRESETS[this.difficulty]; }
  get mode() { return GAME_MODES[this.modeId]; }
  // 誰打擊/投球是「人」:practice=人打;pitchduel=人投;match3=上半人打/下半人投;duel2p=都人;racerun=人打
  humanBatting() {
    if (this.modeId === "practice") return true;
    if (this.modeId === "pitchduel") return false;
    if (this.modeId === "duel2p") return true;
    if (this.modeId === "racerun") return true;
    return this.half === "top";
  }
  humanBowling() {
    if (this.modeId === "practice") return false;
    if (this.modeId === "pitchduel") return true;
    if (this.modeId === "duel2p") return true;
    if (this.modeId === "racerun") return false;
    return this.half === "bottom";
  }
  battingTeam() { return this.half === "top" ? "home" : "away"; }
  inningsMode() { return this.modeId === "match3" || this.modeId === "duel2p"; }

  applyPresentation({ difficulty, modeId, pitchCount, innings, targetRuns }) {
    if (DIFFICULTY_PRESETS[difficulty]) this.difficulty = difficulty;
    if (GAME_MODES[modeId]) this.modeId = modeId;
    // ★量值通則:球數/直數(overs)/目標分一律玩家輸入,GAME_MODES 只是預設
    if (pitchCount >= 1) this.ballLimit = Math.min(30, Math.round(pitchCount));
    if (innings >= 1) this.oversLimit = Math.min(9, Math.round(innings)); // 「局數」欄位當 overs
    if (targetRuns >= 1) this.targetRuns = Math.min(60, Math.round(targetRuns));
  }

  startMatch() {
    this.resetMatchState();
    this.setTeamColors();
    this.applyBatSide(Math.random() < 0.5 ? 1 : -1);
    this.enterReady(true);
    this.emit("match-start", {});
    this.pushHud();
  }

  emit(type, payload) { this.onEvent({ type, ...payload }); }

  cheerCrowd(strength = 1) { this.crowdCheerT = Math.max(this.crowdCheerT, 1.4 * strength); }

  // ───────────────────────── 投球 ─────────────────────────
  cycleKind(dir) {
    const kinds = this.humanBowling() ? Object.keys(PITCH_KINDS) : this.preset.kinds;
    this.pitchKindIdx = (this.pitchKindIdx + dir + kinds.length) % kinds.length;
    this.pushHud();
  }
  moveAim(dr, dc) {
    this.aimRow = clamp(this.aimRow + dr, 0, 4);
    this.aimCol = clamp(this.aimCol + dc, 0, 4);
    this.pushHud();
  }
  currentKind() {
    const kinds = this.humanBowling() ? Object.keys(PITCH_KINDS) : this.preset.kinds;
    return kinds[this.pitchKindIdx % kinds.length];
  }

  humanPitch() {
    if (this.phase !== "ready" || !this.humanBowling()) return;
    const tx = GRID_C[this.aimCol] + rand(-0.03, 0.03);
    const ty = GRID_R[this.aimRow] + rand(-0.03, 0.03);
    this.bowl(this.currentKind(), tx, ty);
  }

  aiPitch() {
    const p = this.preset;
    const kind = pickFrom(p.kinds);
    let tx, ty;
    if (Math.random() < p.ballRate) { // 線外(wide)
      const side = Math.floor(Math.random() * 4);
      if (side === 0) { tx = rand(ZONE.x0, ZONE.x1); ty = ZONE.y1 + rand(0.18, 0.3); }
      else if (side === 1) { tx = rand(ZONE.x0, ZONE.x1); ty = ZONE.y0 - rand(0.14, 0.26); }
      else if (side === 2) { tx = ZONE.x0 - rand(0.18, 0.3); ty = rand(ZONE.y0, ZONE.y1); }
      else { tx = ZONE.x1 + rand(0.18, 0.3); ty = rand(ZONE.y0, ZONE.y1); }
    } else { // 攻柱門
      tx = rand(ZONE.x0 + 0.06, ZONE.x1 - 0.06);
      ty = rand(ZONE.y0 + 0.08, ZONE.y1 - 0.08);
    }
    this.bowl(kind, tx, ty);
  }

  bowl(kind, tx, ty) {
    const spec = PITCH_KINDS[kind];
    const onZone = tx >= ZONE.x0 - 0.05 && tx <= ZONE.x1 + 0.05 && ty >= ZONE.y0 - 0.05 && ty <= ZONE.y1 + 0.05;
    this.ball = {
      t: 0,
      dur: spec.dur * this.preset.durMul,
      kind, tx, ty,
      brkX: spec.brkX ? (Math.random() < 0.5 ? -spec.brkX : spec.brkX) : 0,
      bounce: spec.bounce,
      late: spec.late,
      isStrike: onZone, // 落在判定區(可安全揮擊)
      swung: false,
    };
    this.phase = "pitching";
    this.hitFly = null;
    this._missPending = null;
    this._missDone = false;
    this.ballMesh.visible = true;
    // bowler 助跑:從幾步後衝到 crease + 過肩擲球(arm-over 在 render 依 ball.t 抬)
    this.bowlerMesh.position.set(0, 0.4, BOWLER_WICKET_Z - 2.4);
    this.anims.push({ obj: this.bowlerMesh, from: this.bowlerMesh.position.clone(), to: new THREE.Vector3(0, 0.4, BOWLER_WICKET_Z), t: 0, dur: 0.5, run: true });
    this.emit("bowl", { kind: PITCH_KINDS[kind].label });
    // AI 打者出棒計畫(照結果反推時間點)
    if (!this.humanBatting()) {
      const ai = this.preset.aiBat;
      const swings = this.ball.isStrike ? Math.random() < ai.swing : Math.random() < ai.chase;
      if (!swings) this.aiPlan = { swing: false };
      else {
        const w = this.windows();
        const roll = Math.random();
        const d = this.ball.isStrike ? ai.dist : { six: 0, four: 0.08, runs: 0.4 };
        let adt;
        if (roll < d.six) adt = Math.random() * w.perfect;                                    // six
        else if (roll < d.six + d.four) adt = w.perfect + 0.02 + Math.random() * Math.max(0.02, w.good * 0.5 - w.perfect - 0.02); // four
        else if (roll < d.six + d.four + d.runs) adt = w.good * 0.5 + 0.02 + Math.random() * (w.good * 0.5); // runs/caught
        else adt = w.good + 0.03 + Math.random() * w.good; // 漏擊/dot
        this.aiPlan = { swing: true, at: this.ball.dur - adt };
      }
    } else this.aiPlan = null;
    this.pushHud();
  }

  // V 鍵/按鈕循環視角:打擊半局鎖打擊近景(玩法根基),投球/AI 打擊半局任切
  cycleCamView() {
    if (this.humanBatting()) {
      this.emit("status", { text: "打擊半局固定打擊視角——球彈起飛向你才抓得準時機!" });
      return;
    }
    this.camView = (this.camView + 1) % CAM_VIEWS.length;
    try { localStorage.setItem("ck3d-camview", String(this.camView)); } catch { /* ignore */ }
    this.emit("status", { text: `視角切換:${CAM_VIEWS[this.camView].name}。` });
  }

  windows() {
    const s = this.preset.window;
    return { perfect: WIN.perfect * s, good: WIN.good * s };
  }

  onStumps(b) {
    return Math.abs(b.tx) <= STUMP.x && b.ty >= STUMP.y0 && b.ty <= STUMP.y1;
  }

  // 板球彈道:過肩擲出 → 下墜 → 彈地一次(bounce 點) → 彈起飛向 batsman
  ballPos(b) {
    const p = Math.min(1.32, b.t / b.dur);
    const pp = Math.min(1, p);
    const x = RELEASE.x + (b.tx - RELEASE.x) * p + Math.sin(Math.PI * (b.late ? Math.pow(pp, 2.2) : pp)) * b.brkX;
    const z = RELEASE.z + (0.35 - RELEASE.z) * p;
    const pb = b.bounce;
    let y;
    if (p < pb) {
      const u = p / pb;                    // 下墜(加速)
      y = RELEASE.y + (0.13 - RELEASE.y) * (u * u);
    } else {
      const u = (p - pb) / (1 - pb);       // 彈起至 batsman 擊球高度
      y = 0.13 + (b.ty - 0.13) * u + Math.sin(u * Math.PI) * 0.16;
    }
    if (b.kind === "slow") y += Math.sin(pp * Math.PI) * 0.25; // 慢球吊高
    return new THREE.Vector3(x, Math.max(0.11, y), z);
  }

  // ───────────────────────── 揮擊與判定 ─────────────────────────
  swing() {
    if (this.phase !== "pitching" || !this.ball || this.ball.swung) return;
    if (!this.humanBatting() && !this._aiSwinging) return;
    const b = this.ball;
    b.swung = true;
    const w = this.windows();
    const adt = Math.abs(b.t - b.dur);
    let outcome;
    if (adt <= w.perfect) outcome = "six";
    else if (adt <= w.good * 0.5) outcome = "four";
    else if (adt <= w.good) outcome = Math.random() < 0.6 ? "runs" : "caught";
    else if (adt <= w.good * 1.9) outcome = Math.random() < 0.5 ? "dot" : "caught";
    else outcome = "miss";
    // 追打線外(wide):打不好——six 降 four、four 半數降 runs、runs 部分變 dot
    if (!b.isStrike) {
      if (outcome === "six") outcome = "four";
      else if (outcome === "four" && Math.random() < 0.5) outcome = "runs";
      else if (outcome === "runs" && Math.random() < 0.3) outcome = "dot";
    }
    if (outcome === "miss") {
      // 揮空:立刻揮棒但錯過球,球續飛向柱門/keeper
      this.swingT = 0.14;
      this.swingPlaneY = clamp(b.ty + (Math.random() < 0.5 ? -0.3 : 0.3), 0.35, 1.55);
      this.beginMiss();
    } else {
      b.pendingOutcome = outcome;
      if (b.t >= b.dur) this.contactNow();
    }
  }

  // 球抵達擊球區的接觸瞬間:起揮(掃擊面=球的彈起高度)
  contactNow() {
    const b = this.ball;
    if (!b || !b.pendingOutcome || b.contactScheduled) return;
    b.contactScheduled = true;
    this.swingT = 0.14;
    this.swingPlaneY = clamp(b.ty, 0.4, 1.4);
    this._contactDelay = 0.06;
  }

  // 漏擊/放過:球續飛,抵達柱門線時判 bowled(中柱門)或 dot(0 分)
  beginMiss() {
    const b = this.ball;
    this._missPending = this.onStumps(b) ? "bowled" : "dot";
    this._missDone = false;
    this.phase = "result";
    this.resultT = Math.max(0, b.dur - b.t) + (this._missPending === "bowled" ? 1.0 : 0.8);
    this.pushHud();
  }

  // 放過不揮(球抵達):等同 beginMiss
  take() {
    this.ball.swung = true;
    this.beginMiss();
  }

  resolveShot(outcome) {
    const pos = this.ballPos(this.ball);
    this.ball = null;
    this.launchBall(outcome, pos);
    this.pushHud();
  }

  // 先擲命運,再演軌跡——★判定=畫面:
  //   接殺 caught 的球一定飛向某守備員手套;four 滾地奔向界繩;six 飛越界繩;runs 落守備空檔。
  launchBall(type, from) {
    let to, dist, peak;
    if (type === "caught") {
      const f = pickFrom(this.fielders);
      const home = f.userData.home;
      to = new THREE.Vector3(home.x + rand(-1.2, 1.2), 1.15, home.z + rand(-1.2, 1.2));
      dist = Math.hypot(to.x, to.z);
      peak = rand(9, 14);
    } else {
      let angle = 0;
      if (type === "six") { dist = rand(BOUNDARY_R + 4, BOUNDARY_R + 18); peak = rand(15, 22); }
      else if (type === "four") { dist = rand(BOUNDARY_R - 4, BOUNDARY_R + 3); peak = rand(2.5, 5); } // 低平滾地奔界繩
      else if (type === "runs") { dist = rand(22, 44); peak = rand(4, 8); }
      else { dist = rand(6, 14); peak = rand(1, 3); } // dot
      // 落點避開守備員(取樣挑離最近守備員最遠的點)
      let best = null;
      for (let i = 0; i < 10; i++) {
        angle = rand(-Math.PI / 4 + 0.1, Math.PI / 4 - 0.1);
        const cand = new THREE.Vector3(Math.sin(angle) * dist, 0.2, -Math.cos(angle) * dist);
        const nearest = Math.min(...this.fielders.map((f) => Math.hypot(f.position.x - cand.x, f.position.z - cand.z)));
        if (!best || nearest > best.nearest) best = { cand, nearest };
        if (type !== "six" && type !== "four" && nearest >= 6) { best = { cand, nearest }; break; }
      }
      to = best.cand;
    }
    this.hitFly = { from: from.clone(), to, t: 0, dur: clamp(dist / 34, 0.85, 2.0), peak, type };
    // four/runs 落地後續滾(奔向界繩/守備追撿)
    if (type === "four" || type === "runs") {
      const dir = new THREE.Vector3(to.x - from.x, 0, to.z - from.z).normalize();
      const rollDist = type === "four" ? rand(4, 8) : rand(3, 6);
      this.hitFly.roll = { dir, dist: rollDist, dur: clamp(rollDist / 5, 0.7, 1.8) };
      if (type === "runs") {
        const rollEnd = to.clone().addScaledVector(dir, rollDist).setY(0);
        this.sendFielder(rollEnd, this.hitFly.dur + this.hitFly.roll.dur, () => { if (this.hitFly && this.hitFly.roll) this.hitFly._fielderArrived = true; });
      }
    }
    this.phase = "result";
    this.resultT = this.hitFly.dur + (type === "six" ? 1.4 : 1.0);
    if (type === "caught") this.sendFielder(to, this.hitFly.dur);
    this.cameraShake = type === "six" ? 0.3 : 0.12;
    this.emit("contact", { type });
  }

  sendFielder(to, dur, onDone) {
    let best = null;
    for (const f of this.fielders) {
      const d = f.position.distanceTo(to);
      if (!best || d < best.d) best = { f, d };
    }
    if (!best) return;
    this.catchFielder = best.f;
    this.anims.push({ obj: best.f, from: best.f.position.clone(), to: to.clone().setY(0), t: 0, dur: Math.max(0.5, dur * 0.85), back: true, run: true, onDone });
  }

  addRuns(n) {
    if (n <= 0) return;
    const team = this.battingTeam();
    this.score[team] += n;
    this.runs = this.score[team];
    // 播報走 six/four/runs 事件(不另發 run,避免重複音效)
  }

  registerWicket(kind) {
    this.wickets += 1;
    const team = this.battingTeam();
    this.wicketsFallen[team] += 1;
    this.emit(kind === "bowled" ? "bowled" : "caught", { wickets: this.wickets });
    // innings 模式/追分:失滿 3 wicket 即換局/結束
    if ((this.inningsMode() || this.modeId === "racerun") && this.wickets >= WICKETS_LIMIT) {
      this.queueHalfSwitch = true;
    }
  }

  // ───────────────────────── 主迴圈 ─────────────────────────
  update(dt) {
    this.swingT = Math.max(0, this.swingT - dt);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.6);
    for (const a of this.anims) {
      a.t += dt;
      const k = clamp(a.t / a.dur, 0, 1);
      a.obj.position.lerpVectors(a.from, a.to, k);
      if (a.run) a.obj.position.y = Math.abs(Math.sin(a.t * 10)) * 0.12; // 跑動小彈跳
      if (k >= 1 && !a.finished) {
        a.finished = true;
        if (a.onDone) a.onDone();
        if (a.back && !a.returning) { a.returning = true; a.finished = false; a.t = 0; a.dur = 1.6; a.from = a.to.clone(); a.to = a.obj.userData.home.clone(); }
      }
    }
    this.anims = this.anims.filter((a) => !a.finished);

    if (this.phase === "ready") {
      if (!this.humanBowling()) {
        this.aiT -= dt;
        if (this.aiT <= 0) this.aiPitch();
      }
      return;
    }
    if (this.phase === "pitching" && this.ball) {
      this.ball.t += dt;
      // AI 打者到點出棒
      if (this.aiPlan?.swing && !this.ball.swung && this.ball.t >= this.aiPlan.at) {
        this._aiSwinging = true; this.swing(); this._aiSwinging = false;
      }
      // 早揮的接觸類:等球到擊球區起揮,棒頭掃到那一刻擊出
      if (this.ball && this.ball.pendingOutcome && this.ball.t >= this.ball.dur) {
        this.ball.t = this.ball.dur;
        this.contactNow();
        if (this._contactDelay > 0) {
          this._contactDelay -= dt;
          if (this._contactDelay <= 0) this.resolveShot(this.ball.pendingOutcome);
        }
        return;
      }
      if (this.ball && !this.ball.swung && this.ball.t >= this.ball.dur + 0.06) this.take();
      return;
    }
    if (this.phase === "result") {
      // 漏擊/放過的球:飛完全程停在柱門/keeper 位
      if (this.ball) this.ball.t = Math.min(this.ball.t + dt, this.ball.dur * 1.02);
      // 漏擊判定:球抵達柱門線 → bowled(打飛橫木)或 dot
      if (this._missPending && this.ball && this.ball.t >= this.ball.dur && !this._missDone) {
        this._missDone = true;
        if (this._missPending === "bowled") {
          this.breakWicket();
          this.ballMesh.visible = false;
          this.registerWicket("bowled");
        } else {
          this.emit("dot", {});
        }
        this.pushHud();
      }
      if (this.hitFly) {
        this.hitFly.t += dt;
        if (this.hitFly.t >= this.hitFly.dur && !this.hitFly.landed) {
          this.hitFly.landed = true;
          const ty = this.hitFly.type;
          if (ty === "six") { this.addRuns(6); this.emit("six", { homeScore: this.score.home, awayScore: this.score.away, team: this.battingTeam() }); }
          else if (ty === "four") { this.addRuns(4); this.emit("four", { homeScore: this.score.home, awayScore: this.score.away, team: this.battingTeam() }); }
          else if (ty === "runs") {
            const n = Math.random() < 0.62 ? 1 : 2;
            this.addRuns(n);
            this.emit("runs", { runs: n, homeScore: this.score.home, awayScore: this.score.away, team: this.battingTeam() });
          } else if (ty === "caught") {
            this.ballMesh.visible = false;
            this._catchPoseT = 0.7;
            this.registerWicket("caught");
          } else if (ty === "dot") {
            this.emit("dot", {});
          }
          this.pushHud();
        }
      }
      // 滾地球(runs)撿起:守備到位+球滾近尾段
      const hf = this.hitFly;
      if (hf && hf.roll && hf.type === "runs" && !hf.pickedUp && hf._fielderArrived && hf.t >= hf.dur + hf.roll.dur * 0.7) {
        hf.pickedUp = true;
        this.ballMesh.visible = false;
        this._catchPoseT = 0.6;
      }
      this.resultT -= dt;
      const ballLoose = this.hitFly && this.hitFly.roll && this.hitFly.type === "runs" && !this.hitFly.pickedUp;
      if (this.resultT <= 0 && !ballLoose) this.endOfPlay();
    }
  }

  endOfPlay() {
    this.ballMesh.visible = false;
    this.ball = null;
    this.hitFly = null;
    this._missPending = null;
    // 這一球投完
    this.ballsInInnings += 1;
    this.ballsBowled += 1;

    // 換局判定(innings 模式:overs 投完 或 失 3 wicket)
    if (this.queueHalfSwitch || (this.inningsMode() && this.ballsInInnings >= (this.oversLimit || this.mode.innings) * BALLS_PER_OVER)) {
      return this.endInnings();
    }
    // 追分挑戰(單局):達標=贏、球數安全上限=結算(失 3 wicket 已由 queueHalfSwitch 導向 endInnings→finish)
    if (this.modeId === "racerun") {
      const target = this.targetRuns || this.mode.targetRuns;
      if (this.score.home >= target) return this.finishMatch();
      if (this.ballsInInnings >= 60) return this.finishMatch();
    }
    // 球數制(練習/投球挑戰):投滿 N 球結束
    if (!this.inningsMode() && this.modeId !== "racerun" && this.ballsInInnings >= (this.ballLimit || this.mode.pitches)) {
      return this.finishMatch();
    }
    this.enterReady(false);
  }

  endInnings() {
    // 一方打完,換另一方(cricket 各打一局);第二局打完=終場
    this.queueHalfSwitch = false;
    if (this.modeId === "racerun") return this.finishMatch(); // 追分單局:全數出局=結算
    if (this.half === "top") {
      this.half = "bottom";
      this.wickets = 0;
      this.ballsInInnings = 0;
      this.resetWicket();
      this.setTeamColors();
      this.emit("half", { text: "換局!下半局開打" });
      this.enterReady(true);
    } else {
      return this.finishMatch();
    }
  }

  enterReady(fresh) {
    this.phase = "ready";
    this._missPending = null;
    this._missDone = false;
    this.resetWicket();
    this.pitchKindIdx = 0;
    this.aimRow = 2; this.aimCol = 2;
    // 新打席:換打擊區(左/右打隨機)
    if (fresh || Math.random() < 0.35) this.applyBatSide(Math.random() < 0.5 ? 1 : -1);
    // bowler 回助跑起點
    this.bowlerMesh.position.set(0, 0.4, BOWLER_WICKET_Z - 2.4);
    if (!this.humanBowling()) this.aiT = rand(fresh ? 1.1 : 1.0, fresh ? 2.0 : 1.9);
    this.message = this.humanBowling() ? "選好球種與落點,空白鍵投球!" : "球彈起飛到最大時揮擊!攻柱門的球別放過!";
    this.pushHud();
  }

  finishMatch() {
    this.phase = "done";
    let title, text;
    if (this.modeId === "practice") {
      const n = this.ballLimit || 10;
      const r = this.score.home;
      this.stars = r >= n * 1.8 ? 3 : r >= n * 0.9 ? 2 : 1;
      title = this.stars === 3 ? `🏆 擊球王!${r} 分!` : this.stars === 2 ? `🎉 好打者!${r} 分!` : `🏏 練習完成!${r} 分!`;
      text = "看準彈跳、抓好時機——下一球永遠是新的機會!";
    } else if (this.modeId === "pitchduel") {
      const conceded = this.score.away;
      const n = this.ballLimit || 6;
      this.stars = conceded <= n * 0.6 ? 3 : conceded <= n * 1.4 ? 2 : 1;
      title = this.stars === 3 ? `🏆 王牌 bowler!只失 ${conceded} 分!` : `🎯 投球挑戰結束,失 ${conceded} 分`;
      text = `拿下 ${this.wicketsFallen.away} 個 wicket。攻柱門、引誘揮空——控球就是 bowler 的本事!`;
    } else if (this.modeId === "racerun") {
      const target = this.targetRuns || this.mode.targetRuns;
      const win = this.score.home >= target;
      this.stars = win ? (this.wickets === 0 ? 3 : 2) : 1;
      title = win ? `🏆 追分成功!${this.score.home} 分達標!` : `🏏 差一點!${this.score.home}/${this.wickets}`;
      text = `目標 ${target} 分。大棒 four、six 一發翻盤,別急著揮空送 wicket!`;
    } else {
      const { home, away } = this.score;
      const p2 = this.modeId === "duel2p" ? "P2" : "阿福";
      const hs = `${home}/${this.wicketsFallen.home}`;
      const as = `${away}/${this.wicketsFallen.away}`;
      title = home > away ? "🏆 你贏了!" : home < away ? `🏏 ${p2} 拿下比賽!` : "🤝 平手,好比賽!";
      text = `最終比分 ${hs} : ${as}。打得好、守得好——再來一場就是了!`;
    }
    this.emit("match-end", { title, text, homeScore: this.score.home, awayScore: this.score.away });
    this.pushHud();
  }

  // ───────────────────────── 繪製 ─────────────────────────
  render() {
    const loop = () => {
      const dt = Math.min(0.05, this._clock.getDelta());
      if (this.phase !== "menu" && this.phase !== "done") this.update(dt);
      // 球位置
      if (this.ball && (this.phase === "pitching" || this.phase === "result") && !this.hitFly) {
        this.ballMesh.position.copy(this.ballPos(this.ball));
        this.ballMesh.visible = !(this._missDone && this._missPending === "bowled");
      } else if (this.hitFly) {
        const f = this.hitFly;
        const k = clamp(f.t / f.dur, 0, 1);
        const pos = new THREE.Vector3().lerpVectors(f.from, f.to, k);
        pos.y += Math.sin(k * Math.PI) * f.peak;
        if (f.roll && f.t > f.dur) {
          const rk = clamp((f.t - f.dur) / f.roll.dur, 0, 1);
          const e = 1 - Math.pow(1 - rk, 2);
          pos.set(f.to.x, 0.15, f.to.z).addScaledVector(f.roll.dir, f.roll.dist * e);
        }
        this.ballMesh.position.copy(pos);
        this.ballMesh.visible = !f.pickedUp && (f.roll ? true : f.t < f.dur + 0.5);
      }
      // 揮擊動畫:水平大迴旋掃過擊球區(平板刀身掃到球)
      const sSide = this.batSide || 1;
      const bm = this.batterMesh.position;
      const UPv = new THREE.Vector3(0, 1, 0);
      if (this.swingT > 0) {
        const k = 1 - this.swingT / 0.14;
        const ease = 1 - Math.pow(1 - k, 2);
        const beta = sSide * (1.45 - 4.36 * ease);
        const dir = new THREE.Vector3(Math.sin(beta), 0.05, Math.cos(beta)).normalize();
        this.batPivot.position.set(bm.x - 0.3 * sSide, this.swingPlaneY, bm.z + 0.02);
        this.batPivot.quaternion.setFromUnitVectors(UPv, dir);
      } else {
        // 待機:平板球棒直立握在身前柱門旁(不擋臉)
        this.batPivot.position.set(bm.x + 0.02 * sSide, 0.02, bm.z - 0.18);
        const dir = new THREE.Vector3(0.12 * sSide, 1, 0.16).normalize();
        this.batPivot.quaternion.setFromUnitVectors(UPv, dir);
      }
      // bowler 過肩擲球抬手
      const throwing = this.phase === "pitching" && this.ball && this.ball.t < 0.3;
      this.bowlerMesh.userData.armR.rotation.x = throwing ? -2.6 : 0;
      // 接殺守備員舉手接球
      if (this._catchPoseT > 0) {
        this._catchPoseT -= dt;
        if (this.catchFielder) {
          this.catchFielder.userData.armR.rotation.x = -2.8;
          this.catchFielder.userData.armL.rotation.x = -2.8;
          if (this._catchPoseT <= 0) {
            this.catchFielder.userData.armR.rotation.x = 0;
            this.catchFielder.userData.armL.rotation.x = 0;
          }
        }
      }
      // 準星(人投球時)
      const aiming = this.phase === "ready" && this.humanBowling();
      this.crosshair.visible = aiming;
      if (aiming) this.crosshair.position.set(GRID_C[this.aimCol], GRID_R[this.aimRow], STRIKER_WICKET_Z - 0.48);
      // ★鏡位:打擊半局=打擊近景(鎖定);投球半局=玩家選的視角;擊出=拉高看全場
      const fairFly = this.hitFly && this.hitFly.type !== "dot";
      const wantField = !!fairFly;
      const viewCam = this.humanBatting() ? PLATE_CAM : CAM_VIEWS[this.camView].cam;
      if (!this._camPos) { this._camPos = PLATE_CAM.pos.clone(); this._camLook = PLATE_CAM.look.clone(); }
      const fieldCam = this.camView === 2 && !this.humanBatting() ? TOP_CAM : FIELD_CAM;
      const targetPos = wantField ? fieldCam.pos : viewCam.pos;
      const targetLook = wantField ? fieldCam.look : viewCam.look;
      const k = 1 - Math.exp(-dt * 2.6);
      this._camPos.lerp(targetPos, k);
      this._camLook.lerp(targetLook, k);
      // 球自旋
      if (this.ballMesh.visible) { this.ballMesh.rotation.x += dt * 9; this.ballMesh.rotation.z += dt * 3; }
      // 觀眾歡呼
      this.crowdCheerT = Math.max(0, this.crowdCheerT - dt);
      this.crowdGroup.position.y = this.crowdCheerT > 0 ? Math.abs(Math.sin(this.crowdCheerT * 14)) * 0.45 : 0;
      const shake = this.cameraShake;
      this.camera.position.set(
        this._camPos.x + rand(-shake, shake) * 0.15,
        this._camPos.y + rand(-shake, shake) * 0.1,
        this._camPos.z,
      );
      this.camera.lookAt(this._camLook);
      this.renderer.render(this.scene, this.camera);
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  // 後方大計分板重繪(板球:總分/wicket + overs)
  drawScoreboard() {
    if (!this.sbCtx) return;
    const c = this.sbCtx;
    const W = 1024, H = 384;
    c.fillStyle = "#081120"; c.fillRect(0, 0, W, H);
    c.strokeStyle = "#ffe070"; c.lineWidth = 8; c.strokeRect(4, 4, W - 8, H - 8);
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = "#ffe070";
    c.font = "bold 52px 'Noto Sans TC', sans-serif";
    c.fillText("🏏 CRICKET", W / 2, 52);
    const p1 = this.modeId === "duel2p" ? "P1" : "你";
    const p2 = this.modeId === "duel2p" ? "P2" : "阿福";
    const rows = [
      { name: p1, team: "home", color: "#7db2ff" },
      { name: p2, team: "away", color: "#ff9a8a" },
    ];
    const rowY = [150, 250];
    rows.forEach((row, i) => {
      const y = rowY[i];
      const batting = this.inningsMode() ? ((row.team === "home") === (this.half === "top")) : (row.team === "home") === this.humanBatting();
      const isCur = batting && this.phase !== "done";
      c.textAlign = "left";
      c.fillStyle = isCur ? "#ffe070" : row.color;
      c.font = "bold 46px 'Noto Sans TC', sans-serif";
      c.fillText((isCur ? "▶ " : "  ") + row.name, 40, y);
      // 分/wicket
      c.textAlign = "right";
      c.fillStyle = "#ffffff";
      c.font = "bold 64px 'Noto Sans TC', sans-serif";
      c.fillText(`${this.score[row.team]} / ${this.wicketsFallen[row.team]}`, 720, y);
      // overs(只顯示當前打擊方)
      if (isCur) {
        c.textAlign = "right";
        c.fillStyle = "#8fa3c8";
        c.font = "bold 40px 'Noto Sans TC', sans-serif";
        const ov = `${Math.floor(this.ballsInInnings / BALLS_PER_OVER)}.${this.ballsInInnings % BALLS_PER_OVER} 直`;
        c.fillText(ov, W - 40, y);
      }
    });
    // 目標分(追分挑戰)
    if (this.modeId === "racerun") {
      c.textAlign = "center"; c.fillStyle = "#5ad06a";
      c.font = "bold 40px 'Noto Sans TC', sans-serif";
      c.fillText(`目標 ${this.targetRuns || this.mode.targetRuns} 分`, W / 2, 330);
    }
    this.sbTexture.needsUpdate = true;
  }

  oversText() {
    return `${Math.floor(this.ballsInInnings / BALLS_PER_OVER)}.${this.ballsInInnings % BALLS_PER_OVER}`;
  }

  pushHud() {
    const p2 = this.modeId === "duel2p" ? "P2" : "阿福";
    const kinds = this.humanBowling() ? Object.keys(PITCH_KINDS) : this.preset.kinds;
    const kind = kinds[this.pitchKindIdx % kinds.length];
    const battingTeam = this.battingTeam();
    this.onHud({
      // 你方分(practice=你打;pitchduel=你投故顯示失分;對戰=主隊)
      homeScore: this.modeId === "pitchduel" ? this.score.away : this.score.home,
      awayScore: this.score.away,
      rawScore: this.score,
      wicketsFallen: this.wicketsFallen,
      wickets: this.wickets,
      runs: this.score[battingTeam],
      modeId: this.modeId,
      modeLabel: this.mode.label,
      p2Label: p2,
      inning: this.inning,
      half: this.half,
      ballsInInnings: this.ballsInInnings,
      oversText: this.oversText(),
      ballLimit: this.ballLimit || this.mode.pitches || 0,
      oversLimit: this.oversLimit || this.mode.innings || 0,
      targetRuns: this.targetRuns || this.mode.targetRuns || 0,
      humanBowling: this.humanBowling(),
      humanBatting: this.humanBatting(),
      pitchSel: `球種:${PITCH_KINDS[kind].label} ・ 落點:${ROW_LABEL[this.aimRow]}×${COL_LABEL[this.aimCol]}`,
      message: this.message,
      phase: this.phase,
      wicketsLimit: WICKETS_LIMIT,
    });
    this.drawScoreboard();
  }
}
