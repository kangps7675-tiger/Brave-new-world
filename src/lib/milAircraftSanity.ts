/**
 * 군용기 레이어 거름 — 35차 점검: 군용기 456대 중에 민항 여객기(가루다 B777·중국 B737), 개인 경비행기(DA40·세스나·파이퍼),
 * 지상 송신기(「TWR」 수십 개), 비상 송신 시험기(000001·445566 같은 가짜 식별번호)가 섞였다.
 *
 * ADS-B /mil 피드는 dbFlags가 비면 그냥 통과시키므로, 군용이라는 근거(dbFlags 군용 비트·Bellingcat 군용 hex)가 없는 기체만 따진다.
 * 근거가 있는 기체는 지상 송신기·가짜 식별번호만 뺀다.
 */
import type { MilitaryAircraft } from "@/data/geoTypes";

/** 지상 송신기·시험 송신 표지 */
const GROUND_TX_RE = /\b(?:TWR|GND|TOWER|TEST|TST|GROUND|BEACON|RADAR|SITE)\b/i;
/** ADS-B emitter category C1~C3 = 지상 비상차량·서비스 차량·고정 장애물 */
const SURFACE_CATEGORY_RE = /^C[1-7]$/i;
/** 시험·기본값 식별번호 */
const BOGUS_HEX_RE = /^(?:0{5}[0-9a-f]|0{6}|f{6}|123456|445566|abcdef|111111|222222|aaaaaa)$/i;

/** 민항 여객·화물기 형식(군용 파생형 KC-46·P-8·E-7 등은 형식 부호가 달라 걸리지 않는다) */
const AIRLINER_TYPE_RE = /^(?:A3[1-5]\d|A3[1-5]\dN|A38\d|B7[3-8]\d|B7[3-8][A-Z0-9]{1,2}|B38M|B39M|B3XM|E1[79]\d|E[2-9]\d\d|CRJ\d|AT[4-7]\d|DH8[A-D]|B712|MD\d\d|A2[02]N|BCS[13]|C919|ARJ21)$/i;
/** 개인·교습용 경비행기 */
const LIGHT_GA_TYPE_RE = /^(?:DA[24]\d|DV20|C1[0-9]{2}|C17[02]|C18[02]|C2[01]\d|P28[ABRTU]?|PA\d\d|PA[23]\d|SR2[02]|SR22T|BE[0-9]{2}|M20[A-Z]?|TB[0-9]{2}|RV\d{1,2}|G115|EV97|AA5|PC12|TBM[789]|DR40|CTSW)$/i;
/** 항공사 3글자 + 편명 */
const AIRLINE_CALLSIGN_RE = /^(?:GIA|CCA|CES|CSN|CHH|CXA|CSC|CDG|UAE|ETD|QTR|SIA|THA|MAS|KAL|AAR|JAL|ANA|DLH|AFR|BAW|KLM|UAL|AAL|DAL|SWA|RYR|EZY|THY|SVA|AIC|PAL|VJC|HVN|EVA|CAL|TGW|AXM|QFA|ACA|AFL|SDM|AZA|IBE|FIN|SAS|TAP|ELY|MSR|RJA|KAC|GFA|OMA|PIA|ALK|BBC|ABY|FDB|AXB|IGO|SEJ)\d{1,4}[A-Z]?$/;

function hasMilitaryEvidence(a: Partial<Pick<MilitaryAircraft, "dbFlags" | "bellingcatMilitary">>): boolean {
  if (a.bellingcatMilitary) return true;
  const flags = a.dbFlags;
  return typeof flags === "number" && Number.isFinite(flags) && (flags & 1) === 1;
}

export type NonMilitaryReason = "ground-transmitter" | "bogus-hex" | "airliner" | "light-ga" | null;

export function nonMilitaryReason(
  a: Pick<MilitaryAircraft, "hex" | "callsign" | "registration" | "type"> &
    Partial<Pick<MilitaryAircraft, "category" | "dbFlags" | "bellingcatMilitary">>,
): NonMilitaryReason {
  const hex = (a.hex ?? "").trim().replace(/^~/, "");
  if (BOGUS_HEX_RE.test(hex)) return "bogus-hex";
  const labels = [a.callsign, a.registration, a.type].filter(Boolean).join(" ");
  if (GROUND_TX_RE.test(labels) || SURFACE_CATEGORY_RE.test((a.category ?? "").trim())) return "ground-transmitter";
  if (hasMilitaryEvidence(a)) return null;
  const type = (a.type ?? "").trim();
  const callsign = (a.callsign ?? "").trim().toUpperCase();
  if (AIRLINE_CALLSIGN_RE.test(callsign)) return "airliner";
  // 형식만으로 여객기라 하는 건 dbFlags를 실제로 받아 본 경우뿐 — 이력 표엔 dbFlags가 없고 A332(MRTT)·B752(C-32)처럼 군용 파생형이 같은 형식 부호를 쓴다
  if ("dbFlags" in a && AIRLINER_TYPE_RE.test(type)) return "airliner";
  if (LIGHT_GA_TYPE_RE.test(type)) return "light-ga";
  return null;
}

export function dropNonMilitaryAircraft<T extends MilitaryAircraft>(aircraft: T[]): { kept: T[]; dropped: number } {
  const kept = aircraft.filter((a) => nonMilitaryReason(a) == null);
  return { kept, dropped: aircraft.length - kept.length };
}
