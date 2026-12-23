import { josa } from "@/lib/koreanJosa";

/**
 * 우크라이나 사건 지도(VIINA)와 그 위에 얹는 숫자 문장.
 *
 * 지도 세 장(누적·최근 7일·최근 하루)과 `summary.json`은 GitHub Actions가 하루 한 번 만들어 R2에 올린다
 * (`scripts/viina-events/build_ukraine_event_maps.py`, `.github/workflows/viina-ukraine-maps.yml`).
 *
 * 정책(`src/lib/licensing/viinaPolicy.ts`): VIINA는 제작물만 내보낸다.
 *  - 공개하는 것은 지도 PNG뿐이다(출처·라이선스가 그림 안에 있다).
 *  - `summary.json`은 공개 주소가 없다. 서버가 보고서 문장을 쓸 때만 읽고, 사건 목록은 어디에도 없다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·시각 없음).
 */

export const UKRAINE_EVENT_PERIODS = ["all", "week", "day"] as const;
export type UkraineEventPeriod = (typeof UKRAINE_EVENT_PERIODS)[number];

export const UKRAINE_EVENT_R2_PREFIX = "viina/ukraine-events/";
export const UKRAINE_EVENT_SUMMARY_KEY = `${UKRAINE_EVENT_R2_PREFIX}summary.json`;

export function ukraineEventImageKey(period: UkraineEventPeriod): string {
  return `${UKRAINE_EVENT_R2_PREFIX}${period}.png`;
}

/** 요청 파일 이름("week.png") → 기간. 모르는 이름은 null */
export function periodFromFile(file: string): UkraineEventPeriod | null {
  const m = /^(all|week|day)\.png$/.exec(file);
  return m ? (m[1] as UkraineEventPeriod) : null;
}

/** 지도 그림의 사이트 안 주소 — 웹과 메일이 같이 쓴다 */
export function ukraineEventImagePath(period: UkraineEventPeriod): string {
  return `/api/ukraine-event-maps/${period}.png`;
}

export const UKRAINE_EVENT_GROUPS = ["ground", "drone", "fire", "other"] as const;
type Group = (typeof UKRAINE_EVENT_GROUPS)[number];
type ByGroup = Record<Group, number>;

type Region = { name: string; count: number; prevCount: number };
type Prev = { from: string; to: string; total: number; byGroup: ByGroup; reports: number };
export type UkraineEventPeriodSummary = {
  from: string;
  to: string;
  total: number;
  byGroup: ByGroup;
  reports: number;
  harmMentions: number;
  mapped: number;
  prev?: Prev;
  topRegions?: Region[];
};

export type UkraineEventSummary = {
  dataThrough: string;
  firstDate: string;
  periods: Record<UkraineEventPeriod, UkraineEventPeriodSummary>;
};

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function byGroupOf(value: unknown): ByGroup | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const out = {} as ByGroup;
  for (const g of UKRAINE_EVENT_GROUPS) {
    const n = num(row[g]);
    if (n === null) return null;
    out[g] = n;
  }
  return out;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function periodOf(value: unknown): UkraineEventPeriodSummary | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const byGroup = byGroupOf(row.byGroup);
  const total = num(row.total);
  const reports = num(row.reports);
  const harm = num(row.harmMentions);
  const mapped = num(row.mapped);
  if (!byGroup || total === null || reports === null || harm === null || mapped === null) return null;
  if (typeof row.from !== "string" || typeof row.to !== "string" || !DAY_RE.test(row.from) || !DAY_RE.test(row.to)) return null;
  const out: UkraineEventPeriodSummary = { from: row.from, to: row.to, total, byGroup, reports, harmMentions: harm, mapped };
  if (row.prev && typeof row.prev === "object") {
    const p = row.prev as Record<string, unknown>;
    const pg = byGroupOf(p.byGroup);
    const pt = num(p.total);
    const pr = num(p.reports);
    if (pg && pt !== null && pr !== null && typeof p.from === "string" && typeof p.to === "string") {
      out.prev = { from: p.from, to: p.to, total: pt, byGroup: pg, reports: pr };
    }
  }
  if (Array.isArray(row.topRegions)) {
    const regions: Region[] = [];
    for (const item of row.topRegions.slice(0, 5)) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const count = num(r.count);
      const prevCount = num(r.prevCount);
      if (typeof r.name === "string" && r.name && count !== null && prevCount !== null) regions.push({ name: r.name, count, prevCount });
    }
    out.topRegions = regions;
  }
  return out;
}

