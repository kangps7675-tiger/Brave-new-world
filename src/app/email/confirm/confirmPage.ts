import { escapeHtml } from "@/lib/emailDigest";
import { prefersKorean } from "@/lib/emailGeo";

/**
 * 확인 화면(GET /email/confirm) — 메일의 확인 링크를 열면 먼저 보이는 쪽지다.
 *
 * 링크를 여는 것만으로는 확인하지 않는다. 메일 앱·보안 스캐너가 링크를 미리 열어도(prefetch)
 * 토큰이 소비되지 않고, 이 화면의 버튼을 눌러 POST /email/confirm 이 왔을 때만 워커에 넘긴다.
 * JavaScript 없이도 동작하는 순수 <form method="post">다.
 *
 * 디자인은 src/app/email/done/page.tsx 와 같은 다크 터미널 머리띠(#02040A) + 라이트 카드다.
 */

export type ConfirmPageLang = "ko" | "en";

type Copy = {
  tag: string;
  eyebrow: string;
  title: string;
  body: string;
  button: string;
  note: string;
  docTitle: string;
};

const COPY: Record<ConfirmPageLang, Copy> = {
  ko: {
    tag: "매일 아침 브리핑",
    eyebrow: "이메일 구독",
    title: "구독을 확인해 주세요",
    body: "아래 버튼을 누르면 확인이 끝납니다. 고르신 메일을 한 통씩 바로 보내 드립니다.",
    button: "구독 확인하기 →",
    note: "메일 앱이 이 링크를 미리 열어도 확인되지 않습니다. 이 버튼을 눌렀을 때만 확인됩니다.",
    docTitle: "이메일 확인 · CrossCheckGlobe",
  },
  en: {
    tag: "Daily briefing",
    eyebrow: "Email subscription",
    title: "Confirm your subscription",
    body: "Press the button below to finish confirming. What you picked is sent to you right away, one email at a time.",
    button: "Confirm subscription →",
    note: "If your mail app opened this link early, nothing is confirmed yet. It is confirmed only when you press this button.",
    docTitle: "Confirm email · CrossCheckGlobe",
  },
};

export function confirmPageLang(request: Request, url: URL): ConfirmPageLang {
  const picked = url.searchParams.get("lang");
  if (picked === "ko" || picked === "en") return picked;
  const accept = request.headers.get("accept-language");
  if (!accept) return "ko";
  return prefersKorean(accept) ? "ko" : "en";
}

const CSS =
  "*{box-sizing:border-box}" +
  "body{margin:0;background:#EEF2F7;color:#0F172A;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',Roboto,Helvetica,Arial,sans-serif;-webkit-text-size-adjust:100%}" +
  "main{min-height:70dvh;display:flex;flex-direction:column;justify-content:center;padding:56px 16px}" +
  ".card{width:100%;max-width:576px;margin:0 auto;overflow:hidden;border:1px solid #E2E8F0;border-radius:6px;background:#FFFFFF}" +
  ".head{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:12px 20px;border-bottom:1px solid #334155;background:#02040A;color:#F8FAFC;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:1.45;letter-spacing:.12em;text-transform:uppercase}" +
  ".badge{border:1px solid #334155;padding:2px 6px;font-weight:700}" +
  ".slashes{color:#22D3EE}" +
  ".brief{color:#F59E0B;font-weight:700;letter-spacing:.14em}" +
  ".tag{margin-left:auto;color:#94A3B8;font-size:11px;letter-spacing:.04em;text-transform:none}" +
  ".body{padding:20px 20px 24px}" +
  ".eyebrow{margin:0;color:#B45309;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}" +
  "h1{margin:4px 0 0;color:#0F172A;font-size:24px;line-height:1.3;font-weight:700}" +
  ".lead{margin:10px 0 0;color:#334155;font-size:14px;line-height:1.55}" +
  "form{margin:24px 0 0}" +
  "button{display:inline-flex;align-items:center;border:1px solid #F59E0B;border-radius:4px;background:#02040A;color:#F8FAFC;padding:10px 16px;font:inherit;font-size:14px;font-weight:700;line-height:1.4;cursor:pointer}" +
  "button:hover{background:#0B1220}" +
  "button:focus-visible{outline:2px solid #F59E0B;outline-offset:2px}" +
  ".note{margin:16px 0 0;color:#64748B;font-size:13px;line-height:1.5}" +
  ".rule{margin:24px 0 0;padding-top:12px;border-top:1px solid #E2E8F0;color:#64748B;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;letter-spacing:.14em;text-transform:uppercase}" +
  ".rule strong{color:#0F172A}" +
  ".out{margin:16px auto 0;width:100%;max-width:576px;padding:0 4px;color:#64748B;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;letter-spacing:.12em;text-transform:uppercase}" +
  "@media (min-width:640px){main{padding:56px 24px}.body{padding:24px 28px 32px}h1{font-size:27px}}";

export function renderEmailConfirmPage(input: { token: string; cats?: string; lang: ConfirmPageLang }): string {
  const c = COPY[input.lang];
  const catsField = input.cats
    ? `<input type="hidden" name="cats" value="${escapeHtml(input.cats)}">`
    : "";
  return (
    `<!doctype html><html lang="${input.lang}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta name="referrer" content="no-referrer">` +
    `<meta name="robots" content="noindex, nofollow">` +
    `<title>${escapeHtml(c.docTitle)}</title>` +
    `<style>${CSS}</style></head>` +
    `<body><main>` +
    `<div class="card">` +
    `<div class="head">` +
    `<span class="badge">CROSSCHECKGLOBE</span>` +
    `<span class="slashes" aria-hidden="true">//</span>` +
    `<span class="brief">MORNING BRIEF</span>` +
    `<span class="tag">${escapeHtml(c.tag)}</span>` +
    `</div>` +
    `<div class="body">` +
    `<p class="eyebrow">${escapeHtml(c.eyebrow)}</p>` +
    `<h1>${escapeHtml(c.title)}</h1>` +
    `<p class="lead">${escapeHtml(c.body)}</p>` +
    `<form method="post" action="/email/confirm">` +
    `<input type="hidden" name="token" value="${escapeHtml(input.token)}">` +
    catsField +
    `<button type="submit">${escapeHtml(c.button)}</button>` +
    `</form>` +
    `<p class="note">${escapeHtml(c.note)}</p>` +
    `<p class="rule"><strong>CrossCheckGlobe</strong> · 매일 아침 한 통</p>` +
    `</div></div>` +
    `<p class="out">CrossCheckGlobe · 매일 아침 한 통</p>` +
    `</main></body></html>`
  );
}
