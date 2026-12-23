/**
 * 엠블럼(public/brand/emblem-symbol.svg, `npx tsx scripts/render-emblem-svg.tsx`로 굽는다)을
 * 어두운 바탕 위에 올린 PWA·파비콘 PNG.
 * Static PWA/favicon PNGs — avoids next/og ImageResponse prerender
 * failing on Windows OneDrive paths (Invalid URL in @vercel/og).
 *
 * Writes:
 * - src/app/icon.png (512) — App Router metadata convention
 * - src/app/apple-icon.png (180)
 * - public/brand/* — stable URLs for manifest
 */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

/** 엠블럼은 바깥 고리까지 한 변의 78%로 둔다. 마스크 아이콘(원형 자르기) 안전 영역 안이다. */
const EMBLEM_SCALE = 0.78;

async function make(size, out) {
  const root = path.join(__dirname, "..");
  const emblemSvg = fs.readFileSync(path.join(root, "public", "brand", "emblem-symbol.svg"));
  const emblemSize = Math.round(size * EMBLEM_SCALE);
  const emblem = await sharp(emblemSvg, { density: 384 }).resize(emblemSize, emblemSize).png().toBuffer();
  const bg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#05080f"/>
      <stop offset="100%" stop-color="#0a1220"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" fill="url(#bg)"/>
</svg>`;
  const offset = Math.round((size - emblemSize) / 2);
  await sharp(Buffer.from(bg))
    .composite([{ input: emblem, left: offset, top: offset }])
    .png()
    .toFile(out);
  console.log("[generate-app-icons]", out, `${size}x${size}`);
}

async function main() {
  const root = path.join(__dirname, "..");
  const appDir = path.join(root, "src", "app");
  const brandDir = path.join(root, "public", "brand");
  fs.mkdirSync(brandDir, { recursive: true });

  const icon512 = path.join(brandDir, "icon-512.png");
  const apple180 = path.join(brandDir, "apple-icon-180.png");
  await make(512, icon512);
  await make(180, apple180);

  fs.copyFileSync(icon512, path.join(appDir, "icon.png"));
  fs.copyFileSync(apple180, path.join(appDir, "apple-icon.png"));
  console.log("[generate-app-icons] copied → src/app/icon.png, apple-icon.png");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
