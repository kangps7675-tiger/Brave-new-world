/**
 * 항구가 대양과 이어져 있는지 — 1° 육지 격자의 물 연결 성분으로 본다.
 *
 * 전 세계 항구 3,800개에는 호수·내륙 하천 항구(슈피리어호 더루스, 카스피해 바쿠, 아마존
 * 마나우스)가 섞여 있다. 이런 항구는 해상 항로망으로 이을 수 없는데, 화면에서 고를 때
 * "내륙"이라고 미리 알려 주지 않으면 두 항구를 고른 뒤에야 "항로를 이을 수 없다"는 말을
 * 듣게 된다.
 *
 * 판단은 이렇게 한다. 1° 격자에서 물 칸이 이어진 덩어리(성분)를 모두 찾고, 그중 **해상
 * 항로망 노드가 하나라도 들어 있는 성분**만 바다로 본다. 지브롤터처럼 1° 칸이 육지로
 * 찍혀 지중해가 따로 떨어져 있어도, 지중해 안에 노드가 있으므로 바다로 남는다.
 * 반면 슈피리어호·카스피해에는 노드가 없어 내륙으로 걸러진다.
 */

import { LAND_MASK_HEIGHT, LAND_MASK_WIDTH, isLandCell, lngLatToCell } from "@/lib/landMask1deg";

const W = LAND_MASK_WIDTH;
const H = LAND_MASK_HEIGHT;

type Grid = {
  /** 칸마다 물 성분 번호 (육지 -1) */
  comp: Int32Array;
  /** 항로망 노드가 들어 있는 성분 */
  seaBodies: Set<number>;
};

let grid: Grid | null = null;

function build(nodes: readonly { lat: number; lng: number }[]): Grid {
  const comp = new Int32Array(W * H).fill(-1);
  const sizes: number[] = [];
  const idx = (x: number, y: number) => y * W + x;

  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (isLandCell(x, y) || comp[idx(x, y)] >= 0) continue;
      const id = sizes.length;
      let n = 0;
      const stack = [idx(x, y)];
      comp[idx(x, y)] = id;
      while (stack.length) {
        const c = stack.pop()!;
        n += 1;
        const cx = c % W;
        const cy = (c - cx) / W;
        const x1 = (cx + 1) % W;
        const x0 = (cx - 1 + W) % W;
        const neighbours = [idx(x1, cy), idx(x0, cy)];
        if (cy + 1 < H) neighbours.push(idx(cx, cy + 1));
        if (cy - 1 >= 0) neighbours.push(idx(cx, cy - 1));
        for (const ni of neighbours) {
          if (comp[ni] >= 0) continue;
          const nx = ni % W;
          const ny = (ni - nx) / W;
          if (isLandCell(nx, ny)) continue;
          comp[ni] = id;
          stack.push(ni);
        }
      }
      sizes.push(n);
    }
  }

  const seaBodies = new Set<number>();
  for (const node of nodes) {
    const c = lngLatToCell(node.lng, node.lat);
    const id = comp[idx(c.x, c.y)];
    if (id >= 0) seaBodies.add(id);
  }
  return { comp, seaBodies };
}

/**
 * 항구 좌표가 바다와 이어져 있는지. 항구 좌표 자체가 육지 칸에 찍히는 일이 흔해서
 * (1° 칸이 해안선을 넓게 잡는다) 주변 4칸까지 가장 가까운 물칸을 찾아 본다.
 */
export function isSeaConnected(lat: number, lng: number, seaNodes: readonly { lat: number; lng: number }[]): boolean {
  grid ??= build(seaNodes);
  const c = lngLatToCell(lng, lat);
  for (let r = 0; r <= 4; r += 1) {
    let found = -1;
    let bestD = Infinity;
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const y = c.y + dy;
        if (y < 0 || y >= H) continue;
        const x = ((c.x + dx) % W + W) % W;
        const id = grid.comp[y * W + x];
        if (id < 0) continue;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          found = id;
        }
      }
    }
    if (found >= 0) return grid.seaBodies.has(found);
  }
  return false;
}

/** 테스트용 — 성분 표를 비운다 */
export function resetSeaWaterBodyCache(): void {
  grid = null;
}
