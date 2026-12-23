# 메일 보내는 주소를 crosscheckglobe.com으로 옮기기

> 2026-12-24 가비아에서 도메인을 `verdictglobe.com` → `crosscheckglobe.com`으로 바꿨다. Resend·DNS 인증은 새 도메인 기준으로 처음부터 다시 해야 한다.

2026-12-23 기준 확인한 상태:

- 아침 브리핑·심층 보고서·확인 메일은 전부 `onboarding@resend.dev`(표시 이름 `conflict-view`)에서 나간다. 이 값은 코드가 아니라 ingest 워커 시크릿 `EMAIL_FROM`에 들어 있다.
- `onboarding@resend.dev`는 Resend 시험용 주소라 Resend 계정 주인 메일로만 배달된다. 랜딩 이메일 칸으로 들어온 다른 구독자에게는 확인 메일도 브리핑도 가지 않는다.
- `crosscheckglobe.com`의 DNS는 가비아 네임서버(`ns.gabia.co.kr` 등)에 있다. Vercel DNS에는 레코드가 없다.
- 도메인 메일 인증(SPF·DKIM)이 됐는지는 이 작업 환경에서 공개 DNS를 조회할 수 없어 확인하지 못했다. Resend 인증 완료 메일도 받은 적이 없어서, 아직 안 된 것으로 보고 아래 순서를 적는다.

## 순서

1. **Resend에 도메인 추가.** Resend 대시보드 → Domains → Add Domain에 `crosscheckglobe.com`을 넣는다. 지역은 한 번 정하면 못 바꾸니 한국과 가까운 Tokyo(`ap-northeast-1`)를 고른다.
2. **가비아 DNS에 레코드 3개 추가.** My가비아 → 도메인 → `crosscheckglobe.com` DNS 관리 → 레코드 수정. 값은 Resend 도메인 화면에 뜬 것을 그대로 복사한다. 호스트 칸에는 도메인을 빼고 적는다(`send`, `send.crosscheckglobe.com` 아님).

   | 타입 | 호스트 | 값 | 우선순위 |
   |---|---|---|---|
   | MX | `send` | Resend 화면의 값 (모양: `feedback-smtp.<지역>.amazonses.com`) | 10 |
   | TXT | `send` | Resend 화면의 값 (모양: `v=spf1 include:amazonses.com ~all`) | |
   | TXT | `resend._domainkey` | Resend 화면의 DKIM 값 (`p=`로 시작, 도메인마다 다름) | |

   선택: TXT `_dmarc`에 `v=DMARC1; p=none;`. Gmail은 하루 대량 발신자에게 DMARC를 요구한다. 지금 규모에서는 없어도 보내지지만 넣어 두면 나중에 다시 손댈 일이 없다.

   이 레코드들은 `send`와 `resend._domainkey` 아래에만 생기므로 사이트 A 레코드(`216.150.1.1`)와 www 연결은 건드리지 않는다.
3. **Resend에서 Verify.** 상태가 `Verified`가 될 때까지 기다린다. DNS가 퍼지는 데 몇 분에서 길면 하루 넘게 걸릴 수 있다.
4. **워커 시크릿 교체.** 인증이 끝난 뒤에만 한다. 먼저 바꾸면 Resend가 발송을 거절한다.

   ```bash
   npx wrangler secret put EMAIL_FROM -c wrangler.ingest.toml
   # 입력값
   CrossCheckGlobe <brief@crosscheckglobe.com>
   ```

   `brief@` 부분은 아무 이름이어도 된다. 받는 메일함이 따로 없어도 보낼 수 있다. 시크릿을 넣으면 워커가 바로 새 값으로 돈다(재배포 필요 없음).
5. **확인.** 다른 메일 주소로 랜딩 이메일 칸에 구독해 확인 메일이 오는지 본다. 받은 메일의 보낸 사람이 `CrossCheckGlobe <brief@crosscheckglobe.com>`이면 끝이다. Resend 대시보드 Emails 목록에서 `delivered`도 같이 본다.

## 코드가 하는 일

`workers/cron-ingest/src/mailFrom.ts`:

- `EMAIL_FROM`에 주소만 있으면 `CrossCheckGlobe <주소>`로 감싸 보낸다.
- 주소가 `@resend.dev`면 발송할 때 워커 로그에 경고를 한 번 남긴다. 발송은 막지 않는다.
