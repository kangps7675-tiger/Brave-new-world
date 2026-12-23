# 사건 공유 카드용 글꼴 (OG)

`NotoSansKR-600.woff` — `/api/og/event` 가 쓰는 한글 글꼴 한 벌.

- 원본: Noto Sans KR (Google Fonts, `google/fonts` 저장소 `ofl/notosanskr/NotoSansKR[wght].ttf`)
- 라이선스: SIL Open Font License 1.1 — `OFL.txt` (원본 고지 그대로)
- 왜 여기 두나: 카드 생성기(`next/og` → satori)는 TTF/OTF/**WOFF** 만 읽는다(WOFF2 불가).
  리포의 다른 글꼴은 WOFF2라 그대로 쓸 수 없었다. 한글 음절 11,172자 + 자모 + 라틴 +
  문장부호를 담아 WOFF1으로 다시 묶어 약 1.0MB로 줄였다.

## 다시 만들 때

```bash
pip install fonttools brotli
curl -sSLo NotoSansKR.ttf "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanskr/NotoSansKR%5Bwght%5D.ttf"

python3 - <<'PY'
from fontTools import ttLib
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset

f = ttLib.TTFont("NotoSansKR.ttf")
inst = instantiateVariableFont(f, {"wght": 600}, updateFontNames=False)
opts = subset.Options()
opts.flavor = "woff"
opts.layout_features = ["*"]
opts.name_IDs = ["*"]
opts.notdef_outline = True
ss = subset.Subsetter(options=opts)
ss.populate(
    unicodes=list(range(0x20, 0x7F)) + [0xAD, 0xA0]
    + list(range(0x1100, 0x1200)) + list(range(0x3130, 0x3190))
    + list(range(0xAC00, 0xD7A4))
    + list(range(0x2000, 0x2070)) + list(range(0x3000, 0x3040))
    + [0x2192, 0x2197, 0x00B7, 0x2022, 0x2014, 0x2013, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x00D7, 0x2713]
)
ss.subset(inst)
inst.flavor = "woff"
inst.save("NotoSansKR-600.woff")
PY
```

글꼴을 읽지 못하면 `/api/og/event` 는 브랜드 기본 카드(`/brand/og-1200x630.png`)로 물러선다 —
네모(□)가 찍힌 카드보다 정직하다.
