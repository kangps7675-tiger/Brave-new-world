import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignalDrawerSections } from "@/components/globe/desk/SignalDrawerSections";
import type { StackItem } from "@/lib/incidentStack/build";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import {
  __resetUkmtoDeskCacheForTests,
  buildUkmtoDeskRow,
  buildUkmtoDeskRows,
  findUkmtoIncidentForDeskItemId,
  loadUkmtoDeskIncidents,
  openUkmtoDeskRow,
  parseUkmtoUtcMs,
  ukmtoDeskTone,
} from "@/lib/liveDesk/ukmtoDesk";

/**
 * 하단 서랍 「시그널」 UKMTO(상선 피습·나포·의심활동) 카테고리 (2026-12-22 지시 · 2026-12-26 우측→하단 이관).
 *  - 탭 순서: 전체 → UKMTO → 국방부 → 거시·국채 → 에너지·해운 → 통상·제재 → 안보·전보
 *  - UKMTO 탭: /api/ukmto 목록을 최신 사건 순으로, 유형 배지(한글)·해역·UTC/상대 시각·UKMTO 번호·좌표.
 *  - 전체 탭: UKMTO 최신 사건이 다른 어떤 묶음보다 먼저(맨 위) 뜬다.
 */

const NOW = Date.parse("2026-12-22T09:00:00Z");

function inc(over: Partial<UkmtoIncidentPoint> & { id: string }): UkmtoIncidentPoint {
  return {
    incidentNumber: null,
    incidentTypeName: "Attack",
    pinColour: "Red",
    lat: 12.5,
    lng: 45.0,
    region: "IO",
    place: "Gulf of Aden",
    vesselName: null,
    vesselType: "Tanker",
    detail: "UKMTO has received a report of an attack on a merchant vessel.",
    utcDateOfIncident: "2026-12-21T09:00:00Z",
    ...over,
  };
}

const flashItem: StackItem = {
  id: "rss-hormuz",
  source: "rss",
  at: NOW - 60_000,
  title: "Iran closes Strait of Hormuz to tankers after vessel seizure",
  place: "호르무즈",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  sourceLabel: "Reuters",
  url: "https://www.reuters.com/world/hormuz",
  feedTopic: "defense",
};

function desk(
  props: {
    lang?: "ko" | "en";
    initialSignalCategory?: "all" | "macro" | "energy" | "trade" | "security" | "ukmto";
    list?: StackItem[];
    ukmtoIncidents?: readonly UkmtoIncidentPoint[] | null;
    ukmtoStatus?: "idle" | "loading" | "ok" | "error";
    onOpenUkmtoAlertA4?: (incident: UkmtoIncidentPoint) => void;
    onOpenUkmtoBrief?: (incident: UkmtoIncidentPoint) => void;
    onFlyToCoords?: (lat: number, lng: number) => void;
  } = {},
): string {
  return renderToStaticMarkup(
    createElement(SignalDrawerSections, {
      lang: props.lang ?? "ko",
      items: props.list ?? [flashItem],
      shipIds: new Set<string>(),
      onSelect: () => undefined,
      initialSignalCategory: props.initialSignalCategory,
      ukmtoIncidents: props.ukmtoIncidents,
      ukmtoStatus: props.ukmtoStatus,
      onOpenUkmtoAlertA4: props.onOpenUkmtoAlertA4,
      onOpenUkmtoBrief: props.onOpenUkmtoBrief,
      onFlyToCoords: props.onFlyToCoords,
    }),
  );
}

const three = [
  inc({
    id: "old",
    utcDateOfIncident: "2026-12-19T09:00:00Z",
    incidentTypeName: "Suspicious Activity",
    place: "Gulf of Oman",
    incidentNumber: 250,
  }),
  inc({
    id: "new",
    utcDateOfIncident: "2026-12-21T10:00:00Z",
    incidentTypeName: "Attack",
    place: "Southern Red Sea",
    incidentNumber: 253,
    lat: 15.2,
    lng: 42.1,
  }),
  inc({
    id: "mid",
    utcDateOfIncident: "2026-12-20T09:00:00Z",
    incidentTypeName: "Advisory",
    place: "Northern Arabian Gulf",
    lat: 28.4,
    lng: 50.3,
  }),
];

