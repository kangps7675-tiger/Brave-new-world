/**
 * OG 공유 카드(1200×630)를 HTML/CSS로 그려 Playwright로 캡처한다.
 *
 * 배경 `scripts/brand/og-bg.png`(1344×756) 위에 왼쪽에 타이틀·부제·확인 상태 칩·태그라인,
 * 좌상단에 `public/brand/emblem-full.png`를 얹는다. 글꼴은 저장소 안의 woff/woff2만 쓴다.
 *
 * 실행:
 *   node scripts/generate-og-card.mjs
 *   node scripts/generate-og-card.mjs --preview /tmp/og.png
 */
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const template = path.join(__dirname, "brand", "og-card.html");
const outDefault = path.join(root, "public", "brand", "og-1200x630.png");

async function main() {
  const i = process.argv.indexOf("--preview");
  const out = i > -1 && process.argv[i + 1] ? path.resolve(process.argv[i + 1]) : outDefault;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
    });
    await page.goto(pathToFileURL(template).href, { waitUntil: "load" });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.images].map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => {}))),
      );
    });

    const metrics = await page.evaluate(() => {
      const box = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
      };
      return {
        title: box(".title"),
        ko: box(".ko"),
        en: box(".en"),
        chips: box(".chips"),
        foot: box(".foot"),
        tagline: box(".tagline"),
        fonts: [...document.fonts].map((f) => `${f.family}:${f.status}`),
      };
    });
    console.log(JSON.stringify(metrics, null, 2));

    await page.locator("#card").screenshot({ path: out, type: "png" });
    console.log("[generate-og-card]", out);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
