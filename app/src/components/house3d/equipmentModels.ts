/**
 * Equipment drawn from real products. Metres; each model stands on y = 0 and
 * faces +z. Wall-hung ones have their back at z = 0, the others are centred.
 * Sizes come from manufacturer sheets (w × h × d):
 * - heat pump: Atlantic Alféa Extensa A.I. R32 5/6 kW, unit 886 × 632 × 325
 *   with its valve cover (casing 799 × 290), module 450 × 847 × 493;
 * - gas boiler: Saunier Duval ThemaPlus Condens, 418 × 740 × 344;
 * - log stove: Jøtul F 305, 560 × 850 × 395;
 * - pellet stove: Red MCZ Camelia Air 8, 500 × 985 × 480;
 * - heat pump water heater: Atlantic Calypso 200 L, 602 × 1689 × 691;
 * - electric tank: Atlantic Zénéo 200 L, ⌀ 513 × 1470;
 * - extract fan: Aldes EasyHome Classic, 294 × 284 × 343;
 * - heat recovery: Aldes InspirAIR Side 300, 595 × 1126 × 320;
 * - air conditioner: Daikin Perfera FTXM35A 804 × 298 × 252, RXM35A
 *   923 × 610 × 367 with cover and grilles.
 * Details (grilles, doors, screens) follow the reference images, not a sheet.
 */

import * as THREE from "three";
import { Builder, type ColorName, type Palette } from "./shapes";

/** Flat disc facing +z. */
const disc = (b: Builder, color: ColorName, r: number, x: number, y: number, z: number, t = 0.01) =>
  b.mesh(new THREE.CylinderGeometry(r, r, t, 32).rotateX(Math.PI / 2).translate(x, y, z), color);

/** Short round duct connection, vertical. */
function spigot(b: Builder, x: number, y: number, z: number, r = 0.08, h = 0.06) {
  b.tube("grey", r, x, y, y + h, z);
  b.tube("grey", r + 0.008, x, y, y + 0.015, z);
}

// ── Heat pump and air conditioner ────────────────────────────────────────────

export interface OutdoorSize {
  /** Overall width, valve cover included. */
  w: number;
  h: number;
  d: number;
  /** Casing alone. */
  body: number;
  depth: number;
}
export const HEAT_PUMP_OUTDOOR: OutdoorSize = { w: 0.886, h: 0.632, d: 0.325, body: 0.799, depth: 0.29 };
export const AIR_CON_OUTDOOR: OutdoorSize = { w: 0.923, h: 0.61, d: 0.367, body: 0.84, depth: 0.33 };

export function outdoorUnit(palette: Palette, { w, h, d, body, depth }: OutdoorSize): Builder {
  const b = new Builder(palette);
  const base = 0.14;
  const [x0, x1] = [-w / 2, -w / 2 + body];
  const [back, front] = [-depth / 2, depth / 2];
  b.soft("concrete", 0.01, -w / 2 - 0.08, w / 2 + 0.08, 0, 0.09, -d / 2 - 0.08, d / 2 + 0.08);
  for (const x of [x0 + 0.13, x1 - 0.13]) b.soft("iron", 0.01, x - 0.04, x + 0.04, 0.09, base, -d / 2, d / 2);
  b.soft("white", 0.02, x0, x1, base, base + h, back, front);
  b.box("casing", x0 + 0.004, x1 - 0.004, base + h - 0.045, base + h - 0.041, back - 0.001, front + 0.001);
  // Valve cover and connections on the right.
  b.soft("white", 0.015, x1 - 0.01, w / 2, base + 0.16, base + 0.42, back + 0.05, front - 0.05);
  for (const y of [0.05, 0.11]) {
    b.mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.07, 12).rotateZ(Math.PI / 2).translate(x1 + 0.03, base + y, -0.03),
      "brass",
    );
  }
  // Fan behind its round grille.
  const r = h * 0.4;
  const [cx, cy] = [x0 + r + 0.05, base + h / 2 - 0.01];
  disc(b, "screen", r, cx, cy, front, 0.012);
  for (let i = 0; i < 3; i++) {
    b.mesh(
      new THREE.CircleGeometry(r * 0.86, 12, (i * 2 * Math.PI) / 3, 1.1).translate(cx, cy, front + 0.008),
      "grey",
    );
  }
  for (let i = 1; i <= 8; i++) {
    b.mesh(
      new THREE.TorusGeometry((r * i) / 8, i === 8 ? 0.009 : 0.0028, 6, 40).translate(cx, cy, front + 0.02),
      "white",
    );
  }
  for (let i = 0; i < 12; i++) {
    b.mesh(
      new THREE.BoxGeometry(0.005, r, 0.005)
        .translate(0, r / 2, 0)
        .rotateZ((i * Math.PI) / 6)
        .translate(cx, cy, front + 0.02),
      "white",
    );
  }
  disc(b, "white", r * 0.2, cx, cy, front + 0.024);
  // Service panel: a joint and pressed ribs.
  const joint = cx + r + 0.035;
  b.box("casing", joint, joint + 0.004, base + 0.02, base + h - 0.05, front, front + 0.001);
  for (let i = 0; i < 5; i++) {
    const y = base + 0.1 + i * 0.075;
    b.soft("casing", 0.003, joint + 0.03, x1 - 0.03, y, y + 0.008, front - 0.004, front + 0.004);
  }
  return b;
}

