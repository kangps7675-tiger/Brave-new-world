"use client";

import { useMemo } from "react";
import { linkEntry } from "@/data/koreaLinkMap";
import {
  buildKoreaBrief,
  type BriefDoc,
  type BriefNews,
  type BriefSection,
  type Implication,
} from "@/lib/insight/koreaBrief";
import type { CardEvidence } from "@/lib/insight/koreaCard";
import { EXPORT_CONTROL_CARD } from "@/lib/insight/koreaCard";
import { KoreaInsightCard } from "@/components/globe/KoreaInsightCard";
import { ExitLinks } from "@/components/nav/ExitLinks";
import { NAV_EXIT_GROUP_LABEL } from "@/lib/navExits";
import { RipplePanel } from "./RipplePanel";
import { useKoreaBriefData } from "./useKoreaBriefData";
import styles from "./KoreaBrief.module.css";

const fmtClock = (t: number) =>
  new Date(t).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });

/** 어떤 항목이든 확인처로 가는 링크를 단다. 새 탭에서 열리고 추적 정보를 넘기지 않는다. */
function SourceCta({ href, label = "원문 보기", ghost }: { href: string; label?: string; ghost?: boolean }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${styles.cta} ${ghost ? styles.ctaGhost : ""}`}
      data-source-cta
    >
      {label} <span aria-hidden="true">↗</span>
    </a>
  );
}

function NewsItem({ n, noThumb }: { n: BriefNews; noThumb?: boolean }) {
  const thumb = n.imageUrl && !noThumb ? n.imageUrl : undefined;
  return (
    <li className={`${styles.item} ${thumb ? "" : styles.itemNoThumb}`} data-brief-news>
      {thumb ? (
        <a href={n.link} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumb}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className={styles.thumb}
            onError={(e) => (e.currentTarget.style.display = "none")}
          />
        </a>
      ) : null}
      <div>
        <p className={styles.itemTitle}>{n.title}</p>
        <p className={styles.itemMeta}>
          {n.source} · <span className={styles.fresh}>{n.age}</span>
        </p>
        <SourceCta href={n.link} />
        <RipplePanel eventId={n.id} />
      </div>
    </li>
  );
}

function DocItem({ d }: { d: BriefDoc }) {
  return (
    <li className={`${styles.item} ${styles.itemNoThumb}`} data-brief-doc>
      <div>
        {d.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={d.photoUrl}
            alt={d.title}
            loading="lazy"
            className={styles.docPhoto}
            onError={(e) => (e.currentTarget.style.display = "none")}
          />
        ) : null}
        <p className={styles.itemTitle}>{d.title}</p>
        <p className={styles.itemMeta}>
          공식 문서 · {d.issuer} · {d.date} ·{" "}
          {d.past ? <span className={styles.pastTag}>과거 근거 · {d.age}</span> : <span className={styles.fresh}>{d.age}</span>}
        </p>
        <SourceCta href={d.link} label="발행처 원문 보기" />
        {d.fileUrl ? <SourceCta href={d.fileUrl} label="우리가 보관한 원본" ghost /> : null}
      </div>
    </li>
  );
}

function Refs({ ids }: { ids: string[] }) {
  return (
    <>
      {ids.map((id) => {
        const e = linkEntry(id);
        const s = e?.sources[0];
        if (!e || !s) return null;
        return (
          <a
            key={id}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.ref}
            title={`${e.labelKo} · ${s.name} · 확인 ${s.retrievedAt}`}
            data-source-cta
          >
            [{e.confidence === "verified" ? "공식" : "보도"} ↗]
          </a>
        );
      })}
    </>
  );
}

function EvidenceLine({ ev }: { ev: CardEvidence }) {
  return (
    <p className={styles.evidence}>
      근거 {ev.entries.length}건(공식 {ev.verified}·보도 {ev.secondary})
      {ev.oldestRetrievedAt ? ` · 가장 오래된 확인일 ${ev.oldestRetrievedAt}` : ""}
      {ev.stale.length > 0 ? (
        <span className={styles.stale}> · 확인 주기를 넘긴 근거 {ev.stale.length}건({ev.stale.map((e) => e.labelKo).join(", ")})</span>
      ) : null}
    </p>
  );
}

function InsightBlock({ imp, ev }: { imp: Implication; ev: CardEvidence | null }) {
  return (
    <div className={styles.insight} data-brief-insight={imp.id}>
      <h3 className={styles.insightTitle}>한국에 미치는 시사점 · {imp.title}</h3>
      {imp.facts.map((f) => (
        <p key={f.text} className={styles.sentence}>
          <span className={styles.tag}>사실</span>
          {f.text}
          <Refs ids={f.refs} />
        </p>
      ))}
      <div className={styles.pair}>
        <div className={styles.gain}>
          <span className={styles.pairLabel}>얻을 수 있는 것</span>
          <p className={styles.sentence}>
            <span className={`${styles.tag} ${styles.tagJudge}`}>판단 · 확신도 {imp.gain.confidence}</span>
            {imp.gain.text}
            <Refs ids={imp.gain.refs} />
          </p>
        </div>
        <div className={styles.risk}>
          <span className={styles.pairLabel}>잃을 수 있는 것</span>
          <p className={styles.sentence}>
            <span className={`${styles.tag} ${styles.tagJudge}`}>판단 · 확신도 {imp.risk.confidence}</span>
            {imp.risk.text}
            <Refs ids={imp.risk.refs} />
          </p>
        </div>
      </div>
      <p className={styles.watch}>
        <strong>지켜볼 신호</strong> · {imp.watch}
      </p>
      {ev ? <EvidenceLine ev={ev} /> : null}
    </div>
  );
}

function Section({ s, num }: { s: BriefSection; num: number }) {
  const heroIdx = s.news.findIndex((n) => Boolean(n.imageUrl));
  const hero = heroIdx >= 0 ? s.news[heroIdx] : null;
  return (
    <section id={s.id} className={styles.section} data-brief-section={s.id}>
      <div className={styles.sectionHead}>
        <span className={styles.num}>{num}</span>
        <h2 className={styles.sectionTitle}>{s.title}</h2>
        <span className={styles.sectionSub}>{s.subtitle}</span>
      </div>
      {hero ? (
        <figure className={styles.hero} data-brief-hero>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={hero.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.parentElement!.style.display = "none")} />
          <figcaption>{hero.source} · {hero.title} <span>(기사 대표 사진, 현장 사진으로 확인된 것은 아닙니다)</span></figcaption>
        </figure>
      ) : null}
      <div className={styles.cols}>
        <div>
          <h3 className={styles.h3}>최근 72시간 소식</h3>
          {s.news.length > 0 ? (
            <ul className={styles.list}>{s.news.map((n, i) => <NewsItem key={n.id} n={n} noThumb={i === heroIdx} />)}</ul>
          ) : (
            <p className={styles.quiet} data-brief-quiet>최근 72시간 안에 새 소식이 없습니다. 옛 기사로 채우지 않았습니다.</p>
          )}
          {s.docs.length > 0 ? (
            <>
              <h3 className={styles.h3} style={{ marginTop: 14 }}>관련 공식 문서(과거 사례 포함)</h3>
              <ul className={styles.list}>{s.docs.map((d) => <DocItem key={d.id} d={d} />)}</ul>
            </>
          ) : null}
        </div>
        <div>
          {s.implication ? (
            <InsightBlock imp={s.implication} ev={s.evidence} />
          ) : (
            <p className={styles.quiet}>새 소식이 있을 때만 이 전선의 한국 시사점을 보여 드립니다.</p>
          )}
        </div>
      </div>
    </section>
  );
}

export function KoreaBrief() {
  const data = useKoreaBriefData();
  const brief = useMemo(
    () => buildKoreaBrief({ news: data.news, docs: data.docs, now: data.now }),
    [data.news, data.docs, data.now],
  );
  const rows = useMemo(
    () => [
      { id: "economy", label: "경제 · 수출통제·제재", short: "경제", line: EXPORT_CONTROL_CARD.exposure[0]?.text ?? "" },
      ...brief.sections.map((s) => ({
        id: s.id,
        label: s.title,
        short: s.title.replace(/ 전선$/, ""),
        line: s.news.length ? `새 소식 ${s.news.length}건 — ${s.news[0].title}${s.implication ? ` ▸ 한국에는: ${s.implication.title}` : ""}` : "최근 72시간 새 소식 없음",
      })),
      {
        id: "diplomacy",
        label: "외교·공식 문서",
        short: "외교·공식 문서",
        line: brief.diplomacy.docs.length ? `공식 문서 ${brief.diplomacy.docs.length}건 — ${brief.diplomacy.docs[0]!.title}` : "받아 둔 공식 문서 없음",
      },
    ],
    [brief],
  );
  const failedParts = [data.failed.news ? "뉴스" : null, data.failed.docs ? "공식 문서" : null].filter(Boolean);

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        {/* 이 화면은 어디서 와도 스스로 나갈 문이 없었다 — 지구본과 랜딩(나가기)으로 가는 출구를 먼저 둔다 */}
        <nav className={styles.exitNav} aria-label={NAV_EXIT_GROUP_LABEL.korea.ko}>
          <ExitLinks screen="korea" lang="ko" linkClassName={styles.exitLink} />
        </nav>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>한국 시사점 브리핑</h1>
            <p className={styles.lead}>
              각 전선과 국제분쟁 뉴스, 외교 문서를 모아 한국에 무엇이 달라지는지를 함께 읽습니다. 모든 항목에는 확인할 수 있는 원문 링크가 붙어 있고,
              뉴스는 72시간 안의 것만 보이고, 관보·공식 문서는 연관 근거라서 과거 사례도 날짜와 함께 보여 줍니다.
            </p>
          </div>
          <div className={styles.status}>
            <span data-brief-updated>
              {data.fetchedAt ? `마지막 갱신 ${fmtClock(data.fetchedAt)} · 5분마다 자동` : data.loading ? "불러오는 중…" : "아직 받지 못했습니다"}
            </span>
            <button type="button" className={styles.btn} onClick={data.refresh} disabled={data.loading}>
              지금 새로고침
            </button>
          </div>
        </header>

        {failedParts.length > 0 ? (
          <p className={styles.notice} role="status" data-brief-failed>
            {failedParts.join("·")}을(를) 이번에 받지 못했습니다. 아래 내용은 마지막으로 받은 시점 기준이며, 새 소식이 빠져 있을 수 있습니다.
          </p>
        ) : null}

        {/* 1층 결론: 분야별 한 줄 요약. 번호는 아래 본문 제목의 번호와 같다 */}
        <section className={styles.summary} aria-label="먼저 결론만" data-brief-summary>
          <h2 className={styles.summaryTitle}>먼저 결론만 — 분야별 한 줄</h2>
          <ol className={styles.summaryList}>
            {rows.map((r, i) => (
              <li key={r.id}>
                <a href={`#${r.id}`} className={styles.summaryRow}>
                  <span className={styles.num}>{i + 1}</span>
                  <span>
                    <strong>{r.label}</strong> · {r.line}
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </section>
        <nav className={styles.tabs} aria-label="분야 책갈피">
          {rows.map((r, i) => (
            <a key={r.id} href={`#${r.id}`} className={styles.tab}>
              {i + 1} {r.short}
            </a>
          ))}
        </nav>

        {/* 2층 본문 */}
        <section id="economy" className={styles.section} data-brief-section="economy">
          <div className={styles.sectionHead}>
            <span className={styles.num}>1</span>
            <h2 className={styles.sectionTitle}>경제 · 수출통제·제재</h2>
            <span className={styles.sectionSub}>한국이 얼마나 걸려 있고 무엇이 달라지나</span>
          </div>
          <KoreaInsightCard card={EXPORT_CONTROL_CARD} defaultOpen />
        </section>

        {brief.cross ? (
          <section className={styles.cross} data-brief-cross>
            <InsightBlock imp={brief.cross.implication} ev={brief.cross.evidence} />
          </section>
        ) : null}

        {brief.sections.map((s, i) => <Section key={s.id} s={s} num={i + 2} />)}

        <section id="diplomacy" className={styles.section} data-brief-section="diplomacy">
          <div className={styles.sectionHead}>
            <span className={styles.num}>{brief.sections.length + 2}</span>
            <h2 className={styles.sectionTitle}>외교·공식 문서</h2>
            <span className={styles.sectionSub}>공동성명·회담 요약·성명 (최근 것 먼저, 과거 사례 포함)</span>
          </div>
          <div className={styles.cols}>
            <div>
              {brief.diplomacy.docs.length > 0 ? (
                <ul className={styles.list}>{brief.diplomacy.docs.map((d) => <DocItem key={d.id} d={d} />)}</ul>
              ) : (
                <p className={styles.quiet} data-brief-quiet>받아 둔 공식 문서가 없습니다.</p>
              )}
            </div>
            <div>
              {brief.diplomacy.implication ? (
                <InsightBlock imp={brief.diplomacy.implication} ev={brief.diplomacy.evidence} />
              ) : (
                <p className={styles.quiet}>새 문서가 있을 때만 시사점을 보여 드립니다.</p>
              )}
            </div>
          </div>
        </section>

        <p className={styles.footer}>
          이 화면의 시사점은 우리의 해석이며 검수 전입니다. 사실은 출처 링크가 달린 것만 적고, 확인하지 못한 것은 그렇다고 적었습니다. 기사 사진은 그 기사의 대표 사진이며
          현장 사진으로 확인된 것이 아닙니다. 오래돼서 뺀 기사 {brief.droppedStale}건(공식 문서는 과거 근거로 남겼습니다). 정책을 권하는 글이 아닙니다.
        </p>
      </div>
    </main>
  );
}
