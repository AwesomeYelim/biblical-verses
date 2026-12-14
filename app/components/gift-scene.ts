import * as THREE from "three";

export interface GiftScene {
  /** 상자를 열고 카드가 나올 때까지 재생한다 */
  open: (onDone: () => void) => void;
  /** 카드 앞면 그림을 바꾼다. 재생 중에 불러도 된다 */
  setCard: (card: HTMLCanvasElement) => void;
  /** 다 나온 카드가 화면에서 차지하는 자리(캔버스 기준 px). 같은 자리에 원본 이미지를 얹어 글씨를 선명하게 보여 준다 */
  cardRect: () => { left: number; top: number; width: number; height: number };
  showCard: (visible: boolean) => void;
  /** 재생 중이면 끝 장면으로 건너뛴다 */
  skip: () => void;
  /** 닫힌 상자로 되돌린다 */
  reset: () => void;
  dispose: () => void;
}

const BOX = 1.6;
const BOX_H = 1.3;
const ENV_W = 1.15;
const ENV_H = 1.72;
const CARD_W = 1;
const CARD_H = 1.6;
const STAGE_Y = 3.1;
const END = 7.5;
const FOV = 40;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const span = (t: number, from: number, to: number) => clamp01((t - from) / (to - from));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const outCubic = (k: number) => 1 - Math.pow(1 - k, 3);
const inCubic = (k: number) => k * k * k;
const inOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const outBack = (k: number) => 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2);
const inBack = (k: number) => 2.70158 * k * k * k - 1.70158 * k * k;
const outBounce = (k: number) => {
  const n = 7.5625;
  const d = 2.75;

  if (k < 1 / d) return n * k * k;
  if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
  if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
  return n * (k -= 2.625 / d) * k + 0.984375;
};

const dotTexture = () => {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);

  c.width = c.height = 64;
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.7)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);

  return new THREE.CanvasTexture(c);
};

const cardBackTexture = () => {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;

  c.width = 500;
  c.height = 800;
  ctx.fillStyle = "#6e2f2f";
  ctx.fillRect(0, 0, 500, 800);
  ctx.strokeStyle = "#d8b25e";
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 452, 752);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, 428, 728);
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(250, 300);
  ctx.lineTo(250, 500);
  ctx.moveTo(190, 360);
  ctx.lineTo(310, 360);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);

  tex.colorSpace = THREE.SRGBColorSpace;

  return tex;
};