/** R2에서 읽은 JSON을 믿지 않고 모양을 확인한다. 어긋나면 null — 그 보고서는 지도 문단 없이 나간다. */
export function parseUkraineEventSummary(raw: unknown): UkraineEventSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (row.source !== "VIINA") return null;
  if (typeof row.dataThrough !== "string" || !DAY_RE.test(row.dataThrough)) return null;
  if (typeof row.firstDate !== "string" || !DAY_RE.test(row.firstDate)) return null;
  const periods = row.periods as Record<string, unknown> | undefined;
  if (!periods) return null;
  const all = periodOf(periods.all);
  const week = periodOf(periods.week);
  const day = periodOf(periods.day);
  if (!all || !week || !day) return null;
  return { dataThrough: row.dataThrough, firstDate: row.firstDate, periods: { all, week, day } };
}

/** VIINA의 주(州) 이름 — 모르는 이름은 원문 그대로 둔다 */
const REGION_KO: Record<string, string> = {
  "Kiev City": "키이우시",
  Kiev: "키이우주",
  "Donets'k": "도네츠크주",
  "Luhans'k": "루한스크주",
  Kharkiv: "하르키우주",
  Zaporizhzhya: "자포리자주",
  Kherson: "헤르손주",
  "Dnipropetrovs'k": "드니프로페트롭스크주",
  Odessa: "오데사주",
  Sumy: "수미주",
  Crimea: "크림반도",
  "L'viv": "르비우주",
  Chernihiv: "체르니히우주",
  Mykolayiv: "미콜라이우주",
  Poltava: "폴타바주",
  Transcarpathia: "자카르파탸주",
  "Khmel'nyts'kyy": "흐멜니츠키주",
  Cherkasy: "체르카시주",
  Rivne: "리우네주",
  Zhytomyr: "지토미르주",
  Volyn: "볼린주",
  Vinnytsya: "빈니차주",
  Kirovohrad: "키로보흐라드주",
  "Sevastopol'": "세바스토폴",
  "Ternopil'": "테르노필주",
  "Ivano-Frankivs'k": "이바노프란키우스크주",
  Chernivtsi: "체르니우치주",
};

export function regionKo(name: string): string {
  return REGION_KO[name] ?? name;
}

const GROUP_KO: Record<Group, string> = { ground: "지상전", drone: "드론", fire: "공습·포격", other: "그 밖의 군사 보도" };
const GROUP_EN: Record<Group, string> = { ground: "ground fighting", drone: "drones", fire: "air strikes and shelling", other: "other military reports" };

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

