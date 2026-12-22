import { describe, expect, it } from "vitest";
import {
  COMMAND_PALETTE_ACTIONS,
  COMMAND_PALETTE_RECOMMENDED_LIMIT,
  HANGUL_CHOSEONG,
  isHangulChoseongQuery,
  searchCommandPaletteActions,
  stripKoreanQuery,
  toHangulChoseong,
  type CommandPaletteActionId,
} from "@/lib/commandPaletteActions";

const ALL_IDS = COMMAND_PALETTE_ACTIONS.map((action) => action.id);
const topId = (query: string, availableIds: readonly CommandPaletteActionId[] = ALL_IDS) =>
  searchCommandPaletteActions(query, { availableIds })[0]?.id ?? null;

describe("⌘K 자연어 커맨드 팔레트 — 빈 검색창 추천", () => {
  it("빈 검색어면 추천 액션 5~6개를 그대로 보여 준다", () => {
    const rows = searchCommandPaletteActions("");
    expect(rows.length).toBeGreaterThanOrEqual(5);
    expect(rows.length).toBeLessThanOrEqual(6);
    expect(rows.length).toBe(COMMAND_PALETTE_RECOMMENDED_LIMIT);
    for (const row of rows) expect(row.recommended).toBe(true);
    expect(rows.map((row) => row.id)).toContain("ukmto-a4");
    expect(rows.map((row) => row.id)).toContain("toggle-lite");
  });

  it("공백만 있는 검색어도 빈 검색어와 같다", () => {
    expect(searchCommandPaletteActions("   ").map((r) => r.id)).toEqual(
      searchCommandPaletteActions("").map((r) => r.id),
    );
  });

  it("실행할 수 없는 액션은 추천에서도 빠진다", () => {
    const rows = searchCommandPaletteActions("", {
      availableIds: ["toggle-basemap", "toggle-lite"],
    });
    expect(rows.map((row) => row.id)).toEqual(["toggle-basemap", "toggle-lite"]);
  });
});

describe("자연어 한·영 별칭 매칭", () => {
  it("가볍게 · 저사양 · 렉 · lite 는 라이트 모드 토글", () => {
    for (const query of ["가볍게", "저사양", "라이트", "렉", "lite", "LITE", "Lite mode"]) {
      expect(topId(query), query).toBe("toggle-lite");
    }
  });

  it("영어 · en · English 는 언어 전환", () => {
    for (const query of ["영어", "한국어", "en", "EN", "English", "language"]) {
      expect(topId(query), query).toBe("toggle-language");
    }
  });

  it("지형 · 인텔 · 위성 · terrain 은 지도 전환", () => {
    for (const query of ["지형", "인텔", "위성", "terrain", "TERRAIN", "basemap"]) {
      expect(topId(query), query).toBe("toggle-basemap");
    }
  });

  it("호르무즈 · 피격 · ukmto 는 최신 UKMTO 피격 A4", () => {
    for (const query of ["호르무즈", "피격", "피습", "상선", "ukmto", "UKMTO", "A4"]) {
      expect(topId(query), query).toBe("ukmto-a4");
    }
  });

  it("폴리마켓 · 칼시 · 예측시장 은 예측시장 큰 창", () => {
    for (const query of ["폴리마켓", "칼시", "예측시장", "polymarket", "kalshi"]) {
      expect(topId(query), query).toBe("open-prediction-market");
    }
  });

  it("록히드 · 기업 · 방산 은 핵심 23개사 [기업] 탭", () => {
    for (const query of ["록히드", "lockheed", "기업", "23개사", "방산", "corporate"]) {
      expect(topId(query), query).toBe("open-corporate-news");
    }
  });

  it("쿠슈너 · 특사 · 조직도 는 주요국 조직도 · 비공식 특사", () => {
    for (const query of ["쿠슈너", "kushner", "특사", "조직도", "leadership"]) {
      expect(topId(query), query).toBe("open-leadership");
    }
  });

  it("시그널 데스크 는 시그널 데스크 열기", () => {
    for (const query of ["시그널", "시그널 데스크", "signal desk", "수신함"]) {
      expect(topId(query), query).toBe("open-signal-desk");
    }
  });
});