export function hydraulicModule(palette: Palette): Builder {
  const b = new Builder(palette);
  const [w, h, d] = [0.45, 0.847, 0.493];
  b.soft("white", 0.02, -w / 2, w / 2, 0, h, 0, d);
  b.box("casing", -w / 2 + 0.005, w / 2 - 0.005, 0.235, 0.24, d - 0.01, d + 0.001);
  b.soft("screen", 0.006, -0.07, 0.07, h - 0.27, h - 0.17, d - 0.01, d + 0.006);
  b.box("water", -0.045, 0.045, h - 0.25, h - 0.19, d + 0.006, d + 0.007);
  valves(b, [-0.14, -0.06, 0.06, 0.14], 0.14);
  return b;
}

function valves(b: Builder, at: number[], z: number) {
  for (const x of at) {
    b.tube("brass", 0.022, x, -0.07, 0, z);
    b.soft("iron", 0.004, x - 0.008, x + 0.008, -0.045, -0.03, z, z + 0.05);
  }
}

export function splitUnit(palette: Palette): Builder {
  const b = new Builder(palette);
  const [w, h, d] = [0.804, 0.298, 0.252];
  // Side profile (z, y), swept along the width.
  const side = new THREE.Shape();
  side.moveTo(0, 0.02);
  side.lineTo(0, h);
  side.lineTo(d * 0.72, h);
  side.quadraticCurveTo(d, h, d, h * 0.78);
  side.lineTo(d * 0.97, h * 0.3);
  side.quadraticCurveTo(d * 0.92, h * 0.08, d * 0.55, 0.02);
  side.closePath();
  b.mesh(
    new THREE.ExtrudeGeometry(side, { depth: w, bevelEnabled: false, curveSegments: 10 })
      .rotateY(-Math.PI / 2)
      .translate(w / 2, 0, 0),
    "white",
  );
  b.box("casing", -w / 2 + 0.02, w / 2 - 0.02, h * 0.33, h * 0.33 + 0.004, d * 0.95, d * 0.98);
  b.box("screen", -w / 2 + 0.05, w / 2 - 0.05, 0.012, 0.03, d * 0.5, d * 0.86);
  // Open flap.
  b.mesh(
    new THREE.BoxGeometry(w - 0.08, 0.008, 0.08).rotateX(0.45).translate(0, 0.012, d * 0.86),
    "white",
  );
  for (let i = 0; i < 7; i++) b.box("casing", -w / 2 + 0.05, w / 2 - 0.05, h, h + 0.002, 0.03 + i * 0.02, 0.038 + i * 0.02);
  return b;
}

// ── Boiler and stoves ────────────────────────────────────────────────────────

export function gasBoiler(palette: Palette): Builder {
  const b = new Builder(palette);
  const [w, h, d] = [0.418, 0.74, 0.344];
  b.soft("white", 0.018, -w / 2, w / 2, 0, h, 0, d);
  b.box("casing", -w / 2 + 0.005, w / 2 - 0.005, 0.185, 0.19, d - 0.01, d + 0.001);
  b.soft("casing", 0.005, -0.08, 0.08, 0.05, 0.14, d - 0.01, d + 0.005);
  b.box("screen", -0.035, 0.035, 0.08, 0.12, d + 0.005, d + 0.007);
  b.tube("white", 0.06, 0, h, h + 0.12, 0.17);
  valves(b, [-0.12, -0.04, 0.04, 0.12], 0.12);
  return b;
}

/** Flames: a few pointed shapes, wider at the base. */
function flames(b: Builder, y: number, z: number, scale: number) {
  for (const [x, k] of [[-0.09, 0.6], [-0.035, 0.9], [0.03, 1], [0.085, 0.65]]) {
    b.turned("ember", x * scale, z, [
      [0, y],
      [0.032 * scale, y + 0.03 * k * scale],
      [0.026 * scale, y + 0.09 * k * scale],
      [0.001, y + 0.2 * k * scale],
    ]);
  }
}