function dayKo(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(m)}월 ${Number(d)}일`;
}

function dayEn(iso: string): string {
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(iso.slice(5, 7)) - 1] ?? "";
  return `${month} ${Number(iso.slice(8, 10))}`;
}

/** 직전 구간과의 차이를 말로 — 직전이 0이면 비율을 만들지 않는다 */
function changeKo(now: number, before: number, unit: string): string {
  if (before === 0) return now === 0 ? `${unit}에도 0건이었습니다` : `${unit}에는 0건이었습니다`;
  if (now === before) return `${josa(unit, "과/와")} 같습니다`;
  const pct = Math.round((Math.abs(now - before) / before) * 100);
  return now > before ? `${unit} ${fmt(before)}건보다 ${pct}% 많습니다` : `${unit} ${fmt(before)}건보다 ${pct}% 적습니다`;
}

function changeEn(now: number, before: number, unit: string): string {
  if (before === 0) return now === 0 ? `the same 0 as ${unit}` : `up from 0 in ${unit}`;
  if (now === before) return `unchanged from ${unit}`;
  const pct = Math.round((Math.abs(now - before) / before) * 100);
  return now > before ? `${pct}% above the ${fmt(before)} in ${unit}` : `${pct}% below the ${fmt(before)} in ${unit}`;
}

export type UkraineEventText = {
  heading: string;
  /** 지도 위에 두는 한 줄 */
  lead: string;
  /** 지도 아래에 두는 문단들(최근 하루 → 7일 → 누적 → 한계) */
  paragraphs: string[];
  credit: string;
  /** 지도 그림의 설명 글(alt) */
  alt: Record<UkraineEventPeriod, string>;
  captions: Record<UkraineEventPeriod, string>;
};

/**
 * 보고서에 붙는 지도 문단. 규칙 문장만 쓰고 모델을 부르지 않는다 —
 * 숫자는 요약 파일 값 그대로이고, 사건 수가 교전 강도라는 말은 쓰지 않는다.
 */
export function ukraineEventText(summary: UkraineEventSummary, lang: "ko" | "en"): UkraineEventText {
  const { all, week, day } = summary.periods;
  const ko = lang === "ko";
  const through = ko ? dayKo(summary.dataThrough) : dayEn(summary.dataThrough);
  const groupName = ko ? GROUP_KO : GROUP_EN;

  const groupsLine = (p: UkraineEventPeriodSummary, prev?: Prev, unit?: string): string => {
    const parts = (["ground", "drone", "fire"] as const).map((g) => {
      const base = ko ? `${groupName[g]} ${fmt(p.byGroup[g])}건` : `${groupName[g]} ${fmt(p.byGroup[g])}`;
      if (!prev) return base;
      return ko ? `${base}(${unit} ${fmt(prev.byGroup[g])}건)` : `${base} (${fmt(prev.byGroup[g])} in ${unit})`;
    });
    return parts.join(", ");
  };

  const dayPara = ko
    ? `VIINA가 모은 보도로 보면 데이터가 닿은 마지막 날인 ${through}에 우크라이나에서 사건 ${fmt(day.total)}건이 보도됐고, ${day.prev ? changeKo(day.total, day.prev.total, "하루 전") : "비교할 값이 없습니다"}. 유형별로는 ${groupsLine(day)}입니다.`
    : `In the reports VIINA collected, ${fmt(day.total)} events were reported in Ukraine on ${through}, the last day the data reaches, ${day.prev ? changeEn(day.total, day.prev.total, "the day before") : "with nothing to compare against"}. By type: ${groupsLine(day)}.`;

  const regions = (week.topRegions ?? []).slice(0, 3);
  const regionKoText = regions.map((r) => `${regionKo(r.name)} ${fmt(r.count)}건(직전 7일 ${fmt(r.prevCount)}건)`).join(", ");
  const regionEnText = regions.map((r) => `${r.name} ${fmt(r.count)} (${fmt(r.prevCount)} the week before)`).join(", ");
  const weekPara = ko
    ? `최근 7일(${dayKo(week.from)}부터 ${dayKo(week.to)}까지)은 사건 ${fmt(week.total)}건으로 ${week.prev ? changeKo(week.total, week.prev.total, "직전 7일") : "비교할 값이 없습니다"}. 유형별로는 ${groupsLine(week, week.prev, "직전 7일")}입니다.${regions.length ? ` 보도가 가장 몰린 곳은 ${regionKoText}입니다.` : ""}`
    : `Over the last 7 days (${dayEn(week.from)} to ${dayEn(week.to)}) there were ${fmt(week.total)} events, ${week.prev ? changeEn(week.total, week.prev.total, "the 7 days before") : "with nothing to compare against"}. By type: ${groupsLine(week, week.prev, "the week before")}.${regions.length ? ` Reporting clustered most in ${regionEnText}.` : ""}`;

  const allPara = ko
    ? `${dayKo(summary.firstDate)}부터 쌓은 전체로는 사건 ${fmt(all.total)}건, 기사 ${fmt(all.reports)}건입니다. 이 가운데 사상이나 피해를 언급한 사건이 ${fmt(all.harmMentions)}건이고, 언급이 있었다는 표시일 뿐 사상자 수는 아닙니다.`
    : `Since ${dayEn(summary.firstDate)} the data holds ${fmt(all.total)} events from ${fmt(all.reports)} articles. ${fmt(all.harmMentions)} of those events mention casualties or damage; that flags a mention, not a casualty count.`;

  const limits = ko
    ? "이 숫자는 기사를 기계로 분류한 건수라서 실제 교전의 강도나 피해 규모와 같지 않습니다. 기사가 적은 곳과 날은 조용했다는 뜻이 아니라 보도가 적었다는 뜻일 수 있고, 마지막 날은 기사가 더 들어오면 건수가 늘 수 있습니다. 위치 정밀도가 낮은 사건은 지도에서 뺐습니다."
    : "These counts come from machine-sorted articles, so they do not equal the intensity of fighting or the scale of harm. A place or day with few events may simply have few articles, and the last day can grow as more articles come in. Events with low location precision are left off the maps.";

  return {
    heading: ko ? "사건 지도 (VIINA)" : "Event maps (VIINA)",
    lead: ko
      ? `보도된 사건을 위치별로 찍은 지도입니다. ${through}까지의 데이터입니다.`
      : `Reported events plotted by location, with data through ${through}.`,
    paragraphs: [dayPara, weekPara, allPara, limits],
    credit: ko
      ? "지도와 숫자는 VIINA(Open Database License 1.0)에 따라 제공된 정보로 만들었습니다."
      : "Maps and figures contain information from VIINA, made available under the Open Database License (ODbL 1.0).",
    alt: {
      all: ko ? "전쟁 시작부터 지금까지 우크라이나 사건 보도 위치" : "Locations of reported events in Ukraine since the start of the war",
      week: ko ? "최근 7일 우크라이나 사건 보도 위치" : "Locations of reported events in Ukraine over the last 7 days",
      day: ko ? "최근 하루 우크라이나 사건 보도 위치" : "Locations of reported events in Ukraine on the last day",
    },
    captions: {
      all: ko ? "전쟁 시작부터 누적" : "Cumulative since the start of the war",
      week: ko ? "최근 7일" : "Last 7 days",
      day: ko ? `최근 하루 (${through})` : `Last day (${through})`,
    },
  };
}

/** 우크라이나 사안인가 — 좌표가 우크라이나 상자 안이고 제목·장소에 이름이 보일 때만 */
const UKRAINE_BOX = { latMin: 44, latMax: 52.6, lngMin: 22, lngMax: 41 };
const UKRAINE_WORDS = /우크라이나|ukrain|키이우|키예프|kyiv|kiev|하르키우|kharkiv|도네츠크|donetsk|자포리자|zaporizh|헤르손|kherson|오데사|odesa|odessa|크림|crimea/i;

export function isInUkraineBox(lat: number, lng: number): boolean {
  return lat >= UKRAINE_BOX.latMin && lat <= UKRAINE_BOX.latMax && lng >= UKRAINE_BOX.lngMin && lng <= UKRAINE_BOX.lngMax;
}

export function isUkraineCase(args: { lat?: number | null; lng?: number | null; text: string }): boolean {
  const { lat, lng } = args;
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  const inBox = lat >= UKRAINE_BOX.latMin && lat <= UKRAINE_BOX.latMax && lng >= UKRAINE_BOX.lngMin && lng <= UKRAINE_BOX.lngMax;
  return inBox && UKRAINE_WORDS.test(args.text);
}
