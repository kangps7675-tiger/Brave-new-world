import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MobileCountryTab } from "@/components/mobile/MobileCountryTab";
import {
  KOREA_LESSONS,
  LEARNING_STORAGE_KEY,
  asOfLabel,
  entryForFigure,
  learningDayKey,
  learningDoneCount,
  learningFigures,
  parseLearningProgress,
  shortSource,
  toggleLearning,
} from "@/components/mobile/mobileCountryLearning";
import { linkEntry } from "@/data/koreaLinkMap";

const render = (en: boolean) => renderToString(createElement(MobileCountryTab, { en }));

describe("내 나라 탭 해설 화면", () => {
  it("오늘 브리핑 진도와 6개 해설을 그린다", () => {
    const html = render(false);
    expect(html).toContain("data-mobile-country-progress");
    expect(html).toContain("오늘 브리핑");
    expect(html).toMatch(/aria-valuenow="0"/);
    expect(html).toMatch(/aria-valuemax="6"/);
    expect(html).toContain("해설 가이드 펼치기");
    for (const lesson of KOREA_LESSONS) {
      expect(html).toContain(`data-mobile-country-lesson="${lesson.id}"`);
      expect(html).toContain(`data-mobile-country-read="${lesson.id}"`);
    }
  });

  it("영어 화면도 같은 구조로 그린다", () => {
    const html = render(true);
    expect(html).toContain("Today&#x27;s briefing");
    expect(html).toContain("Open the briefing notes");
    expect(html).toContain("Open the full Korea briefing");
    expect(html).toMatch(/aria-valuemax="6"/);
  });

  it("읽음 토글은 처음에 꺼져 있다", () => {
    const html = render(false);
    expect(html).toContain('aria-pressed="false"');
    expect(html).not.toContain("읽음 ✓");
  });
});

