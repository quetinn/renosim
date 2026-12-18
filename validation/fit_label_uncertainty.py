"""Fit (calibration) and check (test) of the label-uncertainty model.

Plan: docs/plan_incertitude_etiquette.md. ``fit`` measures r = Cep_DPE /
Cep_engine on the calibration sample per era x heating energy and writes the
99 percentiles to engine/renosim/tables/label_uncertainty.json. ``check``
runs ONCE on a test sample and reports the pre-registered criteria.

Usage:
    python validation/fit_label_uncertainty.py fit data/dpe_calib_v3.jsonl
    python validation/fit_label_uncertainty.py check data/dpe_test_v3.jsonl \
        --out validation/report/label_uncertainty_check_test_v3.json
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from collections import defaultdict
from collections.abc import Iterator
from datetime import date
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).parent))

from mapping import map_row
from renosim import simulate
from renosim.uncertainty import LABELS, label_uncertainty, uncertainty_group

TABLE = Path(__file__).parents[1] / "engine/renosim/tables/label_uncertainty.json"
MIN_ROWS = 100


def _rows(sample: Path) -> Iterator[tuple[Any, Any, Any]]:
    for line in sample.open(encoding="utf-8"):
        m = map_row(json.loads(line))
        if m.building is None or not m.observed_cep:
            continue
        sim = simulate(m.building, regulation_vintage=m.regulation_vintage)  # type: ignore[arg-type]
        if sim.primary_energy_kwh_m2 > 0:
            yield m, sim, m.building


def _percentiles(values: list[float]) -> list[float]:
    v = sorted(values)
    out = []
    for k in range(1, 100):  # linear interpolation, inclusive method
        pos = (len(v) - 1) * k / 100
        lo = math.floor(pos)
        hi = min(lo + 1, len(v) - 1)
        out.append(round(v[lo] + (v[hi] - v[lo]) * (pos - lo), 4))
    return out


def fit(sample: Path) -> None:
    by_cell: dict[str, list[float]] = defaultdict(list)
    by_era: dict[str, list[float]] = defaultdict(list)
    for m, sim, b in _rows(sample):
        r = float(m.observed_cep) / sim.primary_energy_kwh_m2
        era, energy = uncertainty_group(b)
        by_era[era].append(r)
        if energy != "all":
            by_cell[f"{era}|{energy}"].append(r)
    groups: dict[str, Any] = {}
    for era, rs in sorted(by_era.items()):
        groups[f"{era}|all"] = {"n": len(rs), "percentiles_1_to_99": _percentiles(rs)}
    for key, rs in sorted(by_cell.items()):
        if len(rs) >= MIN_ROWS:
            groups[key] = {"n": len(rs), "percentiles_1_to_99": _percentiles(rs)}
    table = {
        "source": "Mesure RénoSim : rapport r = Cep du DPE officiel / Cep du moteur 0.10.0 sur "
        f"l'échantillon de calibration v3 ({sample.name}, maisons, DPE méthode 2.6, base ADEME "
        "dpe03existant, Licence Ouverte v2.0), par époque x énergie de chauffage ; plan "
        "docs/plan_incertitude_etiquette.md ; validation/fit_label_uncertainty.py.",
        "date": date.today().isoformat(),
        "note": f"Cells under {MIN_ROWS} houses and 'other' energies use '<era>|all'. "
        "Percentiles 1..99, linear interpolation. Emissions are scaled by the same ratio (D-29).",
        "groups": groups,
    }
    TABLE.write_text(json.dumps(table, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for k, g in groups.items():
        p = g["percentiles_1_to_99"]
        print(f"{k:26} n={g['n']:5}  p10 {p[9]:.2f}  p50 {p[49]:.2f}  p90 {p[89]:.2f}")


def _naive(engine_label: str) -> dict[str, float]:
    """57 % on the engine label, the rest split on the neighbouring classes."""
    i = LABELS.index(engine_label)
    neighbours = [LABELS[j] for j in (i - 1, i + 1) if 0 <= j < len(LABELS)]
    probs = dict.fromkeys(LABELS, 0.0)
    probs[engine_label] = 0.57
    for n in neighbours:
        probs[n] = 0.43 / len(neighbours)
    return probs


def check(sample: Path) -> dict[str, Any]:
    n = 0
    p_top_sum = top_hits = covered = 0.0
    log_model = log_naive = 0.0
    bins: dict[int, list[float]] = defaultdict(lambda: [0.0, 0.0, 0.0])
    eps = 1e-3
    for m, sim, b in _rows(sample):
        u = label_uncertainty(b, sim.primary_energy_kwh_m2, sim.co2_kg_m2, sim.label)
        obs = str(m.observed_label)
        p_top = u.probabilities[u.most_likely]
        n += 1
        p_top_sum += p_top
        top_hits += u.most_likely == obs
        lo, hi = u.cep_interval_80_kwhep_m2y
        covered += lo <= float(m.observed_cep) <= hi
        log_model += math.log(max(u.probabilities.get(obs, 0.0), eps))
        log_naive += math.log(max(_naive(sim.label).get(obs, 0.0), eps))
        k = min(int(p_top * 5), 4)
        bins[k][0] += 1
        bins[k][1] += p_top
        bins[k][2] += u.most_likely == obs
    return {
        "sample": str(sample).replace("\\", "/"),
        "n": n,
        "mean_p_most_likely": round(p_top_sum / n, 4),
        "observed_rate_most_likely": round(top_hits / n, 4),
        "gap_points": round(100 * (p_top_sum - top_hits) / n, 2),
        "coverage_cep_interval_80": round(covered / n, 4),
        "mean_log_score_model": round(log_model / n, 4),
        "mean_log_score_naive": round(log_naive / n, 4),
        "reliability_bins": {
            f"{k * 20}-{k * 20 + 20}%": {
                "n": int(v[0]),
                "mean_p": round(v[1] / v[0], 3),
                "observed": round(v[2] / v[0], 3),
            }
            for k, v in sorted(bins.items())
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("mode", choices=["fit", "check"])
    parser.add_argument("sample", type=Path)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.mode == "fit":
        fit(args.sample)
    else:
        result = check(args.sample)
        text = json.dumps(result, ensure_ascii=False, indent=1)
        if args.out:
            args.out.write_text(text + "\n", encoding="utf-8")
        print(text)


if __name__ == "__main__":
    main()
