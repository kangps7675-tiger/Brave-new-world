"use client";

import { lazy, type ComponentType } from "react";

type DynamicOptions = {
  ssr?: boolean;
  loading?: () => JSX.Element | null;
};

type LoaderResult<P> =
  | ComponentType<P>
  | { default: ComponentType<P> }
  | Record<string, ComponentType<P>>;

/**
 * 함수 컴포넌트·클래스 컴포넌트 말고도 `memo(...)`·`forwardRef(...)`·`lazy(...)` 는
 * `typeof === "object"` 에 `$$typeof` 심볼을 가진 컴포넌트 객체다. 예전에는 `typeof === "function"`
 * 만 컴포넌트로 봐서, `memo(forwardRef(...))` 로 내보낸 컴포넌트를 dynamic 으로 불러오면
 * "dynamic import did not resolve a component" 로 화면 전체가 오류 경계에 걸렸다.
 */
function isComponentLike(value: unknown): boolean {
  if (typeof value === "function") return true;
  if (value === null || typeof value !== "object") return false;
  const tag = (value as { $$typeof?: unknown }).$$typeof;
  return (
    tag === Symbol.for("react.memo") ||
    tag === Symbol.for("react.forward_ref") ||
    tag === Symbol.for("react.lazy")
  );
}

export function resolveComponent<P>(loaded: LoaderResult<P>): ComponentType<P> {
  if (typeof loaded === "function") {
    return loaded as ComponentType<P>;
  }
  if (loaded === null || typeof loaded !== "object") {
    throw new Error("clientDynamic: dynamic import did not resolve a component");
  }
  if ("default" in loaded && isComponentLike(loaded.default)) {
    return loaded.default as ComponentType<P>;
  }
  // `memo(forwardRef(...))` 같은 컴포넌트 객체를 그대로 넘긴 경우
  if (isComponentLike(loaded)) {
    return loaded as unknown as ComponentType<P>;
  }
  const named = Object.values(loaded).find((value) => isComponentLike(value));
  if (named) {
    return named as ComponentType<P>;
  }
  throw new Error("clientDynamic: dynamic import did not resolve a component");
}

/** Client-only code splitting (`next/dynamic` with `{ ssr: false }` equivalent). */
export default function clientDynamic<P = Record<string, never>>(
  loader: () => Promise<LoaderResult<P>>,
  options?: DynamicOptions,
): ComponentType<P> {
  void options;
  return lazy(() =>
    loader().then((mod) => ({ default: resolveComponent(mod) })),
  ) as ComponentType<P>;
}
