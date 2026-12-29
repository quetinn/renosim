import {
  AppWindow,
  BrickWall,
  Droplets,
  Fan,
  Flame,
  FlameKindling,
  House,
  Layers,
  Plus,
  RotateCcw,
  Snowflake,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useAppState } from "../../state/AppState";
import { RadioCards } from "../form/fields";
import type { HouseViewer } from "./HouseViewer";
import { LiveLabel } from "./LiveLabel";
import { SLOTS, type Slot, type SlotId, type SlotPart } from "./slots";

const ICONS = {
  roof: House,
  walls: BrickWall,
  windows: AppWindow,
  floor: Layers,
  heating: Flame,
  stove: FlameKindling,
  dhw: Droplets,
  ventilation: Fan,
  cooling: Snowflake,
} as const;

/**
 * 3D model of the house being described. It mirrors the form, and the markers
 * of the current `part` write to the same form state. When WebGL is missing
 * the same markers become a plain list of buttons.
 */
export function HouseModel({ part, startOpen }: { part: SlotPart | null; startOpen: boolean }) {
  const { form, updateForm } = useAppState();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const viewerRef = useRef<HouseViewer | null>(null);
  const markersRef = useRef(new Map<SlotId, HTMLButtonElement>());
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [open, setOpen] = useState(startOpen);
  const [folded, setFolded] = useState(false);
  const [active, setActive] = useState<SlotId | null>(null);
  const [message, setMessage] = useState("");

  // three.js is only downloaded once the form is on screen.
  useEffect(() => {
    let cancelled = false;
    import("./HouseViewer")
      .then(({ HouseViewer }) => {
        if (cancelled || !canvasRef.current) return;
        viewerRef.current = new HouseViewer(canvasRef.current, {
          onMarkers: (positions) => {
            for (const [id, button] of markersRef.current) {
              const p = positions[id];
              if (p) button.style.transform = `translate(${p.x - 22}px, ${p.y - 22}px)`;
            }
          },
          onPick: setActive,
          onLost: () => setStatus("failed"),
        });
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("failed");
      });
    return () => {
      cancelled = true;
      viewerRef.current?.dispose();
      viewerRef.current = null;
    };
  }, []);

  useEffect(() => setOpen(startOpen), [startOpen]);
  useEffect(() => viewerRef.current?.update(form), [form, status]);
  // Hidden slots (no back-up stove with wood heating) must not push the others.
  useEffect(() => {
    const shown = SLOTS.filter((s) => s.part === part && s.available(form));
    viewerRef.current?.setShown(shown.map((s) => s.id));
  }, [form, status, part]);
  useEffect(() => viewerRef.current?.setOpen(open), [open, status]);
  useEffect(() => viewerRef.current?.setFocus(active), [active, status]);
  useEffect(() => setActive(null), [part]);
  // On phones the choices open as a bottom sheet: bring the model above it.
  useEffect(() => {
    if (active && matchMedia("(width < 64rem)").matches) {
      sectionRef.current?.scrollIntoView({ block: "start" });
    }
  }, [active]);

  const close = useCallback(() => {
    setActive((current) => {
      if (current) markersRef.current.get(current)?.focus({ preventScroll: true });
      return null;
    });
  }, []);

  const slots = SLOTS.filter((s) => s.part === part && s.available(form));
  const slot = slots.find((s) => s.id === active) ?? null;
  const failed = status === "failed";
  const currentLabel = (s: Slot) => s.options.find((o) => o.value === s.value(form))?.label ?? "";

  return (
    <section
      ref={sectionRef}
      aria-label="Maquette de la maison"
      className="scroll-mt-[4.5rem] rounded-3xl border border-line bg-surface shadow-card"
    >
      {!failed && (
        <div className={`relative overflow-hidden rounded-3xl bg-pine-mist ${folded ? "max-lg:hidden" : ""}`}>
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="img"
            aria-label="Maison en 3D, mise à jour avec vos réponses. Glissez ou utilisez les flèches pour la tourner."
            className="block h-60 w-full cursor-grab touch-pan-y active:cursor-grabbing sm:h-80 lg:h-[26rem]"
          />
          <LiveLabel />
          {status === "loading" && (
            <p className="absolute inset-0 grid place-items-center text-sm text-ink-soft">
              Construction de la maquette…
            </p>
          )}
          {status === "ready" &&
            slots.map((s) => {
              const Icon = ICONS[s.id];
              const empty = s.empty(form);
              const selected = s.id === active;
              return (
                <button
                  key={s.id}
                  type="button"
                  ref={(el) => {
                    if (el) markersRef.current.set(s.id, el);
                    else markersRef.current.delete(s.id);
                  }}
                  onClick={() => setActive(selected ? null : s.id)}
                  aria-expanded={selected}
                  aria-label={`${s.title} : ${currentLabel(s)}. ${empty ? "Ajouter" : "Modifier"}`}
                  title={`${s.title} : ${currentLabel(s)}`}
                  className={`absolute left-0 top-0 grid h-11 w-11 cursor-pointer place-items-center rounded-full transition-opacity ${
                    // The close-up shows the machine itself, not its markers.
                    active ? "pointer-events-none opacity-0" : ""
                  }`}
                  tabIndex={active ? -1 : undefined}
                >
                  <span
                    className={`relative grid h-9 w-9 place-items-center rounded-full border-2 shadow-card transition-colors ${
                      empty
                        ? "border-dashed border-amber-deep bg-surface text-amber-deep hover:bg-amber-soft"
                        : "border-surface bg-pine text-on-pine hover:bg-pine-deep"
                    } ${selected ? "ring-3 ring-amber" : ""}`}
                  >
                    <Icon size={17} aria-hidden />
                    {empty && (
                      <span className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-amber-deep text-on-amber">
                        <Plus size={12} strokeWidth={3} aria-hidden />
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
        </div>
      )}

      {failed ? (
        <div className="p-4">
          <p className="text-sm text-ink-soft">
            La maquette 3D ne peut pas s'afficher sur cet appareil. Le formulaire et le calcul
            fonctionnent normalement.
          </p>
          {slots.length > 0 && (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {slots.map((s) => {
                const Icon = ICONS[s.id];
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setActive(s.id)}
                      className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-line px-3 py-2 text-left text-sm hover:border-line-strong"
                    >
                      <Icon size={17} className="shrink-0 text-pine" aria-hidden />
                      <span>
                        <span className="block text-xs text-ink-soft">{s.title}</span>
                        <span className="font-medium">{currentLabel(s)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-3 px-3 py-1.5 text-sm">
          <div className={`flex items-center gap-1 ${folded ? "max-lg:hidden" : ""}`}>
            <button
              type="button"
              aria-pressed={open}
              onClick={() => setOpen(!open)}
              className="min-h-11 cursor-pointer rounded-full px-3 font-medium text-pine hover:bg-pine-soft"
            >
              {open ? "Refermer la maison" : "Ouvrir la maison"}
            </button>
            <button
              type="button"
              onClick={() => viewerRef.current?.resetView()}
              aria-label="Revenir à la vue de départ"
              title="Revenir à la vue de départ"
              className="grid h-11 w-11 cursor-pointer place-items-center rounded-full text-ink-soft hover:bg-pine-soft"
            >
              <RotateCcw size={16} aria-hidden />
            </button>
          </div>
          <button
            type="button"
            aria-expanded={!folded}
            onClick={() => setFolded(!folded)}
            className="ml-auto min-h-11 cursor-pointer rounded-full px-3 font-medium text-ink-soft hover:bg-pine-soft lg:hidden"
          >
            {folded ? "Afficher la maquette" : "Masquer"}
          </button>
        </div>
      )}

      {slot && (
        <SlotPanel
          key={slot.id}
          slot={slot}
          value={slot.value(form)}
          note={slot.note?.(form) ?? null}
          onChange={(value) => {
            updateForm(slot.patch(value, form));
            const label = slot.options.find((o) => o.value === value)?.label ?? "";
            setMessage(`${slot.title} : ${label}. Formulaire mis à jour.`);
          }}
          onClose={close}
        />
      )}
      <p role="status" className="sr-only">
        {message}
      </p>
    </section>
  );
}

/** Choices of one slot: bottom sheet on phones, below the model on computers. */
function SlotPanel({
  slot,
  value,
  note,
  onChange,
  onClose,
}: {
  slot: Slot;
  value: string;
  note: string | null;
  onChange: (value: string) => void;
  onClose: () => void;
}) {
  const ref: RefObject<HTMLDivElement | null> = useRef(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={slot.title}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      className="z-50 overflow-y-auto border-line bg-surface p-4 pt-2 outline-none max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:max-h-[48dvh] max-lg:rounded-t-3xl max-lg:border-t max-lg:shadow-lift lg:max-h-72 lg:rounded-b-3xl lg:border-t"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{slot.title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="grid h-11 w-11 cursor-pointer place-items-center rounded-full text-ink-soft hover:bg-pine-soft"
        >
          <X size={18} aria-hidden />
        </button>
      </div>
      <RadioCards name={slot.title} columns={2} options={slot.options} value={value} onChange={onChange} />
      {note && <p className="mt-3 text-sm text-ink-soft">{note}</p>}
    </div>
  );
}
