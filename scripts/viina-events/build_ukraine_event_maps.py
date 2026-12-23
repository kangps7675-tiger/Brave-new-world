#!/usr/bin/env python3
"""
VIINA 사건 데이터(event_1pd)로 우크라이나 점묘 지도 3장과 일별 요약을 만든다.

  python3 scripts/viina-events/build_ukraine_event_maps.py --data vendor/VIINA/Data --out out/viina

만드는 것
  all.png   전쟁 시작부터 누적
  week.png  데이터가 닿은 마지막 날까지 7일
  day.png   데이터가 닿은 마지막 날 하루
  summary.json  기간별 건수·유형별 건수·직전 같은 길이 기간과의 비교·사건이 몰린 주(州)

정책 (src/lib/licensing/viinaPolicy.ts)
  VIINA는 ODbL이라 제작물(렌더링한 그림과 그 위의 숫자)만 내보낸다. 사건 목록 원본은 어디에도 싣지 않는다.
  summary.json은 공개하지 않는다. 서버 안에서 보고서 문장을 쓸 때만 읽는다. 공개하는 것은 PNG뿐이고,
  PNG 아래쪽에 출처와 라이선스를 구워 넣는다.

분류 (한 사건에 표시가 여러 개 붙을 수 있어서 우선순위로 한 곳에만 센다)
  지상전   교전·기갑·습격·점령·통제·후퇴
  드론     무인기
  공습·포격 공습·포격·방공·공습경보
  그 밖    위 표시가 없는 군사 관련 보도
  사상·피해 언급은 따로 센다(어느 유형에도 겹쳐 붙는다). 숫자가 아니라 "언급이 있었다"는 표시다.
"""
import argparse
import collections
import csv
import datetime as dt
import glob
import io
import json
import os
import random
import re
import sys
import zipfile

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib.collections import PolyCollection  # noqa: E402
from matplotlib.lines import Line2D  # noqa: E402

plt.rcParams["font.family"] = ["Noto Sans CJK KR", "Noto Sans CJK JP", "Noto Sans CJK SC", "DejaVu Sans"]

GROUND = ("t_firefight_b", "t_armor_b", "t_raid_b", "t_occupy_b", "t_control_b", "t_retreat_b")
FIRE = ("t_airstrike_b", "t_artillery_b", "t_aad_b", "t_airalert_b")
DRONE = ("t_uav_b",)
HARM = ("t_civcas_b", "t_milcas_b", "t_hospital_b", "t_property_b")
GROUPS = ("ground", "drone", "fire", "other")
LABEL = {"ground": "지상전", "drone": "드론", "fire": "공습·포격", "other": "그 밖"}
COLOR = {"ground": "#1f6f78", "drone": "#c98a12", "fire": "#c0392b", "other": "#8b98a3"}
# 점 크기와 투명도는 기간마다 다르다. 누적은 작고 옅게, 하루는 크고 짙게 찍는다.
STYLE = {
    "all": {"size": 0.9, "alpha": 0.22, "jitter": 0.015},
    "week": {"size": 5.0, "alpha": 0.7, "jitter": 0.02},
    "day": {"size": 9.0, "alpha": 0.85, "jitter": 0.02},
}
DRAW_ORDER = ("other", "fire", "drone", "ground")
PERIOD_TITLE = {"all": "전쟁 시작부터 누적", "week": "최근 7일", "day": "최근 하루"}
LOW_PRECISION = ("ADM1", "ADM2")

# 사건 근거(조사 파일)용 월별 격자 파일에 싣는 유형. 순서가 비트 자리라 바꾸면 src/lib/ukraineEvents/grid.ts의 GRID_TYPES도 같이 바꾼다.
GRID_TYPES = (
    "airstrike", "artillery", "aad", "uav", "armor", "firefight", "ied", "raid",
    "occupy", "control", "retreat", "property", "hospital", "civcas", "milcas",
)


def group_of(row):
    if any(row.get(k) == "1" for k in GROUND):
        return "ground"
    if any(row.get(k) == "1" for k in DRONE):
        return "drone"
    if any(row.get(k) == "1" for k in FIRE):
        return "fire"
    return "other"