describe("결정론적 정렬과 필터", () => {
  it("정확 일치(hintTag)가 접두 일치 별칭보다 먼저다 — en: 언어 전환 → 조직도(envoys)", () => {
    const rows = searchCommandPaletteActions("en");
    expect(rows[0]?.id).toBe("toggle-language");
    const leadership = rows.findIndex((row) => row.id === "open-leadership");
    if (leadership >= 0) expect(leadership).toBeGreaterThan(0);
  });

  it("접두 일치가 중간 포함보다 먼저다", () => {
    // "ter"는 toggle-basemap의 hintTag TERRAIN·keyword terrain이 접두 일치다
    const rows = searchCommandPaletteActions("ter");
    expect(rows[0]?.id).toBe("toggle-basemap");
  });

  it("띄어쓴 여러 낱말은 모든 낱말이 걸릴 때만 나온다", () => {
    expect(topId("라이트 모드")).toBe("toggle-lite");
    expect(topId("예측 시장")).toBe("open-prediction-market");
    expect(searchCommandPaletteActions("라이트 없는말")).toEqual([]);
  });

  it("같은 입력은 항상 같은 순서를 돌려준다", () => {
    const first = searchCommandPaletteActions("지").map((row) => row.id);
    const second = searchCommandPaletteActions("지").map((row) => row.id);
    expect(second).toEqual(first);
  });

  it("없는 액션은 핸들러가 없으면 검색해도 나오지 않는다", () => {
    const available: CommandPaletteActionId[] = ["toggle-lite", "toggle-language"];
    expect(searchCommandPaletteActions("ukmto", { availableIds: available })).toEqual([]);
    expect(searchCommandPaletteActions("쿠슈너", { availableIds: available })).toEqual([]);
    expect(searchCommandPaletteActions("록히드", { availableIds: available })).toEqual([]);
    const only = searchCommandPaletteActions("가볍게", { availableIds: available });
    expect(only.map((row) => row.id)).toEqual(["toggle-lite"]);
  });

  it("핸들러가 하나도 없으면 빈 목록이다", () => {
    expect(searchCommandPaletteActions("", { availableIds: [] })).toEqual([]);
    expect(searchCommandPaletteActions("ukmto", { availableIds: [] })).toEqual([]);
  });

  it("아무것에도 맞지 않는 말은 빈 목록이다", () => {
    expect(searchCommandPaletteActions("zzzzqqqq")).toEqual([]);
  });

  it("limit을 넘기지 않는다", () => {
    const rows = searchCommandPaletteActions("지", { limit: 2 });
    expect(rows.length).toBeLessThanOrEqual(2);
  });

  it("등록된 액션은 모두 고유 id와 한·영 라벨·힌트 태그를 가진다", () => {
    const ids = new Set<string>();
    for (const action of COMMAND_PALETTE_ACTIONS) {
      expect(ids.has(action.id)).toBe(false);
      ids.add(action.id);
      expect(action.labelKo.trim()).not.toBe("");
      expect(action.labelEn.trim()).not.toBe("");
      expect(action.hintTag.trim()).not.toBe("");
      expect(action.keywords.length).toBeGreaterThan(0);
    }
  });
});

describe("한글 초성 변환 toHangulChoseong", () => {
  it("경계값: 가(U+AC00)→ㄱ, 힣(U+D7A3)→ㅎ", () => {
    expect("가".codePointAt(0)).toBe(0xac00);
    expect("힣".codePointAt(0)).toBe(0xd7a3);
    expect(toHangulChoseong("가")).toBe("ㄱ");
    expect(toHangulChoseong("힣")).toBe("ㅎ");
  });

  it("19개 초성을 모두 맞게 뽑는다", () => {
    expect([...HANGUL_CHOSEONG]).toHaveLength(19);
    for (let i = 0; i < 19; i++) {
      const syllable = String.fromCharCode(0xac00 + i * 588);
      expect(toHangulChoseong(syllable), syllable).toBe(HANGUL_CHOSEONG[i]);
    }
  });

  it("현대 한글 음절 11,172자 전부를 빠짐없이 처리한다", () => {
    expect(0xd7a3 - 0xac00 + 1).toBe(11172);
    let checked = 0;
    for (let code = 0xac00; code <= 0xd7a3; code++) {
      const syllable = String.fromCharCode(code);
      const expected = HANGUL_CHOSEONG[Math.floor((code - 0xac00) / 588)];
      expect(toHangulChoseong(syllable), `U+${code.toString(16)} ${syllable}`).toBe(expected);
      checked += 1;
    }
    expect(checked).toBe(11172);
  });

  it("예시 낱말의 초성을 뽑는다", () => {
    expect(toHangulChoseong("가볍게")).toBe("ㄱㅂㄱ");
    expect(toHangulChoseong("지형")).toBe("ㅈㅎ");
    expect(toHangulChoseong("피격")).toBe("ㅍㄱ");
    expect(toHangulChoseong("특사")).toBe("ㅌㅅ");
    expect(toHangulChoseong("기업")).toBe("ㄱㅇ");
    expect(toHangulChoseong("영어")).toBe("ㅇㅇ");
    expect(toHangulChoseong("예측")).toBe("ㅇㅊ");
    expect(toHangulChoseong("라이트")).toBe("ㄹㅇㅌ");
    expect(toHangulChoseong("시그널")).toBe("ㅅㄱㄴ");
  });

  it("비한글은 그대로 통과시키고 NFD·첫가끝 자모도 처리한다", () => {
    expect(toHangulChoseong("ukmto")).toBe("ukmto");
    expect(toHangulChoseong("A4 지형!")).toBe("A4 ㅈㅎ!");
    expect(toHangulChoseong("지형".normalize("NFD"))).toBe("ㅈㅎ");
    expect(toHangulChoseong("\u1100\u1102\u1112")).toBe("ㄱㄴㅎ");
    expect(toHangulChoseong("ㄱㅂㄱ")).toBe("ㄱㅂㄱ");
    expect(toHangulChoseong("")).toBe("");
  });

  it("초성 검색어 판별은 자모만 친 경우에만 참이다", () => {
    expect(isHangulChoseongQuery("ㅈㅎ")).toBe(true);
    expect(isHangulChoseongQuery("ㄱㅂㄱ")).toBe(true);
    expect(isHangulChoseongQuery("ㅅㄱㄴ ㄷㅅㅋ")).toBe(true);
    expect(isHangulChoseongQuery("지형")).toBe(false);
    expect(isHangulChoseongQuery("영어")).toBe(false);
    expect(isHangulChoseongQuery("ㅈㅎa")).toBe(false);
    expect(isHangulChoseongQuery("")).toBe(false);
  });
});

