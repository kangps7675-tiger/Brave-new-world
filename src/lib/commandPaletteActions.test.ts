import { describe, expect, it } from "vitest";
import {
  COMMAND_PALETTE_ACTIONS,
  COMMAND_PALETTE_RECOMMENDED_LIMIT,
  searchCommandPaletteActions,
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
