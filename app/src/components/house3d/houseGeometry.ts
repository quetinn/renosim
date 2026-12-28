/**
 * Simple-shape 3D house drawn from the guided-form state. Metres; x = east,
 * y = up, z = south; the ridge runs along x. It is an illustration: nothing
 * here is sent to the engine, and equipment sizes are visual estimates.
 */

import * as THREE from "three";
import {
  DEFAULT_MEASURE_PARAMS,
  WOOD_MAIN_HEATING,
  type FormState,
  type InsulationChoice,
} from "../../state/model";
import type { SlotId } from "./slots";

export type Side = "south" | "north" | "east" | "west";

const WALL = 0.22;
const SLAB = 0.2;
const PITCH = THREE.MathUtils.degToRad(32);
const EAVES = 0.35;
const VERGE = 0.25;
/** Front edge of the cut slabs, as a fraction of the half-width. */
const CUT = -0.42;

const COLORS = {
  render: 0xfffaf0,
  plaster: 0xf6efe1,
  slab: 0xd6cebc,
  parquet: 0xd9b98c,
  roof: 0x1c5d3f,
  roofUnder: 0xb99a72,
  shutter: 0x2e7d54,
  door: 0x12402b,
  frame: 0xffffff,
  glass: 0xa9c9dc,
  insulation: 0xe9a13b,
  chimney: 0xbb4d2c,
  neighbour: 0xe4ddcf,
  white: 0xfafaf7,
  grey: 0x9aa5a0,
  dark: 0x33403a,
  ember: 0xff8a3c,
  copper: 0xc47a45,
  water: 0x4c7ea8,
  wood: 0xa8794d,
  leaf: 0x5f9a6f,
} as const;
type ColorName = keyof typeof COLORS;

/** Shared materials, created once per viewer. */
export class Palette {
  private readonly cache = new Map<ColorName, THREE.MeshStandardMaterial>();
  get(name: ColorName): THREE.MeshStandardMaterial {
    let material = this.cache.get(name);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color: COLORS[name], roughness: 0.85 });
      if (name === "glass") material.setValues({ roughness: 0.2, transparent: true, opacity: 0.6 });
      if (name === "ember") material.setValues({ emissive: 0xff6a1c, emissiveIntensity: 0.8 });
      this.cache.set(name, material);
    }
    return material;
  }
  dispose() {
    this.cache.forEach((m) => m.dispose());
  }
}

class Builder {
  constructor(
    readonly palette: Palette,
    readonly group = new THREE.Group(),
  ) {}
  mesh(geometry: THREE.BufferGeometry, color: ColorName): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, this.palette.get(color));
    mesh.castShadow = color !== "glass";
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }
  /** Box from its min corner to its max corner. */
  box(color: ColorName, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    return this.mesh(
      new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate(
        (x0 + x1) / 2,
        (y0 + y1) / 2,
        (z0 + z1) / 2,
      ),
      color,
    );
  }
  tube(color: ColorName, r: number, x: number, y0: number, y1: number, z: number) {
    return this.mesh(
      new THREE.CylinderGeometry(r, r, y1 - y0, 24).translate(x, (y0 + y1) / 2, z),
      color,
    );
  }
  pipe(color: ColorName, r: number, points: [number, number, number][]) {
    const path = new THREE.CurvePath<THREE.Vector3>();
    const v = points.map((p) => new THREE.Vector3(...p));
    for (let i = 1; i < v.length; i++) path.add(new THREE.LineCurve3(v[i - 1], v[i]));
    return this.mesh(new THREE.TubeGeometry(path, 12 * (v.length - 1), r, 8), color);
  }
}

// ── Dimensions ───────────────────────────────────────────────────────────────

