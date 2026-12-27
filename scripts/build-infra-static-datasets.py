#!/usr/bin/env python3
"""
인프라·자원 정적 포인트 실데이터 빌드 — 전 세계, 상업 이용 가능 라이선스만.

  python3 scripts/build-infra-static-datasets.py

만드는 파일(public/data/lite/):
  internet-exchanges.json   IXP — World Bank Internet Exchange Points (CC BY 4.0)
  lng-terminals.json        LNG 터미널 — GEM Global Gas Infrastructure Tracker 2026-10 (CC BY 4.0)
  oil-refineries.json       정유소 — Climate TRACE v6 oil-and-gas-refining (CC BY 4.0)
  nuclear-sites.json        원자력 발전소 — GEM Nuclear Power Tracker 2026-08 (CC BY 4.0)
  resources.json            핵심광물 매장지 — USGS PP 1802 (public domain)
  gem-*.json                GEM 트래커 15종 (CC BY 4.0) — 기존 gemResourceCatalog 레이어
  gem-sampling-manifest.json  GEM 표본(지리 층화 캡) 고지
  infra-static-datasets.manifest.json  데이터셋별 출처·라이선스·행 수

왜 PieringDB 가 아니라 World Bank 인가:
  PeeringDB AUP(https://www.peeringdb.com/aup)는 "상업적 용도·인구통계 지도·벌크 재배포"를
  명시적으로 금지한다. 세계은행이 공개한 IXP 목록은 세계은행 라이선스(CC BY 4.0)로 배포된다.
  (원 데이터는 PCH/PeeringDB/HE 에서 뽑아 GeoNames 로 도시 좌표를 붙인 것 — 좌표 정밀도 "city")

GEM 데이터는 GEM 이 직접 배포하지 않고(등록 폼) CC BY 4.0 미러
  https://source.coop/portolan-mirrors/global-energy-monitor-catalog
의 GeoParquet 를 읽는다. 미러는 "값을 바꾸지 않고 형식만 바꿨다"고 밝힌다.
  - solar/power-plants 중 TransitionZero(CC BY-NC 4.0)·wiki-solar(독점) 출처 행은 제외.

의존성: pip install pyarrow pyshp
"""
from __future__ import annotations

import argparse
import csv
import gzip
import io
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from collections import defaultdict
from datetime import datetime, timezone

try:
    import pyarrow.parquet as pq
except ImportError:  # pragma: no cover
    sys.exit("pyarrow 가 필요합니다: pip install pyarrow pyshp")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_OUT = os.path.join(ROOT, "public", "data", "lite")
UA = "CrossCheckGlobe-data-build/1.0 (conflict-view infra datasets; kangps7675@gmail.com)"
FETCHED_AT = datetime.now(timezone.utc).strftime("%Y-%m-%d")

WORLD_BANK_IXP_CSV = (
    "https://datacatalogfiles.worldbank.org/ddh-published/0037932/1/DR0046008/ixps_global_geocoded.csv"
)
WORLD_BANK_IXP_PAGE = "https://datacatalog.worldbank.org/search/dataset/0037932/internet-exchange-points"

CT_REFINERIES_API = (
    "https://api.climatetrace.org/v6/assets?subsectors=oil-and-gas-refining&limit=1000"
)
CT_DATA_PAGE = "https://climatetrace.org/data"

USGS_PP1802_ZIP = (
    "https://www.sciencebase.gov/catalog/file/get/594d3c8ee4b062508e39b332"
    "?f=__disk__0a%2Fd5%2F3c%2F0ad53ca985bbc6ac61a3587176a0c37b57ac8053"
)
USGS_PP1802_PAGE = "https://www.sciencebase.gov/catalog/item/594d3c8ee4b062508e39b332"

GDW_DAMS_ZIP = "https://ndownloader.figshare.com/files/47913754"
GDW_DAMS_PAGE = "https://doi.org/10.6084/m9.figshare.25988293"

GEM_MIRROR_BASE = "https://data.source.coop/portolan-mirrors/global-energy-monitor-catalog/"
GEM_MIRROR_PAGE = "https://source.coop/portolan-mirrors/global-energy-monitor-catalog"
GEM_LICENSE = "https://creativecommons.org/licenses/by/4.0/"

