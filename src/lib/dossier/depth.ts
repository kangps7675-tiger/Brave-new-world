/**
 * 양피지 사건 파일을 어디까지 펼칠지 — 단신 카드와 심층 검증 보고서를 가른다.
 *
 * 카니우 형식의 6칸 검증표는 "교차 확인이 붙은 굵직한 사안"을 위한 자리다.
 * 방금 뜬 단신(한 매체뿐이거나, 발언·논평 위주이거나, 현장 피해가 아직 확인되지 않은 소식)에
 * 그 표를 억지로 채우면 빈칸이 늘고, 없는 근거를 끌어다 붙이게 된다. 그래서 갈래를 나눈다.
 *
 * 심층으로 여는 경우는 넷뿐이다.
 *  1. 독립 매체 두 곳 이상이 같은 사건을 보도했다 (교차 확인)
 *  2. 정부·기구가 낸 공식 문서가 붙었다 (발언 메모가 아닌 것)
 *  3. 실제로 일어난 공격·피격·나포·사상 같은 현장 사건이다
 *  4. 발효 중인 항행경보나 위성 열원이 같은 자리에 붙었다 (물리 신호)
 *
 * 그 밖은 단신이다. 단신 카드는 핵심 한 줄과 원문 출처만 남긴다.
 * 이 파일은 순수 함수만 둔다(React·네트워크 없음).
 */

import type { StackItem } from "@/lib/incidentStack/build";
import type { FlashVerdictInfo } from "@/lib/news/flashVerdict";
import type { DossierSignalSet } from "@/lib/dossierSignals";
import type { OfficialDocMeta } from "@/data/officialDocs";
import { partyStatementOf } from "@/lib/officialDocs/partyStatements";
import { flashMatchText } from "@/lib/news/matchText";

export type DossierDepth = "flash" | "deep";

/** 심층으로 연 이유 / 단신으로 둔 이유의 이름 */
export type DossierDepthBasis = "cross" | "official" | "physical" | "warning" | "one-source";

export type DossierDepthInfo = {
  depth: DossierDepth;
  /** 왜 이 갈래인가 — 화면에 한 줄로 쓴다 */
  why: { ko: string; en: string };
  /** 판정에 쓴 단서 이름들 */
  basis: DossierDepthBasis[];
};

/**
 * 실제로 일어난 일을 말하는 말 — 공격·피격·나포·사상.
 * " threatens ", " could ", " plans " 같은 예고·전망은 여기 넣지 않는다. 그건 단신이다.
 */
const ACTION_RE =
  /\b(airstrikes?|strikes?|struck|attack(?:s|ed|ing)?|hit(?:s)?|shelled|shelling|bombed|bombard(?:ed|ment)?|killed|wounded|casualt(?:y|ies)|explosion|blast|seized|seizes|boarded|hijacked|captured|shot down|intercepted|downed)\b|공습|피격|공격받|공격|폭격|포격|미사일|사망|부상|폭발|파괴|나포|억류|피랍|격추|요격/i;

/** 아직 일어나지 않은 일을 말하는 표지 */
const THREAT_RE =
  /\b(threaten\w*|warns?|warned|vows?|vowed|pledges?|could|would|may|might|plans?|planning|ready to|set to|expected to|prepares?|considering)\b|경고|위협|예고|계획|준비|가능성|전망/i;

/**
 * 현장에서 실제로 일어난 일인가.
 * 문장 하나라도 "예고 없이 일어난 일"을 말하면 참이다. 문장 안에 예고 표지가 함께 있으면 그 문장은 세지 않는다
 * ("이란은 공격할 수 있다고 경고했다"는 공격이 아니다).
 */
