import { describe, expect, it } from "vitest";
import {
  globeTactileShortcutFromEvent,
  shouldIgnoreGlobeTactileKey,
  type GlobeTactileKeyEvent,
} from "@/lib/globeTactileKeys";
import {
  __resetReplayPlaybackControlForTests,
  requestReplayPlayToggle,
  subscribeReplayPlayToggle,
} from "@/lib/replayPlaybackControl";

type FakeNode = HTMLElement & { __tags: string[] };

/** closest만 흉내 내는 가짜 요소 — 입력칸·버튼 판정만 본다 */
function fakeNode(tags: string[]): FakeNode {
  const node = {
    __tags: tags,
    isContentEditable: false,
    closest(selector: string) {
      const wanted = selector.split(",").map((s) => s.trim());
      const hit = tags.some((tag) => wanted.some((w) => w.startsWith(tag)));
      return hit ? (node as unknown as Element) : null;
    },
  };
  return node as unknown as FakeNode;
}

const BODY = fakeNode(["div"]);
const INPUT = fakeNode(["input"]);
const TEXTAREA = fakeNode(["textarea"]);
const SELECT = fakeNode(["select"]);
const BUTTON = fakeNode(["button"]);
const SWITCH = fakeNode(['[role="switch"]']);

function ev(overrides: Partial<GlobeTactileKeyEvent> = {}): GlobeTactileKeyEvent {
  return { key: "r", code: "KeyR", ...overrides };
}

describe("globeTactileKeys — R(기본 뷰) · Space(72시간 재생)", () => {
  it("R을 누르면 reset-view, Space를 누르면 toggle-replay", () => {
    expect(globeTactileShortcutFromEvent(ev(), BODY, BODY)).toBe("reset-view");
    expect(globeTactileShortcutFromEvent(ev({ key: "R", code: "KeyR", shiftKey: false }), BODY, BODY)).toBe("reset-view");
    expect(globeTactileShortcutFromEvent(ev({ key: " ", code: "Space" }), BODY, BODY)).toBe("toggle-replay");
    expect(globeTactileShortcutFromEvent(ev({ key: "Spacebar", code: "" }), BODY, BODY)).toBe("toggle-replay");
  });

  it("다른 키는 무시한다 (1/2/3·H·?·/ 등 기존 단축키와 충돌 없음)", () => {
    for (const key of ["1", "2", "3", "h", "?", "/", "k", "Escape", "w", "a", "s", "d", "+", "-"]) {
      expect(globeTactileShortcutFromEvent(ev({ key, code: "" }), BODY, BODY)).toBeNull();
    }
  });

  it("입력칸(input·textarea·select·contenteditable) 안에서는 절대 동작하지 않는다", () => {
    for (const node of [INPUT, TEXTAREA, SELECT]) {
      expect(globeTactileShortcutFromEvent(ev(), node, node)).toBeNull();
      expect(globeTactileShortcutFromEvent(ev({ key: " ", code: "Space" }), node, node)).toBeNull();
      expect(shouldIgnoreGlobeTactileKey(node, BODY)).toBe(true);
    }
    const editable = fakeNode(["div"]);
    Object.defineProperty(editable, "isContentEditable", { value: true });
    expect(globeTactileShortcutFromEvent(ev(), editable, editable)).toBeNull();
  });

  it("Ctrl·⌘·Alt·Shift 조합과 키 반복·IME 조합·이미 처리된 키는 뺀다", () => {
    expect(globeTactileShortcutFromEvent(ev({ ctrlKey: true }), BODY, BODY)).toBeNull();
    expect(globeTactileShortcutFromEvent(ev({ metaKey: true }), BODY, BODY)).toBeNull();
    expect(globeTactileShortcutFromEvent(ev({ altKey: true }), BODY, BODY)).toBeNull();
    expect(globeTactileShortcutFromEvent(ev({ shiftKey: true }), BODY, BODY)).toBeNull();
    expect(globeTactileShortcutFromEvent(ev({ repeat: true }), BODY, BODY)).toBeNull();
    expect(globeTactileShortcutFromEvent(ev({ isComposing: true }), BODY, BODY)).toBeNull();
    expect(globeTactileShortcutFromEvent(ev({ defaultPrevented: true }), BODY, BODY)).toBeNull();
  });

  it("Space는 초점이 버튼·스위치에 있을 때 가로채지 않는다 (그 버튼을 누르는 키)", () => {
    expect(globeTactileShortcutFromEvent(ev({ key: " ", code: "Space" }), BUTTON, BODY)).toBeNull();
    expect(globeTactileShortcutFromEvent(ev({ key: " ", code: "Space" }), BODY, SWITCH)).toBeNull();
    // R은 버튼 위에서도 그대로 동작한다
    expect(globeTactileShortcutFromEvent(ev(), BUTTON, BODY)).toBe("reset-view");
  });
});

describe("replayPlaybackControl — Space 요청 연결", () => {
  it("구독자는 한 번 받고, 해제하면 받지 않는다", () => {
    __resetReplayPlaybackControlForTests();
    let hits = 0;
    const off = subscribeReplayPlayToggle(() => {
      hits += 1;
    });
    requestReplayPlayToggle();
    expect(hits).toBe(1);
    off();
    requestReplayPlayToggle();
    expect(hits).toBe(1);
    __resetReplayPlaybackControlForTests();
  });
});