# ---------------------------------------------------------------------------
# GEM 트래커 정의 — 기존 scripts/build-gem-trackers.js 의 TRACKERS 와 같은 caps/kind.
# name/status/capacity/country/id 컬럼만 미러의 snake_case 스키마에 맞춘다.
# ---------------------------------------------------------------------------
GEM_TRACKERS = [
    {
        "layer": "gem-coal-plants",
        "kind": "gem-coal-plant",
        "collection": "energy-transition/power-plants/power-plants.parquet",
        "row_filter": ("type", "coal"),
        "name": "plant_project_name",
        "status": "status",
        "capacity": "capacity_mw",
        "country": "country_area",
        "id": "gem_unit_phase_id",
        "cap": 220,
        "release": "Global Integrated Power Tracker, September 2026 (coal)",
    },
    {
        "layer": "gem-coal-mines",
        "kind": "gem-coal-mine",
        "collection": "coal/coal-mines/coal-mines.parquet",
        "name": "mine_name",
        "status": "status",
        "capacity": "capacity_mtpa",
        "country": "country_area",
        "id": "gem_mine_id",
        "cap": 180,
        "release": "Global Coal Mine Tracker, August 2026",
    },
    {
        "layer": "gem-coal-terminals",
        "kind": "gem-coal-terminal",
        "collection": "coal/coal-terminals/coal-terminals.parquet",
        "name": "coal_terminal_name",
        "status": "status",
        "capacity": "capacity_mt",
        "country": "country_area",
        "id": "gem_terminal_id",
        "cap": 80,
        "release": "Global Coal Terminals Tracker, December 2024",
    },
    {
        "layer": "gem-nuclear",
        "kind": "gem-nuclear",
        "collection": "renewables-and-other-power/nuclear/nuclear.parquet",
        "name": "project_name",
        "status": "status",
        "capacity": "capacity_mw",
        "country": "country_area",
        "id": "gem_unit_id",
        "cap": 160,
        "release": "Global Nuclear Power Tracker, August 2026",
    },
    {
        "layer": "gem-solar",
        "kind": "gem-solar",
        "collection": "renewables-and-other-power/solar/solar.parquet",
        "name": "project_name",
        "status": "status",
        "capacity": "capacity_mw",
        "country": "country_area",
        "id": "gem_phase_id",
        "cap": 250,
        "release": "Global Solar Power Tracker, February 2026",
        # TransitionZero(CC BY-NC 4.0)·wiki-solar(독점) 출처 행 제외 — 상업 이용 불가
        "exclude_flags": ["transitionzero_sourced", "wikisolar_sourced"],
    },
    {
        "layer": "gem-wind",
        "kind": "gem-wind",
        "collection": "renewables-and-other-power/wind/wind.parquet",
        "name": "project_name",
        "status": "status",
        "capacity": "capacity_mw",
        "country": "country_area",
        "id": "gem_phase_id",
        "cap": 220,
        "release": "Global Wind Power Tracker, February 2026",
    },
    {
        "layer": "gem-hydro",
        "kind": "gem-hydro",
        "collection": "renewables-and-other-power/hydropower/hydropower.parquet",
        "name": "project_name",
        "status": "status",
        "capacity": "capacity_mw",
        "country": "country_area_1",
        "id": "gem_unit_id",
        "cap": 180,
        "release": "Global Hydropower Tracker, March 2026",
    },
    {
        "layer": "gem-geothermal",
        "kind": "gem-geothermal",
        "collection": "renewables-and-other-power/geothermal/geothermal.parquet",
        "name": "project_name",
        "status": "status",
        "capacity": "unit_capacity_mw",
        "country": "country_area",
        "id": "gem_unit_id",
        "cap": 80,
        "release": "Global Geothermal Power Tracker, March 2026",
    },
    {
        "layer": "gem-bioenergy",
        "kind": "gem-bioenergy",
        "collection": "renewables-and-other-power/bioenergy/bioenergy.parquet",
        "name": "project_name",
        "status": "status",
        "capacity": "capacity_mw",
        "country": "country_area",
        "id": "gem_phase_id",
        "cap": 120,
        "release": "Global Bioenergy Power Tracker, September 2026",
    },
    {
        "layer": "gem-oil-gas-plants",
        "kind": "gem-oil-gas-plant",
        "collection": "oil-and-gas/oil-gas-plants/oil-gas-plants.parquet",
        "name": "plant_name",
        "status": "status",
        "capacity": "capacity_mw",
        "country": "country_area",
        "id": "gem_unit_id",
        "cap": 220,
        "release": "Global Oil and Gas Plant Tracker, August 2026",
    },
    {
        "layer": "gem-oil-gas-extraction",
        "kind": "gem-oil-gas-extraction",
        "collection": "oil-and-gas/oil-gas-extraction/oil-gas-extraction.parquet",
        "name": "unit_name",
        "status": "status",
        "capacity": None,
        "country": "country_area",
        "id": "unit_id",
        "cap": 200,
        "release": "Global Oil and Gas Extraction Tracker, March 2026",
    },
    {
        "layer": "gem-iron-ore",
        "kind": "gem-iron-ore",
        "collection": "heavy-industry/iron-ore-mines/iron-ore-mines.parquet",
        "name": "asset_name_english",
        "status": "operating_status",
        "capacity": "design_capacity_ttpa",
        "country": "country_area",
        "id": "gem_asset_id",
        "cap": 120,
        "release": "Global Iron Ore Mines Tracker, September 2026",
    },
    {
        "layer": "gem-cement",
        "kind": "gem-cement",
        "collection": "heavy-industry/cement-plants/cement-plants.parquet",
        "name": "plant_name_english",
        "status": "operating_status",
        "capacity": "cement_capacity_million_metric_tonnes_per_annum",
        "country": "country_area",
        "id": "gem_plant_id",
        "cap": 160,
        "release": "Global Cement and Concrete Tracker, July 2026",
    },
    {
        "layer": "gem-steel",
        "kind": "gem-steel",
        "collection": "heavy-industry/iron-steel-plants/iron-steel-plants.parquet",
        "name": "plant_name_english",
        "status": "plant_status",
        "capacity": "operating_crude_steel_capacity_ttpa",
        "country": "country_area",
        "id": "gem_plant_id",
        "cap": 160,
        "release": "Global Iron and Steel Tracker, September 2026",
    },
    {
        "layer": "gem-chemicals",
        "kind": "gem-chemical",
        "collection": "heavy-industry/chemical-plants/chemical-plants.parquet",
        "name": "plant_name_english",
        "status": "operating_status",
        "capacity": "total_capacity_ttpa",
        "country": "country_area",
        "id": "gem_plant_id",
        "cap": 140,
        "release": "Global Chemicals Tracker, November 2026",
    },
]

