import { afterEach, describe, expect, it, vi } from "vitest";
import {
  STRATEGIC_NUCLEAR_ROLE_LABEL,
  STRATEGIC_NUCLEAR_SITES,
  type StrategicNuclearRole,
} from "@/data/strategicNuclearSites";
import {
  createStrategicNuclearMarkerElement,
  isDuplicateOfStrategicNuclearSite,
  strategicNuclearGroundFacilities,
  strategicNuclearRoleLabel,
  strategicNuclearSeismicWatchId,
  strategicNuclearSiteToGroundFacility,
} from "@/lib/strategicNuclearSites";
import { NUCLEAR_TEST_SITES } from "@/lib/globalMissileWatch";
import {
  buildGroundFacilityFeatureCollection,
  facilityBlocks,
  groundFacilityColorExpression,
} from "@/lib/groundFacilities3d";
import { GROUND_FACILITIES } from "@/data/groundFacilities";

type FakeEl = {
  tagName: string;
  style: { cssText: string; [key: string]: unknown };
  children: FakeEl[];
  listeners: Record<string, Array<(event: unknown) => void>>;
  textContent: string;
  innerHTML: string;
  className: string;
  id: string;
  appendChild: (child: FakeEl) => FakeEl;
  addEventListener: (type: string, fn: (event: unknown) => void) => void;
  dispatch: (type: string, event?: unknown) => void;
};

function makeFakeDocument() {
  const createElement = (tag: string): FakeEl => {
    const el: FakeEl = {
      tagName: tag,
      style: { cssText: "" },
      children: [],
      listeners: {},
      textContent: "",
      innerHTML: "",
      className: "",
      id: "",
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      addEventListener(type, fn) {
        (this.listeners[type] ??= []).push(fn);
      },
      dispatch(type, event = { stopPropagation: () => {} }) {
        for (const fn of this.listeners[type] ?? []) fn(event);
      },
    };
    return el;
  };
  const head = createElement("head");
  return {
    createElement,
    head,
    getElementById: () => null,
  } as unknown as Document;
}

const TARGET_COUNTRIES = ["US", "RU", "CN", "FR", "GB", "IN", "PK", "IL", "KP", "IR"];

describe("strategicNuclearSites — 데이터 검증", () => {
  it("10개 핵보유·핵잠재국의 군사 전략 핵시설을 모두 담는다", () => {
    const countries = new Set(STRATEGIC_NUCLEAR_SITES.map((s) => s.country));
    for (const c of TARGET_COUNTRIES) expect(countries.has(c), c).toBe(true);
    expect(STRATEGIC_NUCLEAR_SITES.length).toBeGreaterThanOrEqual(70);
  });

  it("id는 유일하고 좌표·역할·출처가 모두 유효하다", () => {
    const ids = new Set<string>();
    const roles = new Set(Object.keys(STRATEGIC_NUCLEAR_ROLE_LABEL));
    for (const s of STRATEGIC_NUCLEAR_SITES) {
      expect(ids.has(s.id), `중복 id ${s.id}`).toBe(false);
      ids.add(s.id);
      expect(Number.isFinite(s.lat)).toBe(true);
      expect(Number.isFinite(s.lng)).toBe(true);
      expect(Math.abs(s.lat)).toBeLessThanOrEqual(85);
      expect(Math.abs(s.lng)).toBeLessThanOrEqual(180);
      expect(s.roles.length, `${s.id} 역할 없음`).toBeGreaterThan(0);
      for (const r of s.roles) expect(roles.has(r), `${s.id} 알 수 없는 역할 ${r}`).toBe(true);
      expect(s.source.length, `${s.id} 출처 없음`).toBeGreaterThan(0);
      expect(() => new URL(s.sourceUrl), `${s.id} 출처 URL`).not.toThrow();
      expect(s.sourceUrl.startsWith("https://")).toBe(true);
      expect(s.nameKo.length).toBeGreaterThan(0);
      expect(s.nameEn.length).toBeGreaterThan(0);
      expect(s.noteKo.length).toBeGreaterThan(0);
      expect(s.coordSource.length).toBeGreaterThan(0);
      if (s.precisionKm != null) expect(s.precisionKm).toBeGreaterThan(0);
    }
  });

  it("같은 시설이 1km 안에 두 번 들어가지 않는다", () => {
    const haversine = (aLat: number, aLng: number, bLat: number, bLng: number) => {
      const p = Math.PI / 180;
      const a =
        0.5 -
        Math.cos((bLat - aLat) * p) / 2 +
        (Math.cos(aLat * p) * Math.cos(bLat * p) * (1 - Math.cos((bLng - aLng) * p))) / 2;
      return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(a)));
    };
    for (let i = 0; i < STRATEGIC_NUCLEAR_SITES.length; i += 1) {
      for (let j = i + 1; j < STRATEGIC_NUCLEAR_SITES.length; j += 1) {
        const a = STRATEGIC_NUCLEAR_SITES[i];
        const b = STRATEGIC_NUCLEAR_SITES[j];
        expect(haversine(a.lat, a.lng, b.lat, b.lng), `${a.id} ↔ ${b.id}`).toBeGreaterThan(1);
      }
    }
  });

  it("모든 역할 라벨에 한·영 문구가 있다", () => {
    for (const [role, label] of Object.entries(STRATEGIC_NUCLEAR_ROLE_LABEL)) {
      expect(label.ko.length, role).toBeGreaterThan(0);
      expect(label.en.length, role).toBeGreaterThan(0);
      expect(strategicNuclearRoleLabel([role as StrategicNuclearRole], "ko")).toBe(label.ko);
      expect(strategicNuclearRoleLabel([role as StrategicNuclearRole], "en")).toBe(label.en);
    }
  });
});

