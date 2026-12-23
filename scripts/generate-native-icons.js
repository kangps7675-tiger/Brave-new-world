/**
 * 스토어 앱(Capacitor) 아이콘·스플래시·알림 아이콘을 만든다.
 * 웹 아이콘(scripts/generate-app-icons.js)과 같은 엠블럼(public/brand/emblem-symbol.svg)을 해상도별로 다시 얹는다.
 * 512px 웹 아이콘을 키우면 앱스토어 1024px 아이콘이 흐려지기 때문이다.
 *
 * 쓰는 곳:
 * - android/app/src/main/res/mipmap-*        런처 아이콘(일반·둥근·적응형 전경·단색)
 * - android/app/src/main/res/drawable-*      알림 아이콘(흰 원, 투명 배경) · 스플래시
 * - ios/App/App/Assets.xcassets              앱 아이콘 1024 · 스플래시 2732
 *
 * 실행: npm run icons:native
 */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..");
const RES = path.join(ROOT, "android", "app", "src", "main", "res");
const XCASSETS = path.join(ROOT, "ios", "App", "App", "Assets.xcassets");

const BG = "#05080f";

/** 웹 아이콘과 같은 엠블럼 SVG(`npx tsx scripts/render-emblem-svg.tsx`로 굽는다). */
const EMBLEM_SVG = fs.readFileSync(path.join(ROOT, "public", "brand", "emblem-symbol.svg"));

/** 한 변 대비 엠블럼 크기. 둥근 마스크와 적응형 아이콘의 안전 영역을 각각 맞춘다. */
const SCALE_SQUARE = 0.78;
const SCALE_ROUND = 0.7;
/** 적응형 전경: 108dp 중 가운데 72dp 원만 보인다(0.667). 그 안에 바깥 고리가 들어가게 둔다. */
const SCALE_ADAPTIVE = 0.62;
const SCALE_SPLASH = 0.3;

function bgSvg(w, h, rounded = false) {
  const shape = rounded
    ? `<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 2}" fill="url(#bg)"/>`
    : `<rect width="${w}" height="${h}" fill="url(#bg)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#05080f"/><stop offset="100%" stop-color="#0a1220"/>
    </linearGradient></defs>${shape}</svg>`;
}

async function emblemPng(px) {
  return sharp(EMBLEM_SVG, { density: 384 }).resize(px, px).png().toBuffer();
}

/** 엠블럼을 가운데 얹은 PNG. background가 false면 투명 바탕. */
async function emblemImage(w, h, scale, { background = true, rounded = false, flatten = false } = {}) {
  const px = Math.round(Math.min(w, h) * scale);
  const base = background
    ? sharp(Buffer.from(bgSvg(w, h, rounded)))
    : sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  let img = base.composite([
    { input: await emblemPng(px), left: Math.round((w - px) / 2), top: Math.round((h - px) / 2) },
  ]);
  if (flatten) img = sharp(await img.png().toBuffer()).flatten({ background: BG });
  return img.png({ compressionLevel: 9 });
}

async function save(img, out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await img.toFile(out);
}

/** 엠블럼 선의 알파만 남긴 흰색 PNG(Android 테마 아이콘). */
async function emblemMonochrome(size, scale) {
  const px = Math.round(size * scale);
  const alpha = await sharp(await emblemPng(px)).extractChannel("alpha").toBuffer();
  const white = await sharp({
    create: { width: px, height: px, channels: 3, background: "#ffffff" },
  })
    .joinChannel(alpha)
    .png()
    .toBuffer();
  const off = Math.round((size - px) / 2);
  return sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: white, left: off, top: off }])
    .png({ compressionLevel: 9 });
}

const DENSITIES = {
  mdpi: 1,
  hdpi: 1.5,
  xhdpi: 2,
  xxhdpi: 3,
  xxxhdpi: 4,
};

