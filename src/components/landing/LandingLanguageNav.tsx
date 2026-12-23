"use client";

import { useEffect, useState } from "react";
import { loadLayerPrefs, type LabelLanguage } from "@/lib/layerPrefs";
import { publishLandingLanguage, readLandingLanguageChoice } from "@/lib/landingLanguage";

/**
 * 랜딩 상단 네비의 언어 선택. 예전 전체 화면 언어 창 대신 여기만 고른다.
 * 2026-12-15: 랜딩이 관제판 톤으로 바뀌면서 토글도 모노 라벨에 형광 초록 한 칸으로 맞췄다.
 * 고른 값은 그대로 `publishLandingLanguage`로 알린다 — 화면·메일 언어가 이 값을 따라간다.
 */
export function LandingLanguageNav() {
  const [lang, setLang] = useState<LabelLanguage>("ko");

  useEffect(() => {
    setLang(readLandingLanguageChoice() ?? loadLayerPrefs().labelLanguage);
  }, []);

  return (
    <div
      role="group"
      aria-label={lang === "en" ? "Language" : "언어"}
      className="flex items-center border border-cv-hairline p-0.5"
    >
      {(
        [
          ["ko", "한국어"],
          ["en", "EN"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={lang === id}
          onClick={() => {
            setLang(id);
            publishLandingLanguage(id);
          }}
          className={`whitespace-nowrap px-2 py-1 font-mono text-meta uppercase tracking-[0.08em] transition-colors motion-reduce:transition-none ${
            lang === id ? "bg-cv-neon text-cv-void" : "text-cv-text/55 hover:text-cv-text"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
