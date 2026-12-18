import type { DpeClass, LabelUncertainty as LabelUncertaintyData } from "../../types/schema";
import { formatInt } from "../../utils/format";
import { InfoTip } from "../ui/InfoTip";
import { DPE_COLORS } from "./DpeScale";

const CLASSES: DpeClass[] = ["A", "B", "C", "D", "E", "F", "G"];
const DARK_TEXT: DpeClass[] = ["C", "D"];

const pct = (p: number) => `${Math.round(p * 100)} %`;

/**
 * Probability of each class, measured on 11 135 ADEME DPE and checked on
 * 10 190 other houses (docs/plan_incertitude_etiquette.md). Classes under
 * 2 % are hidden from the bar but kept in the accessible text.
 */
export function LabelUncertainty({ data }: { data: LabelUncertaintyData }) {
  const shown = CLASSES.filter((c) => data.probabilities[c] >= 0.02);
  const others = shown
    .filter((c) => c !== data.most_likely)
    .sort((a, b) => data.probabilities[b] - data.probabilities[a])
    .slice(0, 2);
  const [lo, hi] = data.cep_interval_80_kwhep_m2;
  const summary =
    `Classe ${data.most_likely} la plus probable (${pct(data.probabilities[data.most_likely])})` +
    (others.length
      ? `, ${others.map((c) => `${c} (${pct(data.probabilities[c])})`).join(" ou ")} possibles`
      : "");
  return (
    <div className="mt-5 rounded-2xl bg-cream p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">Et chez un diagnostiqueur ?</p>
        <InfoTip text="Probabilités mesurées : sur 11 135 maisons de la base ADEME, nous avons comparé l'étiquette de RénoSim à celle du DPE officiel, par époque de construction et énergie de chauffage. Vérifiées sur 10 190 autres maisons : l'étiquette annoncée comme la plus probable l'est vraiment dans 58 % des cas (60 % annoncés). Ce n'est pas une incertitude sur vos factures réelles." />
      </div>
      <div
        className="flex h-7 w-full overflow-hidden rounded-lg"
        role="img"
        aria-label={`${summary}. Répartition : ${CLASSES.map((c) => `${c} ${pct(data.probabilities[c])}`).join(", ")}.`}
      >
        {shown.map((c) => (
          <div
            key={c}
            className={`flex items-center justify-center text-xs font-bold ${
              DARK_TEXT.includes(c) ? "text-[#16241c]" : "text-white"
            }`}
            style={{
              width: `${data.probabilities[c] * 100}%`,
              background: DPE_COLORS[c],
              opacity: c === data.most_likely ? 1 : 0.75,
            }}
          >
            {data.probabilities[c] >= 0.08 ? `${c} ${pct(data.probabilities[c])}` : c}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-soft">
        {summary}. Consommation probable : entre {formatInt(lo)} et {formatInt(hi)} kWhep/m²·an
        (8 chances sur 10).
        {data.calibrated_on_houses_only &&
          " Mesuré sur des maisons : pour un appartement, c'est un ordre de grandeur."}
      </p>
    </div>
  );
}
