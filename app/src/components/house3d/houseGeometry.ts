/**
 * Simple-shape 3D house drawn from the guided-form state. Metres; x = east,
 * y = up, z = south; the ridge runs along x. It is an illustration: nothing
 * here is sent to the engine. Equipment is drawn in equipmentModels.ts.
 */

import * as THREE from "three";
import {
  DEFAULT_MEASURE_PARAMS,
  WOOD_MAIN_HEATING,
  type FormState,
  type InsulationChoice,
} from "../../state/model";
import {
  AIR_CON_OUTDOOR,
  HEAT_PUMP_OUTDOOR,
  HEAT_RECOVERY,
  electricTank,
  extractFan,
  gasBoiler,
  heatPumpTank,
  heatRecoveryUnit,
  hydraulicModule,
  logStove,
  outdoorUnit,
  pelletStove,
  splitUnit,
  type OutdoorSize,
} from "./equipmentModels";
import { Builder, Palette, mergeByMaterial, type ColorName } from "./shapes";
import type { SlotId } from "./slots";

export type Side = "south" | "north" | "east" | "west";

const WALL = 0.22;
const SLAB = 0.2;
const PITCH = THREE.MathUtils.degToRad(32);
const EAVES = 0.35;
const VERGE = 0.25;
/** Front edge of the cut slabs, as a fraction of the half-width. */
const CUT = -0.42;

// ── Dimensions ───────────────────────────────────────────────────────────────

export interface HouseShape {
  /** Outer half-width of the square footprint. */
  half: number;
  storey: number;
  levels: number;
  adjacency: FormState["adjacency"];
  shutters: FormState["solarProtections"];
  glazing: FormState["glazing"];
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
    glazing: form.glazing,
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
      // Blank wall behind the boiler and the tank (the north side is seen from behind).
      const x = -u;
      if (side === "north" && level === 0 && x > 0.38 * s.half - 0.4 - w / 2 && x < 0.72 * s.half + 0.4 + w / 2) continue;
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

/** Frame width, number of panes and colour: a readable symbol per glazing. */
const WINDOW_LOOK: Record<FormState["glazing"], { frame: number; panes: number; color: ColorName }> = {
  single_glazing: { frame: 0.04, panes: 1, color: "wood" },
  double_glazing_old: { frame: 0.055, panes: 2, color: "casing" },
  double_glazing_recent: { frame: 0.065, panes: 2, color: "frame" },
  double_glazing_low_e: { frame: 0.075, panes: 2, color: "frame" },
  triple_glazing: { frame: 0.09, panes: 3, color: "anthracite" },
};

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

