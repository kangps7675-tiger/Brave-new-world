import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildUkmtoKoDigest, UKMTO_KO_DIGEST_MAX } from "./ukmtoDesk";

/**
 * UKMTO 원문에서 한국어 1줄 요약을 뽑는 규칙 (2026-12-26).
 * 2026-12-26 14:02 KST 실서버 UKMTO 탭 30건의 실제 detail 문장을 그대로 넣는다.
 */
const LIVE_DETAILS: Record<string, string> = {
  "270":
    "UKMTO WARNING 270-26 - ATTACK UKMTO has received a report of an incident 66NM northeast of Al Jubail, Saudi Arabia A third party reported a tanker had been struck by an unknown projectile causing a fire which has been extinguished and all crew are safe. No environmental impact has been reported. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "269":
    "UKMTO has received a report of an incident 19NM northeast of Khasab, Oman. The Master reported the tanker has experienced a maritime security incident whilst completing an outbound transit of the Strait of Hormuz. The crew are safe and accounted for and there is no report of environmental impact at this time. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "267":
    "UPDATE 001: UKMTO has confirmed with the tanker’s CSO that the tanker was not struck. The impact was sustained by a tug attached to the vessel.",
  "268":
    "UKMTO has received a report of an incident 22NM north of Sohar, Oman. Local authorities have reported a tanker has been struck by an unknown projectile whilst at anchor, resulting in multiple casualties. There is no report of environmental impact. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "266":
    "UKMTO has received a report of an incident south of Basra, Iraq. The CSO reports that the tanker has been struck by an unknown projectile. The crew are safe and accounted for, the vessel suffered minor damage and remains operational and there is no report of environmental impact at this time. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "265":
    "UKMTO has received a time-late report of an incident in the Arabian Gulf. The Master of an LNG Tanker has reported being struck by unknown projectile. All crew are safe and accounted for and damage assessment is ongoing. There is no report of environmental impact at this time. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "263":
    "UKMTO has received a report of a maritime security incident involving a Bulk Carrier and military forces. There are no reported casualties. Damage assessment and environmental impact are unknown at time of report. Vessels are advised to consider the latest maritime security information and maintain awareness of the evolving operational environment. Authorities are aware and relevant investigations remain ongoing.",
  "264":
    "UKMTO has received a time-late report that a tanker has been struck by an unknown projectile, on the starboard side, in the vicinity of Basrah Oil Terminal, Iraq. There have been no reported casualties. No environmental impact at time of report. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "262":
    "UKMTO has received a report of an incident 10NM east of Khor Fakkan, UAE. The Master of a cargo ship has reported being struck by an unknown projectile. All crew are safe and accounted for and no environmental impact has been reported. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "261":
    "UKMTO has received a report of an incident 7NM southeast of Khor Fakkan, UAE. The CSO of an LNG Tanker has reported that the vessel has been struck by an unknown projectile on the port side resulting in a fire which has since been extinguished. All crew accounted for. Complete damage assessment and environmental impact are unknown at the time of report. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "258":
    "UKMTO has received a report of an incident 8NM North of Sohar, Oman. A tanker has been struck by an unknown projectile. Crew have been reported safe. Complete damage assessment and environmental impact are unknown at time of report. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "259":
    "UKMTO has received a time-late report of an incident 32NM southeast of Al Faw, Iraq. The Master of a Tanker has reported being struck on the starboard side by two unknown projectiles. No casualties have been reported. No environmental impact at time of report. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "257":
    "UKMTO has received a report of an incident within the Strait of Hormuz. The Master of a Tanker reports being struck by an unknown projectile on the bow, causing a fire that has been extinguished. There are no reported casualties or environmental impact. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "256":
    "UKMTO WARNING-256-26 - ATTACK UKMTO has received a report of an incident within the Strait of Hormuz. The Master of a bulk carrier reports being struck by an unknown projectile on the starboard quarter, which has started a fire. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "255":
    "UKMTO has received a report of an incident 22.5NM south of Al Faw, Iraq. A third-party has reported a distress call from a tanker stating that they have been struck by an unknown projectile causing damage to the vessel. No casualties are reported at this time. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "250":
    "UPDATE 001: UKMTO has been informed the Tanker has not sunk. The vessel remains on fire and 4 crew members reported as missing.",
  "249":
    "UKMTO has received multiple reports from verified sources of an incident within the Fujairah anchorage, United Arab Emirates. Vessels have reported debris from unknown projectiles falling onto their deck, causing minor damage. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate. UPDATE 001: UKMTO has reclassified this incident to an Attack.",
  "254":
    "UKMTO has received a report of an incident within the Strait of Hormuz. The Master of a Tanker has reported being struck by an unknown projectile on the starboard side. No environmental impact reported. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "253":
    "UKMTO has received a time-late report of an incident south of Basra, Iraq. A verified source has confirmed a tanker was struck by an unknown projectile. The crew have been reported as safe and accounted for, however the status of the vessel is unconfirmed. No environmental impact has been reported. Vessels are advised to transit with caution and report any suspicious activity to UKMTO.",
  "252":
    "UKMTO has received a report of an incident within the Strait of Hormuz. The Master has reported that the Tanker was struck by unknown projectile whilst transiting outbound through the Strait of Hormuz. All crew are safe and accounted for, there is no report of environmental impact. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "251":
    "UKMTO has received a time-late report of an incident near the port of Basra. A verified source has reported a Tanker was struck by unknown projectile. The status of the crew is unconfirmed and there has been no reported environmental impact. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "248":
    "UKMTO has received a report of an incident 96NM east of Ras Al Khafji, Saudi Arabia. The Company Security Officer for a Tanker has reported being struck by an unknown projectile on the port quarter which has started a fire in the engine room. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "246":
    "Update 002 UKMTO can confirm that the Master and crew have regained control of the vessel and there are no longer any unauthorised persons onboard, however considerable damage has been caused to the bridge of the vessel. Authorities continue to investigate. Vessels in the Gulf of Aden are advised to remain vigilant during their transit, adapt all BMP-MS measures and report any suspicious activity to UKMTO.",
  "247":
    "UKMTO has received a time-late report 17NM northeast of Khasab, Oman. An outbound bulk carrier was struck by an unknown projectile whilst completing an outbound transit. The status of the crew is unconfirmed and no environmental impact has been reported. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "245":
    "UKMTO has received a report of an incident 11NM west of Khasab, Oman within the Strait of Hormuz. The Company Security Officer of an outbound LNG Tanker has reported being struck by an unknown projectile resulting in a fire to the engine room. All crew are safe and accounted for. Damage assessment and environmental impact are unknown at present time. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "244":
    "UKMTO has received a verified report of an incident within the Strait of Hormuz. A transiting tanker has reported being struck by an unknown projectile. All crew are accounted for and no significant damage reported, environmental impact is unknown at present time. The tanker remained under its own power and continued its voyage. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "243":
    "UKMTO has received a time-late report of an incident near Khasab, Oman. A verified source has reported a motor sailing vessel (dhow) has been involved in a maritime security incident in the Strait of Hormuz. Of the vessels crew, 3 are injured and receiving treatment while 2 crew members are still missing. There is no environmental impact report at this time. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "242":
    "UKMTO has received a time-late report of an incident in the Strait of Hormuz. A verified source has reported a Tanker was involved in a maritime security incident whilst transiting the Strait of Hormuz inbound. There are no reports of injury to the tankers crew, and no environmental impact has been reported. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "241":
    "UKMTO WARNING 241-26 - ATTACK Incident Date: 14 Dec 2026 Incident Time: 0005UTC UKMTO has received a report of an incident 11NM northeast of Limah, Oman. A tanker on an outbound transit of the Strait of Hormuz was struck on the starboard side by an unknown projectile causing a fire onboard. No casualties are reported at this time. Environmental impact is unknown at this time. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
  "260":
    "UKMTO has received a time-late report of an incident 35NM northwest of Jizan, Saudi Arabia. A Master of a tanker has reported being struck by an unknown projectile while alongside Jizan oil terminal. Complete damage assessment and environmental impact are unknown at time of report. Vessels are advised to transit with caution and report any suspicious activity to UKMTO, whilst authorities investigate.",
};