describe("학습 교재", () => {
  it("여섯 칸이 모두 있고 id가 겹치지 않는다", () => {
    const ids = KOREA_LESSONS.map((l) => l.id);
    expect(ids).toEqual(["economy", "ukraine", "middle-east", "china-taiwan", "korea-japan", "diplomacy"]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("모든 칸이 한·영 해설과 확인 질문을 갖는다", () => {
    for (const lesson of KOREA_LESSONS) {
      for (const lang of ["ko", "en"] as const) {
        const copy = lesson.copy[lang];
        for (const [key, value] of Object.entries(copy)) {
          expect(value.trim().length, `${lesson.id}.${lang}.${key}`).toBeGreaterThan(10);
        }
      }
      expect(lesson.terms.length, lesson.id).toBeGreaterThan(0);
      expect(lesson.figures.length, lesson.id).toBeGreaterThan(0);
    }
  });

  it("본문에 대문자 약어를 그대로 두지 않는다 — 같은 칸에 풀이가 있어야 한다", () => {
    // 회사 이름(SK하이닉스의 SK)은 약어가 아니라 고유명사라 뺀다
    const properNouns = new Set(["SK"]);
    for (const lesson of KOREA_LESSONS) {
      const prose = [
        lesson.copy.ko.line,
        lesson.copy.ko.what,
        lesson.copy.ko.why,
        lesson.copy.ko.ask,
        lesson.copy.ko.answer,
        lesson.copy.en.line,
        lesson.copy.en.what,
        lesson.copy.en.why,
        lesson.copy.en.ask,
        lesson.copy.en.answer,
      ].join(" ");
      const explained = new Set(lesson.terms.map((t) => t.term.trim()));
      const acronyms = new Set((prose.match(/\b[A-Z]{2,6}\b/g) ?? []).map((a) => a.trim()));
      for (const acronym of acronyms) {
        if (properNouns.has(acronym)) continue;
        expect(explained.has(acronym), `${lesson.id}: ${acronym} 풀이 없음`).toBe(true);
      }
    }
  });

  it("숫자는 한국 연결 지도 항목에 있는 값만 쓴다", () => {
    const digitsOf = (s: string) => s.replace(/\D+/g, "");
    for (const lesson of KOREA_LESSONS) {
      for (const fig of lesson.figures) {
        const entry = linkEntry(fig.ref);
        expect(entry, `${lesson.id}: ${fig.ref} 없음`).toBeTruthy();
        const haystack = digitsOf(`${JSON.stringify(entry!.value)} ${entry!.asOf} ${entry!.labelKo} ${entry!.labelEn}`);
        for (const lang of ["ko", "en"] as const) {
          for (const token of fig[lang].match(/\d+(?:\.\d+)?/g) ?? []) {
            const digits = digitsOf(token);
            if (digits.length < 2) continue;
            expect(haystack.includes(digits), `${lesson.id}.${lang}: ${token} (${fig.ref})`).toBe(true);
          }
        }
      }
    }
  });

  it("값이 확인되지 않은 항목은 숫자 칸에서 빠진다", () => {
    const broken = { ...KOREA_LESSONS[0]!, figures: [{ ref: "trade.nonexistent", ko: "아무 숫자", en: "any number" }] };
    expect(entryForFigure(broken.figures[0]!)).toBeUndefined();
    expect(learningFigures(broken, "ko")).toEqual([]);
  });

  it("실제 항목은 기준 시점·출처 등급과 함께 나온다", () => {
    const rows = learningFigures(KOREA_LESSONS[0]!, "ko");
    expect(rows.length).toBe(KOREA_LESSONS[0]!.figures.length);
    for (const row of rows) {
      expect(row.when.length).toBeGreaterThan(0);
      expect(row.source.length).toBeGreaterThan(0);
      expect(row.source.length).toBeLessThanOrEqual(44);
    }
  });
});

describe("기준 시점 표기", () => {
  it("한국어로 사람이 읽는 형태로 바꾼다", () => {
    expect(asOfLabel("2026-01 to 2026-08", "ko")).toBe("2026년 1~8월");
    expect(asOfLabel("2025-01-01~2025-12-25", "ko")).toBe("2025년 1월 1일~12월 25일");
    expect(asOfLabel("2026-11-18", "ko")).toBe("2026년 11월 18일");
    expect(asOfLabel("2026-Q3", "ko")).toBe("2026년 3분기");
    expect(asOfLabel("2025", "ko")).toBe("2025년");
  });

  it("영어 표기와 모르는 형식은 그대로 둔다", () => {
    expect(asOfLabel("2026-Q3", "en")).toBe("Q3 2026");
    expect(asOfLabel("2025-01-01~2025-12-25", "en")).toBe("1 Jan 2025~25 Dec 2025");
    expect(asOfLabel("SIPRI 2020-24; 2025", "ko")).toBe("SIPRI 2020-24; 2025");
  });

  it("출처 이름은 앞부분만 남긴다", () => {
    expect(shortSource("산업통상부 보도참고자료 '2025년 연간 수출입 동향'(2026-01-01, 관세청)")).toBe(
      "산업통상부 보도참고자료 '2025년 연간 수출입 동향'",
    );
  });
});

describe("오늘 학습 진도 저장", () => {
  const day = "2026-12-10";
  const ids = KOREA_LESSONS.map((l) => l.id);

  it("날짜 열쇠는 기기 시간대의 YYYY-MM-DD", () => {
    expect(learningDayKey(new Date(2026, 11, 10, 23, 30))).toBe("2026-12-10");
    expect(learningDayKey(new Date(2026, 0, 2, 0, 5))).toBe("2026-01-02");
  });

  it("저장값이 없거나 깨졌으면 빈 진도", () => {
    expect(parseLearningProgress(null, day)).toEqual({ day, done: [] });
    expect(parseLearningProgress("not json", day)).toEqual({ day, done: [] });
    expect(parseLearningProgress('{"day":"2026-12-09","done":["economy"]}', day)).toEqual({ day, done: [] });
    expect(parseLearningProgress('{"day":"2026-12-10","done":"economy"}', day)).toEqual({ day, done: [] });
  });

  it("같은 날 저장값은 중복 없이 되살린다", () => {
    expect(parseLearningProgress('{"day":"2026-12-10","done":["economy","economy","ukraine"]}', day)).toEqual({
      day,
      done: ["economy", "ukraine"],
    });
  });

  it("토글은 켜고 끄고, 날짜가 바뀌면 새로 센다", () => {
    let progress = { day, done: [] as string[] };
    progress = toggleLearning(progress, "economy", day);
    expect(progress.done).toEqual(["economy"]);
    progress = toggleLearning(progress, "middle-east", day);
    expect(learningDoneCount(progress, day, ids)).toBe(2);
    progress = toggleLearning(progress, "economy", day);
    expect(progress.done).toEqual(["middle-east"]);
    expect(learningDoneCount(toggleLearning(progress, "economy", "2026-12-11"), day, ids)).toBe(0);
  });

  it("모르는 id는 세지 않는다", () => {
    const progress = { day, done: ["economy", "old-lesson"] };
    expect(learningDoneCount(progress, day, ids)).toBe(1);
  });

  it("저장 열쇠는 버전이 붙은 이름을 쓴다", () => {
    expect(LEARNING_STORAGE_KEY).toBe("cv.mobile.country.learning.v1");
  });
});
