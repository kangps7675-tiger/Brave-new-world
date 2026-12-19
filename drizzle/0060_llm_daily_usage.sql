-- llm_daily_usage: 서버 키로 부르는 Claude(Anthropic) 호출의 UTC 일자 사용량.
--
-- 화면을 여는 방문자 수만큼 유료 LLM 호출이 늘면 비용이 선형으로 커진다(수십만이 몰릴 때).
-- src/lib/llm/llmCallGuard.ts 가 Claude 를 부르기 직전에 이 표의 calls 를 원자적으로 1 늘리고,
-- 하루 상한(LLM_DAILY_CAP, 기본 100회)에 닿으면 호출하지 않고 규칙 폴백으로 돌려준다.
-- 인메모리가 아니라 D1 이라 서버리스 인스턴스가 여럿이어도 한도를 함께 센다.
--   day       = UTC YYYY-MM-DD
--   calls     = 그날 예약한 Claude 호출 수
--   capped_at = 처음 상한에 닿은 시각 (UTC ISO), 안 닿았으면 NULL
CREATE TABLE IF NOT EXISTS llm_daily_usage (
  day TEXT PRIMARY KEY NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  capped_at TEXT,
  updated_at TEXT NOT NULL
);