describe("UKMTO 원문 → 한국어 1줄 요약", () => {
  it("원문이 없으면 만들지 않는다", () => {
    expect(buildUkmtoKoDigest(null)).toBeNull();
    expect(buildUkmtoKoDigest("   ")).toBeNull();
    expect(buildUkmtoKoDigest("The vessel reported an incident.")).toBeNull();
  });

  it("실서버 상위 세 건 — 화면에 보이던 영어 원문이 핵심 항목으로 줄어든다", () => {
    expect(buildUkmtoKoDigest(LIVE_DETAILS["270"])).toBe(
      "승무원 전원 안전 · 정체불명 발사체에 피격 · 화재 진화됨 · 환경 영향 보고 없음",
    );
    expect(buildUkmtoKoDigest(LIVE_DETAILS["269"])).toBe("승무원 안전 확인 · 환경 영향 보고 없음");
    expect(buildUkmtoKoDigest(LIVE_DETAILS["267"])).toBe("선박은 피격되지 않음 · 예인선이 충격 받음");
  });

  it("인명 피해·실종·부상은 있는 그대로 적는다(지어내지 않는다)", () => {
    expect(buildUkmtoKoDigest(LIVE_DETAILS["268"])).toBe(
      "다수 사상자 발생 · 정체불명 발사체에 피격 · 환경 영향 보고 없음",
    );
    expect(buildUkmtoKoDigest(LIVE_DETAILS["243"])).toBe(
      "승무원 3명 부상 · 승무원 2명 실종 · 환경 영향 보고 없음",
    );
    expect(buildUkmtoKoDigest(LIVE_DETAILS["250"])).toBe("승무원 4명 실종 · 화재 지속 · 침몰하지 않음");
  });

  it("발사체 수·파편·기관실 화재·함교 손상·통제권 회복을 알아본다", () => {
    expect(buildUkmtoKoDigest(LIVE_DETAILS["259"])).toContain("정체불명 발사체 2발에 피격");
    expect(buildUkmtoKoDigest(LIVE_DETAILS["249"])).toBe("정체불명 발사체 파편 낙하 · 경미한 손상");
    expect(buildUkmtoKoDigest(LIVE_DETAILS["248"])).toBe("정체불명 발사체에 피격 · 기관실 화재");
    expect(buildUkmtoKoDigest(LIVE_DETAILS["246"])).toBe("선원 통제권 회복 · 무단 승선자 없음 · 함교 손상");
  });

  it("피해 규모·환경 영향이 미확인이라고 원문이 말하면 그대로 적는다", () => {
    expect(buildUkmtoKoDigest(LIVE_DETAILS["263"])).toBe("인명 피해 보고 없음 · 피해 규모·환경 영향 미확인");
    expect(buildUkmtoKoDigest(LIVE_DETAILS["241"])).toBe(
      "인명 피해 보고 없음 · 정체불명 발사체에 피격 · 화재 발생 · 환경 영향 미확인",
    );
    expect(buildUkmtoKoDigest(LIVE_DETAILS["251"])).toBe(
      "승무원 상태 미확인 · 정체불명 발사체에 피격 · 환경 영향 보고 없음",
    );
    expect(buildUkmtoKoDigest(LIVE_DETAILS["244"])).toBe(
      "승무원 전원 안전 · 정체불명 발사체에 피격 · 큰 손상 없음 · 자력 항해 계속",
    );
  });

  it("실서버 30건 모두 항목이 만들어지고, 항목 수 상한을 넘지 않는다", () => {
    for (const [no, detail] of Object.entries(LIVE_DETAILS)) {
      const summary = buildUkmtoKoDigest(detail);
      expect(summary, `№ ${no}`).not.toBeNull();
      expect(summary!.split(" · ").length, `№ ${no}`).toBeLessThanOrEqual(UKMTO_KO_DIGEST_MAX);
      expect(summary!, `№ ${no}`).not.toMatch(/[A-Za-z]/);
    }
  });

  it("번역 API를 부르지 않는다 — 요약은 정적 규칙만 쓴다(유료 호출 0건)", () => {
    const src = readFileSync(new URL("./ukmtoDesk.ts", import.meta.url), "utf8");
    const start = src.indexOf("export function buildUkmtoKoDigest");
    const end = src.indexOf("export type UkmtoDeskRow");
    expect(start).toBeGreaterThan(0);
    const digestFn = src.slice(start, end);
    expect(digestFn).not.toMatch(/translate-text|useLocalizedTextMap|fetch\(|XMLHttpRequest/);
  });
});