// 시그널 UKMTO 탭은 최근 14일 창을 실제 시계로 잰다 — 고정 시각이 없으면 픽스처(2026-12-18~21)가 날이 지나며 창 밖으로 밀려 난다
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  __resetUkmtoDeskCacheForTests();
});

describe("시그널 데스크 · UKMTO 탭", () => {
  it("카테고리 탭 순서 — 전체 바로 다음 첫 카테고리가 UKMTO다", () => {
    const html = desk();
    const order = [...html.matchAll(/data-desk-cat-tab="([^"]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(["all", "ukmto", "defense", "mil", "macro", "energy", "trade", "security"]);
    expect(html).toContain('data-desk-cat-tab="ukmto"');
    expect(html).toContain("UKMTO");
  });

  it("UKMTO 탭 — 건수 배지·안내 한 줄·최신순·유형 배지(한글)·해역명·UKMTO 번호·UTC 시각", () => {
    const html = desk({ initialSignalCategory: "ukmto", ukmtoIncidents: three, ukmtoStatus: "ok" });
    expect(html).toMatch(/data-desk-cat-tab="ukmto"[^>]*data-desk-cat-count="3"|data-desk-cat-count="3"[^>]*data-desk-cat-tab="ukmto"/);
    expect(html).toMatch(/data-desk-cat-tab="ukmto"[^>]*aria-selected="true"|aria-selected="true"[^>]*data-desk-cat-tab="ukmto"/);
    expect(html).toContain("UKMTO 상선 피습·나포·의심활동 (공식 경보)");
    expect(html).toContain("data-ukmto-desk");

    // 최신 사건 순(utcDateOfIncident desc)
    const atNew = html.indexOf('data-ukmto-row="new"');
    const atMid = html.indexOf('data-ukmto-row="mid"');
    const atOld = html.indexOf('data-ukmto-row="old"');
    expect(atNew).toBeGreaterThan(0);
    expect(atNew).toBeLessThan(atMid);
    expect(atMid).toBeLessThan(atOld);

    // 유형 배지 한글 번역 + 신호색 톤
    expect(html).toContain('data-ukmto-tone="attack"');
    expect(html).toContain('data-ukmto-tone="warn"');
    expect(html).toContain('data-ukmto-tone="info"');
    expect(html).toContain(">공격<");
    expect(html).toContain(">수상한 활동<");
    expect(html).toContain(">주의보<");

    // 해역명 — 반한글 깨짐 없이
    expect(html).toContain("홍해 남부 공격");
    expect(html).toContain("아라비아만 북부 주의보");
    expect(html).toContain("오만만 수상한 활동");
    expect(html).not.toContain("Gulf of 오만");
    expect(html).not.toContain("Southern 홍해");
    expect(html).not.toContain("Northern 아라비아");

    // UKMTO 번호·UTC 시각·원문 요약·좌표
    expect(html).toContain("UKMTO № 253");
    expect(html).toContain("12-21 10:00 UTC");
    expect(html).toContain("UKMTO has received a report of an attack on a merchant vessel.");
    expect(html).toContain("data-ukmto-coords");
    expect(html).toContain("유조선");
  });

  it("UKMTO 탭 영문 — 탭·안내·제목·배지가 영어이고 한글이 섞이지 않는다", () => {
    const html = desk({ lang: "en", initialSignalCategory: "ukmto", ukmtoIncidents: three, ukmtoStatus: "ok" });
    expect(html).toContain("UKMTO merchant vessel attacks, seizures &amp; suspicious activity");
    expect(html).toContain("Attack · Southern Red Sea");
    expect(html).toContain("Advisory · Northern Arabian Gulf");
    expect(html).toContain("UKMTO № 253");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("UKMTO 탭 데이터 0건 — 정직한 빈 상태 문구(한/영)", () => {
    const ko = desk({ initialSignalCategory: "ukmto", ukmtoIncidents: [], ukmtoStatus: "ok" });
    expect(ko).toContain("현재 집계된 UKMTO 선박 피격·경보가 없습니다.");
    expect(ko).not.toContain("data-ukmto-row");

    const en = desk({ lang: "en", initialSignalCategory: "ukmto", ukmtoIncidents: [], ukmtoStatus: "ok" });
    expect(en).toContain("No UKMTO vessel attacks or alerts are currently collected.");
  });

  it("전체 탭을 처음 열면 UKMTO 최신 사건이 다른 어떤 묶음보다 맨 먼저 뜬다", () => {
    // 목록은 「최근 14일」만 남기므로 시계를 고정한다. 안 하면 날짜가 지나며 저절로 깨진다.
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const four = [...three, inc({ id: "oldest", utcDateOfIncident: "2026-12-18T09:00:00Z", incidentTypeName: "Attack", place: "Gulf of Aden" })];
    const html = desk({ ukmtoIncidents: four, ukmtoStatus: "ok" });
    expect(html).toContain('data-ukmto-top="1"');
    const top = html.indexOf('data-ukmto-row="new"');
    const board = html.indexOf("data-flash-signal-board");
    expect(top).toBeGreaterThan(0);
    expect(board).toBeGreaterThan(0);
    expect(top).toBeLessThan(board);
    // 전체 탭은 상위 UKMTO 건만 먼저 보여 주고, 전체 보기는 UKMTO 탭으로 이어진다
    expect(html).toContain("data-ukmto-show-all");
    expect(html).toContain("전체 4건");
    expect(html).toContain('data-ukmto-row="mid"');
    expect(html).toContain('data-ukmto-row="old"');
    expect(html).not.toContain('data-ukmto-row="oldest"');
    vi.useRealTimers();
  });

  it("전체 탭에 다른 항목이 없어도 UKMTO가 맨 위에 먼저 뜬다", () => {
    const html = desk({ list: [], ukmtoIncidents: three, ukmtoStatus: "ok" });
    expect(html).toContain('data-ukmto-top="1"');
    expect(html).toContain('data-ukmto-row="new"');
    expect(html).toContain("data-ukmto-show-all");
  });

  it("UKMTO 건이 0건이면 전체 탭 맨 위에는 UKMTO 묶음을 띄우지 않는다", () => {
    const html = desk({ ukmtoIncidents: [], ukmtoStatus: "ok" });
    expect(html).not.toContain("data-ukmto-desk");
    expect(html).toContain("data-flash-signal-board");
  });

  it("탭 건수는 다른 카테고리를 보고 있어도 UKMTO 건수를 그대로 센다", () => {
    const html = desk({ initialSignalCategory: "macro", ukmtoIncidents: three, ukmtoStatus: "ok" });
    expect(html).toMatch(/data-desk-cat-count="3"[^>]*data-desk-cat-tab="ukmto"|data-desk-cat-tab="ukmto"[^>]*data-desk-cat-count="3"/);
  });
});

describe("UKMTO 행 클릭 · 데이터 유틸", () => {
  it("공문 A4 핸들러가 있으면 좌표가 있어도 A4 로만 보낸다 — onFlyToCoords를 또 부르지 않는다", () => {
    const row = buildUkmtoDeskRow(inc({ id: "a", lat: 12.5, lng: 45.0 }), "ko");
    const onOpenUkmtoAlertA4 = vi.fn();
    const onOpenUkmtoBrief = vi.fn();
    const onFlyToCoords = vi.fn();
    expect(openUkmtoDeskRow(row, { onOpenUkmtoAlertA4, onOpenUkmtoBrief, onFlyToCoords })).toBe(true);
    expect(onOpenUkmtoAlertA4).toHaveBeenCalledTimes(1);
    expect(onOpenUkmtoAlertA4.mock.calls[0]![0].id).toBe("a");
    expect(onOpenUkmtoBrief).not.toHaveBeenCalled();
    expect(onFlyToCoords).not.toHaveBeenCalled();
  });

  it("좌표가 없는(pinHidden) 행도 공문 A4 핸들러가 있으면 연다 — 비행 판단은 핸들러가 한다", () => {
    const row = buildUkmtoDeskRow(inc({ id: "hidden", pinHidden: true }), "ko");
    expect(row.coords).toBeNull();
    const onOpenUkmtoAlertA4 = vi.fn();
    const onFlyToCoords = vi.fn();
    expect(openUkmtoDeskRow(row, { onOpenUkmtoAlertA4, onFlyToCoords })).toBe(true);
    expect(onOpenUkmtoAlertA4).toHaveBeenCalledTimes(1);
    expect(onOpenUkmtoAlertA4.mock.calls[0]![0].pinHidden).toBe(true);
    expect(onFlyToCoords).not.toHaveBeenCalled();
  });

  it("시그널 서랍 UKMTO 행 — 공문 A4 핸들러가 있으면 좌표 없는 행도 disabled 가 아니다", () => {
    const hidden = inc({ id: "hidden", pinHidden: true });
    const html = desk({
      initialSignalCategory: "ukmto",
      ukmtoIncidents: [hidden],
      ukmtoStatus: "ok",
      onOpenUkmtoAlertA4: () => undefined,
    });
    const at = html.indexOf('data-ukmto-row="hidden"');
    expect(at).toBeGreaterThan(0);
    const button = html.slice(at, html.indexOf(">", at) + 1);
    expect(button).not.toContain("disabled");
    expect(html).toContain("UKMTO 공식 공문 열기");
  });

  it("ukmto:<id> 속보 항목 id → UKMTO 원본 사건 매칭, 없으면 null(ParchmentDossier 폴백)", () => {
    const list = [inc({ id: "77", lat: 12.5, lng: 45.0 })];
    const hit = findUkmtoIncidentForDeskItemId("ukmto:77", list);
    expect(hit?.id).toBe("77");
    expect(findUkmtoIncidentForDeskItemId("ukmto:999", list)).toBeNull();
    expect(findUkmtoIncidentForDeskItemId("ukmto:77", [])).toBeNull();
    expect(findUkmtoIncidentForDeskItemId("ukmto:77", null)).toBeNull();
    expect(findUkmtoIncidentForDeskItemId("liveua:77", list)).toBeNull();
    expect(findUkmtoIncidentForDeskItemId("ukmto:", list)).toBeNull();
  });

  it("공문 A4 핸들러가 없으면 예전 경로 그대로 — 브리프 핸들러가 좌표 있는 행을 연다", () => {
    const row = buildUkmtoDeskRow(inc({ id: "a", lat: 12.5, lng: 45.0 }), "ko");
    const onOpenUkmtoBrief = vi.fn();
    const onFlyToCoords = vi.fn();
    expect(openUkmtoDeskRow(row, { onOpenUkmtoBrief, onFlyToCoords })).toBe(true);
    expect(onOpenUkmtoBrief).toHaveBeenCalledTimes(1);
    expect(onOpenUkmtoBrief.mock.calls[0]![0].id).toBe("a");
    expect(onFlyToCoords).not.toHaveBeenCalled();
  });

  it("브리프 핸들러가 없으면 좌표로만 날아간다", () => {
    const row = buildUkmtoDeskRow(inc({ id: "a", lat: 12.5, lng: 45.0 }), "ko");
    const onFlyToCoords = vi.fn();
    expect(openUkmtoDeskRow(row, { onFlyToCoords })).toBe(true);
    expect(onFlyToCoords).toHaveBeenCalledWith(12.5, 45.0);
  });

  it("pinHidden(지도에서 숨긴 좌표) 행은 날아가지도 브리프를 열지도 않는다", () => {
    const row = buildUkmtoDeskRow(inc({ id: "hidden", pinHidden: true }), "ko");
    expect(row.coords).toBeNull();
    const onOpenUkmtoBrief = vi.fn();
    const onFlyToCoords = vi.fn();
    expect(openUkmtoDeskRow(row, { onOpenUkmtoBrief, onFlyToCoords })).toBe(false);
    expect(onOpenUkmtoBrief).not.toHaveBeenCalled();
    expect(onFlyToCoords).not.toHaveBeenCalled();
  });

  it("신호색 톤 — 공격·피격은 attack, 의심·접근은 warn, 권고·기타는 info", () => {
    expect(ukmtoDeskTone("Attack")).toBe("attack");
    expect(ukmtoDeskTone("Hijack")).toBe("attack");
    expect(ukmtoDeskTone("Boarding")).toBe("attack");
    expect(ukmtoDeskTone("Fired Upon")).toBe("attack");
    expect(ukmtoDeskTone("Suspicious Activity")).toBe("warn");
    expect(ukmtoDeskTone("Approach")).toBe("warn");
    expect(ukmtoDeskTone("Advisory")).toBe("info");
    expect(ukmtoDeskTone(null)).toBe("info");
  });

  it("UTC 시각 파싱 — 날짜만·시간대 없는 UTC 표기를 KST로 밀리지 않게 UTC로 읽는다", () => {
    expect(parseUkmtoUtcMs("2026-12-19")).toBe(Date.parse("2026-12-19T00:00:00Z"));
    expect(parseUkmtoUtcMs("2026-12-21T10:00:00")).toBe(Date.parse("2026-12-21T10:00:00Z"));
    expect(parseUkmtoUtcMs("2026-12-21T10:00:00Z")).toBe(Date.parse("2026-12-21T10:00:00Z"));
    expect(parseUkmtoUtcMs(null)).toBeNull();
  });

  it("정렬 — utcDateOfIncident desc, 시각이 없는 건은 뒤로", () => {
    const sorted = buildUkmtoDeskRows(
      [
        inc({ id: "nodate", utcDateOfIncident: null, utcDateCreated: "2026-12-21T08:00:00Z" }),
        inc({ id: "first", utcDateOfIncident: "2026-12-19T09:00:00Z" }),
        inc({ id: "latest", utcDateOfIncident: "2026-12-21T09:00:00Z" }),
      ],
      "ko",
    );
    expect(sorted.map((r) => r.id)).toEqual(["latest", "first", "nodate"]);
    // 발생 시각이 없어도 발표 시각이 있으면 표시 시각은 채운다
    expect(sorted[2]!.at).toBe(Date.parse("2026-12-21T08:00:00Z"));
  });

  it("폴백 조회 — 지구본 목록이 없을 때만 /api/ukmto?limit=60을 45초 캐시로 한 번 부른다", async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      calls.push(url);
      return {
        ok: true,
        json: async () => ({ incidents: [inc({ id: "x" })] }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    const first = await loadUkmtoDeskIncidents();
    const second = await loadUkmtoDeskIncidents();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(["/api/ukmto?limit=60"]);
    expect(first?.map((i) => i.id)).toEqual(["x"]);
    expect(second?.map((i) => i.id)).toEqual(["x"]);
  });
});

describe("UKMTO 행 — 한국어 모드는 1줄 요약을 먼저, 영문 원문은 펼쳐서", () => {
  const detail270 =
    "UKMTO WARNING 270-26 - ATTACK UKMTO has received a report of an incident 66NM northeast of Al Jubail, Saudi Arabia A third party reported a tanker had been struck by an unknown projectile causing a fire which has been extinguished and all crew are safe. No environmental impact has been reported. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.";

  it("한국어 — 요약이 원문보다 먼저 나오고 영문 원문은 details 안에 있다", () => {
    const html = desk({
      initialSignalCategory: "ukmto",
      ukmtoIncidents: [inc({ id: "270", incidentNumber: 270, detail: detail270 })],
      ukmtoStatus: "ok",
    });
    expect(html).toContain("data-ukmto-summary");
    expect(html).toContain("승무원 전원 안전 · 정체불명 발사체에 피격 · 화재 진화됨 · 환경 영향 보고 없음");
    expect(html).toMatch(/<details[^>]*data-ukmto-original/);
    expect(html).toContain("영문 원문 보기");
    expect(html.indexOf("data-ukmto-summary")).toBeLessThan(html.indexOf("data-ukmto-detail"));
    // 원문 문장은 그대로 남아 있다(접힌 상태)
    expect(html).toContain("all crew are safe");
  });

  it("요약을 만들 수 없는 원문은 요약을 지어내지 않고 원문만 접어 둔다", () => {
    const html = desk({
      initialSignalCategory: "ukmto",
      ukmtoIncidents: [inc({ id: "plain", detail: "The vessel reported an incident." })],
      ukmtoStatus: "ok",
    });
    expect(html).not.toContain("data-ukmto-summary");
    expect(html).toContain("data-ukmto-original");
    expect(html).toContain("The vessel reported an incident.");
  });

  it("영문 화면은 요약 없이 원문을 그대로 보여 준다(한글 없음)", () => {
    const html = desk({
      lang: "en",
      initialSignalCategory: "ukmto",
      ukmtoIncidents: [inc({ id: "270", incidentNumber: 270, detail: detail270 })],
      ukmtoStatus: "ok",
    });
    expect(html).not.toContain("data-ukmto-summary");
    expect(html).not.toContain("data-ukmto-ko");
    expect(html).toContain("data-ukmto-detail");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
