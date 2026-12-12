-- 심층 보고서 원고 보관 — 같은 날·같은 분야·같은 언어의 7단 줄글을 한 번만 쓴다.
--
-- 확인 직후에는 고른 분야(최대 7개)마다 한 통이 나가고, 정기 보고서는 같은 분야를 고른
-- 구독자 수만큼 나간다. 원고는 언어별로 한 번만 만들지만, 10분 크론의 재시도나 같은 날
-- 재발송(force)에서 같은 원고를 또 부르면 값만 나가고 글이 달라진다. 그래서 (날짜, 분야, 언어)
-- 하나에 원고 하나를 남긴다.
--
-- narrative_json: 메일이 그리는 7단 줄글(안내·요약·1~6번 절·출처)을 그대로 담는다.
-- source: ai(모델이 씀) 또는 rules(규칙 조립). 지금은 ai만 남기고, 규칙 조립은 남기지 않는다.
-- 표가 없는 배포에서도 발송은 그대로 가도록 코드가 읽기·쓰기 실패를 넘긴다.

CREATE TABLE IF NOT EXISTS deep_report_drafts (
  date_key TEXT NOT NULL,              -- 한국시간 YYYY-MM-DD
  category TEXT NOT NULL,              -- 분야(deepReportCategories id)
  lang TEXT NOT NULL,                  -- ko | en
  narrative_json TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'ai',
  model TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (date_key, category, lang)
);

CREATE INDEX IF NOT EXISTS idx_deep_report_drafts_at
  ON deep_report_drafts (created_at);
