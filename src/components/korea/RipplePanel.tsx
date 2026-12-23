"use client";

import { linkEntry } from "@/data/koreaLinkMap";
import { lensLabel, rippleRefs, type RippleDraft, type RippleLens } from "@/lib/insight/koreaRipple";
import { useRipple } from "./useRipple";
import styles from "./KoreaBrief.module.css";

function Refs({ ids }: { ids: string[] }) {
  return (
    <>
      {ids.map((id) => {
        const e = linkEntry(id);
        const s = e?.sources[0];
        if (!e || !s) return null;
        return (
          <a key={id} href={s.url} target="_blank" rel="noopener noreferrer" className={styles.ref} title={`${e.labelKo} · ${s.name} · 확인 ${s.retrievedAt}`} data-source-cta>
            [{e.confidence === "verified" ? "공식" : "보도"} ↗]
          </a>
        );
      })}
    </>
  );
}

function Lens({ lens }: { lens: RippleLens }) {
  return (
    <div className={styles.lens} data-ripple-lens={lens.kind}>
      <h4 className={styles.lensTitle}>{lensLabel(lens.kind)}</h4>
      {lens.premise ? (
        <p className={styles.sentence}>
          <span className={`${styles.tag} ${styles.tagAssume}`}>가정</span>
          {lens.premise}
        </p>
      ) : null}
      {lens.facts.map((f) => (
        <p key={f.text} className={styles.sentence}>
          <span className={styles.tag}>사실</span>
          {f.text}
          <Refs ids={f.refs} />
        </p>
      ))}
      {lens.gain || lens.risk ? (
        <div className={styles.pair}>
          {lens.gain ? (
            <div className={styles.gain}>
              <span className={styles.pairLabel}>얻을 수 있는 것</span>
              <p className={styles.sentence}>
                <span className={`${styles.tag} ${styles.tagJudge}`}>판단 · 확신도 {lens.gain.confidence}</span>
                {lens.gain.text}
                <Refs ids={lens.gain.refs} />
              </p>
            </div>
          ) : null}
          {lens.risk ? (
            <div className={styles.risk}>
              <span className={styles.pairLabel}>잃을 수 있는 것</span>
              <p className={styles.sentence}>
                <span className={`${styles.tag} ${styles.tagJudge}`}>판단 · 확신도 {lens.risk.confidence}</span>
                {lens.risk.text}
                <Refs ids={lens.risk.refs} />
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
      {lens.watch ? (
        <p className={styles.watch}>
          <strong>지켜볼 신호</strong> · {lens.watch}
        </p>
      ) : null}
    </div>
  );
}

function Draft({ draft }: { draft: RippleDraft }) {
  const refs = rippleRefs(draft);
  return (
    <>
      <div className={styles.lenses}>
        {draft.lenses.map((l) => (
          <Lens key={l.kind} lens={l} />
        ))}
      </div>
      <p className={styles.evidence}>
        AI 초안 · 검수 전 · 근거 {refs.length}건 인용
        {draft.dropped.count > 0 ? ` · 근거를 확인하지 못해 버린 문장 ${draft.dropped.count}개` : ""}
      </p>
    </>
  );
}

const REASON: Record<string, string> = {
  capped: "지금은 초안을 더 만들 수 없습니다(시간당 상한). 잠시 뒤 다시 눌러 주세요.",
  "no-draft": "근거로 확인되는 파장 문장이 없어 초안을 만들지 않았습니다.",
  "llm-failed": "초안을 만드는 중 오류가 났습니다. 다시 눌러 주세요.",
  "not-found": "이 사건은 최근 72시간 목록에서 빠져 초안을 만들 수 없습니다.",
  "rate-limited": "요청이 많습니다. 잠시 뒤 다시 눌러 주세요.",
  network: "네트워크 오류입니다. 다시 눌러 주세요.",
};

/** 사건 하나의 외교·경제 파장(한국 관점). 열 때 처음 한 번 초안을 받아 온다 */
export function RipplePanel({ eventId }: { eventId: string }) {
  const { state, load } = useRipple(eventId);
  return (
    <details
      className={styles.ripple}
      data-ripple={eventId}
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open) load();
      }}
    >
      <summary className={styles.rippleSummary}>이 사건의 외교·경제 파장 (한국 관점)</summary>
      <div className={styles.rippleBody}>
        {state.phase === "loading" ? <p className={styles.quiet}>근거 목록과 대조하며 초안을 만드는 중…</p> : null}
        {state.phase === "disabled" ? (
          <p className={styles.quiet} data-ripple-disabled>
            사건별 파장 초안은 아직 켜지지 않았습니다. 이 전선 전체에 해당하는 시사점은 오른쪽(또는 아래) 상자에서 볼 수 있습니다.
          </p>
        ) : null}
        {state.phase === "unavailable" ? (
          <p className={styles.quiet}>
            {REASON[state.reason] ?? "초안을 만들 수 없습니다."}{" "}
            <button type="button" className={styles.btn} onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); load(); }}>
              다시 시도
            </button>
          </p>
        ) : null}
        {state.phase === "ok" ? <Draft draft={state.draft} /> : null}
      </div>
    </details>
  );
}
