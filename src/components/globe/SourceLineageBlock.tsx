import {
  buildSourceLineage,
  formatLineageOffset,
  lineageClock,
  sourceLineageAttribution,
  sourceLineageEarliestLabel,
  sourceLineageFollowHeading,
  sourceLineageRelationLabel,
  sourceLineageSharedWordsLabel,
  sourceLineageSummary,
  sourceLineageTitle,
  sourceLineageUnknownHeading,
  sourceLineageUnknownNote,
  sourceLineageUnknownTimeLabel,
  type LineageArticleInput,
} from "@/lib/news/sourceLineage";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { stripRawUrls } from "@/lib/parchmentText";

/**
 * 사건 파일·속보 근거·공식 원문 묶음에 붙는 「보도 선후 관측」.
 *
 * 같은 사건 묶음 안 기사들을 공개 발행 시각(`at`)으로만 정렬해 최초 관측과 뒤에 이어진
 * 관측을 나란히 놓는다. 시각이 없는 기사는 「시각 미확인」으로 따로 두고 순서에서 뺀다.
 * 매체 사이의 작성 경로(베꼈다·복붙 등)를 단정하는 문구는 쓰지 않는다.
 */

const INK = "#141310";
const MUTED = "#5B4F3D";
const BODY = "#3A362E";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";

function TitleLine({
  entry,
  en,
}: {
  entry: LineageArticleInput & { title: string; url: string | null; source: string };
  en: boolean;
}) {
  void en;
  const href = safeHttpUrl(entry.url);
  const label = stripRawUrls(entry.title);
  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-0.5 line-clamp-2 block text-meta font-semibold leading-[1.5] underline decoration-1 underline-offset-2"
        style={{ color: INK }}
      >
        {label}
      </a>
    );
  }
  return (
    <p className="mt-0.5 line-clamp-2 text-meta font-semibold leading-[1.5]" style={{ color: INK }}>
      {label}
    </p>
  );
}

