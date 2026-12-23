/**
 * 「1분 듣기」 — 오늘 핵심 3장을 귀로 훑는 대본.
 *
 * 읽는 일은 브라우저의 speechSynthesis(Web Speech API)가 맡는다. 여기서는
 * 귀로 들을 때 뜻이 통하도록 대본만 만든다. 화면을 못 보는 사람도 사건·장소·확인 상태를
 * 알 수 있어야 하고, 지하철에서 1분 안에 끝나야 하므로 길이를 자른다.
 */

import type { MobileFeedRow } from "@/lib/mobileFeed/feedModel";
import { flashVerdictLabel } from "@/lib/news/flashVerdict";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";

/** 대본 길이 상한 — 한국어 낭독으로 1분 남짓 */
export const BRIEFING_MAX_KO = 420;
export const BRIEFING_MAX_EN = 720;

/** 한 문장만 남긴다. 문장 부호가 없으면 앞에서 자른다 */
export function firstSentence(text: string, max = 90): string {
  const flat = (text || "").replace(/\s+/g, " ").trim();
  if (!flat) return "";
  const cut = flat.search(/[.!?。？！]\s|[.!?。？！]$/);
  const sentence = cut >= 0 ? flat.slice(0, cut + 1) : flat;
  if (sentence.length <= max) return sentence;
  return `${sentence.slice(0, max - 1).trimEnd()}…`;
}

/**
 * 카드 세 장 → 낭독 대본.
 * 첫 줄에서 무엇을 읽는지 밝히고, 장마다 장소·제목·확인 상태·한 문장 요약을 읽는다.
 */
export function buildBriefingScript(rows: readonly MobileFeedRow[], en = false): string {
  if (rows.length === 0) return "";
  const parts: string[] = [en ? "Today's three cases." : "오늘 핵심 사건 세 가지입니다."];
  rows.forEach((row, index) => {
    const ordinal = en ? ["First", "Second", "Third"] : ["첫째", "둘째", "셋째"];
    const head = ordinal[index] ?? String(index + 1);
    const verdict = flashVerdictLabel(row.verdict, en ? "en" : "ko");
    const place = (row.place || "").trim();
    const title = (row.title || "").trim();
    const summary = firstSentence(row.summary, en ? 130 : 80);
    const line = en
      ? `${head}. ${place ? `In ${place}. ` : ""}${title}. ${verdict}.${summary ? ` ${summary}` : ""}`
      : `${head}. ${place ? `${place}에서 ` : ""}${title}. ${verdict}.${summary ? ` ${summary}` : ""}`;
    parts.push(line.replace(/\s+/g, " ").trim());
  });
  parts.push(
    en
      ? "That is all for today. Open the app for the case files."
      : "오늘의 세 장은 여기까지입니다. 자세한 사건 파일은 앱에서 보세요.",
  );

  const limit = en ? BRIEFING_MAX_EN : BRIEFING_MAX_KO;
  let script = parts.join(" ");
  while (script.length > limit && parts.length > 2) {
    // 뒤에서부터 요약이 긴 장을 줄인다 — 사건 이름과 확인 상태는 남긴다
    parts.splice(parts.length - 2, 1);
    script = parts.join(" ");
  }
  return script.length > limit ? `${script.slice(0, limit - 1).trimEnd()}…` : script;
}

/** 이 브라우저가 소리 내어 읽기를 지원하는가 */
export function speechSupported(): boolean {
  if (typeof window === "undefined") return false;
  // 모바일에서는 읽어 주기(TTS)도 소리다 — 버튼 자체를 세우지 않는다(2026-12-21)
  if (isMobileAudioBlocked()) return false;
  return typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance !== "undefined";
}

/** 대본에 맞는 목소리 언어 */
export function briefingVoiceLang(en: boolean): string {
  return en ? "en-US" : "ko-KR";
}