export interface HouseShape {
  /** Outer half-width of the square footprint. */
  half: number;
  storey: number;
  levels: number;
  adjacency: FormState["adjacency"];
  shutters: FormState["solarProtections"];
  /** Insulation thickness drawn, in metres (0 = none). */
  walls: number;
  roof: number;
  floor: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Thickness drawn: the real one when known, otherwise a readable symbol. */
function drawnThickness(choice: InsulationChoice, renovatedCm: number): number {
  switch (choice.state) {
    case "uninsulated":
      return 0;
    case "period_default":
      return (renovatedCm * 0.3) / 100;
    case "renovated":
      return renovatedCm / 100;
    case "known_r":
      return choice.thicknessCm / 100;
  }
}

export function houseShape(form: FormState): HouseShape {
  const footprint = clamp(form.livingArea / form.levels, 24, 260);
  const p = DEFAULT_MEASURE_PARAMS;
  return {
    half: Math.sqrt(footprint) / 2 + WALL,
    storey: clamp(form.geometry.ceilingHeight ?? 2.5, 2, 4.5) + SLAB,
    levels: form.levels,
    adjacency: form.adjacency,
    shutters: form.solarProtections,
    walls: drawnThickness(form.wallInsulation, p.wallThicknessCm),
    roof: drawnThickness(form.roofInsulation, p.roofThicknessCm),
    floor: drawnThickness(form.floorInsulation, p.floorThicknessCm),
  };
}

export const eavesHeight = (s: HouseShape) => SLAB + s.levels * s.storey;
export const ridgeHeight = (s: HouseShape) => eavesHeight(s) + s.half * Math.tan(PITCH);
const roofHeightAt = (s: HouseShape, z: number) => ridgeHeight(s) - Math.abs(z) * Math.tan(PITCH);

const isShared = (s: HouseShape, side: Side) =>
  (side === "west" && s.adjacency !== "detached") ||
  (side === "east" && s.adjacency === "two_shared_walls");

// ── Building ─────────────────────────────────────────────────────────────────

interface Opening {
  u: number;
  y: number;
  w: number;
  h: number;
  door: boolean;
}

function openings(s: HouseShape, side: Side): Opening[] {
  if (isShared(s, side)) return [];
  const width = 2 * s.half;
  const n = Math.max(side === "south" ? 2 : 1, Math.round(width / 3.2));
  const w = Math.min(1.2, (width / n) * 0.42);
  const list: Opening[] = [];
  for (let level = 0; level < s.levels; level++) {
    for (let i = 0; i < n; i++) {
      const u = -s.half + (width * (i + 0.5)) / n;
      const base = SLAB + level * s.storey;
      const door = side === "south" && level === 0 && i === Math.floor(n / 2);
      list.push(
        door
          ? { u, y: base, w: 0.95, h: 2.1, door }
          : { u, y: base + 0.85, w, h: Math.min(1.25, s.storey - 1.2), door },
      );
    }
  }
  return list;
}

function wallShape(outline: [number, number][], holes: Opening[]): THREE.Shape {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const { u, y, w, h } of holes) {
    const [a, b] = [u - w / 2, u + w / 2];
    shape.holes.push(
      new THREE.Path([
        new THREE.Vector2(a, y),
        new THREE.Vector2(a, y + h),
        new THREE.Vector2(b, y + h),
        new THREE.Vector2(b, y),
      ]),
    );
  }
  return shape;
}

const SIDE_ANGLE: Record<Side, number> = {
  south: 0,
  east: Math.PI / 2,
  north: Math.PI,
  west: -Math.PI / 2,
};