STATUS_RANK = {
    "operating": 1,
    "construction": 2,
    "proposed": 3,
    "announced": 3,
    "pre-construction": 3,
    "permitted": 3,
    "discovered": 3,
    "in-development": 3,
    "idle": 4,
    "idled": 4,
    "mothballed": 5,
    "shelved": 6,
    "cancelled": 7,
    "canceled": 7,
    "abandoned": 7,
    "retired": 8,
    "closed": 8,
    "shutdown": 8,
    "decommissioning": 8,
}

# lite 프로필 = 가동·건설 중만 (기존 build-gem-trackers.js LITE_OK 와 같은 규칙)
ACTIVE_STATUS_WORDS = ("operating", "construction")


# ---------------------------------------------------------------------------
# 공통 유틸
# ---------------------------------------------------------------------------
def fetch(url: str, cache_dir: str, timeout: int = 120) -> bytes:
    os.makedirs(cache_dir, exist_ok=True)
    key = urllib.parse.quote(url, safe="")
    cached = os.path.join(cache_dir, key[:180])
    if os.path.exists(cached):
        with open(cached, "rb") as fh:
            return fh.read()
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    last_err = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = resp.read()
            with open(cached, "wb") as fh:
                fh.write(data)
            return data
        except Exception as err:  # noqa: BLE001
            last_err = err
            time.sleep(2 + attempt * 3)
    raise RuntimeError(f"다운로드 실패: {url} — {last_err}")


def round_coord(value: float, precision: int = 4) -> float:
    factor = 10 ** precision
    return round(value * factor) / factor


def valid_lat_lng(lat, lng) -> bool:
    if lat is None or lng is None:
        return False
    try:
        lat = float(lat)
        lng = float(lng)
    except (TypeError, ValueError):
        return False
    if not (math.isfinite(lat) and math.isfinite(lng)):
        return False
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        return False
    # 널섬(0,0)은 이 프로젝트 데이터에 존재하지 않는다 (verify-data-integrity)
    if lat == 0 and lng == 0:
        return False
    return True


def geo_region_bucket(lat: float, lng: float) -> str:
    """scripts/static-path-utils.js geoRegionBucket 포팅 — 권역 라운드로빈 캡."""
    if not (math.isfinite(lat) and math.isfinite(lng)):
        return "other"
    if lng < -30:
        return "amer"
    if lng < 40 and lat > 35:
        return "eu"
    if 25 <= lng < 65 and lat < 42:
        return "me"
    if lng < 55 and lat < 35:
        return "afr"
    if lng < 100:
        return "casia"
    if lng < 140 and lat >= 15:
        return "easia"
    if lng < 155:
        return "seasia"
    if lat < -10:
        return "oce"
    return "other"


def cap_array_geographic(items, limit):
    """scripts/static-path-utils.js capArrayGeographic 포팅."""
    if len(items) <= limit:
        return items
    buckets = defaultdict(list)
    for item in items:
        buckets[geo_region_bucket(item["la"], item["ln"])].append(item)
    keys = sorted(buckets.keys(), key=lambda k: -len(buckets[k]))
    cursors = {k: 0 for k in keys}
    picked = []
    while len(picked) < limit:
        progressed = False
        for key in keys:
            i = cursors[key]
            if i >= len(buckets[key]):
                continue
            picked.append(buckets[key][i])
            cursors[key] = i + 1
            progressed = True
            if len(picked) >= limit:
                break
        if not progressed:
            break
    return picked


