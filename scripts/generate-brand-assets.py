#!/usr/bin/env python3
"""CrossCheckGlobe 브랜드 자산(엠블럼·아이콘·파비콘·스플래시)을 한 번에 굽는다.

2026-12-24 새 원형 엠블럼(`CROSSCHECKGLOBE / OPEN-SOURCE TERMINAL`)으로 갈아탄 뒤의
단일 생성기다. 예전에는 `scripts/render-emblem-svg.tsx` → `emblem-symbol.svg` →
`generate-app-icons.js` / `generate-native-icons.js`(sharp)로 나뉘어 있었는데,
마스터가 래스터(`ccg-emblem-new.png`, 1024px)로 바뀌어 Pillow 하나로 합쳤다.

구조:
- 마스터(저장소에 커밋): `public/brand/emblem-full.png` (1024, 원형 알파 크롭),
  `public/brand/emblem-mark.png` (512, 가운데 지구본·궤도·크로스헤어만 원형 크롭).
- 이 스크립트가 마스터에서 아래를 굽는다.
  - 웹/PWA: `public/brand/icon-512.png`, `apple-icon-180.png`, `src/app/icon.png`,
    `src/app/apple-icon.png`, `src/app/favicon.ico`(16·32·48)
  - Android: `android/app/src/main/res/mipmap-*/ic_launcher*.png`,
    `drawable-*/ic_stat_notify.png`, `drawable*/splash.png`
  - iOS: `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`,
    `Splash.imageset/splash-2732x2732*.png`

실행:
  python3 scripts/generate-brand-assets.py
  python3 scripts/generate-brand-assets.py --master downloads/ccg-emblem-new.png   # 마스터부터 다시 굽기
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
BRAND = ROOT / "public" / "brand"
APP = ROOT / "src" / "app"
ANDROID_RES = ROOT / "android" / "app" / "src" / "main" / "res"
IOS_ASSETS = ROOT / "ios" / "App" / "App" / "Assets.xcassets"

BG_TOP = (5, 8, 15)  # #05080f
BG_BOTTOM = (10, 18, 32)  # #0a1220
SPLASH_BG = (5, 8, 15)  # #05080f

# 마스터(1024) 위 원형 크롭 반지름 — 바깥 고리(반지름 ≈ 436)보다 조금 넓게 둔다.
FULL_RADIUS = 507
# 가운데 표식(지구본 + 위성 궤도 + 크로스헤어)만 남기는 크롭 반지름 — 바깥 글자 고리(r≈330~) 전에서 자른다.
MARK_RADIUS = 215
MARK_BOX = 430  # 2 * MARK_RADIUS

# 한 변 대비 엠블럼 크기 (기존 앱 아이콘·스플래시 비율 유지)
SCALE_SQUARE = 0.78
SCALE_ROUND = 0.70
# 적응형 전경: 108dp 중 가운데 72dp 원만 보인다. 그 안에 엠블럼 원이 들어가게 둔다.
SCALE_ADAPTIVE = 0.62
SCALE_SPLASH = 0.30

DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

SPLASH_SIZES = {
    "drawable": (480, 320),
    "drawable-land-mdpi": (480, 320),
    "drawable-land-hdpi": (800, 480),
    "drawable-land-xhdpi": (1280, 720),
    "drawable-land-xxhdpi": (1600, 960),
    "drawable-land-xxxhdpi": (1920, 1280),
    "drawable-port-mdpi": (320, 480),
    "drawable-port-hdpi": (480, 800),
    "drawable-port-xhdpi": (720, 1280),
    "drawable-port-xxhdpi": (960, 1600),
    "drawable-port-xxxhdpi": (1280, 1920),
}
IOS_SPLASH_NAMES = ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png")


# ── 마스터 ────────────────────────────────────────────────────────────
def circular_mask(size: int, radius: float) -> Image.Image:
    """size×size 안에 중심 (size/2, size/2), 반지름 radius인 부드러운 원 알파를 만든다."""
    s = 4
    m = Image.new("L", (size * s, size * s), 0)
    d = ImageDraw.Draw(m)
    c = size * s / 2
    r = radius * s
    d.ellipse((c - r, c - r, c + r, c + r), fill=255)
    return m.resize((size, size), Image.LANCZOS)


def build_masters(src: str) -> None:
    """1024 사각 원본에서 원형 알파 크롭 마스터 두 장을 만든다."""
    im = Image.open(src).convert("RGBA")
    if im.size != (1024, 1024):
        im = im.resize((1024, 1024), Image.LANCZOS)

    full = im.copy()
    full.putalpha(circular_mask(1024, FULL_RADIUS))
    full.save(BRAND / "emblem-full.png", optimize=True)

    half = MARK_RADIUS
    mark = im.crop((512 - half, 512 - half, 512 + half, 512 + half)).copy()
    mark.putalpha(circular_mask(MARK_BOX, MARK_RADIUS))
    mark = mark.resize((512, 512), Image.LANCZOS)
    mark.save(BRAND / "emblem-mark.png", optimize=True)
    print("[masters] emblem-full.png (1024) · emblem-mark.png (512)")


# ── 공통 ──────────────────────────────────────────────────────────────
def gradient(size: int) -> Image.Image:
    """왼쪽 위 #05080f → 오른쪽 아래 #0a1220 대각 그라데이션."""
    g = Image.new("RGB", (size, size))
    px = g.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1)) if size > 1 else 0
            px[x, y] = tuple(round(a + (b - a) * t) for a, b in zip(BG_TOP, BG_BOTTOM))
    return g.convert("RGBA")


