export type Verse = { [key in string]: string };

export const CARD_W = 1000;
export const CARD_H = 1600;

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

/** 가운데 마름모가 있는 금색 구분선 */
const divider = (ctx: CanvasRenderingContext2D, y: number, half: number) => {
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(CARD_W / 2 - half, y);
  ctx.lineTo(CARD_W / 2 - 22, y);
  ctx.moveTo(CARD_W / 2 + 22, y);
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
  ctx.fillStyle = ctx.strokeStyle = GOLD;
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

const roundRect = (ctx: CanvasRenderingContext2D, inset: number, radius: number) => {
  ctx.beginPath();
  ctx.roundRect(inset, inset, CARD_W - inset * 2, CARD_H - inset * 2, radius);
};

interface CardProps {
  verse: Verse;
  name: string;
  year: number;
  fontFamily: string;
}

/** 말씀 카드 한 장을 캔버스에 그린다. 3D 카드 면, 저장 이미지, 공유 파일이 모두 이 캔버스를 쓴다 */
export const drawCard = async ({ verse, name, year, fontFamily }: CardProps) => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = (weight: number, size: number) => `${weight} ${size}px ${fontFamily}, serif`;
  const category = (verse.category || "").replace(/[[\]]/g, "");
  const allText = `${year}내게 주신 하나님의 말씀${name}${verse.description}${verse.from}${category}`;

  canvas.width = CARD_W;
  canvas.height = CARD_H;

  await Promise.all([document.fonts.load(font(400, 40), allText), document.fonts.load(font(700, 40), allText)]);

  const paper = ctx.createLinearGradient(0, 0, 0, CARD_H);

  paper.addColorStop(0, "#fdf6e9");
  paper.addColorStop(1, "#f1dfc3");
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 5;
  roundRect(ctx, 38, 26);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  roundRect(ctx, 56, 16);
  ctx.stroke();

  // 십자가
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(CARD_W / 2, 112);
  ctx.lineTo(CARD_W / 2, 196);
  ctx.moveTo(CARD_W / 2 - 26, 138);
  ctx.lineTo(CARD_W / 2 + 26, 138);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = WINE;
  ctx.font = font(700, 104);
  ctx.fillText(String(year), CARD_W / 2, 290);

  ctx.fillStyle = INK;
  ctx.font = font(400, 36);
  ctx.fillText("내게 주신 하나님의 말씀", CARD_W / 2, 378);

  divider(ctx, 438, 170);

  let top = 490;

  if (name) {
    ctx.fillStyle = WINE;
    ctx.font = font(700, 46);
    ctx.fillText(name, CARD_W / 2, 520);
    top = 580;
  }

  // 본문: 영역에 들어갈 때까지 글자 크기를 줄인다
  const bottom = 1170;
  const maxWidth = CARD_W - 200;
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
  divider(ctx, 1232, 110);

  ctx.fillStyle = WINE;
  ctx.font = font(700, 48);
  ctx.fillText(verse.from || "", CARD_W / 2, 1312);

  if (category) {
    ctx.fillStyle = "#8d7a66";
    ctx.font = font(400, 30);
    ctx.fillText(category, CARD_W / 2, 1374);
  }

  sprigs(ctx, 1478);

  return canvas;
};
