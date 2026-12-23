import { describe, expect, it } from "vitest";
import { FLASH_VERDICTS, flashVerdictLabel } from "@/lib/news/flashVerdict";
import { DOSSIER_STATUS_LABEL } from "@/lib/crossCheck/slotCopy";
import { VERDICT_LABEL } from "@/lib/caseFile/verdict";

/**
 * 판정 용어 통일 지킴이.
 *
 * 같은 사건을 말하는 화면이 서로 다른 단어를 쓰면, 사용자는 두 개의 판정이 있다고 읽는다.
 * 그래서 세 곳(속보 판정 · 사건 파일 대조 칸 · 사건 판정)이 같은 단어를 쓰는지 여기서 붙잡는다.
 * 한쪽에서 「확인됨」·「확인 못 함」처럼 다시 갈라지면 이 테스트가 먼저 깨진다.
 */
describe("판정 용어", () => {
  it("속보 판정과 사건 파일 대조 칸이 겹치는 세 칸에서 같은 단어를 쓴다", () => {
    expect(FLASH_VERDICTS).toEqual(["confirmed", "likely", "solo", "nodata"]);
    // 단독 보도는 속보 판정에만 있는 칸이다(대조 칸은 매체 급이 아니라 근거 유무를 본다)
    for (const verdict of ["confirmed", "likely", "nodata"] as const) {
      expect(DOSSIER_STATUS_LABEL[verdict].ko).toBe(flashVerdictLabel(verdict, "ko"));
      expect(DOSSIER_STATUS_LABEL[verdict].en).toBe(flashVerdictLabel(verdict, "en"));
    }
  });

  it("사건 판정의 「확인」도 같은 단어다 — 확인됨이 아니다", () => {
    expect(VERDICT_LABEL.confirmed).toBe(flashVerdictLabel("confirmed", "ko"));
    expect(VERDICT_LABEL.confirmed).not.toContain("됨");
  });

  it("부정형은 띄어 쓰지 않는다 — 확인 못함", () => {
    expect(VERDICT_LABEL.unconfirmed).toBe("확인 못함");
    expect(VERDICT_LABEL.unconfirmed).not.toBe("확인 못 함");
  });

  it("네 칸이 모두 채워져 있다", () => {
    expect(Object.values(VERDICT_LABEL)).toEqual(["확인", "일부 확인", "확인 못함", "반박됨"]);
  });
});
