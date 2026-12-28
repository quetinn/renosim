/**
 * Places of the 3D model where equipment can be put by hand. A slot never holds
 * any state: it reads the guided-form state and returns a patch for it, so the
 * form stays the single source of truth and both directions stay in sync.
 */

import {
  DHW_LABELS,
  HEATING_BACKUP_LABELS,
  HEATING_LABELS,
  VENTILATION_LABELS,
} from "../../i18n/fr";
import { heatingChange, WOOD_MAIN_HEATING, type FormState } from "../../state/model";
import type { Option } from "../form/fields";

export type SlotId = "heating" | "stove" | "dhw" | "ventilation" | "cooling";

export interface Slot {
  id: SlotId;
  title: string;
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

export const SLOTS: readonly Slot[] = [
  {
    id: "heating",
    title: "Chauffage principal",
    options: options(HEATING_LABELS),
    value: (f) => f.heating,
    empty: () => false,
    available: () => true,
    patch: (v, f) => heatingChange(f, v as FormState["heating"]),
  },
  {
    id: "stove",
    title: "Poêle ou insert en appoint",
    options: options({ ...HEATING_BACKUP_LABELS, none: "Pas de poêle" }),
    value: (f) => f.heatingBackup,
    empty: (f) => f.heatingBackup === "none",
    available: (f) => !WOOD_MAIN_HEATING.includes(f.heating),
    patch: (v) => ({ heatingBackup: v as FormState["heatingBackup"] }),
  },
  {
    id: "dhw",
    title: "Eau chaude",
    options: options(DHW_LABELS),
    value: (f) => f.dhw,
    empty: (f) => f.dhw === "coupled_to_heating_system",
    available: () => true,
    patch: (v) => ({ dhw: v as FormState["dhw"] }),
  },
  {
    id: "ventilation",
    title: "Ventilation",
    options: options(VENTILATION_LABELS),
    value: (f) => f.ventilation,
    empty: (f) => f.ventilation === "natural",
    available: () => true,
    patch: (v) => ({ ventilation: v as FormState["ventilation"] }),
  },
  {
    id: "cooling",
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
