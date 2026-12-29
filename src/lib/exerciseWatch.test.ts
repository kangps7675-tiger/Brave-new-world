import { describe, expect, it } from "vitest";
import type { ExerciseArticleCandidate } from "@/lib/exerciseReports";
import {
  cleanExerciseHeadline,
  dedupeWatchedExercises,
  deriveWatchedExercises,
  isMapWorthyExerciseHeadline,
} from "@/lib/exerciseWatch";
import type { MilitaryExercise } from "@/lib/militaryExercises";

const NOW = new Date("2026-12-09T00:00:00.000Z");

function candidate(partial: Partial<ExerciseArticleCandidate>): ExerciseArticleCandidate {
  return {
    title: "한미 해군 연합훈련 실시",
    link: `https://example.com/${Math.random().toString(36).slice(2)}`,
    pubDate: "2026-12-07T01:00:00.000Z",
    publisher: "연합뉴스",
    actors: [],
    category: null,
    queriedCategories: [],
    status: "needs-review",
    ...partial,
  };
}

describe("cleanExerciseHeadline", () => {
  it("구글뉴스가 붙인 언론사 꼬리표를 자른다", () => {
    expect(cleanExerciseHeadline("한미 연합훈련 실시 - 연합뉴스")).toBe("한미 연합훈련 실시");
    expect(cleanExerciseHeadline("Tanks deployed in drill -뉴스-Rti방송")).toBe(
      "Tanks deployed in drill",
    );
    expect(cleanExerciseHeadline("[포토] 공군 비행훈련 실시")).toBe("공군 비행훈련 실시");
  });
});

describe("isMapWorthyExerciseHeadline", () => {
  it("민간 대응 훈련은 지도에 올리지 않는다", () => {
    expect(isMapWorthyExerciseHeadline("부산시, 방사능 방재 합동훈련")).toBe(false);
    expect(isMapWorthyExerciseHeadline("경찰·소방 합동훈련 실시")).toBe(false);
  });

  it("해설·판매 기사는 뺀다", () => {
    expect(isMapWorthyExerciseHeadline("중국 훈련의 의미 분석")).toBe(false);
    expect(isMapWorthyExerciseHeadline("차기 전투기 도입 계약")).toBe(false);
  });

  it("군사 훈련 보도는 통과한다", () => {
    expect(isMapWorthyExerciseHeadline("한미 해군 연합훈련 실시")).toBe(true);
    expect(isMapWorthyExerciseHeadline("Taiwan live-fire drill begins")).toBe(true);
  });
});

describe("deriveWatchedExercises", () => {
  it("공식 발표 + 지명이 있으면 좌표를 붙여 올린다", () => {
    const [exercise] = deriveWatchedExercises(
      [
        candidate({
          title: "대만 국방부, 대만해협 실사격 훈련 실시",
          publisher: "대만 국방부",
        }),
      ],
      { now: NOW },
    );
    expect(exercise).toBeTruthy();
    expect(exercise.locationLabel).toBe("대만해협");
    expect(exercise.lat).toBeCloseTo(24.2);
    expect(exercise.confidence).toBe("announced_osint");
    expect(exercise.sources[0].url).toContain("example.com");
    expect(exercise.startsAt).toBe("2026-12-07");
  });

  it("신뢰 매체 단독 보도도 올린다", () => {
    const [exercise] = deriveWatchedExercises(
      [candidate({ title: "중국 공군, 주하이에서 비행훈련 실시", publisher: "인민망 한국어판" })],
      { now: NOW },
    );
    expect(exercise?.locationLabel).toBe("주하이");
  });

  it("출처를 알 수 없는 단독 보도는 올리지 않는다", () => {
    const result = deriveWatchedExercises(
      [candidate({ title: "동해 해군 훈련 실시", publisher: "알수없는블로그" })],
      { now: NOW },
    );
    expect(result).toEqual([]);
  });

  it("서로 다른 매체가 같은 소식을 전하면 검증으로 본다", () => {
    const result = deriveWatchedExercises(
      [
        candidate({
          title: "한미 해군 동해 연합훈련 실시",
          publisher: "알수없는블로그",
          link: "https://example.com/a",
        }),
        candidate({
          title: "한미 해군 동해 연합훈련 실시",
          publisher: "또다른블로그",
          link: "https://example.com/b",
        }),
      ],
      { now: NOW },
    );
    expect(result).toHaveLength(1);
    expect(result[0].sources).toHaveLength(2);
  });

  it("지명이 없는 훈련은 지도에 올리지 않는다", () => {
    const result = deriveWatchedExercises(
      [candidate({ title: "국방부, 연합훈련 실시 발표", publisher: "국방부" })],
      { now: NOW },
    );
    expect(result).toEqual([]);
  });

  it("계획만 있는 기사는 공식 발표가 아니면 뺀다", () => {
    expect(
      deriveWatchedExercises(
        [candidate({ title: "미군, 내년 동해 훈련 검토", publisher: "연합뉴스" })],
        { now: NOW },
      ),
    ).toEqual([]);
  });

  it("이미 있는 사건과 겹치면 뺀다", () => {
    const existing = [{ title: "대만 연례 '한광훈련' (2026)", lat: 23.7, lng: 120.9 }];
    const result = deriveWatchedExercises(
      [candidate({ title: "대만, 한광훈련 실시… 전투기 출격", publisher: "대만 국방부" })],
      { now: NOW, existing },
    );
    expect(result).toEqual([]);
  });
});

