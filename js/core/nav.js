// Scene-derived deterministic navigation. Each instance owns its spatial grid;
// no grid or chair/level state is shared between projects or Takes.
import { spatialOf, insideFootprint } from './spatial.js';
export const CELL = 0.25;
export const ACTOR_RADIUS = 0.3;

export function createNavigation(scene) {
  const geometry = spatialOf(scene);
  const { bounds: ROOM, obstacles: OBSTACLES, gallery: GALLERY, stairs: STAIRS } = geometry;
  const chairSeat = (id) => geometry.chairs.find((c) => c.id === id) || null;
  const W = Math.round((ROOM.maxX - ROOM.minX) / CELL);
  const H = Math.round((ROOM.maxZ - ROOM.minZ) / CELL);

  const cx = (x) => Math.floor((x - ROOM.minX) / CELL);
  const cz = (z) => Math.floor((z - ROOM.minZ) / CELL);
  const wx = (i) => ROOM.minX + (i + 0.5) * CELL;
  const wz = (j) => ROOM.minZ + (j + 0.5) * CELL;

  const blockedByObstacle = insideFootprint;

  let baseGrid = null;
  function floorGrid() {
    if (baseGrid) return baseGrid;
    baseGrid = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const x = wx(i); const z = wz(j);
        const wall = geometry.bounded && (x < ROOM.minX + ACTOR_RADIUS || x > ROOM.maxX - ACTOR_RADIUS || z < ROOM.minZ + ACTOR_RADIUS || z > ROOM.maxZ - ACTOR_RADIUS);
        if (wall || OBSTACLES.some((o) => blockedByObstacle(o, x, z, ACTOR_RADIUS))) baseGrid[j * W + i] = 1;
      }
    }
    return baseGrid;
  }

  /** Which obstacle (if any) a floor point lies in, ignoring actor padding. */
  function obstacleAt(x, z) {
    return OBSTACLES.find((o) => blockedByObstacle(o, x, z, 0)) || null;
  }

  /** Cells swept by a polyline, inflated by `radius` — used to keep one actor out of another's route. */
  function sweptCells(points, radius = 0.75) {
    const set = new Set();
    for (let k = 0; k + 1 < points.length; k++) {
      const [ax, , az] = points[k]; const [bx, , bz] = points[k + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.ceil(len / (CELL / 2)));
      for (let s = 0; s <= n; s++) {
        const x = ax + ((bx - ax) * s) / n; const z = az + ((bz - az) * s) / n;
        const r = Math.ceil(radius / CELL);
        for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
          const i = cx(x) + di; const j = cz(z) + dj;
          if (i < 0 || j < 0 || i >= W || j >= H) continue;
          if (Math.hypot(wx(i) - x, wz(j) - z) <= radius) set.add(j * W + i);
        }
      }
    }
    return set;
  }

  function isFree(x, z, extra) {
    const i = cx(x); const j = cz(z);
    if (i < 0 || j < 0 || i >= W || j >= H) return false;
    const k = j * W + i;
    return !floorGrid()[k] && !(extra && extra.has(k));
  }

  /** Nearest free floor cell centre to (x, z), searching outward ring by ring (deterministic order). */
  function nearestFree(x, z, extra) {
    if (isFree(x, z, extra)) return [x, z];
    const i0 = cx(x); const j0 = cz(z);
    for (let r = 1; r < Math.max(W, H); r++) {
      let best = null; let bestD = Infinity;
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = i0 + di; const j = j0 + dj;
        if (i < 0 || j < 0 || i >= W || j >= H) continue;
        const k = j * W + i;
        if (floorGrid()[k] || (extra && extra.has(k))) continue;
        const d = Math.hypot(wx(i) - x, wz(j) - z);
        if (d < bestD - 1e-9) { bestD = d; best = [wx(i), wz(j)]; }
      }
      if (best) return best;
    }
    return null;
  }

  function lineFree(ax, az, bx, bz, extra) {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(len / (CELL / 3)));
    for (let s = 1; s < n; s++) {
      if (!isFree(ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n, extra)) return false;
    }
    return true;
  }

  /** The side spots of the chair whose seat `p` is on (a seated actor), or null. Behind the back does not count. */
  function chairExits(p) {
    const o = OBSTACLES.find((ob) => {
      if (!ob.chairId) return false;
      const { seat } = chairSeat(ob.chairId);
      return ob.kind === 'polygon' ? insideFootprint(ob, p[0], p[2], 0.05) : Math.abs(p[0] - seat[0]) < 0.25 + ob.pad && Math.abs(p[2] - seat[2]) < 0.25;
    });
    if (!o) return null;
    const free = chairSeat(o.chairId).exits.filter((e) => isFree(e[0], e[2]));
    return free.length ? free : null;
  }

  function polyLength(pts) {
    let l = 0;
    for (let k = 1; k < pts.length; k++) l += dist3(pts[k - 1], pts[k]);
    return l;
  }

  /** Floor route; out of and into chairs through the gap beside them, whichever side is shorter. */
  function floorPath(from, to, extra) {
    if (Math.hypot(to[0] - from[0], to[2] - from[2]) < 1e-3) return [[round(from[0]), 0, round(from[2])]];
    let best = null;
    for (const out of chairExits(from) || [null]) {
      for (const inn of chairExits(to) || [null]) {
        const mid = gridPath(out || from, inn || to, extra);
        if (!mid) continue;
        const pts = dedupe([...(out ? [[round(from[0]), 0, round(from[2])]] : []), ...mid, ...(inn ? [[round(to[0]), 0, round(to[2])]] : [])]);
        const len = polyLength(pts);
        if (!best || len < best.len - 1e-9) best = { pts, len };
      }
    }
    return best && best.pts;
  }

  /** A* on the floor grid. Start/goal inside an obstacle exit/enter in a straight line. */
  function gridPath(from, to, extra) {
    const s = nearestFree(from[0], from[2], extra);
    const g = nearestFree(to[0], to[2], extra);
    if (!s || !g) return null;
    const si = cx(s[0]) + cz(s[1]) * W; const gi = cx(g[0]) + cz(g[1]) * W;
    const grid = floorGrid();
    const gScore = new Float64Array(W * H).fill(Infinity);
    const came = new Int32Array(W * H).fill(-1);
    const open = [si]; const inOpen = new Uint8Array(W * H);
    gScore[si] = 0; inOpen[si] = 1;
    const hfn = (k) => Math.hypot((k % W) - (gi % W), Math.floor(k / W) - Math.floor(gi / W));
    const f = new Float64Array(W * H).fill(Infinity);
    f[si] = hfn(si);
    let found = false;
    while (open.length) {
      let bi = 0;
      for (let q = 1; q < open.length; q++) if (f[open[q]] < f[open[bi]] - 1e-12 || (Math.abs(f[open[q]] - f[open[bi]]) <= 1e-12 && open[q] < open[bi])) bi = q;
      const cur = open[bi];
      open.splice(bi, 1); inOpen[cur] = 0;
      if (cur === gi) { found = true; break; }
      const ci = cur % W; const cj = Math.floor(cur / W);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di; const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const nk = nj * W + ni;
        if (grid[nk] || (extra && extra.has(nk))) continue;
        if (di && dj && (grid[cj * W + ni] || grid[nj * W + ci])) continue; // no corner cutting
        const cost = gScore[cur] + (di && dj ? Math.SQRT2 : 1);
        if (cost < gScore[nk] - 1e-12) {
          gScore[nk] = cost; came[nk] = cur; f[nk] = cost + hfn(nk);
          if (!inOpen[nk]) { open.push(nk); inOpen[nk] = 1; }
        }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let k = gi; k !== -1; k = came[k]) cells.push([wx(k % W), wz(Math.floor(k / W))]);
    cells.reverse();
    cells[0] = s; cells[cells.length - 1] = g;
    // string pulling
    const pts = [cells[0]];
    let anchor = 0;
    for (let k = 2; k < cells.length; k++) {
      if (!lineFree(cells[anchor][0], cells[anchor][1], cells[k][0], cells[k][1], extra)) {
        pts.push(cells[k - 1]); anchor = k - 1;
      }
    }
    if (cells.length > 1) pts.push(cells[cells.length - 1]);
    const out = pts.map(([x, z]) => [round(x), 0, round(z)]);
    if (Math.hypot(from[0] - s[0], from[2] - s[1]) > 1e-6) out.unshift([round(from[0]), 0, round(from[2])]);
    if (Math.hypot(to[0] - g[0], to[2] - g[1]) > 1e-6) out.push([round(to[0]), 0, round(to[2])]);
    return dedupe(out);
  }

  const round = (v) => Math.round(v * 1000) / 1000;
  function dedupe(pts) {
    return pts.filter((p, k) => k === 0 || Math.hypot(p[0] - pts[k - 1][0], p[2] - pts[k - 1][2]) > 1e-4);
  }

  const onGallery = (p) => !!GALLERY && (p[1] || 0) > GALLERY.y - 0.5;
  const STAIR_STEPS = STAIRS ? (() => {
    const [bx, by, bz] = STAIRS.bottom; const [tx, ty, tz] = STAIRS.top;
    return Array.from({ length: 7 }, (_, k) => [bx + ((tx - bx) * k) / 6, by + ((ty - by) * k) / 6, bz + ((tz - bz) * k) / 6]);
  })() : [];
  const STAIR_FOOT = STAIRS ? [STAIRS.bottom[0], 0, STAIRS.bottom[2] + 0.75] : null;
  const STAIR_HEAD = STAIRS ? [STAIRS.top[0], GALLERY.y, STAIRS.top[2] - 0.6] : null;

  /**
   * Plan a walk between two points. Returns { points: [[x,y,z]...], length, warnings }.
   * `avoid` is a Set of grid cells another actor's route occupies.
   */
  function planPath(from, to, { avoid = null } = {}) {
    const warnings = [];
    const a = onGallery(from); const b = onGallery(to);
    let points;
    if (!a && !b) {
      points = floorPath(from, to, avoid) || floorPath(from, to, null);
      if (points && avoid && !floorPath(from, to, avoid)) warnings.push('No route avoids the other actor\'s path; using the shortest route.');
    } else if (a && b) {
      points = [from, to].map((p) => [round(p[0]), GALLERY.y, round(p[2])]);
    } else if (!a && b) {
      const floor = floorPath(from, STAIR_FOOT, avoid) || floorPath(from, STAIR_FOOT, null);
      points = floor && [...floor, ...STAIR_STEPS, STAIR_HEAD, [round(to[0]), GALLERY.y, round(to[2])]];
    } else {
      const floor = floorPath(STAIR_FOOT, to, avoid) || floorPath(STAIR_FOOT, to, null);
      points = floor && [[round(from[0]), GALLERY.y, round(from[2])], STAIR_HEAD, ...[...STAIR_STEPS].reverse(), ...floor];
    }
    if (!points) return { points: [from, to], length: dist3(from, to), warnings: ['No walkable route found; moving in a straight line.'] };
    points = dedupe(points);
    let length = 0;
    for (let k = 1; k < points.length; k++) length += dist3(points[k - 1], points[k]);
    return { points, length, warnings };
  }

  /**
   * Pick and route to a deterministic free point near another actor. The target
   * position is a schedule snapshot supplied by the compiler; no live tracking or
   * per-frame replanning happens here.
   */
  function planApproach(from, target, { distanceM = 1, avoid = null } = {}) {
    const wanted = Math.min(3, Math.max(0.6, Number(distanceM) || 1));
    const y = Number(target?.[1]) || 0;
    const tx = Number(target?.[0]) || 0;
    const tz = Number(target?.[2]) || 0;
    const base = Math.atan2((Number(from?.[0]) || 0) - tx, (Number(from?.[2]) || 0) - tz);
    const offsets = [0];
    for (let i = 1; i <= 8; i++) offsets.push(i * Math.PI / 8, -i * Math.PI / 8);
    let best = null;
    for (let ring = 0; ring <= 4; ring++) {
      const radius = wanted + ring * CELL;
      for (let i = 0; i < offsets.length; i++) {
        const angle = base + offsets[i];
        const point = [round(tx + Math.sin(angle) * radius), y, round(tz + Math.cos(angle) * radius)];
        const inside = point[0] >= ROOM.minX + ACTOR_RADIUS && point[0] <= ROOM.maxX - ACTOR_RADIUS
          && point[2] >= ROOM.minZ + ACTOR_RADIUS && point[2] <= ROOM.maxZ - ACTOR_RADIUS;
        if (!inside || (!onGallery(point) && !isFree(point[0], point[2], avoid))) continue;
        const plan = planPath(from, point, { avoid });
        const fallback = plan.warnings.some((w) => /No walkable route/.test(w));
        const score = (fallback ? 1e6 : 0) + plan.length + ring * CELL * 2;
        if (!best || score < best.score - 1e-9) best = { ...plan, position: point, radius, score };
      }
      if (best && best.score < 1e6) break;
    }
    if (!best) return { position: null, points: [[...from]], length: 0, warnings: ['No free approach point found near the target actor.'] };
    delete best.score;
    return best;
  }
  return { geometry, chairSeat, planPath, planApproach, sweptCells, nearestFree, isFree, obstacleAt };
}

