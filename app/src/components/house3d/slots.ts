/**
 * Places of the 3D model that can be changed by hand: walls, roof, windows and
 * floor at the envelope step, equipment at the systems step. A slot never holds
 * any state: it reads the guided-form state and returns a patch for it, so the
 * form stays the single source of truth and both directions stay in sync.
 */

import {
  DHW_LABELS,
  HEATING_BACKUP_LABELS,
  GLAZING_LABELS,
  HEATING_LABELS,
  INSULATION_STATE_LABELS,
  VENTILATION_LABELS,
} from "../../i18n/fr";
import {
  heatingChange,
  insulationFromState,
  WOOD_MAIN_HEATING,
  type FormState,
  type InsulationChoice,
} from "../../state/model";
import type { Option } from "../form/fields";

export type SlotPart = "envelope" | "systems";
export type EnvelopeSlotId = "roof" | "walls" | "windows" | "floor";
export type SlotId = EnvelopeSlotId | "heating" | "stove" | "dhw" | "ventilation" | "cooling";

export interface Slot {
  id: SlotId;
  part: SlotPart;
  title: string;
  /** Extra line under the choices, when the form holds more detail. */
  note?: (form: FormState) => string | null;
  options: Option<string>[];
  value: (form: FormState) => string;
  /** True when nothing is installed there: the model shows a "+" marker. */
  empty: (form: FormState) => boolean;
  /** False when the form does not ask the question either. */
  available: (form: FormState) => boolean;
  patch: (value: string, form: FormState) => Partial<FormState>;
}

const options = (labels: Record<string, string>): Option<string>[] =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

type InsulatedField = "roofInsulation" | "wallInsulation" | "floorInsulation";

const KNOWN_R_NOTE = "Précisez l'isolant et son épaisseur dans le formulaire.";
// 3CL §3.4.1: k_pb is higher under an insulated slab (docs/deviations.md, D-26).
const FLOOR_NOTE =
  "Selon la méthode du DPE, isoler le plancher par-dessous augmente les pertes à sa jonction avec les murs : l'étiquette peut donc à peine bouger, voire reculer un peu.";

const insulationSlot = (id: EnvelopeSlotId, title: string, field: InsulatedField): Slot => ({
  id,
  part: "envelope",
  title,
  options: options(INSULATION_STATE_LABELS),
  note: (f) => {
    const { state } = f[field];
    const notes = [state === "known_r" && KNOWN_R_NOTE, id === "floor" && state !== "uninsulated" && FLOOR_NOTE];
    return notes.filter(Boolean).join(" ") || null;
  },
  value: (f) => f[field].state,
  empty: (f) => f[field].state === "uninsulated",
  available: () => true,
  // Same choice again: keep the material and thickness already given.
  patch: (v, f) =>
    v === f[field].state ? {} : { [field]: insulationFromState(v as InsulationChoice["state"]) },
});

export const SLOTS: readonly Slot[] = [
  insulationSlot("roof", "Combles / toiture", "roofInsulation"),
  insulationSlot("walls", "Murs extérieurs", "wallInsulation"),
  insulationSlot("floor", "Plancher bas", "floorInsulation"),
  {
    id: "windows",
    part: "envelope",
    title: "Vitrage",
    options: options(GLAZING_LABELS),
    value: (f) => f.glazing,
    empty: () => false,
    available: () => true,
    patch: (v) => ({ glazing: v as FormState["glazing"] }),
  },
  {
    id: "heating",
    part: "systems",
    title: "Chauffage principal",
    options: options(HEATING_LABELS),
    value: (f) => f.heating,
    empty: () => false,
    available: () => true,
    patch: (v, f) => heatingChange(f, v as FormState["heating"]),
  },
  {
    id: "stove",
    part: "systems",
    title: "Poêle ou insert en appoint",
    options: options({ ...HEATING_BACKUP_LABELS, none: "Pas de poêle" }),
    value: (f) => f.heatingBackup,
    empty: (f) => f.heatingBackup === "none",
    available: (f) => !WOOD_MAIN_HEATING.includes(f.heating),
    patch: (v) => ({ heatingBackup: v as FormState["heatingBackup"] }),
  },
  {
    id: "dhw",
    part: "systems",
    title: "Eau chaude",
    options: options(DHW_LABELS),
    value: (f) => f.dhw,
    empty: (f) => f.dhw === "coupled_to_heating_system",
    available: () => true,
    patch: (v) => ({ dhw: v as FormState["dhw"] }),
  },
  {
    id: "ventilation",
    part: "systems",
    title: "Ventilation",
    options: options(VENTILATION_LABELS),
    value: (f) => f.ventilation,
    empty: (f) => f.ventilation === "natural",
    available: () => true,
    patch: (v) => ({ ventilation: v as FormState["ventilation"] }),
  },
  {
    id: "cooling",
    part: "systems",
    title: "Climatisation",
    options: [
      { value: "no", label: "Pas de climatisation" },
      { value: "yes", label: "Climatisation" },
    ],
    value: (f) => (f.airConditioning ? "yes" : "no"),
    empty: (f) => !f.airConditioning,
    available: () => true,
    patch: (v) => ({ airConditioning: v === "yes" }),
  },
];
