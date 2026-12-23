-- 평시 대비 이상 배수(베이스라인) 일별 표본 — drizzle/0064.
-- 예: thermal_frp:<facilityId> = 시설 반경 30km 안 그날 최대 FIRMS FRP(MW).
-- 크론 워커가 이미 수집한 무료 자료에서 하루 한 행씩 upsert 하고, 화면은 지난 날들만 평균·표준편차로 본다.
-- 표본이 모자라면 숫자를 지어내지 않고 「기준선 수집 중」으로 표시한다.
CREATE TABLE IF NOT EXISTS signal_baseline_daily (
  metric TEXT NOT NULL,
  day TEXT NOT NULL,              -- YYYY-MM-DD (UTC)
  value REAL NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_signal_baseline_daily_key
  ON signal_baseline_daily (metric, day);

CREATE INDEX IF NOT EXISTS idx_signal_baseline_daily_day
  ON signal_baseline_daily (day);
