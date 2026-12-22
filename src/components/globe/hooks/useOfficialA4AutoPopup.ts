"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import {
  A4_AUTO_POPUP_COOLDOWN_MS,
  A4_AUTO_POPUP_FRESH_ON_CONNECT_MS,
  A4_AUTO_POPUP_MAX_AGE_MS,
  A4_AUTO_POPUP_MAX_PER_SESSION,
  A4_AUTO_POPUP_POLL_MS,
  claimA4AutoPopup,
  collectA4AutoPopupCandidates,
  isA4CandidateFreshEnough,
  type A4AutoPopupCandidate,
} from "@/lib/officialDocs/a4AutoPopup";
import { setA4AutoPopupOpen } from "@/lib/officialDocs/a4AutoPopupGate";
import type { OfficialRecord } from "@/lib/officialRecords";

/**
 * 공식 원문 A4 자동 팝업 컨트롤러 — 데스크톱 지구본 화면 전용.
 *
 *  - 군사 하드 급보(국방부·군 사령부 발표)와 비군사 고영향 정부 1차 원문을
 *    같은 A4 양식(`OfficialRecordA4Modal`)으로 한 번에 한 건씩 띄운다.
 *  - 모바일(`mobileBlocked || isPhoneUi`)에서는 폴링·트리거·렌더를 모두 하지 않는다(#1067 원칙).
 *  - 이미 본 문서(ID·원문 주소) 재노출 금지 · 한 건 닫은 뒤 쿨다운 · 접속당 최대 건수.
 *  - 다른 양피지가 떠 있거나(`suspended`) A4가 열려 있는 동안은 다음 건을 열지 않는다.
 *
 * 첫 응답에 이미 있던 원문은 기준선으로만 쓰고, 접속 직전 45분 안에 난 급보만 예외로 연다
 * (신속속보 양피지의 "방금 난 속보" 규칙과 같은 결). 그 뒤 폴링에서 새로 나타난 원문만 띄운다.
 */

export type UseOfficialA4AutoPopupOptions = {
  /** 다른 양피지·게이트·랜딩 막·심층 보고 등이 떠 있어 지금은 열 수 없다 */
  suspended: boolean;
  /** 모바일·터치·좁은 화면 — 절대 트리거하지 않는다 */
  mobileBlocked: boolean;
  /** 폰 셸(MobileHomeView) — 절대 트리거하지 않는다 */
  isPhoneUi: boolean;
  /**
   * 첫 진입 「무엇을 볼까요?」가 떠 있는 중. 이 동안 처음 보이는 원문은 기준선으로만 두고
   * 대기줄에 넣지 않는다 — 안내를 닫은 직후 옛 원문 A4가 우르르 튀어나오지 않게 한다.
   */
  onboardingActive?: boolean;
};

export type UseOfficialA4AutoPopupResult = {
  /** 지금 띄울 A4 레코드 한 건. 없으면 null */
  record: OfficialRecord | null;
  dismiss: () => void;
};

type PopupSources = {
  records: OfficialRecord[];
  docs: PolledDoc[];
  complete: boolean;
};

async function fetchPopupSources(): Promise<PopupSources> {
  const [recordsRes, docsRes] = await Promise.allSettled([
    fetch("/api/official-records?tier=1", { headers: { Accept: "application/json" } }),
    fetch("/api/official-docs?days=2&limit=250", { headers: { Accept: "application/json" } }),
  ]);

  let records: OfficialRecord[] = [];
  let docs: PolledDoc[] = [];
  let recordsOk = false;
  let docsOk = false;

  if (recordsRes.status === "fulfilled" && recordsRes.value.ok) {
    try {
      const json = (await recordsRes.value.json()) as { ok?: boolean; records?: OfficialRecord[] };
      if (json.ok !== false && Array.isArray(json.records)) {
        records = json.records;
        recordsOk = true;
      }
    } catch {
      /* 응답이 JSON이 아니면 이번 차례는 건너뛴다 */
    }
  }
  if (docsRes.status === "fulfilled" && docsRes.value.ok) {
    try {
      const json = (await docsRes.value.json()) as { docs?: PolledDoc[] };
      if (Array.isArray(json.docs)) {
        docs = json.docs;
        docsOk = true;
      }
    } catch {
      /* 위와 같다 */
    }
  }
  return { records, docs, complete: recordsOk && docsOk };
}