describe("dedupeWatchedExercises", () => {
  it("같은 지명·하루 안의 같은 훈련을 한 건으로 합친다", () => {
    const base: MilitaryExercise = {
      id: "a",
      title: "대만 동부 실사격 훈련",
      summary: null,
      actors: ["tw"],
      coalition: null,
      theater: null,
      lat: 23.7,
      lng: 120.9,
      geojson: null,
      startsAt: null,
      endsAt: null,
      announcedAt: "2026-12-07T01:00:00.000Z",
      confidence: "announced_osint",
      sources: [{ name: "A", url: "https://a.example" }],
      rfGapNote: null,
      active: true,
      ingestedAt: NOW.toISOString(),
    };
    const merged = dedupeWatchedExercises([
      base,
      {
        ...base,
        id: "b",
        announcedAt: "2026-12-08T01:00:00.000Z",
        sources: [
          { name: "A", url: "https://a.example" },
          { name: "B", url: "https://b.example" },
        ],
      },
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].sources).toHaveLength(2);
  });
});

describe("deriveWatchedExercises — 해상·육상·합동 구분", () => {
  it("육상 훈련장 기사는 육상으로 분류한다", () => {
    const [ex] = deriveWatchedExercises(
      [
        candidate({
          title: "U.S. Army artillery drill begins at Fort Irwin",
          publisher: "DVIDS",
        }),
      ],
      { now: NOW },
    );
    expect(ex?.locationLabel).toBe("포트 어윈 국립훈련센터");
    expect(ex?.domain).toBe("land");
  });

  it("해군·해역 기사는 해상으로 분류한다", () => {
    const [ex] = deriveWatchedExercises(
      [
        candidate({
          title: "U.S. Navy destroyer holds naval exercise in the Sea of Okhotsk",
          publisher: "US Navy",
        }),
      ],
      { now: NOW },
    );
    expect(ex?.locationLabel).toBe("오호츠크해");
    expect(ex?.domain).toBe("maritime");
  });

  it("상륙처럼 해·육이 섞인 기사는 합동으로 분류한다", () => {
    const [ex] = deriveWatchedExercises(
      [
        candidate({
          title: "U.S. Army and marines begin amphibious exercise near Darwin",
          publisher: "DVIDS",
        }),
      ],
      { now: NOW },
    );
    expect(ex?.locationLabel).toBe("다윈");
    expect(ex?.domain).toBe("joint");
  });
});

describe("상-2 오탐 차단 — 해설·장비 제목과 동사 없는 제목", () => {
  it("SCMP 해설 제목을 지도 훈련으로 보지 않는다", () => {
    expect(
      isMapWorthyExerciseHeadline(
        "How China is boosting combat edge with new PLA joint drill data-sharing system",
      ),
    ).toBe(false);
    expect(isMapWorthyExerciseHeadline("What China's new PLA drill reveals about its data-sharing")).toBe(
      false,
    );
    expect(isMapWorthyExerciseHeadline("How allied navies use drills to sharpen combat edge")).toBe(false);
    expect(isMapWorthyExerciseHeadline("China's PLA drill — five takeaways for Taiwan")).toBe(false);
    expect(isMapWorthyExerciseHeadline("PLA joint drill tests new data-sharing system")).toBe(false);
    expect(isMapWorthyExerciseHeadline("PLA drill data network boosts combat capability")).toBe(false);
  });

  it("실제 훈련 실시·발표 동사가 없으면 지도에 올리지 않는다", () => {
    expect(isMapWorthyExerciseHeadline("Taiwan live-fire drill")).toBe(false);
    expect(isMapWorthyExerciseHeadline("Chinese PLA naval exercise near Taiwan")).toBe(false);
  });

  it("정상 훈련 기사는 계속 통과한다 — 오차단 0", () => {
    expect(isMapWorthyExerciseHeadline("한미 해군 연합훈련 실시")).toBe(true);
    expect(isMapWorthyExerciseHeadline("Taiwan live-fire drill begins")).toBe(true);
    expect(isMapWorthyExerciseHeadline("China's PLA wraps up live-fire drill near Taiwan")).toBe(true);
    expect(isMapWorthyExerciseHeadline("U.S. Army conducts artillery drill at Fort Irwin")).toBe(true);
    expect(isMapWorthyExerciseHeadline("Japan's navy starts annual naval exercise")).toBe(true);
    expect(isMapWorthyExerciseHeadline("Freedom Shield exercise begins in South Korea")).toBe(true);
  });
});

