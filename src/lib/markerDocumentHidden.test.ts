import { describe, expect, it } from "vitest";
import { MARKER_DOC_HIDDEN_ATTR, syncMarkerDocumentHidden } from "./markerDocumentHidden";

describe("markerDocumentHidden", () => {
  it("탭 가시성에 맞춰 html 속성을 켜고 끈다", () => {
    const attrs = new Map<string, string>();
    const root = {
      setAttribute: (name: string, value: string) => {
        attrs.set(name, value);
      },
      removeAttribute: (name: string) => {
        attrs.delete(name);
      },
    };
    syncMarkerDocumentHidden(true, root);
    expect(attrs.get(MARKER_DOC_HIDDEN_ATTR)).toBe("true");
    expect(MARKER_DOC_HIDDEN_ATTR).toBe("data-marker-doc-hidden");
    syncMarkerDocumentHidden(false, root);
    expect(attrs.has(MARKER_DOC_HIDDEN_ATTR)).toBe(false);
    expect(() => syncMarkerDocumentHidden(true, null)).not.toThrow();
  });
});