/** One facade in its local frame (u along the wall, z outwards), then rotated. */
function facade(s: HouseShape, side: Side, palette: Palette): THREE.Group {
  const b = new Builder(palette);
  const gable = side === "east" || side === "west";
  const top = eavesHeight(s);
  const H = s.half;
  const inner = H - WALL;
  // Long walls cover the corners; gables sit between them.
  const reach = gable ? inner : H;
  const holes = openings(s, side);
  const slope = Math.tan(PITCH);
  const outline: [number, number][] = gable
    ? [
        [-reach, 0],
        [reach, 0],
        [reach, top + WALL * slope - 0.06],
        [0, ridgeHeight(s) - 0.06],
        [-reach, top + WALL * slope - 0.06],
      ]
    : [
        [-reach, 0],
        [reach, 0],
        [reach, top],
        [-reach, top],
      ];
  const layer = (color: ColorName, shape: THREE.Shape, z0: number, z1: number) =>
    b.mesh(
      new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0),
      color,
    );
  layer("render", wallShape(outline, holes), H - WALL, H);

  // Inner lining: insulation then plaster, so that the cut shows the layer.
  const lining = wallShape(
    [
      [-inner, SLAB],
      [inner, SLAB],
      [inner, top],
      [-inner, top],
    ],
    holes,
  );
  if (s.walls > 0) layer("insulation", lining, inner - s.walls, inner);
  layer("plaster", lining, inner - s.walls - 0.02, inner - s.walls);

  for (const o of holes) {
    const [a, c, e] = [o.u - o.w / 2, o.u + o.w / 2, 0.06];
    const z = H - 0.12;
    if (o.door) {
      b.box("door", a, c, o.y, o.y + o.h, z, z + 0.06);
      b.box("ember", c - 0.17, c - 0.1, o.y + 1, o.y + 1.05, z + 0.06, z + 0.1);
      b.box("slab", a - 0.2, c + 0.2, 0, SLAB - 0.04, H, H + 0.6);
      continue;
    }
    b.box("glass", a + e, c - e, o.y + e, o.y + o.h - e, z + 0.02, z + 0.04);
    b.box("frame", a, c, o.y, o.y + e, z, z + 0.06);
    b.box("frame", a, c, o.y + o.h - e, o.y + o.h, z, z + 0.06);
    for (const x of [a, o.u - e / 2, c - e]) {
      b.box("frame", x, x + e, o.y + e, o.y + o.h - e, z, z + 0.06);
    }
    b.box("slab", a - 0.06, c + 0.06, o.y - 0.06, o.y, H - 0.05, H + 0.06);
  }
  // Shutters: every window, or every other one for "partial".
  const windows = holes.filter((o) => !o.door);
  windows.forEach((o, i) => {
    if (s.shutters === "none" || (s.shutters === "partial" && i % 2 === 1)) return;
    const leaf = o.w / 2;
    for (const x of [o.u - o.w / 2 - leaf - 0.02, o.u + o.w / 2 + 0.02]) {
      b.box("shutter", x, x + leaf, o.y, o.y + o.h, H, H + 0.045);
      for (const t of [0.2, 0.8]) {
        b.box("door", x, x + leaf, o.y + o.h * t - 0.04, o.y + o.h * t + 0.04, H + 0.045, H + 0.06);
      }
    }
  });
  b.group.rotation.y = SIDE_ANGLE[side];
  return b.group;
}

function roofPan(s: HouseShape, side: "south" | "north", palette: Palette): THREE.Group {
  const b = new Builder(palette);
  const run = s.half + EAVES;
  const length = run / Math.cos(PITCH);
  const x = s.half + VERGE;
  b.box("roofUnder", -x, x, -0.06, 0, 0, length);
  const rows = Math.max(6, Math.round(length / 0.5));
  for (let i = 0; i < rows; i++) {
    const row = b.box("roof", -x, x, 0, 0.05, 0, length / rows + 0.04);
    row.position.set(0, 0.012, (length * i) / rows);
    row.rotation.x = -0.05;
  }
  b.group.rotation.x = PITCH;
  const pan = new THREE.Group();
  pan.add(b.group);
  pan.position.y = ridgeHeight(s) + 0.02;
  if (side === "north") pan.rotation.y = Math.PI;
  return pan;
}

/** Plain neighbouring house, drawn only as a volume. */
function neighbour(s: HouseShape, palette: Palette): THREE.Group {
  const b = new Builder(palette);
  const H = s.half;
  const shape = wallShape(
    [
      [-H, 0],
      [H, 0],
      [H, eavesHeight(s)],
      [0, ridgeHeight(s)],
      [-H, eavesHeight(s)],
    ],
    [],
  );
  b.mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false }).translate(0, 0, H + 0.02),
    "neighbour",
  );
  return b.group;
}

export interface House {
  group: THREE.Group;
  /** Parts removed from the side facing the camera in the open view. */
  sides: Record<Side, THREE.Object3D[]>;
  /** Ceilings and upper floors: whole, or cut back so the rooms can be seen. */
  slabs: { whole: THREE.Group; cut: THREE.Group };
}

