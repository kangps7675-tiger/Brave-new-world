/**
 * 알림 카드가 내려갈 때 종이 한 장처럼 제 자리로 날아가게 한다.
 *
 * 속보 배너는 속보 수신함으로, 폴리마켓 급변 카드는 예측 시장 칩으로 간다. 카드가 그냥 사라지면
 * 읽던 소식이 어디로 갔는지 모른다. 날아가는 방향이 «이 소식은 저기서 다시 볼 수 있다»를 말해 준다.
 *
 * 카드를 복제해서 화면 위에 띄우고 Web Animations로만 움직인다. 원래 카드는 이미 내려가는 중이라
 * 상태를 건드리지 않는다. 복제본은 읽는 쪽에 두 번 들리지 않게 role과 data 속성을 떼고
 * aria-hidden으로 둔다.
 */

/** 날아가는 시간 — 길면 화면을 가리고 짧으면 어디로 갔는지 놓친다 */
export const PAPER_FLY_MS = 620;

const STRIP_CLASSES = ["breaking-banner-pop", "spike-card-pop", "spike-card-glow", "spike-badge-flash", "breaking-badge-flash"];

export type PaperFlyOptions = {
  /** 날아갈 곳 — CSS 선택자 목록. 앞에서부터 화면에 보이는 첫 번째를 쓴다 */
  targets: string[];
  /** 복제본이 서는 층 — 보통 알림과 같은 층 */
  zIndex?: number;
};

function visibleTarget(selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) continue;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") continue;
    return el;
  }
  return null;
}

function cleanClone(source: HTMLElement): HTMLElement {
  const clone = source.cloneNode(true) as HTMLElement;
  const all = [clone, ...Array.from(clone.querySelectorAll<HTMLElement>("*"))];
  for (const node of all) {
    node.classList.remove(...STRIP_CLASSES);
    node.removeAttribute("role");
    node.removeAttribute("id");
    node.removeAttribute("aria-label");
    node.removeAttribute("title");
    for (const name of node.getAttributeNames()) {
      if (name.startsWith("data-")) node.removeAttribute(name);
    }
  }
  clone.setAttribute("aria-hidden", "true");
  return clone;
}

/** 받는 쪽이 «받았다»를 한 번 튕겨 보여 준다 */
function bump(target: HTMLElement): void {
  if (typeof target.animate !== "function") return;
  target.animate(
    [
      { transform: "scale(1)", filter: "brightness(1)" },
      { transform: "scale(1.14)", filter: "brightness(1.35)", offset: 0.4 },
      { transform: "scale(1)", filter: "brightness(1)" },
    ],
    { duration: 380, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" },
  );
}

/**
 * 카드가 있던 자리(rect)에서 목적지로 종이를 날린다. 날릴 수 없으면 false — 호출한 쪽은 아무것도 안 해도 된다.
 *
 * @param source 날릴 카드. 이미 내려가는 중이어도 되지만 복제는 지금 해야 한다
 * @param rect 카드가 마지막으로 서 있던 자리
 */
export function flyPaper(source: HTMLElement, rect: DOMRect, options: PaperFlyOptions): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") return false;
  if (document.hidden) return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  if (rect.width < 8 || rect.height < 8) return false;
  const target = visibleTarget(options.targets);
  if (!target) return false;

  const to = target.getBoundingClientRect();
  const clone = cleanClone(source);
  Object.assign(clone.style, {
    position: "fixed",
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: "0",
    pointerEvents: "none",
    transformOrigin: "50% 50%",
    zIndex: String(options.zIndex ?? 2147483000),
    willChange: "transform, opacity",
  });
  document.body.appendChild(clone);

  const dx = to.left + to.width / 2 - (rect.left + rect.width / 2);
  const dy = to.top + to.height / 2 - (rect.top + rect.height / 2);
  // 받는 칸 크기까지 줄어든다. 너무 작아지면 사라진 것처럼 보여서 바닥을 둔다
  const end = Math.max(0.06, Math.min(0.22, to.width / rect.width));
  // 날아가는 방향으로 종이가 기운다 — 오른쪽으로 가면 시계 방향, 왼쪽이면 반대
  const tilt = dx >= 0 ? 9 : -9;

  const animation = clone.animate(
    [
      { transform: "translate(0, 0) rotate(0deg) scale(1)", opacity: 1 },
      // 먼저 살짝 들린다. 종이를 집어 올리는 느낌
      { transform: `translate(${dx * 0.04}px, ${dy * 0.04 - 14}px) rotate(${-tilt * 0.3}deg) scale(1.03)`, opacity: 1, offset: 0.18 },
      // 휘어지며 날아간다 — 곧은 선이 아니라 위로 한 번 볼록하게
      { transform: `translate(${dx * 0.55}px, ${dy * 0.5 - 40}px) rotate(${tilt}deg) scale(${(1 + end) / 2.4})`, opacity: 0.95, offset: 0.62 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${tilt * 1.6}deg) scale(${end})`, opacity: 0.25 },
    ],
    { duration: PAPER_FLY_MS, easing: "cubic-bezier(0.5, 0, 0.75, 0.6)", fill: "forwards" },
  );
  const done = () => {
    clone.remove();
    bump(target);
  };
  animation.addEventListener("finish", done, { once: true });
  animation.addEventListener("cancel", () => clone.remove(), { once: true });
  return true;
}
