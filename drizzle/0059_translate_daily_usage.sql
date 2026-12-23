-- translate_daily_usage: 유료 번역 API의 UTC 일자 글자 수 사용량.
--
-- 화면을 열 때마다 같은 기사를 다시 번역하면 유료 번역(DeepL·Google Cloud) 요금이 글자 수만큼
-- 나간다(2026-12 3일 30만 원). src/lib/translateGuard.ts 가 공급자를 부르기 직전에 이 표의
-- used_chars 를 원자적으로 늘리고, 하루 상한(TRANSLATE_DAILY_CHAR_BUDGET)을 넘는 요청은
-- 번역하지 않고 원문을 그대로 돌려준다. 인메모리가 아니라 D1 이라 서버리스·워커 인스턴스가
-- 여럿이어도 한도를 함께 센다.
--   day        = UTC YYYY-MM-DD
--   used_chars = 그날 예약한 글자 수 합
--   capped_at  = 처음 상한에 닿은 시각 (UTC ISO), 안 닿았으면 NULL
CREATE TABLE IF NOT EXISTS translate_daily_usage (
  day TEXT PRIMARY KEY NOT NULL,
  used_chars INTEGER NOT NULL DEFAULT 0,
  capped_at TEXT,
  updated_at TEXT NOT NULL
);