  const w = new Builder(palette);
  w.group.userData.slot = "windows";
  b.group.add(w.group);
  const look = WINDOW_LOOK[s.glazing];
  for (const o of holes) {
    const [a, c, e] = [o.u - o.w / 2, o.u + o.w / 2, look.frame];
    const z = H - 0.12;
    if (o.door) {
      b.box("door", a, c, o.y, o.y + o.h, z, z + 0.06);
      b.box("ember", c - 0.17, c - 0.1, o.y + 1, o.y + 1.05, z + 0.06, z + 0.1);
      b.box("slab", a - 0.2, c + 0.2, 0, SLAB - 0.04, H, H + 0.6);
      continue;
    }
    for (let i = 0; i < look.panes; i++) {
      const pane = z + (0.06 * (i + 0.5)) / look.panes;
      w.box("glass", a + e, c - e, o.y + e, o.y + o.h - e, pane - 0.003, pane + 0.003);
    }
    w.box(look.color, a, c, o.y, o.y + e, z, z + 0.06);
    w.box(look.color, a, c, o.y + o.h - e, o.y + o.h, z, z + 0.06);
    for (const x of [a, o.u - e / 2, c - e]) {
      w.box(look.color, x, x + e, o.y + e, o.y + o.h - e, z, z + 0.06);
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
  b.group.userData.slot = "walls";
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
  pan.userData.slot = "roof";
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
  ground: THREE.Group;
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
    b.box("insulation", -inner, inner, y, y + s.roof, -inner, front).userData.slot = "roof";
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
  const ground = new Builder(palette);
  ground.group.userData.slot = "floor";
  ground.box("slab", -inner, inner, SLAB - 0.1, SLAB - 0.02, -inner, inner);
  ground.box("parquet", -inner, inner, SLAB - 0.02, SLAB, -inner, inner);
  if (s.floor > 0) {
    ground.box("insulation", -inner, inner, SLAB - 0.1 - s.floor, SLAB - 0.1, -inner, inner);
  }
  b.group.add(ground.group);

  for (let level = 0; level < s.levels; level++) {
    const y = SLAB + level * s.storey;
    const x = 0.15 * H;
    b.box("plaster", x - 0.05, x + 0.05, y, y + s.storey - SLAB, -inner + s.walls, CUT * H - 0.02);
  }
  const slabs = { whole: slabStack(s, inner, palette), cut: slabStack(s, CUT * H, palette) };
  b.group.add(slabs.whole, slabs.cut);
  return { group: b.group, sides, slabs, ground: ground.group };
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
  b.box("slab", x - 0.6, x + 0.6, y, y + 0.03, z - 0.5, z + 0.65);
  b.place(pellets ? pelletStove(b.palette) : logStove(b.palette), x, y + 0.03, z);
  const roof = roofHeightAt(s, z);
  if (pellets) b.pipe("iron", 0.04, [[x, y + 0.25, z - 0.2], [x, y + 0.25, z - 0.32], [x, roof, z - 0.32]]);
  else b.tube("iron", 0.075, x, y + 0.86, roof, z - 0.04);
  const top = ridgeHeight(s) + 0.6;
  b.box("chimney", x - 0.28, x + 0.28, roof - 0.25, top, z - 0.28, z + 0.28);
  b.box("slab", x - 0.34, x + 0.34, top, top + 0.08, z - 0.34, z + 0.34);
}

/** Outdoor unit, facing away from the house. `rank` keeps two units apart. */
function outdoor(b: Builder, s: HouseShape, rank: number, size: OutdoorSize) {
  const { x, z, south } = outdoorSpot(s, rank);
  b.place(outdoorUnit(b.palette, size), x, 0, z, south ? 0 : Math.PI / 2);
  // Pipes back to the wall.
  for (const d of [-0.04, 0.04]) {
    b.pipe("copper", 0.02, south
      ? [[x + d, 0.3, z], [x + d, 0.3, s.half - 0.1]]
      : [[x, 0.3, z + d], [s.half - 0.1, 0.3, z + d]]);
  }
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
  b.place(splitUnit(b.palette), x, y, z);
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
      b.place(gasBoiler(b.palette), x, y + 1.15, wall);
      for (const d of [-0.12, -0.04, 0.04, 0.12]) {
        b.pipe("copper", 0.014, [[x + d, y + 1.1, wall + 0.12], [x + d, y, wall + 0.12]]);
      }
      flue(wall + 0.17, y + 1.88);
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
      outdoor(b, s, 0, HEAT_PUMP_OUTDOOR);
      b.place(hydraulicModule(b.palette), x, y + 0.9, wall);
      for (const d of [-0.14, -0.06, 0.06, 0.14]) {
        b.pipe("copper", 0.016, [[x + d, y + 0.85, wall + 0.14], [x + d, y, wall + 0.14]]);
      }
      break;
    case "heat_pump_air_air":
      outdoor(b, s, 0, AIR_CON_OUTDOOR);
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
  const clear = s.storey - SLAB;
  const wall = -s.half + WALL + s.walls + 0.02;
  if (type === "electric_storage") {
    const base = y + Math.min(0.55, clear - 1.5);
    b.place(electricTank(b.palette), x, base, wall);
    b.pipe("copper", 0.014, [[x - 0.08, base - 0.06, wall + 0.3], [x - 0.08, y, wall + 0.3]]);
    b.pipe("copper", 0.014, [[x + 0.08, base - 0.06, wall + 0.3], [x + 0.08, y, wall + 0.3]]);
  } else if (type === "heat_pump_water_heater") {
    b.place(heatPumpTank(b.palette), x, y, wall);
    // Air in and out through the back wall.
    const up = y + Math.max(1.85, clear - 0.2);
    for (const d of [-0.15, 0.15]) {
      b.pipe("casing", 0.08, [[x + d, y + 1.68, wall + 0.34], [x + d, up, wall + 0.34], [x + d, up, wall - 0.05]]);
    }
  } else if (type === "gas_storage_or_instant") {
    b.box("white", x - 0.18, x + 0.18, y + 1.2, y + 1.85, wall, wall + 0.26);
    b.box("ember", x - 0.05, x + 0.05, y + 1.3, y + 1.36, wall + 0.26, wall + 0.27);
  }
}

/** Place of the ventilation unit: it must fit under the roof, behind the cut. */
function atticSpot(s: HouseShape, type: FormState["ventilation"]) {
  const x = 0.12 * s.half;
  const floor = eavesHeight(s);
  if (type !== "balanced_heat_recovery") {
    return { x, y: floor + s.roof, z: -0.6 * s.half, h: 0.4 };
  }
  const { h, d } = HEAT_RECOVERY;
  const deepest = s.half - (h + 0.12) / Math.tan(PITCH) - d / 2;
  return { x, y: floor, z: -clamp(-CUT * s.half + d / 2 + 0.03, 0.2, Math.max(0.2, deepest)), h };
}

function ventilation(b: Builder, s: HouseShape, type: FormState["ventilation"]) {
  if (type === "natural") return;
  const { x, y, z } = atticSpot(s, type);
  const top = ridgeHeight(s) + 0.3;
  const outlet = (color: ColorName, dx: number, from: number, dz = 0) => {
    b.tube(color, 0.08, x + dx, from, top, z + dz);
    b.tube("dark", 0.15, x + dx, top, top + 0.07, z + dz);
  };
  const run = 0.32 * s.half;
  if (type === "balanced_heat_recovery") {
    const { w, d, h } = HEAT_RECOVERY;
    b.box("wood", x - w / 2 - 0.05, x + w / 2 + 0.05, y - 0.03, y, z - d / 2 - 0.05, z + d / 2 + 0.03);
    b.place(heatRecoveryUnit(b.palette), x, y, z);
    // Outside pair up to the roof, indoor pair down to the attic floor.
    outlet("water", -w * 0.28, y + h + 0.05, -d * 0.22);
    outlet("chimney", w * 0.28, y + h + 0.05, -d * 0.22);
    for (const [side, color] of [[-1, "water"], [1, "chimney"]] as const) {
      const [near, far] = [x + side * w * 0.28, x + side * (w / 2 + 0.14)];
      b.pipe(color, 0.07, [
        [near, y + h + 0.05, z + d * 0.22],
        [near, y + h + 0.16, z + d * 0.22],
        [far, y + h + 0.16, z + d * 0.22],
        [far, y + s.roof + 0.09, z + d * 0.22],
        [far + side * run, y + s.roof + 0.09, z + d * 0.22],
      ]);
    }
  } else {
    b.place(extractFan(b.palette), x, y + 0.03, z);
    outlet("casing", 0, y + 0.31);
    for (const side of [-1, 1]) {
      b.pipe("casing", 0.05, [
        [x + side * 0.2, y + 0.17, z],
        [x + side * 0.36, y + 0.17, z],
        [x + side * 0.5, y + 0.06, z],
        [x + side * (0.5 + run), y + 0.06, z],
      ]);
    }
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
    mergeByMaterial(b.group);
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
      outdoor(b, s, 1, AIR_CON_OUTDOOR);
      indoorSplit(b, s);
    });
  }
  if (form.fixedAirCirculators) add("decor", "fan", (b) => ceilingFan(b, s));
  return list;
}

