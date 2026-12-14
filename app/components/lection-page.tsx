"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Gowun_Batang } from "next/font/google";
import randomIndex from "@/app/components/random-index";
import { drawCard, type Verse } from "@/app/components/card-canvas";
import type { GiftScene } from "@/app/components/gift-scene";

const batang = Gowun_Batang({ weight: ["400", "700"], preload: false });

interface Props {
  words: Verse[];
  year: number;
}

type Stage = "idle" | "opening" | "done";

/** 선물 링크로 들어온 경우: 정해진 구절과 받는 사람 */
interface Gift {
  verse: Verse;
  label: string;
}

/** 이 기기에서 뽑은 말씀 기록 한 줄. 서버로 보내지 않는다 */
interface Drawn {
  year: number;
  from: string;
  description: string;
  label: string;
}

/** 이름 뒤에 붙는 직분. 빈 값은 이름만 적는다 */
const ROLES = ["성도", "집사", "권사", "장로", "전도사", "목사", "청년", "학생", ""];
const HISTORY_KEY = "bible-verses-history";
const HISTORY_MAX = 30;

export const LectionPage = ({ words, year }: Props): JSX.Element => {
  const [stage, setStage] = useState<Stage>("idle");
  const [name, setName] = useState("");
  const [role, setRole] = useState(ROLES[0]);
  const [fallback, setFallback] = useState("");
  const [sharp, setSharp] = useState<{ src: string; style: React.CSSProperties } | null>(null);
  const [gift, setGift] = useState<Gift | null>(null);
  const [history, setHistory] = useState<Drawn[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<GiftScene | null>(null);
  const cardRef = useRef<HTMLCanvasElement | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const verseRef = useRef<Verse>({});

  const label = gift ? gift.label : name.trim() && [name.trim(), role].filter(Boolean).join(" ");

  useEffect(() => {
    let disposed = false;

    // 선물 링크: 주소의 # 뒤는 서버로 가지 않으므로 이름이 기기 밖에 남지 않는다
    const params = new URLSearchParams(window.location.hash.slice(1));
    const verse = words.find((word) => word.from === params.get("v"));

    if (verse) setGift({ verse, label: (params.get("n") || "").slice(0, 20) });

    try {
      setHistory(JSON.parse(window.localStorage.getItem(HISTORY_KEY) || "[]"));
    } catch {
      // 기록을 못 읽는 기기는 기록 없이 쓴다
    }

    // 움직임 줄이기를 켠 기기는 3D 연출 없이 카드만 보여 준다
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    import("@/app/components/gift-scene").then(({ createGiftScene }) => {
      if (disposed || !canvasRef.current) return;
      sceneRef.current = createGiftScene(canvasRef.current);
    });

    return () => {
      disposed = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [words]);

  // 카드가 다 나오면 3D 카드 자리에 원본 이미지를 얹는다. 3D 로 그린 글씨는 흐려서다
  useLayoutEffect(() => {
    const scene = sceneRef.current;
    const card = cardRef.current;

    if (stage !== "done" || !scene || !card) return;

    const src = card.toDataURL("image/jpeg", 0.92);
    const place = () => setSharp({ src, style: scene.cardRect() });

    place();
    scene.showCard(false);
    window.addEventListener("resize", place);

    return () => window.removeEventListener("resize", place);
  }, [stage]);

  const filename = () => `${[year, label.replace(/\s+/g, "_"), "bible_verses"].filter(Boolean).join("_")}.jpg`;

  const remember = (verse: Verse) => {
    const next = [{ year, from: verse.from, description: verse.description, label }, ...history].slice(0, HISTORY_MAX);

    setHistory(next);
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      // 저장을 못 해도 뽑기는 계속된다
    }
  };

  const open = async () => {
    if (stage !== "idle") return;
    setStage("opening");
    setShowHistory(false);
    verseRef.current = gift ? gift.verse : words[randomIndex(words.length)];
    if (!gift) remember(verseRef.current);

    // 글꼴을 받는 동안에도 상자는 바로 열리기 시작한다
    const scene = sceneRef.current;
    const played = new Promise<void>((resolve) => (scene ? scene.open(resolve) : resolve()));
    const card = await drawCard({
      verse: verseRef.current,
      name: label,
      year,
      fontFamily: batang.style.fontFamily,
    });

    cardRef.current = card;
    // 보내기를 누른 그 순간에 공유 창을 띄울 수 있도록 이미지를 미리 만들어 둔다
    card.toBlob((blob) => (blobRef.current = blob), "image/jpeg", 0.92);
    if (scene) scene.setCard(card);
    else setFallback(card.toDataURL("image/jpeg", 0.92));
    await played;
    setStage("done");
  };

  const reset = () => {
    sceneRef.current?.reset();
    setFallback("");
    setSharp(null);
    setCopied(false);
    setNotice("");
    blobRef.current = null;
    if (gift) {
      // 받은 선물을 본 뒤에는 내 말씀을 뽑는 화면으로 돌아간다
      window.history.replaceState(null, "", window.location.pathname);
      setGift(null);
    }
    setStage("idle");
  };

  const clearHistory = () => {
    setHistory([]);
    setShowHistory(false);
    try {
      window.localStorage.removeItem(HISTORY_KEY);
    } catch {
      // 지울 기록이 없는 기기
    }
  };

  const giftLink = () => {
    const params = new URLSearchParams({ v: verseRef.current.from, n: label });

    return `${window.location.origin}${window.location.pathname}#${params}`;
  };

  const save = () => {
    if (!blobRef.current) return;

    const url = URL.createObjectURL(blobRef.current);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename();
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  /**
   * 폰의 공유 창으로 카드를 보낸다. 누른 직후 바로 띄워야 브라우저가 막지 않으므로 기다리는 일을 앞에 두지 않는다.
   * 이미지를 못 싣는 브라우저는 선물 링크를 보내고, 공유 창이 아예 없으면 이미지를 저장한다
   */
  const share = async () => {
    if (!blobRef.current) return;

    const text = `${verseRef.current.description}\n${verseRef.current.from}`;
    const title = `${year} 내게 주신 하나님의 말씀`;
    const withImage = { files: [new File([blobRef.current], filename(), { type: "image/jpeg" })], title, text };
    const withLink = { title, text, url: giftLink() };

    if (!navigator.share) {
      save();
      setNotice("이 기기에는 공유 창이 없어 이미지를 저장했어요. 폰에서 열면 문자나 카카오톡으로 보낼 수 있어요.");
      return;
    }
    try {
      await navigator.share(navigator.canShare?.(withImage) ? withImage : withLink);
    } catch (error) {
      // 사용자가 공유 창을 닫은 경우는 오류가 아니다
      if ((error as Error).name === "AbortError") return;
      save();
      setNotice("공유 창을 열지 못해 이미지를 저장했어요.");
    }
  };

  /** 받는 사람이 같은 말씀을 선물 상자로 열어 보는 주소를 복사한다 */
  const copyLink = async () => {
    const url = giftLink();

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("아래 주소를 복사해 보내 주세요", url);
    }
  };

  return (
    <main className={`lection_wrap ${batang.className} ${stage}`}>
      <canvas
        ref={canvasRef}
        className="gift-canvas"
        onClick={() => (stage === "idle" ? open() : sceneRef.current?.skip())}
      />
      {fallback && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="card-fallback" src={fallback} alt={`${verseRef.current.description} ${verseRef.current.from}`} />
      )}

      {sharp && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="card-sharp"
          src={sharp.src}
          style={sharp.style}
          alt={`${verseRef.current.description} ${verseRef.current.from}`}
        />
      )}

      <header className="title">
        <strong>{year}</strong>
        <span>내게 주신 하나님의 말씀</span>
      </header>

      {stage === "idle" && showHistory && (
        <section className="history">
          <ul>
            {history.map((item, i) => (
              <li key={i}>
                <b>
                  {item.from}
                  {item.label && ` · ${item.label}`}
                </b>
                <p>{item.description}</p>
              </li>
            ))}
          </ul>
          <div className="history-buttons">
            <button onClick={clearHistory}>기록 지우기</button>
            <button onClick={() => setShowHistory(false)}>닫기</button>
          </div>
        </section>
      )}
      {stage === "idle" && !showHistory && (
        <div className="panel">
          {gift ? (
            <p className="gift-to">{gift.label ? `${gift.label}님께 온 말씀 선물` : "말씀 선물이 도착했어요"}</p>
          ) : (
            <div className="name-row">
              <input
                className="name-input"
                value={name}
                maxLength={10}
                placeholder="이름"
                aria-label="이름"
                onChange={(e) => setName(e.target.value)}
              />
              <select className="role-select" value={role} aria-label="직분" onChange={(e) => setRole(e.target.value)}>
                {ROLES.map((item) => (
                  <option key={item} value={item}>
                    {item || "이름만"}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button className="lection-button" onClick={open}>
            선물 열어 보기
          </button>
          {!gift && history.length > 0 && (
            <button className="text-button" onClick={() => setShowHistory(true)}>
              뽑은 말씀 보기 ({history.length})
            </button>
          )}
        </div>
      )}
      {stage === "opening" && <p className="hint">화면을 누르면 바로 열려요</p>}
      {stage === "done" && (
        <div className="panel after_img_btn">
          {notice && <p className="notice">{notice}</p>}
          <button className="share_btn" onClick={share}>
            보내기
          </button>
          <button className="link_btn" onClick={copyLink}>
            {copied ? "복사됐어요" : "선물 링크 복사"}
          </button>
          <button className="down_btn" onClick={save}>
            이미지 저장
          </button>
          <button className="refresh_btn" onClick={reset}>
            {gift ? "나도 뽑기" : "다시 할래요 !"}
          </button>
        </div>
      )}
    </main>
  );
};
