// HTML title / instruction overlays shown above the canvas during a game.

import type React from "react";
import { kanjiList } from "./games/useKanjiWritingGame";
import type { KanjiLayout } from "../utils/airButtons";
import { KANJI_OVERLAY_TOP, KANJI_OVERLAY_WIDTH } from "../utils/kanjiLayout";

const titleOverlayStyle: React.CSSProperties = {
  position: "absolute",
  top: 76,
  left: "50%",
  transform: "translateX(-50%)",
  fontFamily: "var(--font-sans)",
  textAlign: "center",
  zIndex: 5,
  pointerEvents: "none"
};

export const PoseGameOverlay: React.FC<{
  pose: { japaneseName: string; description: string };
}> = ({ pose }) => (
  <div style={titleOverlayStyle}>
    <div style={{
      fontSize: 12,
      fontWeight: 700,
      color: "#ffb700",
      letterSpacing: 1.5,
      textTransform: "uppercase",
      marginBottom: 2
    }}>
      POSE MATCHING GAME
    </div>
    <div style={{
      fontSize: 22,
      fontWeight: 700,
      color: "#ffffff",
      textShadow: "0 0 10px rgba(255, 255, 255, 0.2)"
    }}>
      {pose.japaneseName}
    </div>
    <div style={{
      fontSize: 13,
      color: "var(--text-secondary)",
      marginTop: 4
    }}>
      {pose.description}
    </div>
  </div>
);

export const TraceGameOverlay: React.FC<{
  traceHand: "left" | "right";
  tracePathType: "horizontal" | "vertical" | "sine" | "circle";
}> = ({ traceHand, tracePathType }) => (
  <div style={titleOverlayStyle}>
    <div style={{
      fontSize: 12,
      fontWeight: 700,
      color: traceHand === "right" ? "var(--color-right)" : "var(--color-left)",
      letterSpacing: 1.5,
      textTransform: "uppercase",
      marginBottom: 2
    }}>
      SLOW TRACE GAME / イライラ棒
    </div>
    <div style={{
      fontSize: 22,
      fontWeight: 700,
      color: "#ffffff",
      textShadow: "0 0 10px rgba(255, 255, 255, 0.2)"
    }}>
      {tracePathType === "horizontal" && "まっすぐ線（よこ）"}
      {tracePathType === "vertical" && "まっすぐ線（たて）"}
      {tracePathType === "sine" && "なみの線"}
      {tracePathType === "circle" && "まるい線"}
    </div>
    <div style={{
      fontSize: 13,
      color: "var(--text-secondary)",
      marginTop: 4
    }}>
      {traceHand === "right" ? "右手" : "左手"}で光の球をゆっくりおいかけてね！
    </div>
  </div>
);

/**
 * Kanji-mode instructions. Above the writing box on wide screens; below it
 * (compact, wrapping) when the layout says so. `measureRef` reports the
 * rendered height, which getKanjiLayout makes room for.
 */
export const KanjiGameOverlay: React.FC<{
  layout: KanjiLayout;
  kanjiHand: "left" | "right";
  kanjiChar: string;
  measureRef: (el: HTMLDivElement | null) => void;
}> = ({ layout, kanjiHand, kanjiChar, measureRef }) => {
  const kanjiBelow = layout.overlayBelow;
  const activeKanji = kanjiList.find(k => k.char === kanjiChar) || kanjiList[0];

  return (
    <div ref={measureRef} style={{
      position: "absolute",
      top: kanjiBelow ? layout.overlayBelowTop : KANJI_OVERLAY_TOP,
      width: kanjiBelow ? "calc(100% - 16px)" : KANJI_OVERLAY_WIDTH,
      ...(kanjiBelow && {
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        columnGap: 10,
        rowGap: 2,
      }),
      left: "50%",
      transform: "translateX(-50%)",
      fontFamily: "var(--font-sans)",
      textAlign: "center",
      zIndex: 5,
      pointerEvents: "none"
    }}>
      <div style={{
        fontSize: 12,
        fontWeight: 700,
        color: kanjiHand === "right" ? "var(--color-right)" : "var(--color-left)",
        letterSpacing: 1.5,
        textTransform: "uppercase",
        marginBottom: 2,
        display: kanjiBelow ? "none" : undefined
      }}>
        AR KANJI WRITING / 空中漢字かきかた
      </div>
      <div style={{
        fontSize: kanjiBelow ? 26 : 40,
        fontWeight: 800,
        color: "#ffffff",
        textShadow: "0 0 14px rgba(255, 255, 255, 0.3)"
      }}>
        {`「${activeKanji.char}」 (${activeKanji.reading})`}
      </div>
      <div style={{
        fontSize: 16,
        color: "var(--text-secondary)",
        marginTop: 6,
        // "contents" lets the three hints wrap alongside the kanji.
        display: kanjiBelow ? "contents" : "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4
      }}>
        <div style={{ fontSize: kanjiBelow ? 14 : 18, fontWeight: 600 }}>
          {kanjiHand === "right" ? "右手" : "左手"}でなぞって描こう！
        </div>

        {/* Draw-trigger hint badge */}
        <div style={{
          marginTop: kanjiBelow ? 0 : 6,
          padding: "3px 10px",
          borderRadius: "12px",
          background: "rgba(255, 255, 255, 0.08)",
          border: "1px solid rgba(255, 255, 255, 0.1)",
          fontSize: 11,
          fontFamily: "var(--font-sans)",
          fontWeight: 600,
          color: "var(--text-secondary)",
          display: "flex",
          alignItems: "center",
          gap: 4
        }}>
          <span>✏️ お手本の線の上をなぞると描けるよ</span>
        </div>

        <div style={{ fontSize: 10, color: "rgba(255, 255, 255, 0.3)", marginTop: kanjiBelow ? 0 : 4 }}>
          両手を近づけて「パン！」とたたくと、かいた線を消せるよ（かきなおし） 👏
        </div>
      </div>
    </div>
  );
};
