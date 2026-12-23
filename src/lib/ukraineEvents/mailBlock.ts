import { a } from "../emailTheme";
import { esc } from "../emailLinkCard";
import {
  UKRAINE_EVENT_PERIODS,
  ukraineEventImagePath,
  ukraineEventText,
  type UkraineEventSummary,
} from "./summary";

/**
 * 전장·분쟁 분야 심층 보고서 메일에 붙는 우크라이나 사건 지도 한 덩어리.
 * 지도는 하루·7일·누적 순서로 쌓고, 숫자 문단은 지도 아래에 둔다.
 * 이미지는 사이트의 `/api/ukraine-event-maps/*.png`를 가리킨다(`publicBase` 기준 절대 주소).
 */
export function ukraineEventMailBlock(
  summary: UkraineEventSummary,
  options: { lang: "ko" | "en"; publicBase: string },
): { html: string; text: string } {
  const base = options.publicBase.replace(/\/+$/, "");
  const t = ukraineEventText(summary, options.lang);
  const order = [...UKRAINE_EVENT_PERIODS].reverse();

  const images = order
    .map(
      (period) =>
        `<p ${a("quiet")}>${esc(t.captions[period])}</p>` +
        `<img src="${esc(`${base}${ukraineEventImagePath(period)}`)}" alt="${esc(t.alt[period])}" width="560" ${a("mapImg")}>`,
    )
    .join("");

  const html =
    `<h2 ${a("h2")}>${esc(t.heading)}</h2>` +
    `<p ${a("line")}>${esc(t.lead)}</p>` +
    images +
    t.paragraphs.map((line) => `<p ${a("line")}>${esc(line)}</p>`).join("") +
    `<p ${a("srcMeta")}>${esc(t.credit)}</p>`;

  const text = [
    t.heading,
    t.lead,
    ...order.map((period) => `${t.captions[period]}: ${base}${ukraineEventImagePath(period)}`),
    ...t.paragraphs,
    t.credit,
    "",
  ].join("\n");

  return { html, text };
}