async function android() {
  for (const [name, d] of Object.entries(DENSITIES)) {
    const launcher = Math.round(48 * d);
    const adaptive = Math.round(108 * d);
    const notif = Math.round(24 * d);
    const dir = path.join(RES, `mipmap-${name}`);

    await save(await emblemImage(launcher, launcher, SCALE_SQUARE), path.join(dir, "ic_launcher.png"));
    await save(
      await emblemImage(launcher, launcher, SCALE_ROUND, { rounded: true }),
      path.join(dir, "ic_launcher_round.png"),
    );
    await save(
      await emblemImage(adaptive, adaptive, SCALE_ADAPTIVE, { background: false }),
      path.join(dir, "ic_launcher_foreground.png"),
    );
    await save(
      sharp(Buffer.from(bgSvg(adaptive, adaptive))).png({ compressionLevel: 9 }),
      path.join(dir, "ic_launcher_background.png"),
    );
    // Android 13 테마 아이콘(단색): 엠블럼 선을 흰색으로. 색은 시스템이 입힌다.
    await save(await emblemMonochrome(adaptive, SCALE_ADAPTIVE), path.join(dir, "ic_launcher_monochrome.png"));
    // 알림 아이콘: 안드로이드는 알파 채널만 쓰고 24dp라 선이 뭉개진다. 궤도 고리와 가운데 점만 남긴다.
    await save(
      sharp(
        Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${notif}" height="${notif}">
        <circle cx="${notif / 2}" cy="${notif / 2}" r="${notif * 0.38}" fill="none" stroke="#ffffff" stroke-width="${notif * 0.1}"/>
        <circle cx="${notif / 2}" cy="${notif / 2}" r="${notif * 0.16}" fill="#ffffff"/>
      </svg>`),
      ).png({ compressionLevel: 9 }),
      path.join(RES, `drawable-${name}`, "ic_stat_notify.png"),
    );
  }

  // 스플래시(Android 11 이하. 12 이상은 시스템이 런처 아이콘과 배경색으로 그린다)
  const splashSizes = {
    "drawable": [480, 320],
    "drawable-land-mdpi": [480, 320],
    "drawable-land-hdpi": [800, 480],
    "drawable-land-xhdpi": [1280, 720],
    "drawable-land-xxhdpi": [1600, 960],
    "drawable-land-xxxhdpi": [1920, 1280],
    "drawable-port-mdpi": [320, 480],
    "drawable-port-hdpi": [480, 800],
    "drawable-port-xhdpi": [720, 1280],
    "drawable-port-xxhdpi": [960, 1600],
    "drawable-port-xxxhdpi": [1280, 1920],
  };
  for (const [dir, [w, h]] of Object.entries(splashSizes)) {
    await save(await splashImage(w, h), path.join(RES, dir, "splash.png"));
  }
}

/** 단색 바탕 가운데 엠블럼. 바탕은 아이콘 그라데이션 끝색과 같은 BG다. */
async function splashImage(w, h) {
  const px = Math.round(Math.min(w, h) * SCALE_SPLASH);
  return sharp({ create: { width: w, height: h, channels: 3, background: BG } })
    .composite([
      { input: await emblemPng(px), left: Math.round((w - px) / 2), top: Math.round((h - px) / 2) },
    ])
    .png({ compressionLevel: 9 });
}

async function ios() {
  // 앱스토어 아이콘은 투명도가 없어야 한다.
  await save(
    await emblemImage(1024, 1024, SCALE_SQUARE, { flatten: true }),
    path.join(XCASSETS, "AppIcon.appiconset", "AppIcon-512@2x.png"),
  );
  const splashDir = path.join(XCASSETS, "Splash.imageset");
  for (const name of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) {
    await save(await splashImage(2732, 2732), path.join(splashDir, name));
  }
}

async function main() {
  await android();
  await ios();
  console.log("[generate-native-icons] android/res · ios/Assets.xcassets 갱신");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
