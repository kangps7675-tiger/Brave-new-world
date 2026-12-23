import type { CountryBrief } from "../countryBrief/types";
import { esc } from "../emailLinkCard";
import { a } from "../emailTheme";

/**
 * 「내 나라에 닿는 것」 — 매일 아침 메일에 구독자가 사는 나라의 시사점을 한 칸으로 싣는다.
 * 순수 함수만 둔다(워커·테스트 공용, 앱 별칭(@/) import 금지).
 *
 * 재료는 지구본·웹과 같은 것 하나다 — `/api/country-brief`가 돌려주는 나라별 규칙 엔진 결과.
 * 메일에서는 화면보다 짧게 줄인다. 갈래마다 이유 한 줄과 링크 두 개까지만.
 *  - 없는 문서는 지어내지 않는다. 자국 발표가 적으면 그 사실을 그대로 적는다(brief.ownDocs.note).
 *  - 싣는 갈래가 없으면 null — 빈 칸을 만들지 않는다.
 */

/** 메일에 싣는 갈래·링크 수 */
export const AXES_SHOWN = 3;
export const NEWS_PER_AXIS = 2;
export const DOCS_PER_AXIS = 1;

export type CountrySectionLang = "ko" | "en";

export type CountrySectionOptions = {
  lang: CountrySectionLang;
  /** 사이트 주소 — 지구본의 「내 나라」 칸으로 가는 링크 */
  publicBase: string;
};

function httpUrl(raw: string | null | undefined): string | null {
  return typeof raw === "string" && /^https?:\/\//i.test(raw) ? raw : null;
}

/**
 * 나라 하나의 시사점을 메일 한 칸으로 만든다.
 * 실을 갈래가 없으면 null — 빈 머리말만 남기지 않는다.
 */
export function renderCountryImpactSection(
  brief: CountryBrief,
  opts: CountrySectionOptions,
): { text: string; html: string } | null {
  const lang = opts.lang;
  const ko = lang === "ko";
  const active = brief.axes.filter((axis) => axis.active && (axis.news.length > 0 || axis.docs.length > 0)).slice(0, AXES_SHOWN);
  if (active.length === 0) return null;

  const name = brief.countryName || brief.country;
  const title = ko ? `내 나라에 닿는 것 · ${name}` : `What reaches ${name}`;
  const headline = brief.headline?.trim();
  const base = opts.publicBase.replace(/\/+$/, "");
  const mapUrl = `${base}/`;

  const text: string[] = [`■ ${title}`];
  const html: string[] = [`<h2 ${a("h2")}>${esc(title)}</h2>`];
  if (headline) {
    text.push(headline);
    html.push(`<p ${a("lead")}>${esc(headline)}</p>`);
  }

  for (const axis of active) {
    text.push("", `▶ ${axis.title}`);
    html.push(`<h3 ${a("h3")}>${esc(axis.title)}</h3>`);
    if (axis.why) {
      text.push(`  ${axis.why}`);
      html.push(`<p ${a("note")}>${esc(axis.why)}</p>`);
    }
    for (const news of axis.news.slice(0, NEWS_PER_AXIS)) {
      const link = httpUrl(news.link);
      const meta = [news.source, news.age].filter(Boolean).join(" · ");
      text.push(`- ${news.title}${meta ? ` (${meta})` : ""}${link ? `\n  ${link}` : ""}`);
      html.push(
        link
          ? `<p ${a("line")}><a href="${esc(link)}" ${a("srcLink")}>${esc(news.title)}</a>${meta ? ` <span ${a("where")}>${esc(meta)}</span>` : ""}</p>`
          : `<p ${a("line")}>${esc(news.title)}${meta ? ` <span ${a("where")}>${esc(meta)}</span>` : ""}</p>`,
      );
    }
    for (const doc of axis.docs.slice(0, DOCS_PER_AXIS)) {
      const link = httpUrl(doc.link);
      const meta = [doc.issuer, doc.date].filter(Boolean).join(" · ");
      const label = ko ? "공식 문서" : "Official document";
      text.push(`- [${label}] ${doc.title}${meta ? ` (${meta})` : ""}${link ? `\n  ${link}` : ""}`);
      html.push(
        `<p ${a("line")}><span ${a("badge")}>${esc(label)}</span>${
          link ? `<a href="${esc(link)}" ${a("srcLink")}>${esc(doc.title)}</a>` : esc(doc.title)
        }${meta ? ` <span ${a("where")}>${esc(meta)}</span>` : ""}</p>`,
      );
    }
    if (axis.watch?.trim()) {
      text.push(`  ${ko ? "지켜볼 것" : "Watch"}: ${axis.watch.trim()}`);
      html.push(
        `<p ${a("watch")}><span ${a("watchLabel")}>${ko ? "지켜볼 것" : "Watch"}</span> ${esc(axis.watch.trim())}</p>`,
      );
    }
  }

  if (brief.ownDocs?.note) {
    text.push("", brief.ownDocs.note);
    html.push(`<p ${a("note")}>${esc(brief.ownDocs.note)}</p>`);
  }

  const more = ko ? "지구본에서 내 나라 칸 열기" : "Open your country panel on the globe";
  text.push("", `${more}: ${mapUrl}`);
  html.push(
    `<p ${a("line")}><a href="${esc(mapUrl)}" ${a("cardCta")}>${esc(more)} →</a></p>`,
  );

  return { text: text.join("\n"), html: html.join("") };
}

/** 이 구독자가 사는 나라의 시사점을 싣는가 — 한국은 메일 본문 자체가 한국 시사점이라 따로 싣지 않는다 */
export function needsCountrySection(countryCode: string | null | undefined): boolean {
  return Boolean(countryCode) && countryCode !== "KR";
}