def write_json_array(path_no_ext: str, rows: list) -> None:
    """compact-json.js writeJsonArrayFile 과 같은 모양(탭 들여쓰기, 항목당 한 줄) + .gz."""
    if rows:
        body = "[\n" + ",\n".join("\t" + json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n"
    else:
        body = "[]\n"
    data = body.encode("utf-8")
    with open(path_no_ext + ".json", "wb") as fh:
        fh.write(data)
    with open(path_no_ext + ".json.gz", "wb") as fh:
        # mtime=0 — 빌드마다 같은 바이트가 나오게
        fh.write(gzip.compress(data, compresslevel=9, mtime=0))


def write_json_object(path: str, obj: dict) -> None:
    data = (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    with open(path, "wb") as fh:
        fh.write(data)
    with open(path + ".gz", "wb") as fh:
        fh.write(gzip.compress(data, compresslevel=9, mtime=0))


def normalize_status(raw) -> str:
    return str(raw or "").strip().lower()


def status_rank(raw) -> int:
    key = normalize_status(raw)
    if not key:
        return 9
    for name, rank in STATUS_RANK.items():
        if name in key:
            return rank
    return 9


def status_allowed(raw) -> bool:
    key = normalize_status(raw)
    if not key:
        return False
    parts = [p.strip() for p in key.replace("/", ",").replace(";", ",").split(",")]
    for part in parts:
        if any(word in part for word in ACTIVE_STATUS_WORDS):
            return True
    return False


def as_number(value):
    if value is None:
        return None
    if isinstance(value, (int, float)) and math.isfinite(value):
        return float(value)
    text = str(value).strip().replace(",", "")
    if not text or text.lower() in ("na", "n/a", "nan", "none", "-"):
        return None
    try:
        num = float(text)
        return num if math.isfinite(num) else None
    except ValueError:
        return None


def clean_text(value):
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def omit_empty(meta: dict) -> dict:
    return {k: v for k, v in meta.items() if v not in (None, "")}


# ---------------------------------------------------------------------------
# 1) IXP — World Bank (CC BY 4.0)
# ---------------------------------------------------------------------------
def build_internet_exchanges(cache_dir: str):
    raw = fetch(WORLD_BANK_IXP_CSV, cache_dir)
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
    rows = []
    dropped = 0
    for i, rec in enumerate(reader):
        lat, lng = as_number(rec.get("Lat")), as_number(rec.get("Lon"))
        name = clean_text(rec.get("ixpname"))
        if not name or not valid_lat_lng(lat, lng):
            dropped += 1
            continue
        participants = as_number(rec.get("participants_pch"))
        year = as_number(rec.get("year"))
        tier = 1 if (participants or 0) >= 100 else 2 if (participants or 0) >= 20 else 3
        meta = omit_empty(
            {
                "source": "worldbank-ixp",
                "country": clean_text(rec.get("country")),
                "city": clean_text(rec.get("city")),
                "status": clean_text(rec.get("status_pch")),
                "participants": int(participants) if participants is not None else None,
                "year": int(year) if year else None,
                "url": clean_text(rec.get("url")),
                "coordPrecision": "city",
            }
        )
        rows.append(
            {
                "i": f"wb-ixp-{i}",
                "k": "internet-exchange",
                "n": name,
                "la": round_coord(lat, 4),
                "ln": round_coord(lng, 4),
                "s": tier,
                "m": meta,
                "_sort": (-(participants or 0), tier, name.lower()),
            }
        )
    rows.sort(key=lambda r: (r["s"], r["_sort"]))
    for r in rows:
        r.pop("_sort", None)
    countries = len({r["m"].get("country") for r in rows if r["m"].get("country")})
    info = {
        "layerId": "internet-exchanges",
        "file": "internet-exchanges.json",
        "kind": "internet-exchange",
        "source": "World Bank — Internet Exchange Points (globally geocoded IXP list)",
        "sourceUrl": WORLD_BANK_IXP_PAGE,
        "license": "CC BY 4.0",
        "attribution": "World Bank, Internet Exchange Points (CC BY 4.0); underlying PCH/PeeringDB/HE listing geocoded with GeoNames",
        "release": "World Bank Data Catalog release 2020 (year field 2006–2018)",
        "rows": len(rows),
        "dropped": dropped,
        "countries": countries,
        "coordPrecision": "city",
    }
    return rows, info


# ---------------------------------------------------------------------------
# 2) GEM 트래커 → gem-*.json (CC BY 4.0, 미러 GeoParquet)
# ---------------------------------------------------------------------------
def _bbox_center(bbox):
    if not bbox:
        return None, None
    xmin, ymin = bbox.get("xmin"), bbox.get("ymin")
    if xmin is None or ymin is None:
        return None, None
    return ymin, xmin  # bbox.ymin = lat, bbox.xmin = lng (points)


def convert_gem_tracker(defn: dict, cache_dir: str):
    url = GEM_MIRROR_BASE + defn["collection"]
    path = os.path.join(cache_dir, "parquet_" + defn["collection"].replace("/", "_"))
    if not os.path.exists(path):
        data = fetch(url, cache_dir)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as fh:
            fh.write(data)

    table = pq.read_table(path)
    columns = set(table.schema.names)
    need = [c for c in (defn.get("name"), defn.get("status"), defn.get("capacity"), defn.get("country"), defn.get("id")) if c]
    need.append("bbox")
    for flag in defn.get("exclude_flags", []):
        if flag in columns:
            need.append(flag)
    if defn.get("row_filter"):
        need.append(defn["row_filter"][0])
    missing = [c for c in need if c not in columns]
    if missing:
        raise RuntimeError(f"{defn['layer']}: 미러 스키마에 컬럼 없음 {missing}")
    rows_raw = table.select(sorted(set(need))).to_pylist()

    points = []
    seen = set()
    dropped_no_coord = 0
    dropped_status = 0
    dropped_license = 0
    for idx, row in enumerate(rows_raw):
        if defn.get("row_filter"):
            fcol, fval = defn["row_filter"]
            if str(row.get(fcol) or "").strip().lower() != fval:
                continue
        if any(row.get(flag) for flag in defn.get("exclude_flags", []) if flag in columns):
            dropped_license += 1
            continue
        status = row.get(defn["status"]) if defn.get("status") else "operating"
        # 상태가 비어 있는 행은 가동·건설 여부를 확인할 수 없으므로 싣지 않는다
        if defn.get("status") and not status_allowed(status):
            dropped_status += 1
            continue
        lat, lng = _bbox_center(row.get("bbox"))
        if not valid_lat_lng(lat, lng):
            dropped_no_coord += 1
            continue
        name = clean_text(row.get(defn["name"])) or f"{defn['layer']}-{idx}"
        capacity = as_number(row.get(defn["capacity"])) if defn.get("capacity") else None
        raw_id = clean_text(row.get(defn["id"])) if defn.get("id") else None
        pid = f"{defn['layer']}-{raw_id or f'{round_coord(lat, 3)}_{round_coord(lng, 3)}_{idx}'}"
        pid = "-".join(pid.split())[:120]
        if pid in seen:
            continue
        seen.add(pid)
        rank = status_rank(status)
        meta = omit_empty(
            {
                "source": "gem",
                "status": clean_text(status),
                "country": clean_text(row.get(defn["country"])) if defn.get("country") else None,
                "capacity": capacity,
            }
        )
        points.append(
            {
                "i": pid,
                "k": defn["kind"],
                "n": name,
                "la": round_coord(lat, 4),
                "ln": round_coord(lng, 4),
                "s": rank,
                "m": meta,
                "_rank": rank,
                "_cap": capacity or 0,
            }
        )

    eligible = len(points) + dropped_no_coord
    if eligible >= 50 and dropped_no_coord / eligible > 0.5:
        raise RuntimeError(
            f"{defn['layer']}: 좌표 파싱 실패율 {dropped_no_coord / eligible:.1%} — 미러 스키마를 확인하라"
        )

    points.sort(key=lambda p: (p["_rank"], -p["_cap"], p["n"]))
    cleaned = []
    for p in points:
        p.pop("_rank", None)
        p.pop("_cap", None)
        cleaned.append(p)
    capped = cap_array_geographic(cleaned, defn["cap"])

    info = {
        "layerId": defn["layer"],
        "file": defn["layer"] + ".json",
        "kind": defn["kind"],
        "source": "Global Energy Monitor — " + defn["release"],
        "sourceUrl": GEM_MIRROR_PAGE,
        "license": "CC BY 4.0",
        "attribution": "Global Energy Monitor, " + defn["release"] + " (CC BY 4.0)",
        "release": defn["release"],
        "rows": len(capped),
        "eligible": len(cleaned),
        "countries": len({p["m"].get("country") for p in capped if p["m"].get("country")}),
        "truncated": len(capped) < len(cleaned),
        "droppedStatus": dropped_status,
        "droppedNoCoord": dropped_no_coord,
        "droppedLicenseFlag": dropped_license,
    }
    sampling = {
        "file": defn["layer"] + ".json",
        "total": len(cleaned),
        "shipped": len(capped),
        "truncated": len(capped) < len(cleaned),
        "sampling": "geo-stratified" if len(capped) < len(cleaned) else "complete",
        "rank": "status,capacity",
    }
    return capped, info, sampling


# ---------------------------------------------------------------------------
# 3) LNG 터미널 — GEM GGIT 2026-10, 터미널(projectid) 단위로 묶는다
# ---------------------------------------------------------------------------
def build_lng_terminals(cache_dir: str):
    path = os.path.join(cache_dir, "parquet_oil-and-gas_lng-terminals_lng-terminals.parquet")
    if not os.path.exists(path):
        data = fetch(GEM_MIRROR_BASE + "oil-and-gas/lng-terminals/lng-terminals.parquet", cache_dir)
        with open(path, "wb") as fh:
            fh.write(data)
    rows = pq.read_table(path).to_pylist()
    allowed = ("operating", "construction", "proposed")
    groups = defaultdict(list)
    for r in rows:
        if normalize_status(r.get("status")) in allowed:
            groups[r.get("projectid") or r.get("terminalname")].append(r)

    points = []
    for project_id, units in groups.items():
        lats, lngs = [], []
        for u in units:
            lat, lng = _bbox_center(u.get("bbox"))
            if valid_lat_lng(lat, lng):
                lats.append(lat)
                lngs.append(lng)
        if not lats:
            continue
        lat = sum(lats) / len(lats)
        lng = sum(lngs) / len(lngs)
        primary = min(units, key=lambda u: status_rank(u.get("status")))
        rank = status_rank(primary.get("status"))
        capacity = sum(
            (as_number(u.get("capacityinmtpa")) or 0.0) for u in units
        )
        start_years = [
            int(y)
            for y in (as_number(u.get("actualstartyear")) or as_number(u.get("start_year")) for u in units)
            if y
        ]
        meta = omit_empty(
            {
                "source": "gem",
                "status": normalize_status(primary.get("status")),
                "facilityType": clean_text(primary.get("facilitytype")),
                "country": clean_text(primary.get("country_area")),
                "units": len(units),
                "capacityMtpa": round(capacity, 2) if capacity else None,
                "owner": clean_text(primary.get("owner")),
                "operator": clean_text(primary.get("operator")),
                "installation": clean_text(primary.get("installation_type")),
                "startYear": min(start_years) if start_years else None,
                "wiki": clean_text(primary.get("wiki")),
            }
        )
        points.append(
            {
                "i": f"lng-{project_id}",
                "k": "lng-terminal",
                "n": clean_text(primary.get("terminalname")) or f"LNG {project_id}",
                "la": round_coord(lat, 4),
                "ln": round_coord(lng, 4),
                "s": rank,
                "m": meta,
                "_rank": rank,
                "_cap": capacity,
            }
        )
    points.sort(key=lambda p: (p["_rank"], -p["_cap"], p["n"]))
    for p in points:
        p.pop("_rank", None)
        p.pop("_cap", None)
    countries = len({p["m"].get("country") for p in points if p["m"].get("country")})
    info = {
        "layerId": "lng-terminals",
        "file": "lng-terminals.json",
        "kind": "lng-terminal",
        "source": "Global Energy Monitor — Global Gas Infrastructure Tracker, LNG terminals, October 2026",
        "sourceUrl": GEM_MIRROR_PAGE,
        "license": "CC BY 4.0",
        "attribution": "Global Energy Monitor, Global Gas Infrastructure Tracker, October 2026 (CC BY 4.0)",
        "release": "Global Gas Infrastructure Tracker, October 2026",
        "rows": len(points),
        "units": sum(len(v) for v in groups.values()),
        "countries": countries,
        "droppedStatuses": "cancelled / shelved / retired / idled / mothballed 제외",
    }
    return points, info


# ---------------------------------------------------------------------------
# 4) 정유소 — Climate TRACE v6 oil-and-gas-refining (CC BY 4.0)
# ---------------------------------------------------------------------------
def build_oil_refineries(cache_dir: str):
    raw = fetch(CT_REFINERIES_API, cache_dir)
    assets = json.loads(raw).get("assets", [])
    points = []
    dropped = 0
    for a in assets:
        centroid = (a.get("Centroid") or {}).get("Geometry") or []
        if len(centroid) != 2 or not valid_lat_lng(centroid[1], centroid[0]):
            dropped += 1
            continue
        lng, lat = float(centroid[0]), float(centroid[1])
        name = clean_text(a.get("Name")) or f"Refinery {a.get('Id')}"
        summary = a.get("EmissionsSummary") or []
        capacity = None
        for s in summary:
            if s.get("Capacity") is not None:
                capacity = as_number(s.get("Capacity"))
                break
        owners = a.get("Owners") or []
        owner = ", ".join([o.get("CompanyName") for o in owners if o.get("CompanyName")]) or None
        tier = 1 if (capacity or 0) >= 500_000 else 2 if (capacity or 0) >= 100_000 else 3
        meta = omit_empty(
            {
                "source": "climate-trace-v6",
                "country": clean_text(a.get("Country")),
                "capacityBpd": capacity,
                "assetType": clean_text(a.get("AssetType")),
                "owner": owner,
                "nativeId": clean_text(a.get("NativeId")),
            }
        )
        points.append(
            {
                "i": f"ct-refinery-{a.get('Id')}",
                "k": "oil-refinery",
                "n": name,
                "la": round_coord(lat, 4),
                "ln": round_coord(lng, 4),
                "s": tier,
                "m": meta,
                "_rank": tier,
                "_cap": capacity or 0,
            }
        )
    points.sort(key=lambda p: (p["_rank"], -p["_cap"], p["n"]))
    for p in points:
        p.pop("_rank", None)
        p.pop("_cap", None)
    countries = len({p["m"].get("country") for p in points if p["m"].get("country")})
    info = {
        "layerId": "oil-refineries",
        "file": "oil-refineries.json",
        "kind": "oil-refinery",
        "source": "Climate TRACE v6 — oil and gas refining assets",
        "sourceUrl": CT_DATA_PAGE,
        "license": "CC BY 4.0",
        "attribution": "Climate TRACE (CC BY 4.0)",
        "release": "Climate TRACE v6 oil and gas refining assets (API snapshot 2026-12-27)",
        "rows": len(points),
        "dropped": dropped,
        "countries": countries,
    }
    return points, info


# ---------------------------------------------------------------------------
# 5) 원자력 발전소 — GEM Nuclear Power Tracker 2026-08, 발전소(location) 단위
# ---------------------------------------------------------------------------
def build_nuclear_sites(cache_dir: str):
    path = os.path.join(cache_dir, "parquet_nuclear")
    if not os.path.exists(path):
        data = fetch(GEM_MIRROR_BASE + "renewables-and-other-power/nuclear/nuclear.parquet", cache_dir)
        with open(path, "wb") as fh:
            fh.write(data)
    rows = pq.read_table(
        path,
        columns=[
            "country_area", "project_name", "unit_name", "capacity_mw", "status", "reactor_type",
            "owner", "operator", "gem_location_id", "wiki_url", "start_year", "bbox",
        ],
    ).to_pylist()
    allowed = ("operating", "construction", "proposed", "announced", "pre-construction")
    groups = defaultdict(list)
    for r in rows:
        if normalize_status(r.get("status")) in allowed:
            groups[r.get("gem_location_id") or r.get("project_name")].append(r)

    points = []
    for loc_id, units in groups.items():
        lats, lngs = [], []
        for u in units:
            lat, lng = _bbox_center(u.get("bbox"))
            if valid_lat_lng(lat, lng):
                lats.append(lat)
                lngs.append(lng)
        if not lats:
            continue
        lat = sum(lats) / len(lats)
        lng = sum(lngs) / len(lngs)
        primary = min(units, key=lambda u: status_rank(u.get("status")))
        rank = status_rank(primary.get("status"))
        active_capacity = sum(
            (as_number(u.get("capacity_mw")) or 0.0)
            for u in units
            if status_rank(u.get("status")) <= 2
        )
        meta = omit_empty(
            {
                "source": "gem",
                "status": normalize_status(primary.get("status")),
                "country": clean_text(primary.get("country_area")),
                "units": len(units),
                "capacityMw": round(active_capacity, 1) if active_capacity else None,
                "reactorType": clean_text(primary.get("reactor_type")),
                "operator": clean_text(primary.get("operator")),
                "wiki": clean_text(primary.get("wiki_url")),
            }
        )
        points.append(
            {
                "i": f"nuclear-{loc_id}",
                "k": "nuclear-site",
                "n": clean_text(primary.get("project_name")) or f"Nuclear {loc_id}",
                "la": round_coord(lat, 4),
                "ln": round_coord(lng, 4),
                "s": rank,
                "m": meta,
                "_rank": rank,
                "_cap": active_capacity,
            }
        )
    points.sort(key=lambda p: (p["_rank"], -p["_cap"], p["n"]))
    for p in points:
        p.pop("_rank", None)
        p.pop("_cap", None)
    countries = len({p["m"].get("country") for p in points if p["m"].get("country")})
    info = {
        "layerId": "nuclear-sites",
        "file": "nuclear-sites.json",
        "kind": "nuclear-site",
        "source": "Global Energy Monitor — Global Nuclear Power Tracker, August 2026",
        "sourceUrl": GEM_MIRROR_PAGE,
        "license": "CC BY 4.0",
        "attribution": "Global Energy Monitor, Global Nuclear Power Tracker, August 2026 (CC BY 4.0)",
        "release": "Global Nuclear Power Tracker, August 2026",
        "rows": len(points),
        "units": sum(len(v) for v in groups.values()),
        "countries": countries,
    }
    return points, info


# ---------------------------------------------------------------------------
# 6) 핵심광물 매장지 — USGS Professional Paper 1802 (public domain)
# ---------------------------------------------------------------------------
def build_critical_minerals(cache_dir: str):
    raw = fetch(USGS_PP1802_ZIP, cache_dir, timeout=180)
    tmp_dir = os.path.join(cache_dir, "pp1802")
    os.makedirs(tmp_dir, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        zf.extractall(tmp_dir)
    import shapefile  # pyshp

    reader = shapefile.Reader(os.path.join(tmp_dir, "PP1802_CritMin_pts"), encoding="utf-8", encodingErrors="replace")
    points = []
    dropped = 0
    for idx, (rec, shp) in enumerate(zip(reader.records(), reader.shapes())):
        d = rec.as_dict()
        if shp.points:
            lng, lat = shp.points[0][0], shp.points[0][1]
        else:
            lng, lat = d.get("LONGITUDE"), d.get("LATITUDE")
        if not valid_lat_lng(lat, lng):
            dropped += 1
            continue
        name = clean_text(d.get("DEPOSIT_NA")) or "Unnamed deposit"
        mineral = clean_text(d.get("CRITICAL_M")) or "Critical mineral"
        meta = omit_empty(
            {
                "source": "usgs-pp1802",
                "mineralType": mineral,
                "commodity": mineral,
                "depositType": clean_text(d.get("DEPOSIT_TY")),
                "country": clean_text(d.get("LOCATION")),
                "region": clean_text(d.get("LOC_DETAIL")),
            }
        )
        points.append(
            {
                "i": f"usgs-cm-{idx}",
                "k": "resource",
                "n": name,
                "la": round_coord(lat, 4),
                "ln": round_coord(lng, 4),
                "s": 2,
                "m": meta,
            }
        )
    points.sort(key=lambda p: p["n"].lower())
    countries = len({p["m"].get("country") for p in points if p["m"].get("country")})
    minerals = len({p["m"].get("mineralType") for p in points if p["m"].get("mineralType")})
    info = {
        "layerId": "critical-minerals",
        "file": "resources.json",
        "kind": "resource",
        "source": "USGS Professional Paper 1802 — Global Distribution of Selected Mines, Deposits, and Districts of Critical Minerals (2017)",
        "sourceUrl": USGS_PP1802_PAGE,
        "license": "Public domain (U.S. Government work)",
        "attribution": "U.S. Geological Survey, Global Distribution of Selected Mines, Deposits, and Districts of Critical Minerals (PP 1802, 2017)",
        "release": "USGS data release 10.5066/F7GH9GQR (2017)",
        "rows": len(points),
        "dropped": dropped,
        "countries": countries,
        "mineralGroups": minerals,
    }
    return points, info


# ---------------------------------------------------------------------------
# 7) 대형 댐 — Global Dam Watch v1.0 (CC BY 4.0)
#    장벽 41,145곳 중 저수용량 1,000 MCM↑ · 댐 높이 100 m↑ · 저수면적 100 km²↑ · 수력 100 MW↑ 만 "대형"으로 고른다.
#    수력 발전소는 이 파일이 아니라 GEM gem-hydro 레이어가 맡는다.
# ---------------------------------------------------------------------------
def _gdw_num(value):
    if isinstance(value, (int, float)) and value > -90:
        return float(value)
    return None


def build_dams(cache_dir: str):
    raw = fetch(GDW_DAMS_ZIP, cache_dir, timeout=240)
    tmp_dir = os.path.join(cache_dir, "gdw")
    os.makedirs(tmp_dir, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        zf.extractall(tmp_dir)
    import shapefile  # pyshp

    reader = shapefile.Reader(os.path.join(tmp_dir, "GDW_v1_0_shp", "GDW_barriers_v1_0"), encoding="utf-8", encodingErrors="replace")
    points = []
    total = 0
    dropped = 0
    for rec, shp in zip(reader.iterRecords(), reader.iterShapes()):
        total += 1
        d = rec.as_dict()
        capacity = _gdw_num(d.get("CAP_MCM"))
        height = _gdw_num(d.get("DAM_HGT_M"))
        area = _gdw_num(d.get("AREA_SKM"))
        power = _gdw_num(d.get("POWER_MW"))
        if not ((capacity or 0) >= 1000 or (height or 0) >= 100 or (area or 0) >= 100 or (power or 0) >= 100):
            continue
        if not shp.points:
            dropped += 1
            continue
        lng, lat = shp.points[0][0], shp.points[0][1]
        if not valid_lat_lng(lat, lng):
            dropped += 1
            continue
        # 이름이 없는 장벽(GDW 7425~ 등 신규 추가분 51곳)은 지도에서 식별할 수 없어 싣지 않는다
        name = clean_text(d.get("DAM_NAME")) or clean_text(d.get("RES_NAME")) or clean_text(d.get("ALT_NAME"))
        if not name:
            dropped += 1
            continue
        tier = 1 if ((capacity or 0) >= 10000 or (height or 0) >= 150 or (power or 0) >= 1000) else 2 if ((capacity or 0) >= 3000 or (height or 0) >= 100 or (power or 0) >= 300) else 3
        year = _gdw_num(d.get("YEAR_DAM"))
        meta = omit_empty(
            {
                "source": "gdw-v1",
                "country": clean_text(d.get("COUNTRY")),
                "river": clean_text(d.get("RIVER")),
                "damType": clean_text(d.get("DAM_TYPE")),
                "heightM": height,
                "capacityMcm": capacity,
                "areaSkm": area,
                "powerMw": power,
                "year": int(year) if year else None,
                "mainUse": clean_text(d.get("MAIN_USE")),
            }
        )
        points.append(
            {
                "i": f"gdw-dam-{d.get('GDW_ID')}",
                "k": "dam",
                "n": name,
                "la": round_coord(lat, 4),
                "ln": round_coord(lng, 4),
                "s": tier,
                "m": meta,
                "_rank": tier,
                "_cap": capacity or 0,
            }
        )
    points.sort(key=lambda p: (p["_rank"], -p["_cap"], p["n"]))
    for p in points:
        p.pop("_rank", None)
        p.pop("_cap", None)
    countries = len({p["m"].get("country") for p in points if p["m"].get("country")})
    info = {
        "layerId": "dams",
        "file": "dams.json",
        "kind": "dam",
        "source": "Global Dam Watch database v1.0 — barriers (large dams)",
        "sourceUrl": GDW_DAMS_PAGE,
        "license": "CC BY 4.0",
        "attribution": "Global Dam Watch v1.0 (Lehner et al., 2024; CC BY 4.0)",
        "release": "Global Dam Watch database v1.0 (2024)",
        "rows": len(points),
        "sourceRows": total,
        "dropped": dropped,
        "countries": countries,
        "selection": "CAP_MCM>=1000 | DAM_HGT_M>=100 | AREA_SKM>=100 | POWER_MW>=100",
    }
    return points, info


# ---------------------------------------------------------------------------
def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=DEFAULT_OUT)
    parser.add_argument("--cache-dir", default=os.path.join(ROOT, ".cache", "infra-static"))
    parser.add_argument("--only", default="", help="쉼표로 구분한 layerId 만 빌드")
    args = parser.parse_args()
    out = args.out
    os.makedirs(out, exist_ok=True)
    only = {x.strip() for x in args.only.split(",") if x.strip()}

    def wanted(layer_id: str) -> bool:
        return not only or layer_id in only

    datasets = []
    sampling_layers = {}

    if wanted("internet-exchanges"):
        rows, info = build_internet_exchanges(args.cache_dir)
        write_json_array(os.path.join(out, "internet-exchanges"), rows)
        datasets.append(info)
        print(f"   internet-exchanges: {len(rows)} rows ({info['countries']} countries)")

    if wanted("lng-terminals"):
        rows, info = build_lng_terminals(args.cache_dir)
        write_json_array(os.path.join(out, "lng-terminals"), rows)
        datasets.append(info)
        print(f"   lng-terminals: {len(rows)} terminals ({info['countries']} countries)")

    if wanted("oil-refineries"):
        rows, info = build_oil_refineries(args.cache_dir)
        write_json_array(os.path.join(out, "oil-refineries"), rows)
        datasets.append(info)
        print(f"   oil-refineries: {len(rows)} rows ({info['countries']} countries)")

    if wanted("nuclear-sites"):
        rows, info = build_nuclear_sites(args.cache_dir)
        write_json_array(os.path.join(out, "nuclear-sites"), rows)
        datasets.append(info)
        print(f"   nuclear-sites: {len(rows)} plants ({info['countries']} countries)")

    if wanted("critical-minerals"):
        rows, info = build_critical_minerals(args.cache_dir)
        write_json_array(os.path.join(out, "resources"), rows)
        datasets.append(info)
        print(f"   resources (USGS critical minerals): {len(rows)} rows ({info['countries']} countries)")

    if wanted("dams"):
        rows, info = build_dams(args.cache_dir)
        write_json_array(os.path.join(out, "dams"), rows)
        datasets.append(info)
        print(f"   dams (Global Dam Watch): {len(rows)} of {info['sourceRows']} barriers ({info['countries']} countries)")

    for defn in GEM_TRACKERS:
        if not wanted(defn["layer"]):
            continue
        rows, info, sampling = convert_gem_tracker(defn, args.cache_dir)
        write_json_array(os.path.join(out, defn["layer"]), rows)
        datasets.append(info)
        sampling_layers[defn["kind"]] = sampling
        print(f"   {defn['layer']}: {info['rows']}/{info['eligible']} (cap {defn['cap']}) "
              f"status-drop {info['droppedStatus']} license-drop {info['droppedLicenseFlag']}")

    write_json_object(
        os.path.join(out, "infra-static-datasets.manifest.json"),
        {
            "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "profile": "lite",
            "fetchedAt": FETCHED_AT,
            "policy": "Commercial-safe licenses only (CC BY 4.0 / U.S. Government public domain). No CC BY-NC. Every row has a real source coordinate; 0,0 and out-of-range dropped.",
            "datasets": datasets,
        },
    )
    if sampling_layers:
        write_json_object(
            os.path.join(out, "gem-sampling-manifest.json"),
            {
                "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "profile": "lite",
                "note": "GEM 레이어는 성능 상한(cap) 때문에 지리 층화 추출된 표본이다. 정렬은 status rank → capacity 순이며, capArrayGeographic 이 지역 버킷 라운드로빈으로 뽑는다. 전수가 아니다.",
                "layers": sampling_layers,
            },
        )
    print("완료 —", out)


if __name__ == "__main__":
    main()
