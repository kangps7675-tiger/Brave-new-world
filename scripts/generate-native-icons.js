/**
 * 스토어 앱(Capacitor) 아이콘·스플래시·알림 아이콘을 만든다.
 * 웹 아이콘(scripts/generate-app-icons.js)과 같은 지구 그림을 해상도별로 다시 그린다.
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

const BG = "#02040a";

function defs(size) {
  const blur = Math.max(2, Math.round(size / 40));
  return `<defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#02040a"/>
      <stop offset="55%" stop-color="#0a1830"/>
      <stop offset="100%" stop-color="#061018"/>
    </linearGradient>
    <radialGradient id="globe" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#45f3ff"/>
      <stop offset="28%" stop-color="#0ea5e9"/>
      <stop offset="62%" stop-color="#0c4a6e"/>
      <stop offset="100%" stop-color="#02040a"/>
    </radialGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="${blur}" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>`;
}

/** 지구 하나. scale = 지름 / 한 변 */
function globe(size, scale) {
  const r = (size * scale) / 2;
  return `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="url(#globe)" filter="url(#glow)"/>`;
}

function svg(size, body, { background = true, rounded = false } = {}) {
  const bg = background
    ? rounded
      ? `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="url(#bg)"/>`
      : `<rect width="${size}" height="${size}" fill="url(#bg)"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${defs(size)}${bg}${body}</svg>`;
}

async function png(svgText, out, opts = {}) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  let img = sharp(Buffer.from(svgText));
  if (opts.flatten) img = img.flatten({ background: BG });
  await img.png({ compressionLevel: 9 }).toFile(out);
}

/** 웹 아이콘과 같은 비율(지름 = 한 변의 62.5%) */
const ICON_SCALE = 0.625;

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

    await png(svg(launcher, globe(launcher, ICON_SCALE)), path.join(dir, "ic_launcher.png"));
    await png(
      svg(launcher, globe(launcher, ICON_SCALE), { rounded: true }),
      path.join(dir, "ic_launcher_round.png"),
    );
    // 적응형 아이콘: 108dp 캔버스 중 가운데 72dp 지름 원만 항상 보인다. 지구는 그 안에 들어가게 둔다.
    await png(
      svg(adaptive, globe(adaptive, 0.42), { background: false }),
      path.join(dir, "ic_launcher_foreground.png"),
    );
    await png(
      svg(adaptive, `<rect width="${adaptive}" height="${adaptive}" fill="url(#bg)"/>`, {
        background: false,
      }),
      path.join(dir, "ic_launcher_background.png"),
    );
    // Android 13 테마 아이콘(단색): 흰 원. 색은 시스템이 입힌다.
    await png(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${adaptive}" height="${adaptive}"><circle cx="${adaptive / 2}" cy="${adaptive / 2}" r="${adaptive * 0.21}" fill="#ffffff"/></svg>`,
      path.join(dir, "ic_launcher_monochrome.png"),
    );
    // 알림 아이콘: 흰 원 테두리 + 안쪽 점. 안드로이드는 알파 채널만 쓴다.
    await png(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${notif}" height="${notif}">
        <circle cx="${notif / 2}" cy="${notif / 2}" r="${notif * 0.38}" fill="none" stroke="#ffffff" stroke-width="${notif * 0.1}"/>
        <circle cx="${notif / 2}" cy="${notif / 2}" r="${notif * 0.16}" fill="#ffffff"/>
      </svg>`,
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
    await png(splashSvg(w, h), path.join(RES, dir, "splash.png"), { flatten: true });
  }
}

function splashSvg(w, h) {
  const s = Math.min(w, h);
  const d = s * 0.22;
  const blur = Math.max(2, Math.round(d / 18));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs>
      <radialGradient id="globe" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#45f3ff"/>
        <stop offset="28%" stop-color="#0ea5e9"/>
        <stop offset="62%" stop-color="#0c4a6e"/>
        <stop offset="100%" stop-color="#02040a"/>
      </radialGradient>
      <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="${blur}" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <rect width="${w}" height="${h}" fill="${BG}"/>
    <circle cx="${w / 2}" cy="${h / 2}" r="${d / 2}" fill="url(#globe)" filter="url(#glow)"/>
  </svg>`;
}

async function ios() {
  // 앱스토어 아이콘은 투명도가 없어야 한다.
  await png(
    svg(1024, globe(1024, ICON_SCALE)),
    path.join(XCASSETS, "AppIcon.appiconset", "AppIcon-512@2x.png"),
    { flatten: true },
  );
  const splashDir = path.join(XCASSETS, "Splash.imageset");
  for (const name of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) {
    await png(splashSvg(2732, 2732), path.join(splashDir, name), { flatten: true });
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
