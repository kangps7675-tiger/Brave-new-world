/**
 * 긴급공시·무기수출 시안 Flash 감시 — 첫 기준선 뒤 새로 들어온 것만 울린다.
 *
 *  - 미 상장사 긴급공시(SEC EDGAR 8-K·6-K) 한 건
 *  - 미 해외 무기수출 공고(미 국방부 DSCA 대외군사판매) 한 건
 *
 * 첫 응답은 기준선이다(아무것도 울리지 않는다). 기준선이 빈 목록이면 아직 데이터가 없는 것으로
 * 보고 다음 응답을 기준선으로 잡는다 — 부팅 직후의 빈 응답이 뒤따르는 정상 목록을 «새 공시»로
 * 오인하지 않게. 한 번의 확인에서 여러 건이 새로 들어오면 드문 쪽인 DSCA FMS를 먼저 한 건,
 * 없으면 가장 새 SEC 공시 한 건만 세운다(배너는 하나이고, 나머지는 본 목록에서 볼 수 있다).
 * 공시가 안 바뀐 확인에서는 아무 일도 없다.
 */

import { pushFlashAlert, type FlashAlert } from "@/lib/flashAlert";
import { dscaFmsToOfficialRecord, secFilingToOfficialRecord } from "@/lib/filingA4";
import { formatUsdCompact, type DscaFmsItem } from "@/lib/dscaFms";
import { secItemLabel, type SecFilingItem } from "@/lib/secFilings";

export const FILING_ALERT_SOURCE_SEC = "SEC EDGAR";
export const FILING_ALERT_SOURCE_DSCA = "DSCA · Federal Register";

let secBaseline: Set<string> | null = null;
let dscaBaseline: Set<string> | null = null;

/** 긴급공시 배너 제목 — 예: "LMT corporate filing · Results" */
export function secFilingAlertTitle(item: SecFilingItem): string {
  const material = item.items.filter((code) => code !== "9.01");
  const chosen = (material.length > 0 ? material : item.items).slice(0, 2);
  const what =
    chosen.length > 0 ? chosen.map((code) => secItemLabel(code, true)).join(" · ") : "Exhibit filing";
  return `${item.ticker} corporate filing · ${what}`;
}

/** 무기수출 공고 배너 제목 — 예: "Australia arms sales notice · Tomahawk Capability Development · $300M" */
export function dscaFmsAlertTitle(item: DscaFmsItem): string {
  const country = item.country || item.purchaser || "DSCA";
  const what =
    item.system ||
    (item.kind === "sensitivity" ? "Sensitivity of technology update" : "Arms sales notification");
  const value = formatUsdCompact(item.valueUsd);
  return `${country} arms sales notice · ${what}${value ? ` · ${value}` : ""}`;
}

export type FilingWatchSnapshot = {
  /** null이면 이번 확인에서 SEC 응답을 못 받았다는 뜻 — 기준선을 건드리지 않는다 */
  sec: readonly SecFilingItem[] | null;
  /** null이면 DSCA 응답을 못 받았다는 뜻 */
  dsca: readonly DscaFmsItem[] | null;
};

/**
 * 화면이 받은 공시·FMS 목록을 알린다. 새 항목이 있으면 시안 Flash 알림을 세우고 그 알림을 돌려준다.
 * `now`는 테스트용 주입 자리.
 */
export function noteFilingSnapshot(
  snapshot: FilingWatchSnapshot,
  now: number = Date.now(),
): FlashAlert | null {
  let pushed: FlashAlert | null = null;

  // DSCA FMS — 자주 오지 않으므로 먼저 본다
  if (snapshot.dsca) {
    const ids = new Set(snapshot.dsca.map((item) => item.id));
    if (dscaBaseline === null) {
      if (ids.size > 0) dscaBaseline = ids;
    } else {
      const fresh = snapshot.dsca.find((item) => !dscaBaseline!.has(item.id));
      dscaBaseline = ids;
      if (fresh) {
        pushed = pushFlashAlert(
          {
            kind: "breaking",
            title: dscaFmsAlertTitle(fresh),
            text: [fresh.purchaser, fresh.title, fresh.transmittalNo, fresh.documentNumber]
              .filter(Boolean)
              .join(" "),
            source: FILING_ALERT_SOURCE_DSCA,
            category: "filing",
            url: fresh.sourceUrl,
            officialRecord: dscaFmsToOfficialRecord(fresh),
          },
          now,
        );
      }
    }
  }

  // SEC 8-K / 6-K — 이번 확인에서 이미 시안 알림을 세웠으면 삼킨다(기준선은 갱신한다)
  if (snapshot.sec) {
    const ids = new Set(snapshot.sec.map((item) => item.id));
    if (secBaseline === null) {
      if (ids.size > 0) secBaseline = ids;
    } else {
      const fresh = snapshot.sec.find((item) => !secBaseline!.has(item.id));
      secBaseline = ids;
      if (fresh && !pushed) {
        pushed = pushFlashAlert(
          {
            kind: "breaking",
            title: secFilingAlertTitle(fresh),
            text: [
              fresh.company,
              fresh.ticker,
              fresh.form,
              fresh.items.join(" "),
              fresh.filingDate,
            ]
              .filter(Boolean)
              .join(" "),
            source: FILING_ALERT_SOURCE_SEC,
            category: "filing",
            url: fresh.documentUrl,
            officialRecord: secFilingToOfficialRecord(fresh),
          },
          now,
        );
      }
    }
  }

  return pushed;
}

/** 테스트 전용 */
export function resetFilingWatch(): void {
  secBaseline = null;
  dscaBaseline = null;
}