function popupOrder(a: A4AutoPopupCandidate, b: A4AutoPopupCandidate): number {
  if (a.kind !== b.kind) return a.kind === "military-hard" ? -1 : 1;
  const at = Number.isFinite(a.publishedAtMs) ? a.publishedAtMs : 0;
  const bt = Number.isFinite(b.publishedAtMs) ? b.publishedAtMs : 0;
  return bt - at;
}

export function useOfficialA4AutoPopup({
  suspended,
  mobileBlocked,
  isPhoneUi,
  onboardingActive = false,
}: UseOfficialA4AutoPopupOptions): UseOfficialA4AutoPopupResult {
  const blocked = mobileBlocked || isPhoneUi;
  const onboardingActiveRef = useRef(onboardingActive);
  onboardingActiveRef.current = onboardingActive;
  const [record, setRecord] = useState<OfficialRecord | null>(null);
  const [queueTick, setQueueTick] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const baselineRef = useRef<Set<string> | null>(null);
  const queueRef = useRef<A4AutoPopupCandidate[]>([]);
  const shownCountRef = useRef(0);

  /** 모바일로 바뀌면 이미 서 있던 A4 팝업도 즉시 내린다 */
  useEffect(() => {
    if (!blocked) return;
    queueRef.current = [];
    setRecord(null);
    setA4AutoPopupOpen(false);
  }, [blocked]);

  /** 언마운트되면 공유 표지를 내려 신속속보 양피지가 막히지 않게 한다 */
  useEffect(() => () => setA4AutoPopupOpen(false), []);

  /** 원문 두 갈래를 3분마다 다시 받아 새로 도착·새로 난 급보만 골라 대기줄에 넣는다 */
  useEffect(() => {
    if (blocked) return undefined;
    let alive = true;
    const poll = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const { records, docs, complete } = await fetchPopupSources();
      if (!alive || !complete) return;
      const now = Date.now();
      const candidates = collectA4AutoPopupCandidates({ records, docs });
      let baseline = baselineRef.current;
      const fresh: A4AutoPopupCandidate[] = [];
      const onboarding = onboardingActiveRef.current;
      if (!baseline) {
        // 첫 응답은 기준선 — 접속 전부터 있던 원문은 다시 띄우지 않는다
        baseline = new Set(candidates.map((c) => c.key));
        baselineRef.current = baseline;
        if (!onboarding) {
          for (const c of candidates) {
            if (isA4CandidateFreshEnough(c, now, A4_AUTO_POPUP_FRESH_ON_CONNECT_MS)) fresh.push(c);
          }
        }
      } else {
        for (const c of candidates) {
          if (baseline.has(c.key)) continue;
          baseline.add(c.key);
          // 첫 진입 안내가 떠 있는 동안 들어온 원문은 폭주로 열지 않고 기준선에만 넣는다
          if (onboarding) continue;
          if (isA4CandidateFreshEnough(c, now, A4_AUTO_POPUP_MAX_AGE_MS, { allowUndated: true })) fresh.push(c);
        }
      }
      if (fresh.length === 0) return;
      queueRef.current.push(...fresh);
      queueRef.current.sort(popupOrder);
      setQueueTick((t) => t + 1);
    };
    void poll();
    const timer = window.setInterval(() => void poll(), A4_AUTO_POPUP_POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [blocked]);

  /** 쿨다운이 끝나면 다시 판단하게 깨운다 */
  useEffect(() => {
    if (cooldownUntil <= 0) return undefined;
    const ms = cooldownUntil - Date.now();
    if (ms <= 0) {
      setCooldownUntil(0);
      return undefined;
    }
    const timer = window.setTimeout(() => setCooldownUntil(0), ms + 25);
    return () => window.clearTimeout(timer);
  }, [cooldownUntil]);

  /** 대기줄에서 한 건만 꺼내 연다 — 이미 본 ID·URL은 claim에서 걸러진다 */
  useEffect(() => {
    if (blocked || record || suspended) return;
    if (shownCountRef.current >= A4_AUTO_POPUP_MAX_PER_SESSION) return;
    if (cooldownUntil > Date.now()) return;
    while (queueRef.current.length > 0) {
      const next = queueRef.current.shift()!;
      if (!claimA4AutoPopup(next.key)) continue;
      shownCountRef.current += 1;
      setA4AutoPopupOpen(true);
      setRecord(next.record);
      break;
    }
  }, [blocked, record, suspended, cooldownUntil, queueTick]);

  const dismiss = useCallback(() => {
    setRecord(null);
    setA4AutoPopupOpen(false);
    setCooldownUntil(Date.now() + A4_AUTO_POPUP_COOLDOWN_MS);
  }, []);

  return { record: blocked ? null : record, dismiss };
}