describe("전략 핵시설 ↔ nuclear-site-seismic 연동", () => {
  it("대상국의 USGS 천발 지진 감시 사이트는 같은 id·좌표로 들어 있다", () => {
    const target = new Set(TARGET_COUNTRIES);
    const countryByIso: Record<string, string> = {
      미국: "US",
      러시아: "RU",
      중국: "CN",
      인도: "IN",
      파키스탄: "PK",
      이란: "IR",
      북한: "KP",
      영국: "GB",
      프랑스: "FR",
      이스라엘: "IL",
    };
    const watched = NUCLEAR_TEST_SITES.filter((n) =>
      target.has(countryByIso[n.countryKo] ?? ""),
    );
    expect(watched.length).toBeGreaterThanOrEqual(8);
    for (const w of watched) {
      const match = STRATEGIC_NUCLEAR_SITES.find((s) => s.id === w.id);
      expect(match, `${w.id} 가 전략 핵시설 목록에 없다`).toBeDefined();
      expect(Math.abs(match!.lat - w.lat)).toBeLessThanOrEqual(0.05);
      expect(Math.abs(match!.lng - w.lng)).toBeLessThanOrEqual(0.05);
      expect(strategicNuclearSeismicWatchId(match!)).toBe(w.id);
    }
  });

  it("감시 목록에 없는 시설은 seismicWatchId가 null이다", () => {
    const pantex = STRATEGIC_NUCLEAR_SITES.find((s) => s.id === "pantex")!;
    expect(strategicNuclearSeismicWatchId(pantex)).toBeNull();
    expect(strategicNuclearSiteToGroundFacility(pantex).strategicNuclear?.seismicWatchId).toBeNull();
  });
});

describe("층 변환 — GroundFacility · 3D · 색", () => {
  it("전략 핵시설은 snuc: id와 strategicNuclear 메타로 변환된다", () => {
    const site = STRATEGIC_NUCLEAR_SITES.find((s) => s.id === "yongbyon")!;
    const f = strategicNuclearSiteToGroundFacility(site);
    expect(f.id).toBe("snuc:yongbyon");
    expect(f.kind).toBe("nuclear");
    expect(f.country).toBe("KP");
    expect(f.typeLabelKo).toContain("전략 핵시설");
    expect(f.strategicNuclear?.roles).toEqual(site.roles);
    expect(f.strategicNuclear?.roleKo).toContain("재처리");
    expect(f.strategicNuclear?.sourceUrl).toBe(site.sourceUrl);
    expect(f.strategicNuclear?.seismicWatchId).toBeNull();
    const fakir = strategicNuclearSiteToGroundFacility(
      STRATEGIC_NUCLEAR_SITES.find((s) => s.id === "punggye-ri")!,
    );
    expect(fakir.strategicNuclear?.seismicWatchId).toBe("punggye-ri");
  });

  it("전체 변환 목록은 원본 사이트 수와 같다", () => {
    expect(strategicNuclearGroundFacilities().length).toBe(STRATEGIC_NUCLEAR_SITES.length);
  });

  it("역할별로 3D 블록이 나온다(fill-extrusion)", () => {
    const seen = new Set<StrategicNuclearRole>();
    for (const site of STRATEGIC_NUCLEAR_SITES) {
      const f = strategicNuclearSiteToGroundFacility(site);
      const blocks = facilityBlocks(f);
      expect(blocks.length, site.id).toBeGreaterThan(0);
      for (const b of blocks) {
        expect(b.heightM).toBeGreaterThan(0);
        expect(b.ring.length).toBeGreaterThanOrEqual(4);
      }
      seen.add(site.roles[0]);
    }
    expect(seen.has("enrichment")).toBe(true);
    expect(seen.has("icbm-base")).toBe(true);
    expect(seen.has("ssbn-base")).toBe(true);
    expect(seen.has("test-site")).toBe(true);
    expect(seen.has("warhead-assembly")).toBe(true);
  });

  it("3D GeoJSON 피처에 strategic=1 속성이 실리고 색 표현식이 이를 분기한다", () => {
    const site = STRATEGIC_NUCLEAR_SITES.find((s) => s.id === "natanz")!;
    const fc = buildGroundFacilityFeatureCollection([strategicNuclearSiteToGroundFacility(site)]);
    expect(fc.features.length).toBeGreaterThan(0);
    for (const f of fc.features) {
      expect(f.properties?.strategic).toBe(1);
      expect(f.properties?.role).toBe("enrichment");
      expect(f.properties?.facilityId).toBe("snuc:natanz");
    }
    const expr = JSON.stringify(groundFacilityColorExpression());
    expect(expr).toContain("strategic");
    expect(expr).toContain("#0c0f15");
  });

  it("같은 자리의 기존 지상시설을 중복으로 판별한다(천발 지진·기지 겹침 방지)", () => {
    const yongbyon = strategicNuclearSiteToGroundFacility(
      STRATEGIC_NUCLEAR_SITES.find((s) => s.id === "yongbyon")!,
    );
    const dup = GROUND_FACILITIES.find((f) => f.id === "kp:yongbyon");
    if (dup) expect(isDuplicateOfStrategicNuclearSite(dup)).toBe(true);
    expect(isDuplicateOfStrategicNuclearSite(yongbyon)).toBe(false);
    expect(
      isDuplicateOfStrategicNuclearSite({ lat: 0, lng: 0 }),
    ).toBe(false);
  });
});

