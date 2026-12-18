"""Engine vs DPE on DHW and auxiliaries, by equipment (v1.2 diagnosis).

Aggregate ratios (sum engine / sum DPE, final energy) of:

- the DHW consumption ``conso_ecs_ef``, by DHW generator label family
  (``type_generateur_chauffage_principal_ecs``: electric tank category,
  heat-pump water heater, dual-service heat pump, boiler...);
- the auxiliaries ``conso_auxiliaires_ef``, by main heating generator family
  and by ventilation type.

Both DPE fields come from the sidecar ``<sample>.extra.jsonl``
(``validation/enrich_sample.py``). Reads the calibration sample only: never
run it to tune on a test sample (validation plan v1.2, docs/plan_validation_v1.2.md).

Usage:
    python validation/diagnose_dhw_aux.py data/dpe_calib_v3.jsonl \
        --out validation/report/diagnosis_dhw_aux_calib_v3.json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).parent))

from mapping import map_row
from renosim import simulate

MIN_ROWS = 30


def _family(label: str | None) -> str:
    """Generator label without its installation period (e.g. ' après 2015')."""
    if not label:
        return "(absent)"
    text = re.sub(r"\s+(avant|après|apres)\s+\d{4}$", "", label.strip())
    text = re.sub(r"\s+\d{4}\s*-\s*\d{4}$", "", text)
    return text


def _ratio(pairs: list[tuple[float, float]]) -> dict[str, Any]:
    dpe = sum(p[1] for p in pairs)
    return {
        "n": len(pairs),
        "ratio": round(sum(p[0] for p in pairs) / dpe, 3) if dpe > 0 else None,
        "engine_mean_kwh": round(sum(p[0] for p in pairs) / len(pairs), 1),
        "dpe_mean_kwh": round(dpe / len(pairs), 1),
    }


def _table(groups: dict[str, list[tuple[float, float]]]) -> dict[str, Any]:
    return {
        k: _ratio(v)
        for k, v in sorted(groups.items(), key=lambda kv: -len(kv[1]))
        if len(v) >= MIN_ROWS
    }


def diagnose(sample: Path) -> dict[str, Any]:
    sidecar = sample.with_suffix(".extra.jsonl")
    extras = {str(e["numero_dpe"]): e for e in map(json.loads, sidecar.open(encoding="utf-8"))}
    dhw: dict[str, list[tuple[float, float]]] = defaultdict(list)
    aux_heating: dict[str, list[tuple[float, float]]] = defaultdict(list)
    aux_ventilation: dict[str, list[tuple[float, float]]] = defaultdict(list)
    all_dhw: list[tuple[float, float]] = []
    all_aux: list[tuple[float, float]] = []
    for line in sample.open(encoding="utf-8"):
        raw = json.loads(line)
        m = map_row(raw)
        if m.building is None or m.observed_cep is None:
            continue
        extra = extras.get(str(raw["numero_dpe"]), {})
        sim = simulate(m.building, regulation_vintage=m.regulation_vintage)  # type: ignore[arg-type]
        by_use = sim.final_energy_kwh_by_use
        ecs = extra.get("conso_ecs_ef")
        if ecs not in (None, "", 0):
            pair = (by_use.get("dhw", 0.0), float(ecs))
            dhw[_family(raw.get("type_generateur_chauffage_principal_ecs"))].append(pair)  # type: ignore[arg-type]
            all_dhw.append(pair)
        aux = extra.get("conso_auxiliaires_ef")
        if aux not in (None, ""):
            pair = (by_use.get("auxiliaries", 0.0), float(aux))
            aux_heating[_family(raw.get("type_generateur_chauffage_principal"))].append(pair)  # type: ignore[arg-type]
            aux_ventilation[str(raw.get("type_ventilation"))].append(pair)
            all_aux.append(pair)
    return {
        "sample": str(sample).replace("\\", "/"),
        "min_rows_per_group": MIN_ROWS,
        "dhw_overall": _ratio(all_dhw),
        "dhw_by_generator": _table(dhw),
        "auxiliaries_overall": _ratio(all_aux),
        "auxiliaries_by_heating_generator": _table(aux_heating),
        "auxiliaries_by_ventilation": _table(aux_ventilation),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("sample", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    result = diagnose(args.sample)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
