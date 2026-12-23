import type { MilitaryAircraft, MilitaryOpRole } from "@/data/geoTypes";
import { classifyMilAircraft } from "@/lib/milAircraftKind";

/**
 * 지도에 올리는 군용기는 ADS-B 피드에 헬기·경량기가 절반 넘게 섞여 있다.
 * 작전 판단에 쓰는 기체(정찰·급유·수송·전투)만 골라 볼 수 있게 굵은 역할로 묶는다.
 * 세부 기종 분류는 milAircraftKind.ts가 이미 하고, 여기서는 묶음만 정한다.
 */
export const MILITARY_OP_ROLE_LABEL: Record<MilitaryOpRole, { ko: string; en: string }> = {
  recon: { ko: "정찰·감시", en: "Recon" },
  tanker: { ko: "공중급유", en: "Tanker" },
  transport: { ko: "수송", en: "Transport" },
  combat: { ko: "전투", en: "Combat" },
  support: { ko: "지원·훈련", en: "Support" },
  heli_light: { ko: "헬기·경량기", en: "Heli/light" },
  other: { ko: "미분류", en: "Other" },
};

/** 핵심 작전 기체 — 기본 화면에서 보여 주는 묶음 */
export const CORE_OPERATIONAL_ROLES: readonly MilitaryOpRole[] = [
  "recon",
  "tanker",
  "transport",
  "combat",
];

export function isCoreOperationalRole(role: MilitaryOpRole): boolean {
  return CORE_OPERATIONAL_ROLES.includes(role);
}

/** A1(경량)로 잡혀도 전략 수송기로 봐야 하는 기종 */
const STRATEGIC_TRANSPORT_TYPE =
  /^(C5|C17|C130|C27|C2|C40|C45|A400|IL76|AN12|AN26|AN32|AN72|AN124|AN225|Y20|Y8|Y9|CN235|C295|V22)(?![0-9])/;

/** 기체 한 대의 작전 묶음 — type·category·callsign만 보고 정한다. */
export function militaryOpRole(
  aircraft: Pick<MilitaryAircraft, "type" | "category" | "callsign" | "registration">,
): MilitaryOpRole {
  const base = classifyMilAircraft(aircraft).role;
  const cat = (aircraft.category || "").toUpperCase();
  const type = (aircraft.type || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

  switch (base) {
    case "helicopter":
      return "heli_light";
    case "recon":
    case "awacs":
    case "patrol":
    case "uav":
      return "recon";
    case "tanker":
      return "tanker";
    case "transport":
      // A1(경량 고정익)은 전략 수송이 아니다 — 헬기와 같은 묶음으로 내린다.
      if (!cat.startsWith("A1")) return "transport";
      return STRATEGIC_TRANSPORT_TYPE.test(type) ? "transport" : "heli_light";
    case "fighter":
    case "bomber":
    case "gunship":
      return "combat";
    case "trainer":
      return "support";
    default:
      return cat.startsWith("A1") ? "heli_light" : "other";
  }
}

/** 응답 기체에 role을 붙인다. 이미 붙은 값은 그대로 둔다. */
export function withMilitaryRoles<T extends MilitaryAircraft>(aircraft: T[]): T[] {
  return aircraft.map((ac) => (ac.role ? ac : { ...ac, role: militaryOpRole(ac) }));
}

export function filterCoreOperationalAircraft<T extends MilitaryAircraft>(aircraft: T[]): T[] {
  return aircraft.filter((ac) => isCoreOperationalRole(ac.role ?? militaryOpRole(ac)));
}

export function countMilitaryRoles(
  aircraft: Pick<MilitaryAircraft, "role">[],
): Record<MilitaryOpRole, number> {
  const counts: Record<MilitaryOpRole, number> = {
    recon: 0,
    tanker: 0,
    transport: 0,
    combat: 0,
    support: 0,
    heli_light: 0,
    other: 0,
  };
  for (const ac of aircraft) {
    const role = ac.role ?? "other";
    counts[role] += 1;
  }
  return counts;
}

export function coreOperationalCount(aircraft: Pick<MilitaryAircraft, "role">[]): number {
  return aircraft.filter((ac) => isCoreOperationalRole(ac.role ?? "other")).length;
}