/** 점들을 따라가는 납작한 띠. 폭은 z 방향 */
const ribbonStrip = (points: [number, number][], width: number) => {
  const position: number[] = [];
  const index: number[] = [];
  const geo = new THREE.BufferGeometry();

  points.forEach(([x, y], i) => {
    position.push(x, y, -width / 2, x, y, width / 2);
    if (i) {
      const a = (i - 1) * 2;

      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();

  return geo;
};

/** 봉투 앞면: 종이 결, 접힌 선, 금색 테두리 */
const envelopeTexture = () => {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const [w, h] = [460, 688];

  c.width = w;
  c.height = h;
  ctx.fillStyle = "#f6ead6";
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(120, 90, 50, ${Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  ctx.strokeStyle = "rgba(150, 118, 78, 0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(w / 2, h * 0.5);
  ctx.lineTo(w, h);
  ctx.stroke();
  ctx.strokeStyle = "rgba(184, 137, 58, 0.75)";
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.lineWidth = 1;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  const tex = new THREE.CanvasTexture(c);

  tex.colorSpace = THREE.SRGBColorSpace;

  return tex;
};

/** 덮개 안감: 자주색 바탕에 금색 십자 무늬 */
const linerTexture = () => {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;

  c.width = c.height = 64;
  ctx.fillStyle = "#7a2e32";
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = "#d8b25e";
  ctx.lineWidth = 2;
  [
    [16, 16],
    [48, 48],
  ].forEach(([x, y]) => {
    ctx.beginPath();
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x, y + 7);
    ctx.moveTo(x - 5, y - 2);
    ctx.lineTo(x + 5, y - 2);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(c);

  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 7);

  return tex;
};

/** 고리 둘과 꼬리 두 가닥으로 된 나비매듭. 위(+y)로 솟고 꼬리는 +z 쪽으로 늘어진다 */
const makeBow = (mat: THREE.Material, size: number) => {
  const bow = new THREE.Group();
  const steps = Array.from({ length: 29 }, (_, i) => i / 28);
  const loop = (length: number) =>
    ribbonStrip(
      steps.map((k) => [
        length * Math.sin(Math.PI * k),
        length * (0.55 * Math.sin(Math.PI * k) + 0.24 * Math.sin(Math.PI * 2 * k)),
      ]),
      0.2 * size
    );
  const tail = ribbonStrip(
    steps.map((k) => [0.62 * size * k, 0.05 * size * Math.sin(Math.PI * 1.5 * k)]),
    0.17 * size
  );
  const add = (geo: THREE.BufferGeometry, angle: number) => {
    const mesh = new THREE.Mesh(geo, mat);

    mesh.rotation.y = angle;
    bow.add(mesh);

    return mesh;
  };
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.09 * size, 16, 12), mat);

  const loops = [add(loop(0.4 * size), 0.15), add(loop(0.4 * size), Math.PI - 0.15)];
  const tails = [add(tail, -Math.PI / 2 + 0.5), add(tail, -Math.PI / 2 - 0.5)];

  knot.scale.y = 0.75;
  knot.position.y = 0.04 * size;
  bow.add(knot);

  return { group: bow, loops, tails, knot };
};

/** WebGL 을 쓸 수 없으면 null */
export const createGiftScene = (canvas: HTMLCanvasElement): GiftScene | null => {
  let renderer: THREE.WebGLRenderer;

  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  const dot = dotTexture();

  const red = new THREE.MeshStandardMaterial({ color: 0x9c2f33, roughness: 0.55 });
  const redInside = new THREE.MeshStandardMaterial({ color: 0x5e1c20, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe2b453, roughness: 0.35, metalness: 0.55 });
  const paper = new THREE.MeshStandardMaterial({ color: 0xf6ead6, roughness: 0.9 });
  const paperDark = new THREE.MeshStandardMaterial({ color: 0xe9d7b9, roughness: 0.9 });
  const envTex = envelopeTexture();
  const envFace = new THREE.MeshStandardMaterial({ map: envTex, roughness: 0.9 });
  const linerTex = linerTexture();
  const liner = new THREE.MeshStandardMaterial({ map: linerTex, roughness: 0.75, side: THREE.BackSide });
  const wax = new THREE.MeshStandardMaterial({ color: 0x8e2226, roughness: 0.4 });
  const goldRibbon = gold.clone();

  goldRibbon.side = THREE.DoubleSide;

  scene.add(new THREE.HemisphereLight(0xfff1dd, 0x3a1c1c, 1.5));

  const sun = new THREE.DirectionalLight(0xffffff, 2.2);

  sun.position.set(3, 6, 6);
  scene.add(sun);

  const fill = new THREE.PointLight(0xfff0d8, 4, 12, 1.4);

  fill.position.set(0.6, STAGE_Y + 0.8, 4);
  scene.add(fill);

  const glow = new THREE.PointLight(0xffc977, 0, 9, 1.6);

  glow.position.set(0, 0.9, 0);
  scene.add(glow);

  // ── 선물상자 ─────────────────────────────────────────────
  const box = new THREE.Group();
  const walls: { pivot: THREE.Group; axis: "x" | "z"; sign: number }[] = [];
  const t = 0.05;

  scene.add(box);

  const floor = new THREE.Mesh(new THREE.BoxGeometry(BOX, t, BOX), redInside);

  floor.position.y = t / 2;
  box.add(floor);

  (
    [
      { x: 0, z: BOX / 2, axis: "x", sign: 1 },
      { x: 0, z: -BOX / 2, axis: "x", sign: -1 },
      { x: BOX / 2, z: 0, axis: "z", sign: -1 },
      { x: -BOX / 2, z: 0, axis: "z", sign: 1 },
    ] as const
  ).forEach(({ x, z, axis, sign }) => {
    const pivot = new THREE.Group();
    const alongX = axis === "x";
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? BOX : t, BOX_H, alongX ? t : BOX),
      [red, red, red, red, red, red].map((m, i) => {
        // 안쪽 면만 어두운 색
        const inner = alongX ? (z > 0 ? 5 : 4) : x > 0 ? 1 : 0;

        return i === inner ? redInside : m;
      })
    );
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? 0.24 : t + 0.012, BOX_H, alongX ? t + 0.012 : 0.24),
      gold
    );

    wall.position.y = band.position.y = BOX_H / 2;
    pivot.position.set(x, t, z);
    pivot.add(wall, band);
    box.add(pivot);
    walls.push({ pivot, axis, sign });
  });

  const lid = new THREE.Group();
  const lidTop = new THREE.Mesh(new THREE.BoxGeometry(BOX + 0.14, 0.24, BOX + 0.14), red);
  const lidBandX = new THREE.Mesh(new THREE.BoxGeometry(BOX + 0.16, 0.25, 0.24), gold);
  const lidBandZ = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.25, BOX + 0.16), gold);
  const lidBow = makeBow(goldRibbon, 1.5).group;

  lidBow.position.y = 0.13;
  lid.add(lidTop, lidBandX, lidBandZ, lidBow);
  box.add(lid);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 4.2),
    new THREE.MeshBasicMaterial({ map: dot, color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false })
  );

  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  scene.add(shadow);

  // ── 봉투와 카드 ──────────────────────────────────────────
  const hero = new THREE.Group();
  const envelope = new THREE.Group();

  scene.add(hero);
  hero.add(envelope);

  const envBack = new THREE.Mesh(new THREE.BoxGeometry(ENV_W, ENV_H, 0.012), paper);
  const envFront = new THREE.Mesh(new THREE.BoxGeometry(ENV_W, ENV_H, 0.012), [
    paper,
    paper,
    paper,
    paper,
    envFace,
    paper,
  ]);

  envBack.position.z = -0.014;
  envFront.position.z = 0.014;
  envelope.add(envBack, envFront);

  const flapShape = new THREE.Shape();

  flapShape.moveTo(-ENV_W / 2, 0);
  flapShape.lineTo(ENV_W / 2, 0);
  flapShape.lineTo(0, -0.66);
  flapShape.closePath();

  const flapPivot = new THREE.Group();
  const flapGeo = new THREE.ShapeGeometry(flapShape);
  const flap = new THREE.Mesh(flapGeo, paperDark);
  const flapLiner = new THREE.Mesh(flapGeo, liner);
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 24), wax);

  flap.position.z = flapLiner.position.z = 0.002;
  seal.rotation.x = Math.PI / 2;
  seal.position.set(0, -0.56, 0.016);
  flapPivot.position.set(0, ENV_H / 2, 0.022);
  flapPivot.add(flap, flapLiner, seal);
  envelope.add(flapPivot);

  // 봉투를 감은 리본: 매듭에서 네 방향으로 나가는 띠와 아래로 늘어진 꼬리 두 가닥.
  // 풀려도 가닥들은 매듭 자리에서 이어진 한 줄의 리본으로 남아, 느슨해진 뒤 통째로 화면 아래로 흘러내린다
  const KNOT_Y = -0.18;
  const STRAND_SEG = 18;
  const reach = { x: ENV_W / 2 + 0.025, up: ENV_H / 2 + 0.025 - KNOT_Y, down: ENV_H / 2 + 0.025 + KNOT_Y };
  const strands = [
    { dx: -0.48, dy: -0.88, length: 0.5, phase: 1.2, band: false },
    { dx: 0.48, dy: -0.88, length: 0.5, phase: 4.1, band: false },
    { dx: 0, dy: -1, length: reach.down, phase: 5, band: true },
    { dx: -1, dy: 0, length: reach.x, phase: 0.4, band: true },
    { dx: 1, dy: 0, length: reach.x, phase: 2.1, band: true },
    { dx: 0, dy: 1, length: reach.up, phase: 3.3, band: true },
  ].map((strand) => {
    const geo = new THREE.BufferGeometry();
    const index: number[] = [];

    for (let i = 0; i < STRAND_SEG; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((STRAND_SEG + 1) * 6), 3));
    geo.setIndex(index);

    const mesh = new THREE.Mesh(geo, goldRibbon);
    // 봉투가 돌 때 보이는 뒷면 띠. 풀리기 시작하면 감춘다
    const back = strand.band
      ? new THREE.Mesh(
          new THREE.BoxGeometry(strand.dx ? strand.length : 0.14, strand.dy ? strand.length : 0.14, 0.004),
          gold
        )
      : null;

    mesh.frustumCulled = false;
    envelope.add(mesh);
    if (back) {
      back.position.set((strand.dx * strand.length) / 2, KNOT_Y + (strand.dy * strand.length) / 2, -0.024);
      envelope.add(back);
    }

    return { ...strand, geo, mesh, back };
  });
  let strandsAt = -1;

  /**
   * 가닥들을 풀리는 정도에 맞춰 놓는다. pull 은 꼬리를 당긴 정도, loose 는 풀려 내리는 구간의 진행(0~1).
   * 모든 가닥이 매듭 자리에서 같은 값으로 움직여 끊어져 보이지 않는다. 중간에 줄이거나 감추지 않고 화면 밖으로 나갈 때까지 떨어뜨린다
   */
  const shapeStrands = (pull: number, loose: number) => {
    const slack = inOut(Math.min(1, loose * 2.5));

    strands.forEach(({ dx, dy, length, phase, band, geo, mesh }) => {
      const pos = geo.attributes.position.array as Float32Array;
      // 띠는 봉투 뒤로 감겨 있던 부분이 딸려 나와 길어진다
      const full = band ? length + slack * 0.3 : length * (1 + pull * 0.6);

      for (let i = 0; i <= STRAND_SEG; i++) {
        const far = i / STRAND_SEG;
        const along = far * full;
        const bulge = Math.sin(Math.PI * far);
        // 매듭 쪽이 먼저 내려가고 끝은 조금 늦게 따라와 천처럼 늘어진다
        const lag = Math.max(0, loose * 1.15 - far * 0.15);
        const fall = lag * lag;
        const sway =
          fall * 0.2 * Math.sin(loose * 4 + 1) + fall * 0.15 * far * Math.sin(far * 2.5 + loose * 4 + phase);
        const twist = fall * 1.4 * far;
        // 풀린 리본의 끝은 뾰족하게 모은다
        const half = 0.07 * (1 - slack * span(far, 0.86, 1));
        const x = dx * along + slack * 0.04 * bulge * dy + sway;
        const y = KNOT_Y + dy * along - slack * 0.06 * bulge * Math.abs(dx) - fall * 4.8;
        const z = (band ? 0.03 : 0.05) + slack * 0.12 * bulge + fall * 0.3;
        const wx = -dy * Math.cos(twist) * half;
        const wy = dx * Math.cos(twist) * half;
        const wz = Math.sin(twist) * half;

        pos.set([x - wx, y - wy, z - wz, x + wx, y + wy, z + wz], i * 6);
      }
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
      mesh.visible = loose < 1;
    });
  };

  const envBow = makeBow(goldRibbon, 0.8);

  // 꼬리는 위의 가닥이 대신한다
  envBow.tails.forEach((mesh) => (mesh.visible = false));
  envBow.group.rotation.x = Math.PI / 2;
  envBow.group.position.set(0, KNOT_Y, 0.04);

  envelope.add(envBow.group);
  shapeStrands(0, 0);

  const cardFront = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const cardBackTex = cardBackTexture();
  const cardBack = new THREE.MeshStandardMaterial({ map: cardBackTex, roughness: 0.85 });
  const card = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, CARD_H, 0.01), [
    paper,
    paper,
    paper,
    paper,
    cardFront,
    cardBack,
  ]);

  hero.add(card);

  // ── 입자 ─────────────────────────────────────────────────
  const SPARKS = 110;
  const sparkPos = new Float32Array(SPARKS * 3);
  const sparkSeed = Array.from({ length: SPARKS }, () => ({
    x: (Math.random() - 0.5) * 9,
    y: Math.random() * 7,
    z: (Math.random() - 0.5) * 6 - 1,
    speed: 0.12 + Math.random() * 0.25,
    phase: Math.random() * Math.PI * 2,
  }));
  const sparkGeo = new THREE.BufferGeometry();

  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));

  const sparks = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({
      map: dot,
      color: 0xffd98a,
      size: 0.09,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  scene.add(sparks);

  const CONFETTI = 160;
  const confPos = new Float32Array(CONFETTI * 3);
  const confCol = new Float32Array(CONFETTI * 3);
  const palette = [0xe2b453, 0xfff3d6, 0xd9575b, 0xf7c9a0].map((c) => new THREE.Color(c));
  const confSeed = Array.from({ length: CONFETTI }, (_, i) => {
    const angle = Math.random() * Math.PI * 2;
    const spread = 0.6 + Math.random() * 2.2;

    palette[i % palette.length].toArray(confCol, i * 3);

    return { vx: Math.cos(angle) * spread, vy: 4 + Math.random() * 4.5, vz: Math.sin(angle) * spread };
  });
  const confGeo = new THREE.BufferGeometry();

  confGeo.setAttribute("position", new THREE.BufferAttribute(confPos, 3));
  confGeo.setAttribute("color", new THREE.BufferAttribute(confCol, 3));

  const confMat = new THREE.PointsMaterial({
    map: dot,
    size: 0.16,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  const confetti = new THREE.Points(confGeo, confMat);

  confetti.frustumCulled = false;
  scene.add(confetti);

  // ── 상태 ─────────────────────────────────────────────────
  let time = 0;
  let playing = false;
  let onDone: (() => void) | null = null;
  let clock = 0;
  let last = performance.now();
  let frame = 0;
  let boxDist = 8;
  let cardDist = 4;
  const pointer = { x: 0, y: 0 };
  const tilt = { x: 0, y: 0 };

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const aspect = w / h;
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * 2;

    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    boxDist = Math.max(5.6 / tan, (aspect < 1 ? 3.1 : 5) / (tan * aspect));
    cardDist = Math.max(CARD_H / 0.6 / tan, CARD_W / 0.82 / (tan * aspect));
  };

  /** 장면 전체를 시간 t 의 모습으로 맞춘다. 모든 값이 t 만으로 정해져서 건너뛰기·되돌리기가 같은 함수다 */
  const apply = (now: number) => {
    // 리본이 풀리는 구간(3.05~4.1)만 천천히 흐르게 시간을 늘린다. 아래 숫자는 모두 늘리기 전 기준이다
    const t = now < 3.05 ? now : now < 4.8 ? 3.05 + (now - 3.05) * 0.6 : now - 0.7;

    // 1) 흔들림과 폴짝
    const shake = span(t, 0, 0.7);
    const idle = t === 0 ? 1 : 0;
    const excited = idle * Math.max(0, Math.sin(clock * 2.1) - 0.86) * 7;

    box.rotation.z = Math.sin(shake * Math.PI * 7) * 0.07 * (1 - shake) + Math.sin(clock * 31) * 0.035 * excited;
    box.rotation.y = idle * (Math.sin(clock * 0.8) * 0.14 + tilt.x * 0.5);
    box.position.y = Math.sin(span(t, 0.35, 0.75) * Math.PI) * 0.3 + idle * Math.abs(Math.sin(clock * 1.6)) * 0.05;

    // 2) 뚜껑이 날아간다
    const lidK = span(t, 0.6, 1.6);

    lid.position.set(lidK * 0.8, BOX_H + 0.14 + outCubic(lidK) * 6, -inCubic(lidK) * 2.5);
    lid.rotation.set(-lidK * 2.6, lidK * 1.4, lidK * 1.1);
    lid.scale.setScalar(1 - span(t, 1.3, 1.6));
    lidBow.rotation.z = idle * Math.sin(clock * 3) * 0.06;

    // 3) 벽이 바깥으로 접힌다
    walls.forEach(({ pivot, axis, sign }, i) => {
      const k = outBounce(span(t, 1.15 + i * 0.09, 2.05 + i * 0.09));

      pivot.rotation[axis] = sign * k * 1.52;
    });

    const boxOut = inBack(span(t, 5.3, 6));

    box.scale.setScalar(Math.max(0.0001, 1 - boxOut));
    shadow.scale.setScalar(Math.max(0.0001, 1 - boxOut));
    glow.intensity = outCubic(span(t, 0.6, 1.1)) * 26 * (1 - span(t, 2.2, 4) * 0.8) * (1 - boxOut);

    // 4) 봉투가 솟아오른다
    const rise = span(t, 1.7, 3);
    const riseE = outBack(rise);

    hero.visible = t > 1.2;
    hero.position.set(0, lerp(0.75, STAGE_Y, riseE), 0);
    hero.scale.setScalar(lerp(0.45, 1, outCubic(rise)));
    hero.rotation.y = (1 - outCubic(rise)) * Math.PI * -3;
    hero.rotation.x = Math.sin(rise * Math.PI) * -0.35;

    // 5) 리본이 풀린다: 꼬리를 당기면 고리가 매듭으로 빨려 들어가고, 리본이 느슨해졌다가 통째로 흘러내린다
    const pull = inOut(span(t, 3.05, 3.45));
    const loose = span(t, 3.38, 4.1);
    const knotSize = Math.max(0.0001, 1 - span(t, 3.32, 3.48));

    envBow.loops.forEach((mesh) => mesh.scale.setScalar(Math.max(0.0001, 1 - pull)));
    envBow.knot.scale.set(knotSize, knotSize * 0.75, knotSize);
    envBow.group.visible = t < 3.48;
    if (pull + loose !== strandsAt) {
      strandsAt = pull + loose;
      shapeStrands(pull, loose);
    }
    strands.forEach(({ back }) => {
      if (back) back.visible = t < 3.38;
    });

    // 6) 덮개가 열린다
    // 다 열린 덮개는 올라오는 카드 뒤에 있어야 해서 봉투 뒷면 쪽으로 옮긴다
    flapPivot.rotation.x = -outBack(span(t, 4, 4.6)) * Math.PI * 1.04;
    flapPivot.position.z = lerp(0.022, -0.03, span(t, 4.2, 4.45));

    // 7) 카드가 올라와 앞으로 돌며 나온다
    const slide = inOut(span(t, 4.45, 5.3));
    const fly = span(t, 5.25, 6.6);
    const flyE = inOut(fly);

    card.position.set(0, slide * 1.72 * (1 - flyE), lerp(0, 0.5, flyE));
    card.rotation.y = flyE * Math.PI * 4;
    card.rotation.z = Math.sin(fly * Math.PI) * 0.25;
    card.scale.setScalar(lerp(0.94, 1, flyE));

    const drop = inCubic(span(t, 5.25, 6.2));

    envelope.position.y = -drop * 7;
    envelope.rotation.z = drop * 0.9;
    envelope.visible = drop < 1;

    // 색종이
    const ct = t - 0.65;

    confetti.visible = ct > 0 && ct < 3;
    if (confetti.visible) {
      confSeed.forEach((s, i) => {
        confPos[i * 3] = s.vx * ct;
        confPos[i * 3 + 1] = 1 + s.vy * ct - 4.2 * ct * ct;
        confPos[i * 3 + 2] = s.vz * ct;
      });
      confGeo.attributes.position.needsUpdate = true;
      confMat.opacity = 1 - span(ct, 1.8, 3);
    }

    // 카메라
    // 봉투 구간은 카드가 위로 올라올 자리까지 보이게 물러나 있다가, 카드가 나올 때 다가간다
    const cam = inOut(span(t, 1.6, 3.2));
    const zoom = inOut(span(t, 5.25, 6.6));
    const stageDist = lerp(cardDist * 1.9, cardDist, zoom) + 0.5;
    const stageLook = lerp(STAGE_Y + 0.7, STAGE_Y - 0.12, zoom);

    // 끝에서는 카드를 정면으로 본다(그 자리에 원본 이미지를 얹는다)
    camera.position.set(0, lerp(2.7, stageLook + 0.2 * (1 - zoom), cam), lerp(boxDist, stageDist, cam));
    camera.lookAt(0, lerp(0.95, stageLook, cam), 0);
  };

  const tick = (now: number) => {
    // 느린 기기에서도 연출이 실제 시간에 맞춰 끝나도록 상한을 넉넉히 둔다
    const dt = Math.min(0.5, (now - last) / 1000);

    frame = requestAnimationFrame(tick);
    last = now;
    clock += dt;
    tilt.x += (pointer.x - tilt.x) * 0.08;
    tilt.y += (pointer.y - tilt.y) * 0.08;

    if (playing) {
      time = Math.min(END, time + dt);
      if (time >= END) {
        playing = false;
        onDone?.();
      }
    }

    sparkSeed.forEach((s, i) => {
      sparkPos[i * 3] = s.x + Math.sin(clock * 0.5 + s.phase) * 0.25;
      sparkPos[i * 3 + 1] = (s.y + clock * s.speed) % 7;
      sparkPos[i * 3 + 2] = s.z;
    });
    sparkGeo.attributes.position.needsUpdate = true;

    apply(time);
    renderer.render(scene, camera);
  };

  const onPointer = (e: PointerEvent) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  };

  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", onPointer);
  resize();
  frame = requestAnimationFrame(tick);

  return {
    open: (done) => {
      onDone = done;
      time = 0;
      playing = true;
    },
    setCard: (cardCanvas) => {
      const tex = new THREE.CanvasTexture(cardCanvas);

      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      cardFront.map?.dispose();
      cardFront.map = tex;
      cardFront.needsUpdate = true;
    },
    cardRect: () => {
      const scale = canvas.clientHeight / (cardDist * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * 2);
      const [width, height] = [CARD_W * scale, CARD_H * scale];

      // 카메라는 카드 중심보다 0.12 아래를 본다
      return {
        left: canvas.clientWidth / 2 - width / 2,
        top: canvas.clientHeight / 2 - 0.12 * scale - height / 2,
        width,
        height,
      };
    },
    showCard: (visible) => {
      card.visible = visible;
    },
    skip: () => {
      if (playing) time = END;
    },
    reset: () => {
      playing = false;
      time = 0;
      card.visible = true;
    },
    dispose: () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;

        mesh.geometry?.dispose();
      });
      [red, redInside, gold, goldRibbon, paper, paperDark, envFace, liner, wax, cardFront, cardBack, confMat].forEach(
        (m) => m.dispose()
      );
      envTex.dispose();
      linerTex.dispose();
      cardFront.map?.dispose();
      cardBackTex.dispose();
      dot.dispose();
      renderer.dispose();
    },
  };
};