def read_events(data_dir):
    files = sorted(glob.glob(os.path.join(data_dir, "event_1pd_latest_*.zip")))
    if not files:
        sys.exit(f"event_1pd_latest_*.zip 를 {data_dir} 에서 찾지 못했다")
    rows = []
    for path in files:
        with zipfile.ZipFile(path) as z:
            name = [n for n in z.namelist() if n.endswith(".csv")][0]
            with z.open(name) as f:
                for r in csv.DictReader(io.TextIOWrapper(f, encoding="utf8")):
                    date = r.get("date", "")
                    if not re.fullmatch(r"\d{8}", date):
                        continue
                    try:
                        lon = float(r["longitude"])
                        lat = float(r["latitude"])
                    except (KeyError, ValueError):
                        continue
                    try:
                        n_reports = int(float(r.get("n_reports") or 1))
                    except ValueError:
                        n_reports = 1
                    mask = 0
                    for i, name in enumerate(GRID_TYPES):
                        if r.get(f"t_{name}_b") == "1":
                            mask |= 1 << i
                    rows.append(
                        {
                            "mask": mask,
                            "date": date,
                            "lon": lon,
                            "lat": lat,
                            "group": group_of(r),
                            "harm": any(r.get(k) == "1" for k in HARM),
                            "precise": r.get("GEO_PRECISION") not in LOW_PRECISION,
                            "reports": max(1, n_reports),
                            "region": (r.get("ADM1_NAME") or "").strip(),
                        }
                    )
    return rows


def parse_day(s):
    return dt.datetime.strptime(s, "%Y%m%d").date()


def iso(d):
    return d.isoformat()


def window(rows, start, end):
    a, b = start.strftime("%Y%m%d"), end.strftime("%Y%m%d")
    return [r for r in rows if a <= r["date"] <= b]


def tally(rows):
    by = {g: 0 for g in GROUPS}
    reports = 0
    harm = 0
    mapped = 0
    regions = collections.Counter()
    for r in rows:
        by[r["group"]] += 1
        reports += r["reports"]
        harm += 1 if r["harm"] else 0
        mapped += 1 if r["precise"] else 0
        if r["region"]:
            regions[r["region"]] += 1
    return {"total": len(rows), "byGroup": by, "reports": reports, "harm": harm, "mapped": mapped, "regions": regions}


def period_summary(rows, start, end, prev_start=None, prev_end=None):
    cur = tally(window(rows, start, end))
    out = {
        "from": iso(start),
        "to": iso(end),
        "total": cur["total"],
        "byGroup": cur["byGroup"],
        "reports": cur["reports"],
        "harmMentions": cur["harm"],
        "mapped": cur["mapped"],
    }
    prev_regions = collections.Counter()
    if prev_start is not None:
        prev = tally(window(rows, prev_start, prev_end))
        prev_regions = prev["regions"]
        out["prev"] = {
            "from": iso(prev_start),
            "to": iso(prev_end),
            "total": prev["total"],
            "byGroup": prev["byGroup"],
            "reports": prev["reports"],
        }
        out["topRegions"] = [
            {"name": name, "count": n, "prevCount": prev_regions.get(name, 0)}
            for name, n in cur["regions"].most_common(5)
        ]
    return out


def load_basemap(data_dir):
    path = os.path.join(data_dir, "gn_UA_tess.geojson")
    with open(path, encoding="utf8") as f:
        g = json.load(f)
    polys = []
    for ft in g["features"]:
        geom = ft["geometry"]
        parts = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for part in parts:
            polys.append(part[0])
    return polys


