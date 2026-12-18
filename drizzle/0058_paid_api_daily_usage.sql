-- paid_api_daily_usage: 유료 API 원천별 UTC 일자 호출 수와 상한 도달 시각.
--
-- 트래픽이 몰리면 방문자 수만큼 유료 원천 호출이 늘어 비용이 선형으로 커진다.
-- src/lib/paidApiGuard.ts 가 upstream 요청 직전에 이 표의 calls 를 1 늘리고,
-- 상한(cap)에 닿으면 호출을 멈춘다. 인메모리가 아니라 D1 이라 서버리스 인스턴스가 함께 쓴다.
--   source = adsb | marinetraffic | datalastic | opensky
--   day    = UTC YYYY-MM-DD
--   capped_at = 처음 상한에 닿은 시각 (UTC ISO), 안 닿았으면 NULL
CREATE TABLE IF NOT EXISTS paid_api_daily_usage (
  source TEXT NOT NULL,
  day TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  capped_at TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (source, day)
);
CREATE INDEX IF NOT EXISTS idx_paid_api_daily_usage_day ON paid_api_daily_usage (day);
