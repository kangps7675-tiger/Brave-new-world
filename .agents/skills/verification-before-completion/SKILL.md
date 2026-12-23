---
name: verification-before-completion
description: |
  Use before claiming a task is complete, before reporting test or lint results,
  before describing what a file, commit, PR, or CI check contains, and before
  quoting any number, date, source, or status. Forces the agent to confirm every
  claim against real tool output, saved files, and recent command results instead
  of memory, inference, or an earlier run. Prevents hallucinated completion and
  ungrounded facts.
---

# Verification before completion

작업이 끝났다고 말하기 전, 사실을 보고하기 전에 실제 도구 출력으로 확인한다.
기억과 추론은 근거가 아니다. 확인하지 않은 것은 확인했다고 쓰지 않는다.

## 언제 쓰는가

- "완료했다", "고쳤다", "적용됐다"를 쓰기 전
- 테스트·린트·검증 명령의 결과를 쓰기 전
- 파일 내용, 함수 이름, 줄 번호, 커밋, PR, CI 상태를 말하기 전
- 숫자·날짜·출처·인용·판정을 보고하기 전
- 다른 에이전트·도구·사용자의 말을 근거로 이어서 작업할 때

## 규칙

1. **실행하지 않은 검증을 통과했다고 쓰지 않는다.** 명령을 실제로 돌리고 exit code, 통과·실패한 테스트 수, 오류 메시지를 출력에서 확인한다. 일부만 돌렸으면 "일부만 확인"이라고 적는다.
2. **읽지 않은 파일의 내용을 단정하지 않는다.** 파일 경로, 함수, 상수, 설정값, 줄 번호는 `read_file`·`grep_search`·`git show`로 원문을 확인한 뒤에만 말한다.
3. **기억과 문서를 믿기 전에 코드에서 한 번 확인한다.** `CLAUDE.md`·`AGENTS.md`·README에 적힌 문장이 지금 코드와 맞는지 확인한다. 오래된 문서를 근거로 틀린 답을 한 적이 있다.
4. **도구 호출이 성공했다고 요청한 결과가 끝난 것은 아니다.** 실제 상태(파일, 응답 본문, PR 상태, 캐시)를 다시 읽어 확인한다. 응답이 왔는데 화면·DB·배포가 그대로이면 끝난 것이 아니다.
5. **PR·CI 상태는 출력으로 확인한다.** `gh pr view`, `gh pr checks`, `gh run view --log-failed` 같은 명령의 결과로 확인한다. "통과할 것입니다", "머지 가능해 보입니다"는 완료 보고가 아니다. 머지하지 말라는 지시가 있으면 머지하지 않았음을 확인한다.
6. **확인하지 못한 것은 확인하지 못했다고 쓴다.** "미확인", "재지 못했다", "실패했다"를 분명히 적는다. 빈칸을 추측이나 예시로 채우지 않는다.
7. **숫자·날짜·출처·인용을 원문과 대조한다.** 없는 URL, 없는 출처, 없는 수치를 만들지 않는다. 계산한 값은 계산 과정과 입력을 함께 적는다. 반올림한 값은 반올림했다고 밝힌다.
8. **이전 실행의 결과를 현재 결과처럼 쓰지 않는다.** 다시 실행했으면 새 출력을 본다. 바꾼 파일이 없더라도 환경·캐시·동시 작업 때문에 달라질 수 있다.

## 절차

1. **주장 목록을 뽑는다.** 보고하려는 문장에서 검증 가능한 주장을 골라낸다. 예: "vitest 1,234개 통과", "PR #123 CI 4종 pass", "`aiGroundingGuard.ts`에 URL 검사 추가", "깨지는 테스트 없음".
2. **주장마다 확인 방법을 정한다.** 테스트는 실행 명령, 파일은 `read_file`·`grep_search`, PR·CI는 `gh pr view`·`gh pr checks`, 숫자는 원자료와 재계산, 시각·화면은 실제 캡처.
3. **실제 출력을 확인한다.** 명령의 tail만 보지 말고 실패·경고·skip 수를 함께 본다. 출력이 잘렸으면 잘리지 않은 부분이나 log 파일을 다시 읽는다.
4. **출력에 있는 것만 보고한다.** 출력에 없는 주장은 빼거나 "미확인"으로 분리한다. 빠진 결과·실패·한계를 함께 적는다.

## 이 저장소에서 자주 틀리는 곳

- `npm run lint`, `npm test`, `verify:*` 명령은 일부만 돌리고 전체 통과라고 쓰기 쉽다. 돌린 명령과 결과를 하나씩 적는다.
- `verify:product-spec`·`verify:security`·`verify:ui-tokens`는 스크립트가 `process.exitCode = 1`만 세울 수 있으니 종료 코드와 로그의 FAIL 줄을 함께 본다.
- 화면·지구본·알림 작업은 코드만 보고 "나아졌다"고 쓰지 않는다. 실제 빌드나 캡처, 측정 로그를 확인한다. 확인하지 못한 효과는 "재지 못했다"고 적는다.
- 데이터 수치(사상자, 확률, 통항량)는 출처 원문과 단위까지 대조한다. 없으면 "없음" 또는 "미확인"이다.
- AI가 만든 요약·보고서는 `src/lib/aiGroundingGuard.ts`를 거쳐야 한다. 글을 보고하기 전에 근거에 없는 URL·수치·출처·단정 표현이 없는지 확인한다.
- PR을 여는 작업이면 CI 네 종류(`quality`, `e2e`, `security`, `Workers Builds`)의 상태와 `MERGEABLE / CLEAN`을 `gh pr view` 출력으로 확인한다. 머지는 지시가 있을 때만 한다.

## 나쁜 보고와 고친 보고

- 나쁨: "테스트를 모두 통과했습니다. PR 준비 완료입니다."
- 고침(숫자는 실제 출력값으로 채운다): "`npx vitest run --maxWorkers=2` exit 0, 통과 N개·실패 0개(skip M개). `npm run lint` exit 0. PR #<번호> open. `gh pr checks` 기준 quality·e2e·security pass, Workers Builds는 아직 진행 중."
- 나쁨: "`src/lib/foo.ts`에 이미 가드가 있습니다."
- 고침(경로는 실제 파일로, 줄 번호는 `read_file` 출력에서 적는다): "`src/lib/foo.ts:<줄>`의 `guard()`가 URL을 검사합니다(`read_file`로 확인). 수치 검사는 없습니다(grep 결과 0건)."