def draw(polys, rows, kind, title, out_path, seed=7):
    random.seed(seed)
    style = STYLE[kind]
    fig, ax = plt.subplots(figsize=(12, 8), dpi=140)
    ax.add_collection(PolyCollection(polys, facecolors="#f1efe9", edgecolors="#e0ddd3", linewidths=0.15))
    shown = tally(rows)
    precise = [r for r in rows if r["precise"]]
    for g in DRAW_ORDER:
        pts = [
            (r["lon"] + random.uniform(-style["jitter"], style["jitter"]), r["lat"] + random.uniform(-style["jitter"], style["jitter"]))
            for r in precise
            if r["group"] == g
        ]
        if pts:
            a = np.array(pts)
            ax.scatter(a[:, 0], a[:, 1], s=style["size"], c=COLOR[g], alpha=style["alpha"], linewidths=0)
    ax.set_xlim(22, 41)
    ax.set_ylim(44, 52.6)
    ax.set_aspect(1.5)
    ax.set_xticks([])
    ax.set_yticks([])
    for s in ax.spines.values():
        s.set_visible(False)
    # 점이 옅어도 범례 색은 또렷하게 보이도록 따로 그린다
    handles = [
        Line2D([0], [0], marker="o", linestyle="", markersize=7, markerfacecolor=COLOR[g], markeredgewidth=0, label=f"{LABEL[g]} {shown['byGroup'][g]:,}건")
        for g in ("ground", "drone", "fire", "other")
    ]
    leg = ax.legend(handles=handles, loc="lower left", frameon=True, fontsize=10, title=f"보도된 사건 {shown['total']:,}건")
    leg.get_frame().set_alpha(0.92)
    ax.set_title(title, fontsize=13, loc="left")
    fig.text(
        0.01,
        0.005,
        "출처: VIINA (ODbL 1.0, https://github.com/zhukovyuri/VIINA) · 기사를 자동으로 분류한 사건이며 실제 교전 강도와 같지 않음 · 위치 정밀도가 낮은 사건은 점에서 뺌",
        fontsize=7,
        color="#566069",
    )
    plt.savefig(out_path, bbox_inches="tight", facecolor="white")
    plt.close(fig)


def write_grid_shards(rows, out_dir):
    """월별 격자 파일. 사건 하나가 한 줄이고, 서버가 조사 파일의 사건 지점 근처를 셀 때만 읽는다(공개 주소 없음).

    줄 모양: [일, 위도×100, 경도×100, 유형 비트, 기사 수, 위치 정밀 여부(1/0)].
    """
    by_month = {}
    for r in rows:
        by_month.setdefault(r["date"][:6], []).append(r)
    os.makedirs(out_dir, exist_ok=True)
    for ym, items in sorted(by_month.items()):
        items.sort(key=lambda r: (r["date"], r["lat"], r["lon"]))
        shard = {
            "v": 1,
            "month": f"{ym[:4]}-{ym[4:]}",
            "types": list(GRID_TYPES),
            "rows": [
                [int(r["date"][6:]), round(r["lat"] * 100), round(r["lon"] * 100), r["mask"], r["reports"], 1 if r["precise"] else 0]
                for r in items
            ],
        }
        with open(os.path.join(out_dir, f"{shard['month']}.json"), "w", encoding="utf8") as f:
            json.dump(shard, f, separators=(",", ":"))
    print("grid shards", len(by_month))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True, help="VIINA Data 폴더")
    ap.add_argument("--out", required=True, help="결과 폴더")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    rows = read_events(args.data)
    if not rows:
        sys.exit("읽은 사건이 없다")
    latest = parse_day(max(r["date"] for r in rows))
    first = parse_day(min(r["date"] for r in rows))
    week_start = latest - dt.timedelta(days=6)
    summary = {
        "version": 1,
        "source": "VIINA",
        "license": "ODbL-1.0",
        "dataThrough": iso(latest),
        "firstDate": iso(first),
        "periods": {
            "all": period_summary(rows, first, latest),
            "week": period_summary(rows, week_start, latest, week_start - dt.timedelta(days=7), week_start - dt.timedelta(days=1)),
            "day": period_summary(rows, latest, latest, latest - dt.timedelta(days=1), latest - dt.timedelta(days=1)),
        },
    }

    polys = load_basemap(args.data)
    spans = {"all": (first, latest), "week": (week_start, latest), "day": (latest, latest)}
    for kind, (a, b) in spans.items():
        sel = window(rows, a, b)
        span = iso(a) if a == b else f"{iso(a)} ~ {iso(b)}"
        draw(polys, sel, kind, f"우크라이나 사건 보도 위치 · {PERIOD_TITLE[kind]} ({span})", os.path.join(args.out, f"{kind}.png"))
        print(kind, len(sel), "events")

    write_grid_shards(rows, os.path.join(args.out, "grid"))

    with open(os.path.join(args.out, "summary.json"), "w", encoding="utf8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)
    print("done", summary["dataThrough"])


if __name__ == "__main__":
    main()