def fit(im: Image.Image, box: int) -> Image.Image:
    return im.resize((box, box), Image.LANCZOS)


def paste_center(canvas: Image.Image, overlay: Image.Image) -> Image.Image:
    x = (canvas.width - overlay.width) // 2
    y = (canvas.height - overlay.height) // 2
    canvas.alpha_composite(overlay, (x, y))
    return canvas


def emblem_tile(emblem: Image.Image, w: int, h: int, scale: float, *, bg: str = "gradient") -> Image.Image:
    """w×h 바탕(그라데이션/원/투명) 위에 emblem을 scale 비율로 가운데 얹는다."""
    if bg == "gradient":
        base = gradient(max(w, h)).resize((w, h), Image.LANCZOS)
    elif bg == "circle":
        base = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(base)
        s = 4
        circle = Image.new("L", (w * s, h * s), 0)
        dc = ImageDraw.Draw(circle)
        dc.ellipse((0, 0, w * s - 1, h * s - 1), fill=255)
        circle = circle.resize((w, h), Image.LANCZOS)
        g = gradient(max(w, h)).resize((w, h), Image.LANCZOS)
        g.putalpha(circle)
        base = g
    elif bg == "flat":
        base = Image.new("RGBA", (w, h), SPLASH_BG + (255,))
    else:  # transparent
        base = Image.new("RGBA", (w, h), (0, 0, 0, 0))

    box = round(min(w, h) * scale)
    tile = fit(emblem, box)
    return paste_center(base, tile)


def save_png(im: Image.Image, out: Path, *, opaque: bool = False) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    if opaque:
        bg = Image.new("RGB", im.size, SPLASH_BG)
        bg.paste(im, mask=im.split()[-1] if im.mode == "RGBA" else None)
        im = bg
    im.save(out, optimize=True)
    print("  ", out.relative_to(ROOT))