/** Leftmost ground-floor window of the back wall, as seen in the open view. */
function backWindow(s: HouseShape): THREE.Vector3 {
  const o = openings(s, "north").reduce((best, q) => (q.y === best.y && q.u > best.u ? q : best));
  return new THREE.Vector3(-o.u, o.y + o.h / 2, -s.half + WALL);
}

/** Where the marker of each slot floats. */
export function slotAnchors(form: FormState, s: HouseShape): Record<SlotId, THREE.Vector3> {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const back = -s.half + WALL + 0.4;
  const spot = outdoorSpot(s, 0);
  const attic = atticSpot(s, form.ventilation);
  const cool = outdoorSpot(s, 1);
  const hearth = V(-0.42 * s.half, SLAB + 1.75, -0.3 * s.half);
  const outside = form.heating === "heat_pump_air_water" || form.heating === "heat_pump_air_air";
  const heatingAnchor = outside
    ? V(spot.x, 1.15, spot.z)
    : form.heating === "wood_pellet_stove" || form.heating === "wood_log_stove"
      ? hearth
      : form.heating === "electric_joule"
        ? V(-0.62 * s.half, SLAB + 0.95, back)
        : V(0.72 * s.half, SLAB + 2.2, back);
  const inner = s.half - WALL;
  return {
    roof: V(-0.35 * s.half, eavesHeight(s) + s.roof + 0.3, CUT * s.half),
    walls: V(-inner, SLAB + 1.5, 0.75 * inner),
    windows: backWindow(s),
    floor: V(0.1 * s.half, SLAB, 0.6 * s.half),
    heating: heatingAnchor,
    stove: hearth,
    dhw: V(0.38 * s.half, SLAB + 2.2, back),
    ventilation: V(attic.x, attic.y + attic.h + 0.45, attic.z),
    cooling: sharesSplit(form)
      ? V(-0.12 * s.half, s.storey - 0.45, back)
      : V(cool.x, 1.1, cool.z),
  };
}