/** Ceilings, upper floors and attic insulation, from the north wall to `front`. */
function slabStack(s: HouseShape, front: number, palette: Palette): THREE.Group {
  const b = new Builder(palette);
  const inner = s.half - WALL;
  for (let level = 0; level < s.levels; level++) {
    const floor = SLAB + (level + 1) * s.storey;
    const top = level === s.levels - 1;
    b.box(top ? "plaster" : "slab", -inner, inner, floor - SLAB, floor - 0.02, -inner, front);
    if (!top) b.box("parquet", -inner, inner, floor - 0.02, floor, -inner, front);
  }
  if (s.roof > 0) {
    const y = eavesHeight(s) - 0.02;
    b.box("insulation", -inner, inner, y, y + s.roof, -inner, front);
  }
  return b.group;
}

export function buildHouse(s: HouseShape, palette: Palette): House {
  const b = new Builder(palette);
  const H = s.half;
  const inner = H - WALL;
  const sides: House["sides"] = { south: [], north: [], east: [], west: [] };
  for (const side of ["south", "north", "east", "west"] as const) {
    sides[side].push(facade(s, side, palette));
    if (side === "south" || side === "north") sides[side].push(roofPan(s, side, palette));
    if (isShared(s, side)) {
      const next = neighbour(s, palette);
      next.rotation.y = SIDE_ANGLE[side];
      sides[side].push(next);
    }
    b.group.add(...sides[side]);
  }

  // Ground slab, with its insulation underneath.
  b.box("slab", -inner, inner, SLAB - 0.1, SLAB - 0.02, -inner, inner);
  b.box("parquet", -inner, inner, SLAB - 0.02, SLAB, -inner, inner);
  if (s.floor > 0) b.box("insulation", -inner, inner, SLAB - 0.1 - s.floor, SLAB - 0.1, -inner, inner);

  for (let level = 0; level < s.levels; level++) {
    const y = SLAB + level * s.storey;
    const x = 0.15 * H;
    b.box("plaster", x - 0.05, x + 0.05, y, y + s.storey - SLAB, -inner + s.walls, CUT * H - 0.02);
  }
  const slabs = { whole: slabStack(s, inner, palette), cut: slabStack(s, CUT * H, palette) };
  b.group.add(slabs.whole, slabs.cut);
  return { group: b.group, sides, slabs };
}

// ── Equipment ────────────────────────────────────────────────────────────────

export interface Equipment {
  slot: SlotId | "decor";
  /** Changes when the object drawn changes: drives the "pop" animation. */
  key: string;
  group: THREE.Group;
}

function stove(b: Builder, s: HouseShape, pellets: boolean) {
  const [x, z] = [-0.42 * s.half, -0.3 * s.half];
  const y = SLAB;
  const w = pellets ? 0.27 : 0.33;
  b.box("slab", x - 0.6, x + 0.6, y, y + 0.03, z - 0.5, z + 0.65);
  b.box("dark", x - w, x + w, y + 0.03, y + (pellets ? 1.1 : 0.95), z - 0.24, z + 0.24);
  b.box("ember", x - w + 0.08, x + w - 0.08, y + 0.38, y + 0.76, z + 0.24, z + 0.26);
  if (!pellets) {
    for (const [dx, dy] of [[0, 0.09], [0.17, 0.09], [0.085, 0.23]]) {
      b.mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.34, 14)
          .rotateX(Math.PI / 2)
          .translate(x + 0.62 + dx, y + dy, z),
        "wood",
      );
    }
  }
  const roof = roofHeightAt(s, z);
  b.tube("dark", 0.09, x, y + 0.9, roof, z);
  const top = ridgeHeight(s) + 0.6;
  b.box("chimney", x - 0.28, x + 0.28, roof - 0.25, top, z - 0.28, z + 0.28);
  b.box("slab", x - 0.34, x + 0.34, top, top + 0.08, z - 0.34, z + 0.34);
}

