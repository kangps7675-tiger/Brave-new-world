import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

/**
 * 2026-12-16 — 웹킷 스모크 ②(레이어 칩)가 1초 안에 안 뒤집혀 CI 가 섰다.
 *
 * 원인은 지도 상태와 스위치 상태를 같은 startTransition 안에서 바꾼 것이다. 지구본 부팅이나
 * 선박 그리기로 메인 스레드가 바쁘면 전환이 밀리고, 그동안 칩은 예전 aria-pressed 를 그대로
 * 들고 있었다. 여기서 지키려는 것:
 *  ① 사용자가 방금 누른 값(draftPrefs)은 전환 밖에서 바뀐다
 *  ② 무거운 지도 상태(layerPrefs)만 전환 안에 남는다 (입력이 레이어 재계산에 막히지 않게)
 *  ③ 지구본 위 칩은 ①의 값을 보여 준다 — ②를 보여 주면 같은 지연이 돌아온다
 */
describe("레이어 스위치는 누른 즉시 움직인다", () => {
  it("flushPrefs 는 draft 를 startTransition 밖에서 바꾼다", () => {
    const src = read("src/hooks/useLayerPrefsController.ts");
    const flush = src.slice(
      src.indexOf("const flushPrefs = useCallback"),
      src.indexOf("const scheduleBatchFlush"),
    );
    const draftAt = flush.indexOf("setDraftPrefs(clamped)");
    const transitionAt = flush.indexOf("startTransition(");
    expect(draftAt).toBeGreaterThan(-1);
    expect(transitionAt).toBeGreaterThan(-1);
    expect(draftAt, "draft 는 전환보다 먼저(같은 커밋에서) 바뀌어야 한다").toBeLessThan(
      transitionAt,
    );
    expect(flush.split("setDraftPrefs(clamped)").length - 1, "draft 갱신은 한 번").toBe(1);

    // 전환 안에는 지도 상태만 — draft 를 다시 넣으면 웹킷에서 1초 지연이 되살아난다
    const block = flush.slice(transitionAt, flush.indexOf("});", transitionAt));
    expect(block).toContain("setLayerPrefs(clamped)");
    expect(block).not.toContain("setDraftPrefs");
  });

  it("지구본 위 칩은 지도 상태가 아니라 방금 누른 값(draft)을 보여 준다", () => {
    const shell = read("src/components/GlobeDashboard.tsx");
    const at = shell.indexOf("<ExternalLayerChips");
    expect(at).toBeGreaterThan(-1);
    const chip = shell.slice(at, shell.indexOf("/>", at));
    expect(chip).toContain("prefs={draftPrefs}");
    expect(chip).not.toContain("prefs={layerPrefs}");
  });
});