export interface SlotView {
  point: THREE.Vector3;
  /** Radius of the sphere to frame, metres. */
  radius: number;
  azimuth: number;
  elevation: number;
  /** Facades facing the camera removed; null keeps the current choice. */
  open: true | null;
}

/** Close-up of each slot, used while its choices are open. */
export function slotViews(form: FormState, s: HouseShape): Record<SlotId, SlotView> {
  const a = slotAnchors(form, s);
  const at = (p: THREE.Vector3, y: number, radius: number): SlotView => ({
    point: new THREE.Vector3(p.x, y, p.z),
    radius,
    azimuth: 0.5,
    elevation: 0.24,
    open: true,
  });
  const outside = (p: THREE.Vector3): SlotView => ({
    ...at(p, 0.42, 0.8),
    azimuth: isShared(s, "east") ? 0.5 : 1.05,
    open: null,
  });
  const heating = (): SlotView => {
    switch (form.heating) {
      case "heat_pump_air_water":
      case "heat_pump_air_air":
        return outside(a.heating);
      case "wood_pellet_stove":
      case "wood_log_stove":
        return at(a.heating, SLAB + 0.62, 0.9);
      case "electric_joule":
        return at(a.heating, SLAB + 0.45, 0.9);
      case "oil_boiler":
      case "wood_boiler":
      case "wood_pellet_boiler":
        return at(a.heating, SLAB + 0.75, 1.1);
      default:
        return at(a.heating, SLAB + 1.35, 0.95);
    }
  };
  const attic = atticSpot(s, form.ventilation);
  const inner = s.half - WALL;
  const edge = (x: number, y: number, z: number, radius: number, azimuth: number, elevation: number) => ({
    point: new THREE.Vector3(x, y, z),
    radius,
    azimuth,
    elevation,
    open: true as const,
  });
  return {
    // The insulation shows on the cut edge of each wall or slab.
    roof: edge(-0.1 * s.half, eavesHeight(s) + s.roof / 2, CUT * s.half, 0.95, 0.4, 0.3),
    walls: edge(-inner + s.walls / 2, SLAB + 1.4, inner, 0.85, 0.45, 0.2),
    floor: edge(inner - 0.5, SLAB, inner, 0.75, 0.6, 0.2),
    windows: at(a.windows, a.windows.y, 1.05),
    heating: heating(),
    stove: at(a.stove, SLAB + 0.62, 0.9),
    dhw: at(a.dhw, SLAB + 1.1, 1.2),
    ventilation: at(a.ventilation, attic.y + attic.h * 0.6, 0.95),
    cooling: sharesSplit(form) ? at(a.cooling, s.storey - 0.45, 0.75) : outside(a.cooling),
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
