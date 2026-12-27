import { describe, expect, it } from "vitest";
import {
  CONVERGENCE_FORBIDDEN_WORDS,
  buildConvergenceObservations,
  convergenceCopyIsNeutral,
  haversineKm,
  observationsNear,
  signalsFromExercises,
  signalsFromForceConcentration,
  signalsFromLiveItems,
  signalsFromNavarea,
  type ConvergenceSignal,
} from "@/lib/exerciseConvergenceWatch";

const NOW = Date.parse("2026-12-25T12:00:00Z");
const hoursAgo = (h: number) => NOW - h * 3_600_000;
const daysAgoIso = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

/** 특정 권역을 가리지 않는 임의 좌표 예시 (남대서양·중앙아시아) */
const SOUTH_ATLANTIC = { lat: -30.5, lng: -15.2 };
const CENTRAL_ASIA = { lat: 45.0, lng: 65.0 };

describe("훈련 연장 · 다중 축 수렴 관측 (지리 기반 · 국가 하드코딩 없음)", () => {
  it("남대서양의 임의 좌표에서 훈련 연장 + 다중 축이 모이면 관측을 세운다", () => {
    const signals: ConvergenceSignal[] = [
      ...signalsFromExercises(
        [
          {
            id: "ex-atl-1",
            titleKo: "해상 훈련",
            titleEn: "Maritime exercise",
            locationLabel: "South Atlantic sector A",
            lat: SOUTH_ATLANTIC.lat,
            lng: SOUTH_ATLANTIC.lng,
            endsAt: daysAgoIso(1),
            active: true,
            announcedAt: daysAgoIso(5),
          },
        ],
        NOW,
      ),
      ...signalsFromNavarea([
        { id: "nav-atl-1", lat: SOUTH_ATLANTIC.lat + 0.3, lng: SOUTH_ATLANTIC.lng - 0.2, areaHint: "South Atlantic sector A", date: daysAgoIso(0.5) },
      ]),
      ...signalsFromLiveItems([
        {
          id: "warn-atl-1",
          title: "Authorities issue official warning and airspace closure notice",
          lat: SOUTH_ATLANTIC.lat - 0.2,
          lng: SOUTH_ATLANTIC.lng + 0.4,
          place: "South Atlantic sector A",
          at: hoursAgo(3),
        },
      ]),
    ];
    const obs = buildConvergenceObservations(signals, { nowMs: NOW });
    expect(obs).toHaveLength(1);
    expect(obs[0]!.exerciseExtended).toBe(true);
    expect(obs[0]!.axisCount).toBe(3);
    expect(obs[0]!.axes).toEqual(expect.arrayContaining(["exercise_notice", "navarea_hazard", "official_warning"]));
    // 중심은 신호 좌표에서 파생 — 남대서양 근처에 남는다(하드코딩 테이블 없음)
    expect(haversineKm(obs[0]!.centerLat, obs[0]!.centerLng, SOUTH_ATLANTIC.lat, SOUTH_ATLANTIC.lng)).toBeLessThan(100);
    // 이름은 신호가 적은 지명에서 파생
    expect(obs[0]!.labelKo).toBe("South Atlantic sector A");
    expect(obs[0]!.titleKo).toBe("훈련 연장 · 다중 축 수렴 관측");
  });

  it("중앙아시아의 다른 임의 좌표에서도 훈련 종료일 경과만으로 관측이 선다(철수 미확인)", () => {
    const signals = signalsFromExercises(
      [
        {
          id: "ex-ca-1",
          titleKo: "기갑 훈련",
          titleEn: "Armoured exercise",
          locationLabel: "Central Asia range",
          lat: CENTRAL_ASIA.lat,
          lng: CENTRAL_ASIA.lng,
          endsAt: daysAgoIso(2),
          active: true,
          announcedAt: daysAgoIso(6),
        },
      ],
      NOW,
    );
    const obs = buildConvergenceObservations(signals, { nowMs: NOW });
    expect(obs).toHaveLength(1);
    expect(obs[0]!.exerciseExtended).toBe(true);
    expect(obs[0]!.axes).toEqual(["exercise_notice"]);
    expect(obs[0]!.titleKo).toBe("훈련 기간 연장 관측");
    expect(obs[0]!.labelKo).toBe("Central Asia range");
  });

  it("훈련 연장 없이도 3개 이상 독립 축이 같은 권역에 모이면 관측을 세운다", () => {
    const signals: ConvergenceSignal[] = [
      ...signalsFromNavarea([{ id: "n1", lat: 10, lng: -40, areaHint: "Atlantic corridor", date: daysAgoIso(0.2) }]),
      ...signalsFromForceConcentration({
        aircraft: Array.from({ length: 9 }, (_, i) => ({ id: `a${i}`, lat: 10.1 + i * 0.01, lng: -40.1 + i * 0.01 })),
      }),
      ...signalsFromLiveItems([
        { id: "w1", title: "NOTAM: temporary danger area, vessels advised to avoid", lat: 10.05, lng: -39.95, at: hoursAgo(2) },
      ]),
    ];
    const obs = buildConvergenceObservations(signals, { nowMs: NOW });
    expect(obs).toHaveLength(1);
    expect(obs[0]!.exerciseExtended).toBe(false);
    expect(obs[0]!.axisCount).toBe(3);
    expect(obs[0]!.titleKo).toBe("다중 축 수렴 관측");
  });

  it("평범한 단일 훈련(종료 전) 하나만으로는 관측이 서지 않는다", () => {
    const signals = signalsFromExercises(
      [
        {
          id: "ex-routine",
          titleKo: "연례 훈련",
          titleEn: "Annual exercise",
          locationLabel: "Somewhere range",
          lat: 12.3,
          lng: 45.6,
          endsAt: new Date(NOW + 3 * 86_400_000).toISOString(),
          active: true,
          announcedAt: daysAgoIso(1),
        },
      ],
      NOW,
    );
    expect(buildConvergenceObservations(signals, { nowMs: NOW })).toEqual([]);
    // 항행경고 하나를 더해도 2축이라 아직 아님
    const two = [
      ...signals,
      ...signalsFromNavarea([{ id: "n2", lat: 12.3, lng: 45.6, areaHint: "Somewhere", date: daysAgoIso(0.5) }]),
    ];
    expect(buildConvergenceObservations(two, { nowMs: NOW })).toEqual([]);
  });

  it("종료·철수 확인이 있으면 연장으로 보지 않는다", () => {
    const signals = signalsFromExercises(
      [
        {
          id: "ex-ended",
          titleKo: "종료 확인 훈련",
          titleEn: "Ended exercise",
          lat: 1.5,
          lng: 2.5,
          endsAt: daysAgoIso(1),
          active: true,
          endedConfirmed: true,
        },
      ],
      NOW,
    );
    expect(buildConvergenceObservations(signals, { nowMs: NOW })).toEqual([]);
  });

  it("시간창 밖 신호는 빠지고, 반경 밖 신호는 다른 클러스터다", () => {
    const oldSignals = signalsFromExercises(
      [
        {
          id: "ex-old",
          titleKo: "오래된 훈련",
          titleEn: "Old exercise",
          lat: 20,
          lng: 20,
          endsAt: daysAgoIso(10),
          announcedAt: daysAgoIso(15),
          active: true,
        },
      ],
      NOW,
    );
    // endsAt 이 10일 전이면 활동 시각(at=announcedAt 15일 전)도 창 밖 → 빠진다
    expect(buildConvergenceObservations(oldSignals, { nowMs: NOW })).toEqual([]);

    const far = [
      ...signalsFromExercises(
        [{ id: "e1", lat: 5, lng: 0.5, endsAt: daysAgoIso(1), active: true, announcedAt: daysAgoIso(2), locationLabel: "A" }],
        NOW,
      ),
      ...signalsFromExercises(
        [{ id: "e2", lat: 5, lng: 30, endsAt: daysAgoIso(1), active: true, announcedAt: daysAgoIso(2), locationLabel: "B" }],
        NOW,
      ),
    ];
    const obs = buildConvergenceObservations(far, { nowMs: NOW });
    expect(obs).toHaveLength(2);
    expect(obs.every((o) => o.axisCount === 1)).toBe(true);
  });

  it("문구는 중립적이고 예측·단정 표현이 없다", () => {
    const signals: ConvergenceSignal[] = [
      ...signalsFromExercises(
        [{ id: "e", lat: 33, lng: 120, endsAt: daysAgoIso(1), active: true, announcedAt: daysAgoIso(3), locationLabel: "Zone X" }],
        NOW,
      ),
      ...signalsFromNavarea([{ id: "n", lat: 33.1, lng: 120.1, date: daysAgoIso(0.1) }]),
      ...signalsFromLiveItems([{ id: "w", title: "Official warning: evacuate residents", lat: 33.2, lng: 120.2, at: hoursAgo(1) }]),
    ];
    const obs = buildConvergenceObservations(signals, { nowMs: NOW });
    expect(obs).toHaveLength(1);
    expect(convergenceCopyIsNeutral(obs[0]!)).toBe(true);
    for (const word of CONVERGENCE_FORBIDDEN_WORDS) {
      expect(obs[0]!.titleKo).not.toContain(word);
      expect(obs[0]!.textKo).not.toContain(word);
      expect(obs[0]!.titleEn.toLowerCase()).not.toContain(word.toLowerCase());
      expect(obs[0]!.textEn.toLowerCase()).not.toContain(word.toLowerCase());
    }
    expect(obs[0]!.textKo).toContain("단정하지 않습니다");
    expect(obs[0]!.textEn.toLowerCase()).toContain("not asserted");
  });

  it("관측이 없을 때는 빈 배열이고, 근처 관측 필터는 거리로만 가른다", () => {
    expect(buildConvergenceObservations([], { nowMs: NOW })).toEqual([]);
    const signals = signalsFromExercises(
      [{ id: "e", lat: 35.5, lng: 129.5, endsAt: daysAgoIso(1), active: true, announcedAt: daysAgoIso(3), locationLabel: "East Sea" }],
      NOW,
    );
    const obs = buildConvergenceObservations(signals, { nowMs: NOW });
    expect(observationsNear(obs, 35.6, 129.6, 600)).toHaveLength(1);
    expect(observationsNear(obs, -30, -15, 600)).toHaveLength(0);
  });
});
