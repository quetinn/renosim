/**
 * Small three.js viewer: draws only when something changed (no permanent loop),
 * lets vertical touch gestures scroll the page, and reports where the slot
 * markers sit on screen.
 */

import * as THREE from "three";
import type { FormState } from "../../state/model";
import {
  buildEquipment,
  buildGarden,
  buildHouse,
  houseShape,
  ridgeHeight,
  slotAnchors,
  slotViews,
  type Equipment,
  type House,
  type HouseShape,
  type Side,
  type SlotView,
} from "./houseGeometry";
import { Palette } from "./shapes";
import type { SlotId } from "./slots";

const SIDE_NORMAL: Record<Side, [number, number]> = {
  south: [0, 1],
  north: [0, -1],
  east: [1, 0],
  west: [-1, 0],
};
const START = { azimuth: 0.5, elevation: 0.38 };
const POP_MS = 420;
const TRAVEL_MS = 550;

export interface ViewerCallbacks {
  onMarkers: (positions: Partial<Record<SlotId, { x: number; y: number }>>) => void;
  onPick: (slot: SlotId) => void;
  onLost: () => void;
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose();
  });
  root.removeFromParent();
}

export class HouseViewer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(26, 1, 1, 400);
  private readonly sun = new THREE.DirectionalLight(0xfffaf2, 1.9);
  private readonly ground: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>;
  private readonly palette = new Palette();
  private readonly observer: ResizeObserver;
  private readonly dark = matchMedia("(prefers-color-scheme: dark)");
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");

  private house: House | null = null;
  private garden: THREE.Group | null = null;
  private equipment: Equipment[] = [];
  private anchors: Record<SlotId, THREE.Vector3> | null = null;
  private shape: HouseShape | null = null;
  private shapeKey = "";
  private open = false;
  private azimuth = START.azimuth;
  private elevation = START.elevation;
  private pops = new Map<THREE.Object3D, number>();
  private frame = 0;
  private views: Record<SlotId, SlotView> | null = null;
  private focused: SlotId | null = null;
  /** Slots whose markers are on screen. */
  private shown: readonly SlotId[] = [];
  /** Angles to come back to when the close-up ends. */
  private before: { azimuth: number; elevation: number } | null = null;
  private seen = { target: new THREE.Vector3(), distance: 0 };
  private travel: {
    start: number;
    target: THREE.Vector3;
    distance: number;
    azimuth: number;
    elevation: number;
    toAzimuth: number;
    toElevation: number;
  } | null = null;
  private drag: { x: number; y: number; moved: boolean } | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: ViewerCallbacks,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;

    this.ground = new THREE.Mesh(
      new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ roughness: 1 }),
    );
    this.ground.receiveShadow = true;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(
      new THREE.HemisphereLight(0xffffff, 0xe6e0d2, 1.55),
      this.sun,
      this.sun.target,
      this.ground,
    );

    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onCancel);
    canvas.addEventListener("keydown", this.onKey);
    canvas.addEventListener("webglcontextlost", this.onContextLost);
    this.dark.addEventListener("change", this.applyTheme);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.applyTheme();
    this.resize();
  }

  update(form: FormState) {
    const shape = houseShape(form);
    const key = JSON.stringify(shape);
    const reshaped = key !== this.shapeKey;
    if (reshaped) {
      if (this.house) disposeTree(this.house.group);
      if (this.garden) disposeTree(this.garden);
      this.house = buildHouse(shape, this.palette);
      this.garden = buildGarden(shape, this.palette);
      this.scene.add(this.house.group, this.garden);
      this.frameLights(shape);
    }
    const first = this.shapeKey === "";
    this.shape = shape;
    this.shapeKey = key;

    const before = new Map(this.equipment.map((e) => [e.slot, e.key]));
    this.equipment.forEach((e) => disposeTree(e.group));
    this.pops.clear();
    this.equipment = buildEquipment(form, shape, this.palette);
    for (const e of this.equipment) {
      this.scene.add(e.group);
      if (!first && before.get(e.slot) !== e.key && !this.calm.matches) this.startPop(e.group);
    }
    this.anchors = slotAnchors(form, shape);
    const last = this.focused && this.views?.[this.focused];
    this.views = slotViews(form, shape);
    const next = this.focused && this.views[this.focused];
    // The new machine may stand elsewhere: outside instead of inside, say.
    if (last && next && last.point.distanceTo(next.point) > 0.05) this.goTo(next);
    this.requestRender(true);
  }

  setOpen(open: boolean) {
    this.open = open;
    this.requestRender(true);
  }

  setShown(slots: readonly SlotId[]) {
    this.shown = slots;
    this.requestRender();
  }

  /** Close-up on one place of the house, or back to the whole house. */
  setFocus(slot: SlotId | null) {
    if (slot === this.focused || !this.views) return;
    if (slot && !this.focused) this.before = { azimuth: this.azimuth, elevation: this.elevation };
    this.focused = slot;
    this.goTo(slot ? this.views[slot] : (this.before ?? START));
  }

  private goTo(to: { azimuth: number; elevation: number }) {
    if (this.calm.matches) {
      this.travel = null;
      this.azimuth = to.azimuth;
      this.elevation = to.elevation;
    } else {
      this.travel = {
        start: performance.now(),
        target: this.seen.target.clone(),
        distance: this.seen.distance,
        azimuth: this.azimuth,
        elevation: this.elevation,
        toAzimuth: to.azimuth,
        toElevation: to.elevation,
      };
    }
    this.requestRender(true);
  }

  resetView() {
    this.travel = null;
    this.azimuth = START.azimuth;
    this.elevation = START.elevation;
    this.requestRender(true);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.dark.removeEventListener("change", this.applyTheme);
    const c = this.canvas;
    c.removeEventListener("pointerdown", this.onDown);
    c.removeEventListener("pointermove", this.onMove);
    c.removeEventListener("pointerup", this.onUp);
    c.removeEventListener("pointercancel", this.onCancel);
    c.removeEventListener("keydown", this.onKey);
    c.removeEventListener("webglcontextlost", this.onContextLost);
    disposeTree(this.scene);
    this.ground.material.dispose();
    this.palette.dispose();
    this.renderer.dispose();
  }

  // ── Rendering ──────────────────────────────────────────────────────────────

  /** Grow the new object from the floor, around its own centre. */
  private startPop(object: THREE.Object3D) {
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    object.userData.pivot = new THREE.Vector3(center.x, box.min.y, center.z);
    this.pops.set(object, performance.now());
  }

  private frameLights(shape: HouseShape) {
    const reach = shape.half + 5;
    const top = ridgeHeight(shape);
    this.ground.scale.setScalar(shape.half + 3.2);
    this.sun.position.set(reach * 0.9, top + reach * 1.2, reach * 1.3);
    this.sun.target.position.set(0, top * 0.3, 0);
    const r = Math.max(reach * 1.25, top);
    Object.assign(this.sun.shadow.camera, {
      left: -r,
      right: r,
      top: r,
      bottom: -r,
      near: 0.5,
      far: reach * 5,
    });
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  private requestRender(shadows = false) {
    if (shadows) this.renderer.shadowMap.needsUpdate = true;
    if (!this.frame) this.frame = requestAnimationFrame(this.render);
  }

  private readonly render = () => {
    this.frame = 0;
    const { shape, house, anchors, camera } = this;
    if (!shape || !house || !anchors) return;

    const now = performance.now();
    for (const [object, start] of this.pops) {
      const t = Math.min(1, (now - start) / POP_MS);
      // Slight overshoot, settles at 1.
      const k = t === 1 ? 1 : Math.max(0.05, 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);
      const pivot = object.userData.pivot as THREE.Vector3;
      object.scale.setScalar(k);
      object.position.copy(pivot).multiplyScalar(1 - k);
      if (t === 1) this.pops.delete(object);
    }

    // Fit a sphere: the house and its near garden, or one machine.
    const top = ridgeHeight(shape);
    const view = this.focused && this.views ? this.views[this.focused] : null;
    const radius = view?.radius ?? Math.hypot(shape.half * 1.22 + 0.7, top / 2);
    const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
    const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
    let distance = (0.95 * radius) / Math.sin(Math.min(vertical, horizontal * 0.92));
    const target = view ? view.point.clone() : new THREE.Vector3(0.25, top * 0.46, 0);
    if (this.travel) {
      const { travel } = this;
      const t = Math.min(1, (now - travel.start) / TRAVEL_MS);
      const k = t * t * (3 - 2 * t);
      target.lerpVectors(travel.target, target, k);
      distance = THREE.MathUtils.lerp(travel.distance, distance, k);
      this.azimuth = THREE.MathUtils.lerp(travel.azimuth, travel.toAzimuth, k);
      this.elevation = THREE.MathUtils.lerp(travel.elevation, travel.toElevation, k);
      if (t === 1) this.travel = null;
    }
    this.seen = { target, distance };
    const direction = new THREE.Vector3(
      Math.sin(this.azimuth) * Math.cos(this.elevation),
      Math.sin(this.elevation),
      Math.cos(this.azimuth) * Math.cos(this.elevation),
    );
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld();

    // Open view: remove the facades (and roof slope) that face the camera.
    const open = this.open || view?.open === true;
    for (const side of Object.keys(SIDE_NORMAL) as Side[]) {
      const [nx, nz] = SIDE_NORMAL[side];
      const facing = nx * direction.x + nz * direction.z > 0.12;
      const visible = !(open && facing);
      for (const part of house.sides[side]) {
        if (part.visible !== visible) {
          part.visible = visible;
          this.renderer.shadowMap.needsUpdate = true;
        }
      }
    }
    const cut = !house.sides.south[0].visible;
    house.slabs.cut.visible = cut;
    house.slabs.whole.visible = !cut;
    if (this.pops.size) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, camera);
    this.reportMarkers(anchors);
    if (this.pops.size) this.requestRender(true);
    else if (this.travel) this.requestRender();
  };

  private reportMarkers(anchors: Record<SlotId, THREE.Vector3>) {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const entries = this.shown.map((id) => {
      const p = anchors[id].clone().project(this.camera);
      return { id, x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
    });
    // Keep the 44 px touch targets apart on small screens.
    const GAP = 48;
    for (let pass = 0; pass < 12; pass++) {
      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          const [a, b] = [entries[i], entries[j]];
          const [dx, dy] = [b.x - a.x || 0.1, b.y - a.y];
          const d = Math.hypot(dx, dy);
          if (d >= GAP) continue;
          const push = (GAP - d) / 2 / d;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
        }
      }
      for (const e of entries) {
        e.x = Math.min(w - 24, Math.max(24, e.x));
        e.y = Math.min(h - 24, Math.max(24, e.y));
      }
    }
    this.callbacks.onMarkers(
      Object.fromEntries(entries.map(({ id, x, y }) => [id, { x, y }])) as Partial<
        Record<SlotId, { x: number; y: number }>
      >,
    );
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  private readonly applyTheme = () => {
    const token = getComputedStyle(document.documentElement).getPropertyValue("--color-pine-soft");
    this.ground.material.color.set(token.trim() || "#e3efe6");
    this.requestRender();
  };

  // ── Interaction ────────────────────────────────────────────────────────────

  private turn(dx: number, dy: number) {
    this.travel = null;
    this.azimuth -= dx;
    this.elevation = Math.min(1.2, Math.max(0.08, this.elevation + dy));
    this.requestRender();
  }

  private readonly onDown = (e: PointerEvent) => {
    this.drag = { x: e.clientX, y: e.clientY, moved: false };
    this.canvas.setPointerCapture(e.pointerId);
  };
  private readonly onMove = (e: PointerEvent) => {
    if (!this.drag) return;
    const [dx, dy] = [e.clientX - this.drag.x, e.clientY - this.drag.y];
    if (!this.drag.moved && Math.hypot(dx, dy) < 5) return;
    this.drag = { x: e.clientX, y: e.clientY, moved: true };
    this.turn(dx * 0.008, e.pointerType === "touch" ? 0 : dy * 0.006);
  };
  private readonly onUp = (e: PointerEvent) => {
    const tapped = this.drag && !this.drag.moved;
    this.drag = null;
    if (tapped) this.pick(e);
  };
  private readonly onCancel = () => {
    this.drag = null;
  };
  private readonly onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[
      e.key
    ];
    if (!step) return;
    e.preventDefault();
    this.turn(step[0], step[1]);
  };
  private readonly onContextLost = () => this.callbacks.onLost();

  /** Tapping the object itself does the same as tapping its marker. */
  private pick(e: PointerEvent) {
    const box = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - box.left) / box.width) * 2 - 1,
        1 - ((e.clientY - box.top) / box.height) * 2,
      ),
      this.camera,
    );
    const visible = this.house
      ? Object.values(this.house.sides)
          .flat()
          .concat(this.house.slabs.cut, this.house.slabs.whole, this.house.ground)
          .filter((p) => p.visible)
      : [];
    const hit = ray.intersectObjects([...visible, ...this.equipment.map((q) => q.group)], true)[0];
    for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) {
      const slot = o.userData.slot as Equipment["slot"] | undefined;
      if (slot && slot !== "decor") {
        if (this.shown.includes(slot)) this.callbacks.onPick(slot);
        return;
      }
    }
  }
}