const log = (b: Builder, x: number, y: number, r: number, length: number, z: number, along: "x" | "z") => {
  const g = new THREE.CylinderGeometry(r, r, length, 12);
  if (along === "x") g.rotateZ(Math.PI / 2);
  else g.rotateX(Math.PI / 2);
  b.mesh(g.translate(x, y, z), "wood");
};

/** Hollow box open towards +z, `t` thick. */
function shell(b: Builder, color: ColorName, x: number, y0: number, y1: number, z0: number, z1: number, t: number) {
  b.box(color, -x, -x + t, y0, y1, z0, z1);
  b.box(color, x - t, x, y0, y1, z0, z1);
  b.box(color, -x, x, y0, y0 + t, z0, z1);
  b.box(color, -x, x, y1 - t, y1, z0, z1);
  b.box("screen", -x, x, y0, y1, z0, z0 + t);
}

export function logStove(palette: Palette): Builder {
  const b = new Builder(palette);
  const [w, h, d] = [0.56, 0.85, 0.395];
  const [x, z] = [w / 2 - 0.03, d / 2 - 0.02];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const [cx, cz] = [sx * (x - 0.03), sz * (z - 0.03)];
      b.soft("iron", 0.008, cx - 0.03, cx + 0.03, 0, 0.08, cz - 0.03, cz + 0.03);
    }
  }
  // Open log store, then the firebox.
  shell(b, "iron", x, 0.07, 0.34, -z, z, 0.025);
  for (const [lx, ly] of [[-0.15, 0.14], [-0.05, 0.14], [0.05, 0.14], [0.15, 0.14], [-0.1, 0.225], [0, 0.225], [0.1, 0.225]]) {
    log(b, lx, ly, 0.046, 0.28, 0.01, "z");
  }
  b.soft("iron", 0.01, -w / 2, w / 2, 0.33, 0.36, -d / 2, d / 2);
  shell(b, "iron", x, 0.35, h - 0.03, -z, z, 0.03);
  b.soft("iron", 0.012, -w / 2, w / 2, h - 0.035, h, -d / 2, d / 2);
  log(b, -0.03, 0.47, 0.035, 0.3, 0.03, "x");
  log(b, 0.04, 0.5, 0.03, 0.24, -0.02, "x");
  flames(b, 0.5, 0.02, 1.15);
  // Door frame, glass and handle.
  const [y0, y1, f] = [0.4, h - 0.07, 0.045];
  b.box("iron", -x + 0.02, x - 0.02, y0 - 0.02, y0 + f, z - 0.01, z + 0.018);
  b.box("iron", -x + 0.02, x - 0.02, y1 - f, y1, z - 0.01, z + 0.018);
  for (const s of [-1, 1]) b.box("iron", s * (x - 0.02) - 0.022, s * (x - 0.02) + 0.022, y0, y1, z - 0.01, z + 0.018);
  b.box("ovenGlass", -x + 0.04, x - 0.04, y0 + f, y1 - f, z, z + 0.004);
  b.soft("grey", 0.005, x - 0.03, x - 0.015, 0.54, 0.64, z + 0.02, z + 0.04);
  return b;
}

export function pelletStove(palette: Palette): Builder {
  const b = new Builder(palette);
  const [w, h, d] = [0.5, 0.985, 0.48];
  const [x, z] = [w / 2, d / 2];
  b.soft("iron", 0.01, -x + 0.03, x - 0.03, 0, 0.04, -z + 0.03, z - 0.03);
  // Body around the fire window.
  const [y0, y1, g] = [0.3, 0.76, 0.14];
  b.soft("anthracite", 0.05, -x, x, 0.03, y0, -z, z);
  b.soft("anthracite", 0.05, -x, x, y1, h - 0.02, -z, z);
  b.soft("anthracite", 0.05, -x, x, y0 - 0.08, y1 + 0.08, -z, 0.06);
  for (const s of [-1, 1]) {
    const [a, c] = s < 0 ? [-x, -g] : [g, x];
    b.soft("anthracite", 0.05, a, c, y0 - 0.08, y1 + 0.08, -z, z);
  }
  b.box("screen", -g, g, y0, y1, 0.06, 0.07);
  b.box("iron", -g, g, y0 - 0.01, y0 + 0.08, 0.06, z - 0.03);
  flames(b, y0 + 0.08, 0.14, 1.05);
  b.box("ovenGlass", -g, g, y0, y1, z - 0.015, z - 0.01);
  b.soft("iron", 0.005, g - 0.012, g + 0.004, 0.45, 0.62, z - 0.01, z + 0.02);
  // Top plate, hopper lid and side vents.
  b.soft("iron", 0.012, -x - 0.004, x + 0.004, h - 0.03, h, -z - 0.004, z + 0.004);
  b.soft("anthracite", 0.004, -0.15, 0.15, h - 0.005, h + 0.008, -0.17, 0.06);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const v = -0.14 + i * 0.03;
      b.box("screen", s * x - 0.001, s * x + 0.001, 0.8, 0.88, v, v + 0.012);
    }
  }
  return b;
}