export function hasPhysicalAction(text: string): boolean {
  const sentences = text
    .split(/[.!?。]\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return sentences.some((sentence) => ACTION_RE.test(sentence) && !THREAT_RE.test(sentence));
}

export type DossierDepthArgs = {
  item: StackItem;
  verdict: Pick<FlashVerdictInfo, "verdict" | "independentCount" | "sources" | "partyOnly">;
  /** 이 사건에 붙은 정부 1차 문서 */
  officialDocs?: readonly OfficialDocMeta[];
  /** 워커가 모은 문서 중 이 사건에 붙은 것의 수(발언 메모가 아닌 것) */
  collectedDocs?: number;
  /** 지구본이 이미 받아 둔 주변 신호 — 없으면 null */
  signals?: DossierSignalSet | null;
};

/** 이 사건을 단신 카드로 보낼지, 심층 검증표로 열지 정한다. */
export function dossierDepthFor(args: DossierDepthArgs): DossierDepthInfo {
  const { item, verdict } = args;
  const docs = args.officialDocs ?? [];
  const signals = args.signals ?? null;
  const text = flashMatchText(item);

  const basis: DossierDepthBasis[] = [];
  const linesKo: string[] = [];
  const linesEn: string[] = [];

  if (verdict.independentCount >= 2) {
    basis.push("cross");
    linesKo.push(`독립 매체 ${verdict.independentCount}곳이 같은 사건을 보도했습니다.`);
    linesEn.push(`${verdict.independentCount} independent outlets carried the same event.`);
  }

  // 교전국·당사자(러시아 국방부·IRGC·후티 등) 성명은 「공식 문서」라도 그쪽 주장일 뿐이다 — 단신의 partyOnly 문구로 남기고
  // 이것만으로 검증표(심층)를 열지 않는다. 독립 교차 보도·물리 신호가 붙어야 연다.
  const firmDoc = docs.find((doc) => doc.weight !== "remarks" && partyStatementOf({ url: doc.sourceUrl }) === null);
  const collected = (args.collectedDocs ?? 0) > 0;
  if (firmDoc || collected) {
    basis.push("official");
    linesKo.push("정부·기구가 낸 공식 문서가 붙었습니다.");
    linesEn.push("An official document is attached.");
  }

  if (hasPhysicalAction(text)) {
    basis.push("physical");
    linesKo.push("현장에서 실제로 일어난 공격·피해가 보도됐습니다.");
    linesEn.push("The report describes an attack or damage that happened.");
  }

  if (signals?.navarea && signals.navarea.length > 0) {
    basis.push("warning");
    linesKo.push("같은 해역에 발효 중인 항행경보가 있습니다.");
    linesEn.push("A navigational warning is in force in the same waters.");
  }

  if (signals?.heat && signals.heat.count > 0 && !basis.includes("warning")) {
    basis.push("warning");
    linesKo.push("같은 자리에서 위성 열원이 잡혔습니다.");
    linesEn.push("A satellite heat detection sits at the same place.");
  }

  if (basis.length > 0) {
    return {
      depth: "deep",
      basis,
      why: { ko: linesKo.join(" "), en: linesEn.join(" ") },
    };
  }

  // 단신 — 왜 표를 열지 않는지 한 줄로 밝힌다
  const one = verdict.independentCount;
  const source = verdict.sources[0];
  const whyKo =
    one === 0
      ? verdict.partyOnly
        ? "당사자·국영 발표만 있습니다. 독립 매체 교차 보도나 현장 확인이 붙으면 검증표를 엽니다."
        : "아직 독립 매체 보도가 없습니다. 교차 보도나 현장 확인이 붙으면 검증표를 엽니다."
      : `독립 매체 ${one}곳${source ? `(${source})` : ""}만 보도했습니다. 교차 보도나 현장 확인이 붙으면 검증표를 엽니다.`;
  const whyEn =
    one === 0
      ? verdict.partyOnly
        ? "Only a party or state outlet has spoken. The cross-check table opens when an independent report or on-site evidence arrives."
        : "No independent report yet. The cross-check table opens when one arrives."
      : `Only one outlet${source ? ` (${source})` : ""} has carried it. The cross-check table opens when another report or on-site evidence arrives.`;

  return {
    depth: "flash",
    basis: ["one-source"],
    why: { ko: whyKo, en: whyEn },
  };
}
