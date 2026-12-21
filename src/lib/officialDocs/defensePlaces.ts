import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { GAZETTEER, type GazetteerEntry } from "@/lib/geo/gazetteer";

/**
 * 군 발표문 제목·요약에 **명시된** 작전지역·해협·기지·교전지역을 검증된 좌표로 잇는다.
 *
 * - 좌표는 저장소의 공용 gazetteer(`src/lib/geo/gazetteer.ts`)가 이미 가진 값만 쓴다. 좌표를 새로 지어내지 않는다.
 * - 해협·해역·접경 같은 구체 지명을 먼저 보고, 도시·기지는 그다음에 본다.
 *   광범위한 국가 항목(`precision: "country"`)은 좌표로 쓰지 않는다 — "대만·일본" 같은 나라 이름만으로 한 점을 찍으면
 *   실제 작전지역이 아닌 곳에 마커가 선다.
 * - 명시된 지명이 없으면 null. 빈칸을 메우려고 주변 나라 좌표를 대신 쓰지 않는다.
 */

export type DefensePlace = {
  id: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
};

/** 구체적인 순서(해협·해역 → 접경·기지 → 도시). 국가(precision: country) 항목은 넣지 않는다. */
const PLACE_ORDER: readonly string[] = [
  "taiwan strait",
  "bashi",
  "east china sea",
  "south china sea",
  "scarborough",
  "paracel",
  "spratly",
  "west philippine sea",
  "senkaku",
  "hormuz",
  "bab",
  "red sea",
  "gulf of aden",
  "persian gulf",
  "gulf of oman",
  "black sea",
  "baltic",
  "suwalki",
  "dmz",
  "nll-west",
  "yeonpyeong",
  "baengnyeong",
  "dokdo",
  "kinmen",
  "penghu",
  "nansei",
  "okinawa",
  "miyako",
  "yaeyama",
  "yonaguni",
  "ishigaki",
  "amami",
  "sea of japan",
  "western pacific japan",
  "east sea korea",
  "west sea korea",
  "south sea korea",
  "kuril",
  "sunan",
  "tongchang-ri",
  "sinpo",
  "wonsan",
  "pyongyang",
  "yongbyon",
  "punggye-ri",
  "kaliningrad",
  "seoul",
  "tokyo",
  "taipei",
  "kaohsiung",
  "gdansk",
  "tallinn",
  "riga",
  "vilnius",
];

/** 같은 지형을 가리키는 현지 표기 보충(가제티어 별칭에 없는 것만) */
const EXTRA_ALIASES: Readonly<Record<string, readonly string[]>> = {
  "taiwan strait": ["臺海", "台海", "臺海周邊", "台海周邊", "台湾海峡", "台灣海峽", "台湾海峡"],
  "east china sea": ["東海", "东海", "東シナ海"],
  "senkaku": ["尖閣諸島", "尖阁诸岛", "釣魚台", "钓鱼台", "釣魚島", "钓鱼岛", "尖閣列島"],
  "dokdo": ["독도", "Liancourt Rocks", "Dokdo"],
  "nll-west": ["서해 NLL", "Northern Limit Line", "NLL"],
  "dmz": ["DMZ", "비무장지대"],
  "south china sea": ["南海", "南シナ海"],
  "okinawa": ["沖縄", "冲绳", "오키나와"],
  "baltic": ["Baltic Sea", "Ostsee", "Itämeri", "Läänemeri", "Baltijas jūra"],
  "bab": ["Bab el-Mandeb", "Bab-el-Mandeb", "Bab al-Mandab"],
  "hormuz": ["Strait of Hormuz", "Hormuz"],
};

type Matcher = { place: DefensePlace; patterns: readonly RegExp[] };

function escapeRe(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 라틴 문자 낱말은 단어 경계로, 한자·가나·한글은 부분 문자열로 본다 */
function aliasPattern(alias: string): RegExp {
  const value = alias.trim();
  if (/^[A-Za-z0-9][A-Za-z0-9 .'-]*$/.test(value)) {
    return new RegExp(`(?:^|[^A-Za-z0-9])${escapeRe(value)}(?=$|[^A-Za-z0-9])`, "i");
  }
  return new RegExp(escapeRe(value), "i");
}

function buildMatchers(): Matcher[] {
  const byId = new Map<string, GazetteerEntry>(GAZETTEER.map((e) => [e.id, e]));
  const out: Matcher[] = [];
  for (const id of PLACE_ORDER) {
    const entry = byId.get(id);
    if (!entry || entry.precision === "country") continue;
    if (!Number.isFinite(entry.lat) || !Number.isFinite(entry.lng)) continue;
    if (Math.abs(entry.lat) > 90 || Math.abs(entry.lng) > 180) continue;
    const aliases = new Set<string>([entry.id, ...entry.aliases, ...(EXTRA_ALIASES[id] ?? [])]);
    out.push({
      place: { id: entry.id, nameKo: entry.ko, nameEn: entry.en, lat: entry.lat, lng: entry.lng },
      patterns: [...aliases].filter((a) => a.trim().length >= 2).map(aliasPattern),
    });
  }
  return out;
}

let matchers: Matcher[] | null = null;

/**
 * 제목·요약에 명시된 작전지역·해협·기지·교전지역. 없으면 null.
 * 여러 곳이 나오면 더 구체적인 지명(해협·해역 → 기지 → 도시)을 고른다.
 */
export function defensePlaceOf(title: string, summary = ""): DefensePlace | null {
  const text = decodeHtmlEntities(`${title ?? ""} ${summary ?? ""}`)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  matchers ??= buildMatchers();
  for (const m of matchers) {
    if (m.patterns.some((re) => re.test(text))) return m.place;
  }
  return null;
}