/** Outdoor unit, facing away from the house. `rank` keeps two units apart. */
function outdoorUnit(b: Builder, s: HouseShape, rank: number, tall: boolean) {
  const g = new Builder(b.palette);
  const [w, h] = tall ? [0.55, 1.05] : [0.42, 0.66];
  g.box("slab", -w - 0.08, w + 0.08, 0, 0.08, -0.26, 0.26);
  g.box("white", -w, w, 0.14, 0.14 + h, -0.18, 0.18);
  for (const x of [-w + 0.08, w - 0.16]) g.box("dark", x, x + 0.08, 0.08, 0.14, -0.18, 0.18);
  const r = h * 0.36;
  const [cx, cy] = [-w * 0.2, 0.14 + h / 2];
  g.mesh(new THREE.CylinderGeometry(r, r, 0.02, 32).rotateX(Math.PI / 2).translate(cx, cy, 0.185), "dark");
  for (let i = 0; i < 3; i++) {
    g.mesh(
      new THREE.CircleGeometry(r * 0.88, 10, (i * 2 * Math.PI) / 3, 1).translate(cx, cy, 0.2),
      "grey",
    );
  }
  for (const k of [0.35, 0.68, 1]) {
    g.mesh(new THREE.TorusGeometry(r * k, 0.008, 6, 36).translate(cx, cy, 0.215), "white");
  }
  const { x, z, south } = outdoorSpot(s, rank);
  g.group.position.set(x, 0, z);
  g.group.rotation.y = south ? 0 : Math.PI / 2;
  b.group.add(g.group);
  // Refrigerant line back to the wall.
  b.pipe("copper", 0.03, south
    ? [[x, 0.35, z], [x, 0.35, s.half - 0.1]]
    : [[x, 0.35, z], [s.half - 0.1, 0.35, z]]);
}

/** East garden, or front garden when the east wall is shared. */
function outdoorSpot(s: HouseShape, rank: number) {
  const south = isShared(s, "east");
  const along = (0.55 - rank * 0.75) * s.half;
  return south
    ? { x: along, z: s.half + 0.85, south }
    : { x: s.half + 0.85, z: along, south };
}

function indoorSplit(b: Builder, s: HouseShape) {
  const y = SLAB + s.storey - SLAB - 0.62;
  const z = -s.half + WALL + s.walls + 0.02;
  const x = -0.12 * s.half;
  b.box("white", x - 0.42, x + 0.42, y, y + 0.3, z, z + 0.22);
  b.box("grey", x - 0.36, x + 0.36, y + 0.03, y + 0.06, z + 0.22, z + 0.23);
}

function heating(b: Builder, s: HouseShape, form: FormState) {
  const y = SLAB;
  const wall = -s.half + WALL + s.walls + 0.02;
  const x = 0.72 * s.half;
  const flue = (z: number, from: number) => {
    b.tube("grey", 0.07, x, from, ridgeHeight(s) + 0.35, z);
    b.tube("dark", 0.13, x, ridgeHeight(s) + 0.35, ridgeHeight(s) + 0.42, z);
  };
  switch (form.heating) {
    case "gas_standard":
    case "gas_condensing":
      b.box("white", x - 0.22, x + 0.22, y + 1.15, y + 1.9, wall, wall + 0.36);
      b.box("dark", x - 0.1, x + 0.1, y + 1.24, y + 1.32, wall + 0.36, wall + 0.37);
      b.pipe("copper", 0.025, [[x - 0.1, y + 1.15, wall + 0.1], [x - 0.1, y, wall + 0.1]]);
      b.pipe("copper", 0.025, [[x + 0.1, y + 1.15, wall + 0.1], [x + 0.1, y, wall + 0.1]]);
      flue(wall + 0.18, y + 1.9);
      break;
    case "oil_boiler":
    case "wood_boiler":
    case "wood_pellet_boiler": {
      const wood = form.heating !== "oil_boiler";
      b.box(wood ? "dark" : "chimney", x - 0.33, x + 0.33, y, y + 1.15, wall + 0.05, wall + 0.85);
      b.box(wood ? "ember" : "dark", x - 0.2, x + 0.2, y + 0.4, y + 0.68, wall + 0.85, wall + 0.87);
      if (form.heating === "wood_pellet_boiler") {
        b.box("wood", x - 0.33, x + 0.33, y, y + 1.3, wall + 1.05, wall + 1.6);
      }
      flue(wall + 0.3, y + 1.15);
      break;
    }
    case "electric_joule":
      break; // only the radiators below
    case "heat_pump_air_water":
      outdoorUnit(b, s, 0, true);
      b.box("white", x - 0.24, x + 0.24, y + 0.85, y + 1.75, wall, wall + 0.34);
      b.box("water", x - 0.1, x + 0.1, y + 1.45, y + 1.58, wall + 0.34, wall + 0.35);
      b.pipe("copper", 0.03, [[x, y + 0.85, wall + 0.12], [x, y + 0.1, wall + 0.12]]);
      break;
    case "heat_pump_air_air":
      outdoorUnit(b, s, 0, false);
      indoorSplit(b, s);
      break;
    case "wood_pellet_stove":
    case "wood_log_stove":
      stove(b, s, form.heating === "wood_pellet_stove");
      break;
    case "district_heating":
      b.box("grey", x - 0.3, x + 0.3, y + 0.75, y + 1.6, wall, wall + 0.3);
      b.pipe("chimney", 0.05, [[x - 0.14, y + 0.75, wall + 0.15], [x - 0.14, y, wall + 0.15]]);
      b.pipe("water", 0.05, [[x + 0.14, y + 0.75, wall + 0.15], [x + 0.14, y, wall + 0.15]]);
      break;
  }
  if (form.heating === "electric_joule") {
    for (let level = 0; level < s.levels; level++) {
      const base = SLAB + level * s.storey + 0.15;
      for (const u of [-0.62, 0.6]) {
        const c = u * s.half;
        b.box("white", c - 0.5, c + 0.5, base, base + 0.55, wall + 0.03, wall + 0.12);
        for (let i = 0; i < 6; i++) {
          const x0 = c - 0.45 + i * 0.16;
          b.box("grey", x0, x0 + 0.03, base + 0.06, base + 0.49, wall + 0.12, wall + 0.13);
        }
      }
    }
  }
}