describe("검은 원 + 검은 별 마커", () => {
  afterEach(() => vi.unstubAllGlobals());

  const site = () => STRATEGIC_NUCLEAR_SITES.find((s) => s.id === "yongbyon")!;

  it("마커는 검은 원·검은 별이고 바깥에 은색 1px 대비 링을 둔다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const root = createStrategicNuclearMarkerElement(site(), "ko") as unknown as FakeEl;
    expect(root.className).toBe("strategic-nuclear-marker");
    expect(root.style.cssText).toContain("translate(-50%,-50%)");
    const [badge, tip] = root.children;
    expect(badge!.className).toBe("strategic-nuclear-badge");
    expect(badge!.style.cssText).toContain("border-radius:999px");
    expect(badge!.style.cssText).toContain("background:#020304");
    expect(badge!.style.cssText).toContain("box-shadow:0 0 0 1px rgba(226,232,240,0.9)");
    expect(badge!.innerHTML).toContain('fill="#000000"');
    expect(badge!.innerHTML).toContain("stroke=");
    expect(tip!.className).toBe("strategic-nuclear-tip");
  });

  it("호버 툴팁에 시설명·국가·역할·출처·좌표가 들어간다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const s = site();
    const root = createStrategicNuclearMarkerElement(s, "ko", { onClick: vi.fn() }) as unknown as FakeEl;
    const tip = root.children[1]!;
    expect(tip.innerHTML).toContain(s.nameKo);
    expect(tip.innerHTML).toContain("전략 핵시설");
    expect(tip.innerHTML).toContain("북한");
    expect(tip.innerHTML).toContain("재처리");
    expect(tip.innerHTML).toContain("출처 · fas.org ↗");
    expect(tip.innerHTML).toContain("좌표 · 39.8000, 125.7540");
    expect(tip.innerHTML).toContain("클릭하면 3D·건물·배선을 함께 엽니다");
  });

  it("클릭하면 전파를 멈추고 선택 핸들러를 사이트와 함께 부른다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const onClick = vi.fn();
    const s = site();
    const root = createStrategicNuclearMarkerElement(s, "ko", { onClick }) as unknown as FakeEl;
    expect(root.style.cssText).toContain("cursor:pointer");
    const stopPropagation = vi.fn();
    root.dispatch("click", { stopPropagation });
    expect(onClick).toHaveBeenCalledWith(s);
    expect(stopPropagation).toHaveBeenCalledTimes(1);
  });

  it("선택 상태는 흰 이중 링으로 강조하고 영문 툴팁을 지원한다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const s = STRATEGIC_NUCLEAR_SITES.find((x) => x.id === "natanz")!;
    const root = createStrategicNuclearMarkerElement(s, "en", {
      selected: true,
      onClick: vi.fn(),
    }) as unknown as FakeEl;
    expect(root.className).toContain("is-selected");
    const [badge, tip] = root.children;
    expect(badge!.style.cssText).toContain("rgba(255,255,255,0.95)");
    expect(tip.innerHTML).toContain(s.nameEn);
    expect(tip.innerHTML).toContain("Strategic nuclear");
    expect(tip.innerHTML).toContain("Iran");
    expect(tip.innerHTML).toContain("Enrichment");
    expect(tip.innerHTML).toContain("Source · iaea.org ↗");
  });
});

describe("검은 별 마커는 라이트 모드에서도 그려진다", () => {
  it("MapGlobeView의 strategicNuclearMarkerNodes가 ultraLite로 막히지 않는다", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("node:fs") as typeof import("node:fs");
    const src = fs.readFileSync("src/components/MapGlobeView.tsx", "utf8");
    const start = src.indexOf("const strategicNuclearMarkerNodes = useMemo");
    expect(start).toBeGreaterThan(0);
    const end = src.indexOf("entryOrbitCamera 와 동일", start);
    const block = src.slice(start, end);
    expect(block).not.toMatch(/ultraLite/);
  });
});
