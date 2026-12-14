export type Verse = { [key in string]: string };

// 그리는 좌표 기준 크기. 실제 캔버스는 SCALE 배로 만들어 저장 이미지가 큰 화면에서도 선명하다
const CARD_W = 1000;
const CARD_H = 1600;
const SCALE = 2;

const INK = "#2a1a14";
const WINE = "#7a3b3b";
const GOLD = "#b8893a";

/** 단어 단위로 줄을 나눈다(keep-all). 한 단어가 폭을 넘으면 글자 단위로 자른다 */
const wrapLines = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number) => {
  const lines: string[] = [];
  let line = "";

  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;

    if (ctx.measureText(next).width <= maxWidth) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const ch of word) {
      if (ctx.measureText(line + ch).width > maxWidth) {
        lines.push(line);
        line = ch;
      } else {
        line += ch;
      }
    }
  }
  if (line) lines.push(line);

  return lines;
};

/** 금박처럼 위아래로 밝기가 바뀌는 금색 */
const foil = (ctx: CanvasRenderingContext2D, top: number, bottom: number) => {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);

  gradient.addColorStop(0, "#a8782c");
  gradient.addColorStop(0.45, "#e0b860");
  gradient.addColorStop(1, "#a8782c");

  return gradient;
};

/** 모서리를 안쪽으로 둥글게 파낸 테두리 */
const frame = (ctx: CanvasRenderingContext2D, inset: number, radius: number) => {
  const [left, top, right, bottom] = [inset, inset, CARD_W - inset, CARD_H - inset];

  ctx.beginPath();
  ctx.moveTo(left + radius, top);
  ctx.lineTo(right - radius, top);
  ctx.arc(right, top, radius, Math.PI, Math.PI / 2, true);
  ctx.lineTo(right, bottom - radius);
  ctx.arc(right, bottom, radius, Math.PI * 1.5, Math.PI, true);
  ctx.lineTo(left + radius, bottom);
  ctx.arc(left, bottom, radius, 0, Math.PI * 1.5, true);
  ctx.lineTo(left, top + radius);
  ctx.arc(left, top, radius, Math.PI / 2, 0, true);
  ctx.closePath();
};