function waterHeater(b: Builder, s: HouseShape, type: FormState["dhw"]) {
  const y = SLAB;
  const x = 0.38 * s.half;
  const wall = -s.half + WALL + s.walls + 0.02;
  if (type === "electric_storage") {
    b.tube("white", 0.27, x, y + 0.75, y + 2.05, wall + 0.3);
    b.box("grey", x - 0.2, x + 0.2, y + 1, y + 1.06, wall, wall + 0.1);
    b.pipe("water", 0.022, [[x - 0.1, y + 0.75, wall + 0.3], [x - 0.1, y, wall + 0.3]]);
    b.pipe("chimney", 0.022, [[x + 0.1, y + 0.75, wall + 0.3], [x + 0.1, y, wall + 0.3]]);
  } else if (type === "heat_pump_water_heater") {
    b.tube("white", 0.32, x, y + 0.04, y + 1.4, wall + 0.36);
    b.tube("shutter", 0.325, x, y + 1.4, y + 1.85, wall + 0.36);
    for (const h of [1.5, 1.6, 1.7]) b.tube("dark", 0.33, x, y + h, y + h + 0.03, wall + 0.36);
  } else if (type === "gas_storage_or_instant") {
    b.box("white", x - 0.18, x + 0.18, y + 1.2, y + 1.85, wall, wall + 0.26);
    b.box("ember", x - 0.05, x + 0.05, y + 1.3, y + 1.36, wall + 0.26, wall + 0.27);
  }
}

function ventilation(b: Builder, s: HouseShape, type: FormState["ventilation"]) {
  if (type === "natural") return;
  const dual = type === "balanced_heat_recovery";
  const y = eavesHeight(s) + s.roof;
  const x = 0.12 * s.half;
  const [w, h] = dual ? [0.45, 0.42] : [0.24, 0.28];
  const z = -0.68 * s.half;
  b.box(dual ? "white" : "grey", x - w, x + w, y, y + h, z - 0.3, z + 0.3);
  const vents: [number, ColorName][] = dual ? [[-0.28, "water"], [0.28, "chimney"]] : [[0, "grey"]];
  for (const [dx, color] of vents) {
    const top = ridgeHeight(s) + 0.3;
    b.tube(color, 0.08, x + dx, y + h, top, z);
    b.tube("dark", 0.15, x + dx, top, top + 0.07, z);
    // Duct running along the attic floor to the ceiling vents.
    const side = dx || -1;
    b.pipe(color, 0.07, [
      [x + Math.sign(side) * w, y + 0.12, z],
      [x + Math.sign(side) * (w + 0.3 * s.half), y + 0.12, z],
    ]);
  }
}

