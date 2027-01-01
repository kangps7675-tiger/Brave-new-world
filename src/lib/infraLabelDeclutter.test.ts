import { describe, expect, it } from "vitest";
import { MIN_INFRA_LABEL_SEPARATION_DEG, declutterInfraLabelIds, type InfraLabelPoint } from "./infraLabelDeclutter";

/**
 * 2027-01-01 지시 — 페르시아만 `QatarEnergy LNG (S)/(N)` 와 유럽 LNG 터미널 라벨이 저줌에서
 * 한 픽셀에 겹치던 문제. 인프라 라벨은 HTML 마커라 MapLibre 충돌 회피를 타지 않으므로
 * 지리 좌표 + LOD 단계로 라벨 자리를 정한다(infraLabelDeclutter.ts).
 */

const point = (over: Partial<InfraLabelPoint> & Pick<InfraLabelPoint, "id" | "name" | "lat" | "lng">): InfraLabelPoint => ({
  kind: "lng-terminal",
  tier: 1,
  ...over,
});

describe("declutterInfraLabelIds — 저줌 인프라 라벨 겹침 정리", () => {
  it("페르시아만 QatarEnergy LNG (N)/(S) 는 한 자리에 겹치므로 전지구 뷰에서 한쪽 라벨만 남는다", () => {
    const qatar = [
      point({ id: "lng-n", name: "QatarEnergy LNG (N)", lat: 25.9084, lng: 51.5577 }),
      point({ id: "lng-s", name: "QatarEnergy LNG (S)", lat: 25.8915, lng: 51.5444 }),
      // 같은 0.1~0.3도 안의 이웃 터미널 (North Field 등)
      point({ id: "lng-nf", name: "Qatar North Field LNG Terminal", lat: 25.9362, lng: 51.5103, tier: 2 }),
    ];
    const hidden = declutterInfraLabelIds(qatar, "global");
    expect(hidden.size).toBe(1);
    expect([...hidden][0]).toMatch(/^lng-[ns]$/);
  });

  it("같은 자리·같은 급이면 이름 길이 → id 순으로 결정적이다 — 먼저 앉은 라벨이 자리를 지킨다", () => {
    const near = [
      point({ id: "lng-b", name: "B LNG Terminal", lat: 25.9, lng: 51.5, tier: 1 }),
      point({ id: "lng-a", name: "A LNG Terminal", lat: 25.9, lng: 51.5, tier: 1 }),
    ];
    const hidden = declutterInfraLabelIds(near, "global");
    expect([...hidden]).toEqual(["lng-b"]);
    // 순서를 뒤집어도 같은 결과 — 입력 순서에 기대지 않는다
    expect([...declutterInfraLabelIds([...near].reverse(), "global")]).toEqual(["lng-b"]);
  });

  it("LOD 가 가까워질수록 더 좁은 간격까지 허용해 이웃 라벨이 다시 보인다", () => {
    const twoClose = [
      point({ id: "a", name: "Gate LNG Terminal", lat: 51.97, lng: 4.07 }),
      point({ id: "b", name: "Zeebrugge LNG Terminal", lat: 51.35, lng: 3.22 }),
    ];
    // 약 0.81도 떨어진 유럽 두 터미널 — 전지구(4.5도)·대륙(2.2도)·지역(1.0도)에서는 겹침, 근접(0.35도)부터 둘 다 보임
    expect(declutterInfraLabelIds(twoClose, "global").size).toBe(1);
    expect(declutterInfraLabelIds(twoClose, "continent").size).toBe(1);
    expect(declutterInfraLabelIds(twoClose, "regional").size).toBe(1);
    expect(declutterInfraLabelIds(twoClose, "near").size).toBe(0);
    expect(declutterInfraLabelIds(twoClose, "village").size).toBe(0);
    expect(MIN_INFRA_LABEL_SEPARATION_DEG.global).toBeGreaterThan(MIN_INFRA_LABEL_SEPARATION_DEG.continent);
    expect(MIN_INFRA_LABEL_SEPARATION_DEG.continent).toBeGreaterThan(MIN_INFRA_LABEL_SEPARATION_DEG.regional);
    expect(MIN_INFRA_LABEL_SEPARATION_DEG.regional).toBeGreaterThan(MIN_INFRA_LABEL_SEPARATION_DEG.near);
    expect(MIN_INFRA_LABEL_SEPARATION_DEG.near).toBeGreaterThan(MIN_INFRA_LABEL_SEPARATION_DEG.village);
  });

  it("병목(chokepoint) 라벨은 LNG 터미널보다 먼저 자리를 잡고, 위도에 따른 경도 축소를 반영한다", () => {
    const hormuz = point({ id: "choke-hormuz", kind: "chokepoint", name: "호르무즈 해협", lat: 26.3, lng: 56.3, tier: undefined });
    const lngNear = point({ id: "lng-uae", name: "Jebel Ali FLNG Terminal", lat: 25.03, lng: 55.07 });
    const hidden = declutterInfraLabelIds([lngNear, hormuz], "global");
    expect(hidden.has("choke-hormuz")).toBe(false);
    // 고위도에서는 경도 8.5도가 화면상으로는 4.2도(cos 60°)뿐이라 — 날것의 도 단위(8.5도)와 달리 — 전지구에서 겹친다
    const highA = point({ id: "hi-a", name: "Inkoo FSRU", lat: 60.01, lng: 23.9 });
    const highB = point({ id: "hi-b", name: "Hamina LNG Terminal", lat: 60.5, lng: 32.4 });
    expect(Math.abs(highA.lng - highB.lng)).toBeGreaterThan(MIN_INFRA_LABEL_SEPARATION_DEG.global);
    expect(declutterInfraLabelIds([highA, highB], "global").size).toBe(1);
  });

  it("라벨 후보가 아닌 마커(데이터센터·tier 3)는 관여하지 않는다", () => {
    const dc = point({ id: "dc-1", kind: "ai-data-center", name: "AI DC", lat: 25.9, lng: 51.55, tier: 1 });
    const t3 = point({ id: "lng-t3", name: "Small LNG", lat: 25.9, lng: 51.55, tier: 3 });
    const hidden = declutterInfraLabelIds([dc, t3], "global");
    expect(hidden.size).toBe(0);
  });

  it("후보가 0~1개면 빈 집합 — 불필요한 계산 없음", () => {
    expect(declutterInfraLabelIds([], "global").size).toBe(0);
    expect(declutterInfraLabelIds([point({ id: "only", name: "Only", lat: 0, lng: 0 })], "global").size).toBe(0);
  });
});
