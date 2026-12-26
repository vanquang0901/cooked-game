import type { Chef, ChefInput, Station } from "../types";
import type { Sim } from "./world";

/**
 * Lái tự động tối giản: đưa một đầu bếp tới đứng cạnh một trạm và quay mặt vào nó,
 * chỉ bằng input di chuyển thật. Dùng cho test (chứng minh mọi trạm đều tới được và
 * thao tác được bằng điều khiển thường) và cho màn hình chờ.
 */
export function approach(sim: Sim, chef: Chef, station: Station): { input: ChefInput; ready: boolean } {
  const input: ChefInput = { mx: 0, mz: 0, grab: false, work: false, dash: false };
  if (chef.target?.type === "station" && chef.target.id === station.id) {
    return { input, ready: true };
  }
  const c0 = Math.floor(chef.x);
  const r0 = Math.floor(chef.z);
  let best: { x: number; z: number }[] | null = null;
  let stand = { c: c0, r: r0 };
  for (const [dc, dr] of [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ]) {
    const c = station.c + dc;
    const r = station.r + dr;
    const path = c === c0 && r === r0 ? [] : sim.findPath(c0, r0, c, r);
    if (path && (!best || path.length < best.length)) {
      best = path;
      stand = { c, r };
    }
  }
  if (!best) return { input, ready: false };

  const next = best[0] ?? { x: stand.c + 0.5, z: stand.r + 0.5 };
  const atStand = best.length === 0 && Math.hypot(chef.x - next.x, chef.z - next.z) < 0.14;
  if (atStand) {
    input.mx = (station.c + 0.5 - chef.x) * 0.4;
    input.mz = (station.r + 0.5 - chef.z) * 0.4;
    return { input, ready: false };
  }
  const goal = next;
  const dx = goal.x - chef.x;
  const dz = goal.z - chef.z;
  const d = Math.hypot(dx, dz) || 1;
  const k = Math.min(1, d * 4);
  input.mx = (dx / d) * k;
  input.mz = (dz / d) * k;
  return { input, ready: false };
}