// ── Hot water ────────────────────────────────────────────────────────────────

export function heatPumpTank(palette: Palette): Builder {
  const b = new Builder(palette);
  const [r, h, d] = [0.301, 1.689, 0.691];
  const z = d - r - 0.04;
  for (const a of [0.5, 2.6, 4.7]) b.tube("iron", 0.03, Math.cos(a) * 0.2, 0, 0.03, z + Math.sin(a) * 0.2);
  b.turned("white", 0, z, [[0, 0.03], [r - 0.03, 0.03], [r, 0.06], [r, 1.19], [0, 1.19]]);
  b.turned("grey", 0, z, [[0, 1.19], [r, 1.19], [r, h - 0.05], [r - 0.03, h - 0.02], [0, h - 0.02]]);
  b.box("casing", -r - 0.001, r + 0.001, 1.185, 1.19, z - 0.01, z + 0.01);
  // Control panel at the front.
  b.soft("grey", 0.012, -0.09, 0.09, 1.21, h - 0.06, z + r - 0.06, d);
  b.soft("screen", 0.004, -0.055, 0.055, 1.42, 1.54, d - 0.01, d + 0.004);
  for (const x of [-0.15, 0.15]) spigot(b, x, h - 0.03, z - 0.0, 0.088, 0.06);
  return b;
}

export function electricTank(palette: Palette): Builder {
  const b = new Builder(palette);
  const [r, h] = [0.2565, 1.47];
  const z = r + 0.03;
  b.turned("white", 0, z, [
    [0, 0],
    [r * 0.6, 0.015],
    [r * 0.92, 0.05],
    [r, 0.09],
    [r, h - 0.07],
    [r * 0.94, h - 0.03],
    [r * 0.6, h - 0.006],
    [0, h],
  ]);
  for (const y of [0.09, h - 0.075]) b.tube("casing", r + 0.002, 0, y, y + 0.005, z);
  for (const y of [0.3, 1.1]) b.box("casing", -0.2, 0.2, y, y + 0.05, 0, 0.12);
  disc(b, "casing", 0.05, 0.08, 0.22, z + r * 0.96, 0.03);
  for (const x of [-0.08, 0.08]) b.tube("brass", 0.02, x, -0.06, 0.03, z);
  return b;
}

// ── Ventilation ──────────────────────────────────────────────────────────────

export function extractFan(palette: Palette): Builder {
  const b = new Builder(palette);
  const [w, h, d] = [0.294, 0.284, 0.343];
  b.soft("casing", 0.035, -w / 2, w / 2, 0, h, -d / 2, d / 2);
  b.box("grey", -w / 2 - 0.002, w / 2 + 0.002, h * 0.52, h * 0.52 + 0.006, -d / 2 + 0.03, d / 2 - 0.03);
  for (const s of [-1, 1]) {
    for (const z of [-0.08, 0.08]) {
      b.mesh(
        new THREE.CylinderGeometry(0.042, 0.042, 0.06, 20).rotateZ(Math.PI / 2).translate(s * (w / 2 + 0.02), 0.14, z),
        "grey",
      );
    }
  }
  disc(b, "grey", 0.064, 0, 0.14, d / 2 + 0.02, 0.06);
  disc(b, "screen", 0.054, 0, 0.14, d / 2 + 0.046, 0.012);
  spigot(b, 0, h - 0.01, 0);
  return b;
}

export const HEAT_RECOVERY = { w: 0.595, h: 1.126, d: 0.32 };

export function heatRecoveryUnit(palette: Palette): Builder {
  const b = new Builder(palette);
  const { w, h, d } = HEAT_RECOVERY;
  b.soft("white", 0.012, -w / 2, w / 2, 0, h, -d / 2, d / 2);
  const seam = h * 0.68;
  b.box("grey", -w / 2 + 0.004, w / 2 - 0.004, seam, seam + 0.006, d / 2 - 0.01, d / 2 + 0.001);
  b.soft("casing", 0.004, -0.09, 0.09, seam - 0.025, seam, d / 2 - 0.01, d / 2 + 0.003);
  for (const x of [-w * 0.28, w * 0.28]) for (const z of [-d * 0.22, d * 0.22]) spigot(b, x, h - 0.01, z, 0.07);
  return b;
}