// Convenience adapters default to an empty neutral stage, never a hidden set.
// For multiple operations use one createNavigation(scene) instance so avoidance
// cells and route planning always use the same grid.
export const planPath = (from, to, options = {}) => createNavigation(options.scene).planPath(from, to, options);
export const planApproach = (from, to, options = {}) => createNavigation(options.scene).planApproach(from, to, options);
export const sweptCells = (points, radius, scene) => createNavigation(scene).sweptCells(points, radius);
export const nearestFree = (x, z, extra, scene) => createNavigation(scene).nearestFree(x, z, extra);
export const isFree = (x, z, extra, scene) => createNavigation(scene).isFree(x, z, extra);
export const obstacleAt = (x, z, scene) => createNavigation(scene).obstacleAt(x, z);

function dist3(p, q) {
  return Math.hypot(q[0] - p[0], (q[1] || 0) - (p[1] || 0), q[2] - p[2]);
}

/** Position and heading at distance d along a polyline. */
export function pointAlong(points, d) {
  if (points.length === 1) return { position: [...points[0]], heading: null };
  let left = Math.max(0, d);
  for (let k = 1; k < points.length; k++) {
    const seg = dist3(points[k - 1], points[k]);
    if (left <= seg || k === points.length - 1) {
      const u = seg > 0 ? Math.min(1, left / seg) : 1;
      const p = points[k - 1]; const q = points[k];
      return { position: [p[0] + (q[0] - p[0]) * u, (p[1] || 0) + ((q[1] || 0) - (p[1] || 0)) * u, p[2] + (q[2] - p[2]) * u],
        heading: Math.atan2(q[0] - p[0], q[2] - p[2]) };
    }
    left -= seg;
  }
  return { position: [...points[points.length - 1]], heading: null };
}
