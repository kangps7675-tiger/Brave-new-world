-- 개장 전 트레이더 노트(아침 1통) — 구독자 메일 플랜·찍어둔 자산, 공용 AI 1줄 캐시, 심층 보고서 다이제스트.
--
-- plan            : 어느 절까지 싣는지(free | signal | pro | desk). 가격·결제와 무관하게 기본 free.
--                   free 는 5초 요약·1줄 근거 대조·오늘 일정, signal 은 앞으로 7일과 주간 시차 괴리,
--                   pro 는 AI 교차검증 1줄, desk 는 찍어둔 자산·거점과 반전 시나리오·심층 보고서 링크.
-- desk_watchlist : Desk 구독자가 찍어둔 자산·거점 토큰(쉼표 구분, 예: CL=F,TSM,choke-hormuz).
--                   지금은 값이 비어 있으면 절만 비운다(오류 아님).
ALTER TABLE email_subscribers ADD COLUMN plan TEXT NOT NULL DEFAULT 'free';
ALTER TABLE email_subscribers ADD COLUMN desk_watchlist TEXT NOT NULL DEFAULT '';

-- 공용 AI 1줄 캐시 — (한국시간 날짜, 플랜, 언어) 하나에 한 줄. 구독자가 몇 명이든 모델 호출은 1회.
-- 같은 키에 이미 글이 있으면 덮어쓰지 않는다(그날 처음 만든 글이 그날의 글).
CREATE TABLE IF NOT EXISTS trader_mail_summaries (
  date_key TEXT NOT NULL,              -- 한국시간 YYYY-MM-DD
  plan TEXT NOT NULL,                  -- free | signal | pro | desk
  lang TEXT NOT NULL,                  -- ko | en
  summary_text TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'ai',   -- ai
  model TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_trader_mail_summaries_key
  ON trader_mail_summaries (date_key, plan, lang);

-- 정기 심층 보고서(07:30 KST)가 남기는 아침용 요약 — 같은 시각의 아침 한 통이 이 절을 자기 것으로 싣는다.
-- 모닝 브리핑을 받는(active) 구독자에게는 심층 보고서를 따로 보내지 않는다(아침 1통 원칙).
CREATE TABLE IF NOT EXISTS trader_mail_deep_digests (
  date_key TEXT NOT NULL,              -- 한국시간 YYYY-MM-DD
  category TEXT NOT NULL,              -- 그날 요일의 분야(deepReportCategories id)
  lang TEXT NOT NULL,                  -- ko | en
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  sections INTEGER NOT NULL DEFAULT 6, -- 논문형 6단 절 수
  source TEXT NOT NULL DEFAULT 'rules',-- ai | rules
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_trader_mail_deep_digests_key
  ON trader_mail_deep_digests (date_key, category, lang);
