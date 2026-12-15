"use client";

import { useEffect, useRef } from "react";
import { makeStars } from "@/lib/starField";

const COLORS = {
  neutral: "244, 244, 244",
  warm: "255, 232, 190",
  cool: "190, 214, 255",
};

/**
 * 지구본 뒤쪽 우주에 깔리는 별. 지도 캔버스보다 아래에 깔려서 지구본이 별을 가린다.
 * 정지한 그림이고 클릭을 받지 않는다. 화면 크기가 바뀔 때만 다시 그린다.
 */
export default function StarField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;

    const draw = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (w < 2 || h < 2) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (const s of makeStars(w, h)) {
        const rgb = s.tint > 0 ? COLORS.warm : s.tint < 0 ? COLORS.cool : COLORS.neutral;
        ctx.fillStyle = `rgba(${rgb}, ${s.alpha})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