/** 가운데 마름모가 있는 금색 구분선. 양 끝으로 갈수록 옅어진다 */
const divider = (ctx: CanvasRenderingContext2D, y: number, half: number) => {
  const line = ctx.createLinearGradient(CARD_W / 2 - half, 0, CARD_W / 2 + half, 0);

  line.addColorStop(0, "rgba(184, 137, 58, 0)");
  line.addColorStop(0.3, GOLD);
  line.addColorStop(0.7, GOLD);
  line.addColorStop(1, "rgba(184, 137, 58, 0)");
  ctx.strokeStyle = line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(CARD_W / 2 - half, y);
  ctx.lineTo(CARD_W / 2 - 24, y);
  ctx.moveTo(CARD_W / 2 + 24, y);
  ctx.lineTo(CARD_W / 2 + half, y);
  ctx.stroke();
  ctx.save();
  ctx.translate(CARD_W / 2, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = GOLD;
  ctx.fillRect(-8, -8, 16, 16);
  ctx.restore();
};

/** 아래 장식: 가운데에서 양쪽으로 뻗는 금색 잎가지. 선으로 그려 어느 크기에서도 깨지지 않는다 */
const sprigs = (ctx: CanvasRenderingContext2D, y: number) => {
  ctx.fillStyle = ctx.strokeStyle = foil(ctx, y - 60, y + 10);
  ctx.lineWidth = 2.5;
  [-1, 1].forEach((side) => {
    const at = (t: number) => ({
      x: CARD_W / 2 + side * (16 + 150 * t),
      y: y - 46 * t * t,
      angle: Math.atan2(-92 * t, side * 150),
    });

    ctx.beginPath();
    ctx.moveTo(at(0).x, at(0).y);
    for (let t = 0.05; t <= 1.001; t += 0.05) ctx.lineTo(at(t).x, at(t).y);
    ctx.stroke();
    for (let i = 1; i <= 6; i++) {
      const { x, y: leafY, angle } = at(i / 6);
      const length = 30 - i * 2;

      [-1, 1].forEach((flip) => {
        // 끝 잎은 가지 방향으로 하나만 둔다
        if (i === 6 && flip === 1) return;
        const lean = i === 6 ? 0 : flip * 0.7;

        ctx.save();
        ctx.translate(x, leafY);
        ctx.rotate(angle + lean);
        ctx.beginPath();
        ctx.ellipse(length / 2, 0, length / 2, 6.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }
  });
  ctx.beginPath();
  ctx.arc(CARD_W / 2, y, 6, 0, Math.PI * 2);
  ctx.fill();
};

interface CardProps {
  verse: Verse;
  name: string;
  year: number;
  fontFamily: string;
}

/** 말씀 카드 한 장을 캔버스에 그린다. 3D 카드 면, 화면의 카드, 저장 이미지, 공유 파일이 모두 이 캔버스를 쓴다 */
export const drawCard = async ({ verse, name, year, fontFamily }: CardProps) => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = (weight: number, size: number) => `${weight} ${size}px ${fontFamily}, serif`;
  const category = (verse.category || "").replace(/[[\]]/g, "");
  const allText = `${year}내게 주신 하나님의 말씀${name}${verse.description}${verse.from}${category}`;

  canvas.width = CARD_W * SCALE;
  canvas.height = CARD_H * SCALE;
  ctx.scale(SCALE, SCALE);

  await Promise.all([document.fonts.load(font(400, 40), allText), document.fonts.load(font(700, 40), allText)]);

  // 종이: 위에서 아래로 짙어지는 바탕에 위쪽 빛과 가장자리 그늘을 얹는다
  const paper = ctx.createLinearGradient(0, 0, 0, CARD_H);

  paper.addColorStop(0, "#fffaf0");
  paper.addColorStop(1, "#f3e2c8");
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const light = ctx.createRadialGradient(CARD_W / 2, 250, 0, CARD_W / 2, 250, 620);

  light.addColorStop(0, "rgba(255, 255, 255, 0.9)");
  light.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const shade = ctx.createRadialGradient(CARD_W / 2, CARD_H / 2, 560, CARD_W / 2, CARD_H / 2, 1080);

  shade.addColorStop(0, "rgba(150, 105, 55, 0)");
  shade.addColorStop(1, "rgba(150, 105, 55, 0.22)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // 테두리: 굵은 금박 선과 가는 안쪽 선, 모서리 점
  ctx.strokeStyle = foil(ctx, 0, CARD_H);
  ctx.lineWidth = 6;
  frame(ctx, 42, 44);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  frame(ctx, 60, 34);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  [42, CARD_W - 42].forEach((x) =>
    [42, CARD_H - 42].forEach((y) => {
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
    })
  );

  // 십자가와 그 뒤의 빛살
  ctx.save();
  ctx.translate(CARD_W / 2, 150);
  ctx.strokeStyle = "rgba(184, 137, 58, 0.28)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const [from, to] = [64, i % 2 ? 84 : 100];

    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * from, Math.sin(angle) * from);
    ctx.lineTo(Math.cos(angle) * to, Math.sin(angle) * to);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = foil(ctx, 104, 196);
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(CARD_W / 2, 106);
  ctx.lineTo(CARD_W / 2, 196);
  ctx.moveTo(CARD_W / 2 - 28, 134);
  ctx.lineTo(CARD_W / 2 + 28, 134);
  ctx.stroke();
  ctx.lineCap = "butt";

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = WINE;
  ctx.font = font(700, 108);
  ctx.fillText(String(year), CARD_W / 2, 322);

  ctx.fillStyle = INK;
  ctx.font = font(400, 36);
  ctx.fillText("내게 주신 하나님의 말씀", CARD_W / 2, 408);

  divider(ctx, 466, 200);

  let top = 520;

  if (name) {
    ctx.fillStyle = WINE;
    ctx.font = font(700, 46);
    ctx.fillText(name, CARD_W / 2, 546);
    top = 610;
  }

  // 본문: 영역에 들어갈 때까지 글자 크기를 줄인다
  const bottom = 1180;
  const maxWidth = CARD_W - 210;
  let size = 54;
  let lines: string[] = [];

  for (; size >= 28; size -= 2) {
    ctx.font = font(700, size);
    lines = wrapLines(ctx, verse.description || "", maxWidth);
    if (lines.length * size * 1.62 <= bottom - top) break;
  }

  const lineHeight = size * 1.62;
  const startY = (top + bottom) / 2 - ((lines.length - 1) * lineHeight) / 2;

  ctx.fillStyle = INK;
  lines.forEach((line, i) => ctx.fillText(line, CARD_W / 2, startY + i * lineHeight));

  // 아래: 구분선, 출처, 분류, 잎가지 장식을 같은 간격으로 쌓는다
  divider(ctx, 1236, 130);

  ctx.fillStyle = WINE;
  ctx.font = font(700, 48);
  ctx.fillText(verse.from || "", CARD_W / 2, 1314);

  if (category) {
    ctx.fillStyle = "#8d7a66";
    ctx.font = font(400, 30);
    ctx.fillText(category, CARD_W / 2, 1376);
  }

  sprigs(ctx, 1478);

  return canvas;
};