describe("system 등 장비 낱말 예외 — 훈련 실시 동사가 분명하면 통과, SCMP 해설은 계속 차단", () => {
  it("장비·시스템 낱말이 있어도 훈련 실시 동사 + 훈련 표지가 있으면 지도 훈련으로 통과한다", () => {
    expect(isMapWorthyExerciseHeadline("U.S. Army holds live-fire exercise with new THAAD system")).toBe(
      true,
    );
  });

  it("SCMP 해설 제목은 과차단 보완 뒤에도 계속 차단한다", () => {
    expect(
      isMapWorthyExerciseHeadline(
        "How China is boosting combat edge with new PLA joint drill data-sharing system",
      ),
    ).toBe(false);
    expect(isMapWorthyExerciseHeadline("PLA joint drill tests new data-sharing system")).toBe(false);
    expect(isMapWorthyExerciseHeadline("PLA drill data network boosts combat capability")).toBe(false);
  });

  it("THAAD system 훈련 실시 기사는 구체 지명과 함께 지도 훈련으로 올라간다", () => {
    const [exercise] = deriveWatchedExercises(
      [
        candidate({
          title: "U.S. Army holds live-fire exercise with new THAAD system at Fort Irwin",
          publisher: "DVIDS",
        }),
      ],
      { now: NOW },
    );
    expect(exercise?.locationLabel).toBe("포트 어윈 국립훈련센터");
  });
});

describe("상-3 국가 단위 지명은 뉴스 파생 마커 좌표로 쓰지 않는다", () => {
  it("나라 이름만 걸리면 좌표 없이 「위치 미상」으로 목록에만 남긴다 — 중국 32.0, 110.0 가짜 정밀도를 쓰지 않는다", () => {
    const result = deriveWatchedExercises(
      [
        candidate({
          title: "중국 국방부, 전역 훈련 실시",
          publisher: "중국 국방부",
        }),
      ],
      { now: NOW },
    );
    // 38차 점검: 실제 훈련 소식을 버리지 않는다. 다만 지도 마커 좌표는 비운다
    expect(result).toHaveLength(1);
    expect(result[0]!.lat).toBeNull();
    expect(result[0]!.lng).toBeNull();
    expect(result[0]!.locationLabel).toBe("중국 (정확한 위치 미상)");
  });

  it("38차 점검: 쿠바·관타나모·카리브해 훈련은 해역 좌표로 올린다", () => {
    const gtmo = deriveWatchedExercises(
      [candidate({ title: "US Navy conducts drills near Guantanamo Bay", publisher: "Military Times" })],
      { now: NOW },
    );
    expect(gtmo).toHaveLength(1);
    expect(gtmo[0]!.locationLabel).toBe("관타나모만");
    expect(gtmo[0]!.lat).toBeCloseTo(19.9, 1);
    const carib = deriveWatchedExercises(
      [candidate({ title: "US military holds exercise in the Caribbean", publisher: "Stars and Stripes" })],
      { now: NOW },
    );
    expect(carib[0]?.locationLabel).toBe("카리브해");
  });

  it("SCMP 해설 기사는 지도 훈련으로 올라가지 않는다", () => {
    const result = deriveWatchedExercises(
      [
        candidate({
          title: "How China is boosting combat edge with new PLA joint drill data-sharing system",
          publisher: "South China Morning Post",
        }),
      ],
      { now: NOW },
    );
    expect(result).toEqual([]);
  });

  it("구체적 훈련장·해역 지명이 있으면 precision과 domain이 붙는다", () => {
    const [ex] = deriveWatchedExercises(
      [
        candidate({
          title: "U.S. Army conducts artillery drill at Fort Irwin",
          publisher: "DVIDS",
        }),
      ],
      { now: NOW },
    );
    expect(ex?.locationLabel).toBe("포트 어윈 국립훈련센터");
    expect(ex?.domain).toBe("land");
  });
});
