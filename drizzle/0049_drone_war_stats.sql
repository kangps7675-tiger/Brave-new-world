-- 드론 공격 자동기록 — 개전일(2022-02-24)부터의 년·월·일·시간 집계.
--
-- 하루 한 줄(drone_daily_stats)
--   uav_kills           우크라이나 총참모부 일일 UAV 격추(russianwarship.rip, 전선 전체)
--   launched            장거리 공격 드론 발사 — 2026-11-07까지 공군 발표(ua-air-defense-tracker.org),
--                       그 뒤는 mapa.ua. 공식 발표가 없는 밤은 사이트 집계(total_drones)로 채우고 source로 구분한다.
--   launched_destroyed  같은 밤 격추(공군 발표)
--   hit_locations       피격 지점 수
--   mapa_*              mapa.ua 원값(참고용)
--   source              airdef | mapa | mapa-site
--
-- 시간 한 줄(drone_hourly_logs)
--   started_attacks     그 시간에 시작된 공습 수(mapa.ua)
--   launched/…          그 공습의 발사·격추
--   uav_kills           그 시간에 늘어난 총참모부 격추 누계(10분 크론이 차이를 더한다)
--   uav_total           그 시점 누계
-- 값이 없는 칸은 0이 아니라 NULL로 둔다. 화면은 0과 '자료 없음'을 섞지 않는다.

CREATE TABLE IF NOT EXISTS drone_daily_stats (
  day TEXT PRIMARY KEY NOT NULL,
  war_day INTEGER,
  uav_kills INTEGER,
  uav_total INTEGER,
  launched INTEGER,
  launched_destroyed INTEGER,
  hit_locations INTEGER,
  mapa_launched INTEGER,
  mapa_shot_down INTEGER,
  mapa_drones INTEGER,
  source TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS drone_hourly_logs (
  hour_bucket TEXT PRIMARY KEY NOT NULL,
  started_attacks INTEGER NOT NULL DEFAULT 0,
  launched INTEGER,
  launched_destroyed INTEGER,
  hit_locations INTEGER,
  uav_kills INTEGER,
  uav_total INTEGER,
  mapa_drones INTEGER,
  source TEXT,
  recorded_at TEXT NOT NULL
);

-- 최근 구간만 훑어 읽는다 (API·크론 공통)
CREATE INDEX IF NOT EXISTS idx_drone_daily_stats_day ON drone_daily_stats (day);
CREATE INDEX IF NOT EXISTS idx_drone_hourly_logs_hour ON drone_hourly_logs (hour_bucket);
