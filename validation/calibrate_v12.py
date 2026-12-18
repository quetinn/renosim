"""Calibration grid of the v1.2 defaults Q1-Q4 (docs/plan_validation_v1.2.md §4).

Each parameter is fitted on an intermediate quantity published by the DPE,
never on the total consumption or the label, and on the calibration sample
only:

- Q1 closure delta R (type unknown): window + door losses of the dwellings
  flagged ``protection_solaire_exterieure`` = 1;
- Q2 electric tank volume: ``conso_ecs_ef`` of vertical tanks of unknown
  category;
- Q3/Q4 boiler tank (absent or volume): ``conso_ecs_ef`` of the DHW produced
  by gas boilers / by oil and wood boilers.

Rule: aggregate engine / DPE ratio closest to 1; within 0.01, the simplest
value (no tank, then the smallest volume; for Q1 the smallest delta R).

Usage:
    python validation/calibrate_v12.py data/dpe_calib_v3.jsonl \
        --out validation/report/calibration_v1.2_grid.json
"""

from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import replace
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).parent))

import mapping
from mapping import map_row
from renosim import simulate
from renosim.envelope import envelope_heat_loss
from renosim.models import Building, DHWGeneratorType, EnergyCarrier, HeatingGeneratorType
from renosim.tables_io import load_table

TIE = 0.01
DELTA_RS = [0.08, 0.15, 0.19, 0.25]
TANK_VOLUMES: list[float | None] = [100.0, 150.0, 200.0, 250.0, 300.0]
BOILER_VOLUMES: list[float | None] = [None, 75.0, 100.0, 125.0, 150.0, 175.0, 200.0]
_BOILERS = {
    HeatingGeneratorType.STANDARD_BOILER,
    HeatingGeneratorType.LOW_TEMPERATURE_BOILER,
    HeatingGeneratorType.CONDENSING_BOILER,
    HeatingGeneratorType.WOOD_BOILER,
}


@contextmanager
def _patched(path: list[str], value: Any) -> Iterator[None]:
    """Temporarily set a value of the (cached) conventions table."""
    node = load_table("conventions")
    for key in path[:-1]:
        node = node[key]
    old = node[path[-1]]
    node[path[-1]] = value
    try:
        yield
    finally:
        node[path[-1]] = old


def _load(sample: Path) -> list[tuple[dict[str, Any], dict[str, Any], Building, Any]]:
    sidecar = sample.with_suffix(".extra.jsonl")
    extras = {str(e["numero_dpe"]): e for e in map(json.loads, sidecar.open(encoding="utf-8"))}
    rows = []
    for line in sample.open(encoding="utf-8"):
        raw = json.loads(line)
        m = map_row(raw)
        if m.building is not None and m.observed_cep is not None:
            rows.append((raw, extras.get(str(raw["numero_dpe"]), {}), m.building, m))
    return rows


def _choose(results: list[dict[str, Any]]) -> dict[str, Any]:
    best = min(abs(r["ratio"] - 1.0) for r in results)
    return next(r for r in results if abs(r["ratio"] - 1.0) <= best + TIE)


def _dhw_ratio(
    group: list[tuple[Building, float]], transform: Callable[[Building], Building]
) -> float:
    engine = sum(simulate(transform(b)).final_energy_kwh_by_use["dhw"] for b, _ in group)
    return engine / sum(d for _, d in group)


def calibrate(sample: Path) -> dict[str, Any]:
    rows = _load(sample)
    out: dict[str, Any] = {"sample": str(sample).replace("\\", "/"), "rows": len(rows)}

    # Q1: closures on protected dwellings, windows + doors losses (W/K).
    protected = [
        (b, float(x["deperditions_baies_vitrees"]) + float(x.get("deperditions_portes") or 0.0))
        for raw, x, b, _ in rows
        if raw.get("protection_solaire_exterieure") in (1, "1")
        and x.get("deperditions_baies_vitrees")
    ]
    unprotected = [
        (b, float(x["deperditions_baies_vitrees"]) + float(x.get("deperditions_portes") or 0.0))
        for raw, x, b, _ in rows
        if raw.get("protection_solaire_exterieure") in (0, "0")
        and x.get("deperditions_baies_vitrees")
    ]

    def windows_ratio(group: list[tuple[Building, float]], delta_r: float) -> float:
        engine = 0.0
        for b, _ in group:
            wins = tuple(
                replace(
                    w, closure_delta_r_m2k_per_w=delta_r if w.closure_delta_r_m2k_per_w else 0.0
                )
                for w in b.windows
            )
            engine += envelope_heat_loss(replace(b, windows=wins)).windows_w_per_k
        return engine / sum(d for _, d in group)

    q1 = [{"value": 0.0, "ratio": round(windows_ratio(protected, 0.0), 4), "note": "v1.1 (Uw)"}]
    q1 += [{"value": r, "ratio": round(windows_ratio(protected, r), 4)} for r in DELTA_RS]
    out["Q1_closure_delta_r"] = {
        "n_protected": len(protected),
        "unprotected_ratio": round(windows_ratio(unprotected, 0.0), 4),
        "n_unprotected": len(unprotected),
        "grid": q1,
        "chosen": _choose(q1[1:])["value"],
    }

    def dhw_group(pred: Callable[[dict[str, Any], Building], bool]) -> list[tuple[Building, float]]:
        return [
            (b, float(x["conso_ecs_ef"]))
            for raw, x, b, _ in rows
            if x.get("conso_ecs_ef") not in (None, "", 0) and pred(raw, b)
        ]

    tanks = dhw_group(
        lambda raw, b: (
            b.dhw_system.generator_type is DHWGeneratorType.ELECTRIC_STORAGE
            and b.dhw_system.electric_tank == "vertical_unknown"
        )
    )
    q2 = []
    for v in TANK_VOLUMES:
        with _patched(["dhw_defaults", "electric_tank_volume_l", "value"], v):
            q2.append({"value": v, "ratio": round(_dhw_ratio(tanks, lambda b: b), 4)})
    out["Q2_electric_tank_volume_l"] = {"n": len(tanks), "grid": q2, "chosen": _choose(q2)["value"]}

    def coupled_boiler(carriers: set[EnergyCarrier]) -> Callable[[dict[str, Any], Building], bool]:
        return lambda raw, b: (
            b.dhw_system.generator_type is DHWGeneratorType.COUPLED_TO_HEATING_SYSTEM
            and b.heating_system.generator_type in _BOILERS
            and b.heating_system.energy_carrier in carriers
        )

    for key, label, carriers in (
        ("gas", "Q3_gas_boiler_tank_volume_l", {EnergyCarrier.NATURAL_GAS}),
        (
            "fuel_oil_and_wood",
            "Q4_oil_wood_boiler_tank_volume_l",
            {EnergyCarrier.FUEL_OIL, EnergyCarrier.WOOD_LOGS, EnergyCarrier.WOOD_PELLETS},
        ),
    ):
        group = dhw_group(coupled_boiler(carriers))
        grid = []
        for v in BOILER_VOLUMES:
            with _patched(["dhw_defaults", "boiler_tank_volume_l", key, "value"], v):
                grid.append({"value": v, "ratio": round(_dhw_ratio(group, lambda b: b), 4)})
        out[label] = {"n": len(group), "grid": grid, "chosen": _choose(grid)["value"]}
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("sample", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    result = calibrate(args.sample)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    _ = mapping  # mapping constants are read at import time
    main()