export function SourceLineageBlock({
  articles,
  en,
}: {
  articles: readonly LineageArticleInput[];
  en: boolean;
}) {
  if (articles.length === 0) return null;
  const lineage = buildSourceLineage(articles);
  if (lineage.observedCount === 0) return null;

  const earliest = lineage.earliest;
  const earliestHrefMeta = earliest?.labelEn || earliest?.label || null;

  return (
    <section
      aria-label={sourceLineageTitle(en)}
      data-source-lineage
      data-source-lineage-observed={lineage.observedCount}
      data-source-lineage-known={lineage.knownTimeCount}
      className="mt-4"
    >
      <div className="flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
        <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
          {sourceLineageTitle(en)}
        </h3>
        <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
          {en
            ? `${lineage.knownTimeCount} of ${lineage.observedCount} timed`
            : `${lineage.observedCount}건 중 ${lineage.knownTimeCount}건 시각 확인`}
        </span>
      </div>

      <p className="mt-1.5 text-meta leading-snug" style={{ color: MUTED }} data-source-lineage-summary>
        {sourceLineageSummary(lineage, en)}
      </p>

      {earliest ? (
        <div className="mt-2.5" data-source-lineage-earliest data-source-lineage-at={earliest.at ?? undefined}>
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro">
            <span
              className="shrink-0 border px-1 font-bold leading-none"
              style={{ borderColor: "rgba(20,19,16,0.45)", color: INK }}
              data-source-lineage-role="earliest"
            >
              {sourceLineageEarliestLabel(en)}
            </span>
            <time dateTime={new Date(earliest.at as number).toISOString()} className="tabular-nums font-semibold" style={{ color: INK }}>
              {lineageClock(earliest.at as number)} UTC
            </time>
            <span className="font-semibold" style={{ color: BODY }}>
              {earliest.source}
            </span>
            {earliestHrefMeta ? (
              <span className="rounded-sm px-1" style={{ background: "rgba(107,74,34,0.14)", color: MUTED }}>
                {en ? earliest.labelEn ?? earliest.label : earliest.label ?? earliest.labelEn}
              </span>
            ) : null}
          </p>
          <TitleLine
            entry={{ title: earliest.title, url: earliest.url, source: earliest.source, at: earliest.at }}
            en={en}
          />
        </div>
      ) : null}

      {lineage.followers.length > 0 ? (
        <div className="mt-2.5">
          <p className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: FAINT }}>
            {sourceLineageFollowHeading(en)}
          </p>
          <ol className="mt-1" data-source-lineage-followers>
            {lineage.followers.map((entry) => {
              const offset = formatLineageOffset(entry.deltaMs, en);
              const label = en ? entry.labelEn ?? entry.label : entry.label;
              return (
                <li
                  key={entry.id}
                  className="border-b py-1.5 last:border-b-0"
                  style={{ borderColor: RULE_ROW }}
                  data-source-lineage-follow
                  data-source-lineage-relation={entry.relation ?? undefined}
                >
                  <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro">
                    <span className="shrink-0 font-semibold tabular-nums" style={{ color: INK }}>
                      {offset ?? "—"}
                    </span>
                    <span className="shrink-0" style={{ color: MUTED }}>
                      {entry.relation ? sourceLineageRelationLabel(entry.relation, en) : ""}
                    </span>
                    <time
                      dateTime={entry.at != null ? new Date(entry.at).toISOString() : undefined}
                      className="shrink-0 tabular-nums"
                      style={{ color: FAINT }}
                    >
                      {entry.at != null ? `${lineageClock(entry.at)} UTC` : ""}
                    </time>
                    <span className="font-semibold" style={{ color: BODY }}>
                      {entry.source}
                    </span>
                    {label ? (
                      <span className="rounded-sm px-1" style={{ background: "rgba(107,74,34,0.14)", color: MUTED }}>
                        {label}
                      </span>
                    ) : null}
                  </p>
                  <TitleLine
                    entry={{ title: entry.title, url: entry.url, source: entry.source, at: entry.at }}
                    en={en}
                  />
                  {entry.sharedTitleTokens.length > 0 ? (
                    <p className="mt-0.5 text-micro leading-snug" style={{ color: FAINT }} data-source-lineage-shared>
                      {sourceLineageSharedWordsLabel(en)}: {entry.sharedTitleTokens.join(", ")}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}

      {lineage.unknownTime.length > 0 ? (
        <div className="mt-2.5" data-source-lineage-unknown>
          <p className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: FAINT }}>
            {sourceLineageUnknownHeading(en)}
          </p>
          <ul className="mt-1">
            {lineage.unknownTime.map((entry) => {
              const label = en ? entry.labelEn ?? entry.label : entry.label;
              return (
                <li
                  key={entry.id}
                  className="border-b py-1.5 last:border-b-0"
                  style={{ borderColor: RULE_ROW }}
                  data-source-lineage-unknown-item
                >
                  <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro">
                    <span
                      className="shrink-0 border px-1 font-bold leading-none"
                      style={{ borderColor: "rgba(107,74,34,0.4)", color: MUTED }}
                    >
                      {sourceLineageUnknownTimeLabel(en)}
                    </span>
                    <span className="font-semibold" style={{ color: BODY }}>
                      {entry.source}
                    </span>
                    {label ? (
                      <span className="rounded-sm px-1" style={{ background: "rgba(107,74,34,0.14)", color: MUTED }}>
                        {label}
                      </span>
                    ) : null}
                  </p>
                  <TitleLine
                    entry={{ title: entry.title, url: entry.url, source: entry.source, at: entry.at }}
                    en={en}
                  />
                </li>
              );
            })}
          </ul>
          <p className="mt-1 text-micro leading-snug" style={{ color: FAINT }}>
            {sourceLineageUnknownNote(en)}
          </p>
        </div>
      ) : null}

      <p
        className="mt-2 border-t pt-1.5 text-micro leading-relaxed"
        style={{ borderColor: RULE, color: FAINT, opacity: 0.85 }}
        data-source-lineage-attribution
      >
        {sourceLineageAttribution(en)}
      </p>
    </section>
  );
}