# ── 파비콘(작은 크기용 굵은 벡터풍 표식) ───────────────────────────────
def draw_favicon_master(size: int = 512, tiny: bool = False) -> Image.Image:
    """64 단위 좌표를 size로 키워 그린 뒤 줄여 쓴다.

    새 엠블럼 가운데의 지구본·경위선·십자 크로스헤어·위성 궤도·앰버 중심점만 남긴
    고대비 표식. 16px에서도 선이 살아 있도록 512 위에 굵게 그린다.
    tiny는 16px용 — 얇은 고리와 위성 점을 덜고 선을 더 굵게 한다.
    """
    import math

    u = size / 64
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # 깊은 옵시디언 원판 (#070b14)
    d.ellipse((0, 0, size - 1, size - 1), fill=(7, 11, 20, 255))
    c = size / 2
    # 바깥 얇은 고리 (16px에서는 뺀다)
    if not tiny:
        ring = 28.5 * u
        d.ellipse((c - ring, c - ring, c + ring, c + ring), outline=(143, 160, 181, 190), width=max(1, round(1.4 * u)))

    # 위성 궤도 타원(기울기 -24°)은 레이어에 그려 가운데 기준으로 회전한다.
    rx, ry = (26.0 * u, 8.2 * u) if tiny else (24.5 * u, 7.4 * u)
    orbit = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    od = ImageDraw.Draw(orbit)
    ow = max(1, round((3.2 if tiny else 2.3) * u))
    od.ellipse((c - rx, c - ry, c + rx, c + ry), outline=(221, 230, 240, 255), width=ow)
    orbit = orbit.rotate(-24, resample=Image.BICUBIC, center=(c, c))
    img.alpha_composite(orbit)

    # 궤도 끝의 위성 점 두 개 (16px에서는 뺀다)
    if not tiny:
        for t in (0.0, math.pi):
            ox, oy = rx * math.cos(t), ry * math.sin(t)
            a = math.radians(-24)
            px, py = c + ox * math.cos(a) - oy * math.sin(a), c + ox * math.sin(a) + oy * math.cos(a)
            r = 1.9 * u
            d.ellipse((px - r, py - r, px + r, py + r), fill=(232, 238, 245, 255))

    r = 15.5 * u
    d.ellipse((c - r, c - r, c + r, c + r), outline=(232, 238, 245, 255), width=max(1, round((4.0 if tiny else 3.1) * u)))
    # 경선 타원 1개
    mrx = 7.0 * u
    d.ellipse((c - mrx, c - r, c + mrx, c + r), outline=(232, 238, 245, 255), width=max(1, round((3.0 if tiny else 2.1) * u)))
    # 십자 크로스헤어
    xw = max(1, round((3.4 if tiny else 2.5) * u))
    d.line((c, 2.5 * u, c, size - 2.5 * u), fill=(203, 213, 225, 255), width=xw)
    d.line((2.5 * u, c, size - 2.5 * u, c), fill=(203, 213, 225, 255), width=xw)
    # 앰버 중심점
    ar = 2.6 * u
    d.ellipse((c - ar, c - ar, c + ar, c + ar), fill=(233, 156, 48, 255))
    return img


def favicon() -> None:
    master = draw_favicon_master(512)
    tiny16 = draw_favicon_master(512, tiny=True).resize((16, 16), Image.LANCZOS)
    frames = [master.resize((48, 48), Image.LANCZOS), master.resize((32, 32), Image.LANCZOS), tiny16]
    # ICO: 큰 프레임(48)을 기준으로 저장하고 나머지는 sizes로 함께 기록
    frames[0].save(
        APP / "favicon.ico",
        format="ICO",
        sizes=[(48, 48), (32, 32), (16, 16)],
        append_images=frames[1:],
    )
    print("  ", (APP / "favicon.ico").relative_to(ROOT))


# ── 웹/PWA ────────────────────────────────────────────────────────────
def web_icons(emblem: Image.Image) -> None:
    icon512 = emblem_tile(emblem, 512, 512, SCALE_SQUARE)
    apple180 = emblem_tile(emblem, 180, 180, SCALE_SQUARE)
    save_png(icon512, BRAND / "icon-512.png")
    save_png(apple180, BRAND / "apple-icon-180.png")
    save_png(icon512, APP / "icon.png")
    save_png(apple180, APP / "apple-icon.png")


