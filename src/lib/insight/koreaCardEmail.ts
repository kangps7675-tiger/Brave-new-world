import type { KoreaCard, Sentence } from "./koreaCard";

/**
 * 한국 시점 인사이트 카드를 메일 본문(텍스트·HTML)으로 바꾼다 — 순수 함수만 둔다(워커·테스트 공용, 앱 별칭(@/) import 금지).
 * 화면 카드와 같은 규칙을 그대로 따른다: 문장마다 사실·판단·가정 표시, 판단에는 확신도, 사실에는 공식/보도 출처,
 * 맨 끝에 근거 현황과 가장 오래된 확인일, 확인 못 한 것은 그렇다고 적는다. 정책을 권하지 않는다.
 * 한국어만 지원한다(영문 카드가 없다).
 */

export type EmailRef = { confidence: "verified" | "secondary"; sourceName: string; url: string; retrievedAt: string };

export type EmailEvidence = { total: number; verified: number; secondary: number; oldestRetrievedAt: string | null };

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const TAG_COLOR: Record<Sentence["tag"], string> = { 사실: "#244a2d", 판단: "#6b4408", 가정: "#5c4020" };

export function renderKoreaCardEmail(
  card: KoreaCard,
  resolve: (id: string) => EmailRef | null,
  evidence: EmailEvidence,
): { text: string; html: string } {
  const text: string[] = [];
  const html: string[] = [];

  const label = (s: Sentence): string =>
    s.tag === "판단" ? `판단 · 확신도 ${s.confidence}` : s.tag;

  const refsText = (s: Sentence): string => {
    if (!("refs" in s)) return "";
    const parts = s.refs.map((id) => resolve(id)).filter((r): r is EmailRef => Boolean(r));
    return parts.map((r) => ` [${r.confidence === "verified" ? "공식" : "보도"}: ${r.url}]`).join("");
  };
  const refsHtml = (s: Sentence): string => {
    if (!("refs" in s)) return "";
    return s.refs
      .map((id) => resolve(id))
      .filter((r): r is EmailRef => Boolean(r))
      .map(
        (r) =>
          ` <a href="${esc(r.url)}" style="color:#666;font-size:12px" title="${esc(r.sourceName)} · 확인 ${esc(r.retrievedAt)}">[${r.confidence === "verified" ? "공식" : "보도"}]</a>`,
      )
      .join("");
  };

  const line = (s: Sentence) => {
    text.push(`- (${label(s)}) ${s.text}${refsText(s)}`);
    html.push(
      `<p style="margin:6px 0;line-height:1.5"><span style="font-size:12px;font-weight:600;color:${TAG_COLOR[s.tag]}">${esc(label(s))}</span> ${esc(s.text)}${refsHtml(s)}</p>`,
    );
  };
  const head = (t: string) => {
    text.push("", t);
    html.push(`<h3 style="font-size:14px;margin:16px 0 4px">${esc(t)}</h3>`);
  };

  text.push(`■ 한국 시점 · ${card.title}`, "(우리의 해석 · 검수 전)", card.lead);
  html.push(
    `<h2 style="font-size:16px;margin:18px 0 2px">한국 시점 · ${esc(card.title)}</h2>`,
    `<p style="color:#8a5a12;font-size:12px;margin:0 0 6px">우리의 해석 · 검수 전</p>`,
    `<p style="color:#555;font-size:13px;line-height:1.5">${esc(card.lead)}</p>`,
  );

  head("1. 한국이 얼마나 걸려 있나");
  card.exposure.forEach(line);
  head("2. 최근 한국 기업에 직접 닿은 일");
  card.recent.forEach(line);
  head("3. 한국이 얻을 수 있는 것과 잃을 수 있는 것");
  for (const t of card.tradeoffs) {
    text.push(`· ${t.title}`);
    html.push(`<p style="margin:10px 0 2px;font-weight:600;font-size:13px">${esc(t.title)}</p>`);
    text.push("  얻을 수 있는 것");
    html.push(`<p style="margin:2px 0;font-size:12px;color:#244a2d">얻을 수 있는 것</p>`);
    line(t.gain);
    text.push("  잃을 수 있는 것");
    html.push(`<p style="margin:2px 0;font-size:12px;color:#8a2a1a">잃을 수 있는 것</p>`);
    line(t.risk);
  }
  head("4. 이 카드가 깔고 있는 가정");
  card.assumptions.forEach(line);
  head("5. 앞으로 지켜볼 신호");
  for (const g of card.signals) {
    text.push(`- ${g.text} (확인처: ${g.where})`);
    html.push(`<p style="margin:6px 0;line-height:1.5">${esc(g.text)} <span style="color:#666;font-size:12px">확인처: ${esc(g.where)}</span></p>`);
  }

  const foot =
    `근거 ${evidence.total}건 — 공식 출처 ${evidence.verified}건, 보도·민간 자료 ${evidence.secondary}건` +
    (evidence.oldestRetrievedAt ? `. 가장 오래된 확인일 ${evidence.oldestRetrievedAt}` : "") +
    ". 값에 없는 내용은 쓰지 않았고, 확인하지 못한 것은 그렇다고 적었습니다. 정책을 권하는 글이 아닙니다.";
  text.push("", foot);
  html.push(`<p style="color:#888;font-size:12px;line-height:1.5;border-top:1px solid #ddd;padding-top:6px">${esc(foot)}</p>`);

  return { text: text.join("\n"), html: html.join("") };
}
