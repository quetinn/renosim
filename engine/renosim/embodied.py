"""Embodied carbon of renovation measures (deviation D-30).

Values come from the State default environmental data of the INIES base
(tables/embodied_carbon.json): life-cycle climate change minus the in-use
energy (B6) and water (B7) modules, as the RE2020 "composants" indicator.
They include a safety factor and are upper bounds.
"""

from __future__ import annotations

from collections.abc import Sequence

from renosim.models import Building
from renosim.renovation import RenovationMeasure
from renosim.tables_io import load_table


def _area_m2(building: Building, area: str) -> float:
    if area == "walls":
        return sum(w.area_m2 for w in building.walls)
    if area == "roof":
        return building.roof.area_m2
    if area == "floor":
        return building.floor.area_m2
    raise ValueError(f"unknown area {area!r}")  # pragma: no cover - table integrity


def measure_embodied_kgco2e(building: Building, measure: RenovationMeasure) -> float | None:
    """Embodied carbon (kgCO2e) of one measure on this building; None if not evaluated.

    Insulation: value per m2 and per m2.K/W, times the insulated area and the
    added resistance. Windows: per m2 of window (triple glazing has its own
    value). Systems: one unit.
    """
    entry = load_table("embodied_carbon")["measures"][measure.cost_key]
    unit = str(entry["unit"])
    if unit == "not_evaluated":
        return None
    if unit == "kgco2e_per_m2_per_r":
        added_r = float(getattr(measure, "added_r_m2k_per_w", 0.0))
        return float(entry["value"]) * _area_m2(building, str(entry["area"])) * added_r
    if unit == "kgco2e_per_m2_window":
        glazing = str(getattr(measure, "glazing", ""))
        data = entry["by_glazing"].get(glazing, entry["default"])
        return float(data["value"]) * sum(w.area_m2 for w in building.windows)
    if unit == "kgco2e_lump_sum":
        return float(entry["value"])
    raise ValueError(f"unknown embodied-carbon unit {unit!r}")  # pragma: no cover


def scenario_embodied_kgco2e(
    building: Building, measures: Sequence[RenovationMeasure]
) -> tuple[float, list[str]]:
    """Total embodied carbon of a bundle and the cost keys left unevaluated."""
    total = 0.0
    missing: list[str] = []
    for m in measures:
        value = measure_embodied_kgco2e(building, m)
        if value is None:
            missing.append(m.cost_key)
        else:
            total += value
    return total, missing


def carbon_payback_years(embodied_kgco2e: float, annual_co2_savings_kg: float) -> float | None:
    """Years of avoided emissions needed to repay the embodied carbon; None if no saving."""
    if annual_co2_savings_kg <= 0:
        return None
    return embodied_kgco2e / annual_co2_savings_kg