# ── Android ───────────────────────────────────────────────────────────
def monochrome_mark(mark: Image.Image, canvas: int, scale: float) -> Image.Image:
    """테마 아이콘(단색): 가운데 표식의 밝은 선만 알파로 떠서 흰색으로 채운다."""
    box = round(canvas * scale)
    m = fit(mark, box).convert("RGBA")
    lum = m.convert("L")
    # 배경(≈13)은 0, 선(≈200+)은 255로 — 어중간한 값은 부드럽게
    alpha = lum.point(lambda v: max(0, min(255, round((v - 45) * 255 / 110))))
    # 1px 팽창으로 얇은 선 보강
    alpha = alpha.filter(ImageFilter.MaxFilter(3))
    white = Image.new("RGBA", (box, box), (255, 255, 255, 0))
    white.putalpha(alpha)
    out = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    return paste_center(out, white)


def android(emblem: Image.Image, mark: Image.Image) -> None:
    for name, d in DENSITIES.items():
        launcher = round(48 * d)
        adaptive = round(108 * d)
        notif = round(24 * d)
        ddir = ANDROID_RES / f"mipmap-{name}"

        save_png(emblem_tile(emblem, launcher, launcher, SCALE_SQUARE), ddir / "ic_launcher.png")
        save_png(emblem_tile(emblem, launcher, launcher, SCALE_ROUND, bg="circle"), ddir / "ic_launcher_round.png")
        save_png(emblem_tile(emblem, adaptive, adaptive, SCALE_ADAPTIVE, bg="transparent"), ddir / "ic_launcher_foreground.png")
        save_png(gradient(adaptive), ddir / "ic_launcher_background.png")
        save_png(monochrome_mark(mark, adaptive, SCALE_ADAPTIVE), ddir / "ic_launcher_monochrome.png")

        # 알림 아이콘: 24dp에서는 선이 뭉개져 고리와 점만 남긴다.
        s = 4
        n = Image.new("RGBA", (notif * s, notif * s), (0, 0, 0, 0))
        nd = ImageDraw.Draw(n)
        c = notif * s / 2
        r0 = notif * s * 0.38
        nd.ellipse((c - r0, c - r0, c + r0, c + r0), outline=(255, 255, 255, 255), width=round(notif * s * 0.1))
        r1 = notif * s * 0.16
        nd.ellipse((c - r1, c - r1, c + r1, c + r1), fill=(255, 255, 255, 255))
        n = n.resize((notif, notif), Image.LANCZOS)
        save_png(n, ANDROID_RES / f"drawable-{name}" / "ic_stat_notify.png")

    for ddir, (w, h) in SPLASH_SIZES.items():
        splash = emblem_tile(emblem, w, h, SCALE_SPLASH, bg="flat")
        save_png(splash, ANDROID_RES / ddir / "splash.png")


# ── iOS ───────────────────────────────────────────────────────────────
def ios(emblem: Image.Image) -> None:
    appicon = emblem_tile(emblem, 1024, 1024, SCALE_SQUARE, bg="gradient")
    save_png(appicon, IOS_ASSETS / "AppIcon.appiconset" / "AppIcon-512@2x.png", opaque=True)
    splash = emblem_tile(emblem, 2732, 2732, SCALE_SPLASH, bg="flat")
    for name in IOS_SPLASH_NAMES:
        save_png(splash, IOS_ASSETS / "Splash.imageset" / name)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--master", help="1024px 정사각 마스터 PNG에서 emblem-full/mark부터 다시 굽는다")
    args = ap.parse_args()

    if args.master:
        build_masters(args.master)
    else:
        for name in ("emblem-full.png", "emblem-mark.png"):
            if not (BRAND / name).exists():
                raise SystemExit(f"missing master {BRAND / name} — run with --master <emblem.png>")

    emblem = Image.open(BRAND / "emblem-full.png").convert("RGBA")
    mark = Image.open(BRAND / "emblem-mark.png").convert("RGBA")

    print("[brand] web/pwa")
    web_icons(emblem)
    favicon()
    print("[brand] android")
    android(emblem, mark)
    print("[brand] ios")
    ios(emblem)
    print("[generate-brand-assets] done")


if __name__ == "__main__":
    main()
