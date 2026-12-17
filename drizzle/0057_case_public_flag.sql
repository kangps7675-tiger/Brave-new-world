-- 사건 파일 공개 표시
--
-- 사건 읽기 API는 «추측하기 어려운 번호를 아는 사람만 본다»는 전제라서, 일반 유저가
-- 「기사 확인하기」로 만든 사건을 검색에 그대로 올리면 남의 조사 내용이 드러난다.
-- 편집자가 켠 사건만 검색에 나오게 하려고 칸 하나를 둔다. 기본값은 0(비공개)이다.
-- 이 값은 근거나 판정이 아니라 노출 설정이라 case_revisions에는 남기지 않는다.
ALTER TABLE cases ADD COLUMN is_public integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_cases_public ON cases (is_public, updated_at);