describe("한글 자연어 — 조사·어미·보조 토큰 제거", () => {
  it("조사를 떼고 해당 액션을 찾는다", () => {
    expect(topId("지형으로")).toBe("toggle-basemap");
    expect(topId("영어로")).toBe("toggle-language");
    expect(topId("호르무즈로")).toBe("ukmto-a4");
    expect(topId("기업은")).toBe("open-corporate-news");
    expect(topId("예측시장을")).toBe("open-prediction-market");
    expect(topId("시그널에서")).toBe("open-signal-desk");
    expect(topId("쿠슈너가")).toBe("open-leadership");
    expect(topId("특사로")).toBe("open-leadership");
    expect(topId("라이트를")).toBe("toggle-lite");
    expect(topId("지형에")).toBe("toggle-basemap");
  });

  it("보조 토큰(보기·켜기·뉴스…)은 떼거나 버리고 찾는다", () => {
    expect(topId("라이트 켜기")).toBe("toggle-lite");
    expect(topId("쿠슈너 보기")).toBe("open-leadership");
    expect(topId("피격 뉴스")).toBe("ukmto-a4");
    expect(topId("지형으로 보기")).toBe("toggle-basemap");
    expect(topId("지형전환")).toBe("toggle-basemap");
    expect(topId("라이트켜기")).toBe("toggle-lite");
    expect(topId("라이트를켜기")).toBe("toggle-lite");
    expect(topId("예측시장 열기")).toBe("open-prediction-market");
    expect(topId("시그널 데스크 보여줘")).toBe("open-signal-desk");
  });

  it("보조 토큰만 남는 검색어는 원래대로 두고 기존 규칙을 깨지 않는다", () => {
    expect(stripKoreanQuery("보기")).toBe("보기");
    expect(stripKoreanQuery("뉴스")).toBe("뉴스");
    expect(stripKoreanQuery("지형으로")).toBe("지형");
    expect(stripKoreanQuery("라이트 켜기")).toBe("라이트");
    expect(stripKoreanQuery("피격 뉴스")).toBe("피격");
    expect(stripKoreanQuery("라이트 없는말")).toBe("라이트 없는말");
    expect(searchCommandPaletteActions("라이트 없는말")).toEqual([]);
    expect(searchCommandPaletteActions("zzzzqqqq")).toEqual([]);
  });
});

describe("한글 초성 검색", () => {
  it("초성만 쳐도 해당 액션을 찾는다", () => {
    expect(topId("ㄱㅂㄱ")).toBe("toggle-lite");
    expect(topId("ㅈㅎ")).toBe("toggle-basemap");
    expect(topId("ㅍㄱ")).toBe("ukmto-a4");
    expect(topId("ㅌㅅ")).toBe("open-leadership");
    expect(topId("ㄱㅇ")).toBe("open-corporate-news");
    expect(topId("ㅇㅇ")).toBe("toggle-language");
    expect(topId("ㅇㅊ")).toBe("open-prediction-market");
    expect(topId("ㄹㅇㅌ")).toBe("toggle-lite");
    expect(topId("ㅅㄱㄴ")).toBe("open-signal-desk");
  });

  it("띄어쓰기·여러 낱말·첫가끝 자모도 같은 결과다", () => {
    expect(topId("ㄱ ㅂ ㄱ")).toBe("toggle-lite");
    expect(topId("ㅅㄱㄴ ㄷㅅㅋ")).toBe("open-signal-desk");
    expect(topId("\u110c\u1112")).toBe("toggle-basemap");
  });

  it("초성 검색도 핸들러가 있는 액션 안에서만 고른다", () => {
    const onlyLite: CommandPaletteActionId[] = ["toggle-lite"];
    expect(topId("ㅈㅎ", onlyLite)).toBeNull();
    expect(topId("ㄱㅂㄱ", onlyLite)).toBe("toggle-lite");
    expect(searchCommandPaletteActions("ㅉㅉㅉ")).toEqual([]);
  });
});
