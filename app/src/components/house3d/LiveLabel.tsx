import { useEngine } from "../../pyodide/PyodideContext";
import { useAppState } from "../../state/AppState";
import { formatInt } from "../../utils/format";
import { DpeBadge } from "../results/DpeScale";

/** Conventional label of the home being described, computed by the engine. */
export function LiveLabel() {
  const { status } = useEngine();
  const { output, simulationError } = useAppState();
  // The results screen explains engine failures; the form stays usable.
  if (status === "error" || simulationError) return null;
  const result = output?.baseline.conventional;
  return (
    <div
      role="status"
      className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex items-center gap-2 rounded-2xl bg-surface/95 px-2.5 py-1.5 shadow-card"
    >
      {result?.label ? (
        <>
          <DpeBadge label={result.label} />
          <span className="text-xs leading-tight text-ink-soft">
            Étiquette estimée
            <span className="block font-semibold text-ink tabular">
              {formatInt(result.primary_energy_kwh_m2)} kWhep/m²·an
            </span>
          </span>
        </>
      ) : (
        <span className="text-xs text-ink-soft">Calcul de l'étiquette…</span>
      )}
    </div>
  );
}