function ceilingFan(b: Builder, s: HouseShape) {
  const y = SLAB + s.storey - SLAB;
  const [x, z] = [-0.45 * s.half, 0.35 * s.half];
  b.tube("grey", 0.02, x, y - 0.35, y, z);
  b.tube("grey", 0.09, x, y - 0.42, y - 0.32, z);
  for (let i = 0; i < 4; i++) {
    b.mesh(
      new THREE.BoxGeometry(0.55, 0.02, 0.14).translate(0.36, 0, 0).rotateY((i * Math.PI) / 2),
      "wood",
    ).position.set(x, y - 0.37, z);
  }
}

/** The indoor unit of an air-to-air heat pump also cools: one machine drawn. */
const sharesSplit = (form: FormState) => form.heating === "heat_pump_air_air";

export function buildEquipment(form: FormState, s: HouseShape, palette: Palette): Equipment[] {
  const list: Equipment[] = [];
  const add = (slot: Equipment["slot"], key: string, draw: (b: Builder) => void) => {
    const b = new Builder(palette);
    draw(b);
    b.group.userData.slot = slot;
    list.push({ slot, key, group: b.group });
  };
  add("heating", form.heating, (b) => heating(b, s, form));
  if (form.heatingBackup !== "none" && !WOOD_MAIN_HEATING.includes(form.heating)) {
    add("stove", form.heatingBackup, (b) => stove(b, s, form.heatingBackup === "wood_pellet_stove"));
  }
  if (form.dhw !== "coupled_to_heating_system") {
    add("dhw", form.dhw, (b) => waterHeater(b, s, form.dhw));
  }
  if (form.ventilation !== "natural") {
    add("ventilation", form.ventilation, (b) => ventilation(b, s, form.ventilation));
  }
  if (form.airConditioning && !sharesSplit(form)) {
    add("cooling", "split", (b) => {
      outdoorUnit(b, s, 1, false);
      indoorSplit(b, s);
    });
  }
  if (form.fixedAirCirculators) add("decor", "fan", (b) => ceilingFan(b, s));
  return list;
}

/** Where the marker of each slot floats. */
export function slotAnchors(form: FormState, s: HouseShape): Record<SlotId, THREE.Vector3> {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const back = -s.half + WALL + 0.4;
  const spot = outdoorSpot(s, 0);
  const cool = outdoorSpot(s, 1);
  const hearth = V(-0.42 * s.half, SLAB + 1.75, -0.3 * s.half);
  const outside = form.heating === "heat_pump_air_water" || form.heating === "heat_pump_air_air";
  const heatingAnchor = outside
    ? V(spot.x, 1.75, spot.z)
    : form.heating === "wood_pellet_stove" || form.heating === "wood_log_stove"
      ? hearth
      : form.heating === "electric_joule"
        ? V(-0.62 * s.half, SLAB + 0.95, back)
        : V(0.72 * s.half, SLAB + 2.2, back);
  return {
    heating: heatingAnchor,
    stove: hearth,
    dhw: V(0.38 * s.half, SLAB + 2.2, back),
    ventilation: V(0.12 * s.half, eavesHeight(s) + s.roof + 1.05, -0.68 * s.half),
    cooling: sharesSplit(form)
      ? V(-0.12 * s.half, s.storey - 0.45, back)
      : V(cool.x, 1.1, cool.z),
  };
}

export function buildGarden(s: HouseShape, palette: Palette): THREE.Group {
  const b = new Builder(palette);
  const x = -s.half - 1.3;
  const z = -0.5 * s.half;
  if (s.adjacency === "detached") {
    b.tube("wood", 0.12, x, 0, 1.6, z);
    for (const [dx, y, r] of [[0, 2.5, 1.05], [0.5, 2, 0.7], [-0.45, 1.95, 0.65]]) {
      b.mesh(new THREE.IcosahedronGeometry(r, 3).translate(x + dx, y, z), "leaf");
    }
  }
  return b.group;
}
