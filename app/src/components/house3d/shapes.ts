/** Colours and basic solids shared by the house and its equipment. */

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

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
  iron: 0x2d2f2f,
  anthracite: 0x55595a,
  concrete: 0xb9b5aa,
  casing: 0xc3c8c6,
  brass: 0xb08d4a,
  screen: 0x1d2422,
  ovenGlass: 0x201510,
} as const;
export type ColorName = keyof typeof COLORS;

/** Shared materials, created once per viewer. */
export class Palette {
  private readonly cache = new Map<ColorName, THREE.MeshStandardMaterial>();
  get(name: ColorName): THREE.MeshStandardMaterial {
    let material = this.cache.get(name);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color: COLORS[name], roughness: 0.85 });
      if (name === "glass") material.setValues({ roughness: 0.2, transparent: true, opacity: 0.6 });
      if (name === "ovenGlass") material.setValues({ roughness: 0.15, transparent: true, opacity: 0.12 });
      if (name === "ember") material.setValues({ emissive: 0xff6a1c, emissiveIntensity: 0.8 });
      this.cache.set(name, material);
    }
    return material;
  }
  dispose() {
    this.cache.forEach((m) => m.dispose());
  }
}

export class Builder {
  constructor(
    readonly palette: Palette,
    readonly group = new THREE.Group(),
  ) {}
  mesh(geometry: THREE.BufferGeometry, color: ColorName): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, this.palette.get(color));
    mesh.castShadow = color !== "glass" && color !== "ovenGlass";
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
  /** Same as `box`, with softened edges. */
  soft(color: ColorName, r: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    return this.mesh(
      new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 3, r).translate(
        (x0 + x1) / 2,
        (y0 + y1) / 2,
        (z0 + z1) / 2,
      ),
      color,
    );
  }
  /** Turned shape around a vertical axis, from (radius, height) points. */
  turned(color: ColorName, x: number, z: number, profile: [number, number][]) {
    const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
    return this.mesh(new THREE.LatheGeometry(points, 32).translate(x, 0, z), color);
  }
  /** Copy of a model placed in the house, `turn` in radians around y. */
  place(model: Builder, x: number, y: number, z: number, turn = 0) {
    model.group.position.set(x, y, z);
    model.group.rotation.y = turn;
    this.group.add(model.group);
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

/** One mesh per material: detailed objects stay cheap to draw on a phone. */
export function mergeByMaterial(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const source = o.geometry as THREE.BufferGeometry;
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    source.dispose();
    geometry.applyMatrix4(o.matrixWorld);
    const material = o.material as THREE.Material;
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), geometry]);
  });
  group.clear();
  for (const [material, parts] of byMaterial) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    parts.forEach((g) => g.dispose());
    mesh.castShadow = !material.transparent;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}
