import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "./Button";

/**
 * Plain-language screen shown when the engine cannot load or a simulation
 * fails. The raw error stays available, folded, for a bug report.
 */
export function EngineFallback({
  title,
  explanation,
  detail,
}: {
  title: string;
  explanation: string;
  detail: string;
}) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-20 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-clay-soft text-clay">
        <AlertTriangle size={26} aria-hidden />
      </span>
      <h2 className="font-display text-2xl font-semibold">{title}</h2>
      <p className="text-sm leading-relaxed text-ink-soft">{explanation}</p>
      <Button onClick={() => window.location.reload()}>
        <RotateCcw size={16} aria-hidden />
        Recharger la page
      </Button>
      <p className="text-sm text-ink-soft">
        Vos réponses sont conservées. Si le problème persiste, signalez-le sur{" "}
        <a
          href="https://github.com/quetinn/renosim/issues"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-pine hover:underline"
        >
          le dépôt du projet
        </a>
        .
      </p>
      <details className="w-full text-left text-xs text-ink-soft">
        <summary className="cursor-pointer py-2 text-center">Détail technique</summary>
        <pre className="max-h-48 overflow-auto rounded-2xl bg-cream p-4 whitespace-pre-wrap [overflow-wrap:anywhere]">
          {detail}
        </pre>
      </details>
    </div>
  );
}

/** Same messages on the results and scenarios screens; null when all is well. */
export function engineFallback(engineError: string | null, simulationError: string | null) {
  if (engineError !== null) {
    return (
      <EngineFallback
        title="Le moteur de calcul n'a pas pu se charger"
        explanation="RénoSim télécharge son moteur au premier lancement. Une connexion coupée ou un réseau qui bloque ce téléchargement suffit à l'empêcher."
        detail={engineError}
      />
    );
  }
  if (simulationError !== null) {
    return (
      <EngineFallback
        title="Le calcul n'a pas abouti"
        explanation="Une des réponses n'a pas pu être traitée. Vérifiez la description du logement, en particulier les surfaces saisies à la main."
        detail={simulationError}
      />
    );
  }
  return null;
}
