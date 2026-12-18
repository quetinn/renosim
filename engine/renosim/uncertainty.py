"""Label uncertainty from the measured engine-vs-DPE spread.

Plan: docs/plan_incertitude_etiquette.md. The empirical ratio
r = Cep_DPE / Cep_engine was measured on the calibration sample (houses, DPE
method 2.6) per construction era x heating energy; its 99
percentiles are tabulated in ``tables/label_uncertainty.json``. The engine's
primary energy AND emissions are scaled by each percentile and classified with
the official thresholds: the share of percentiles falling in each class is its
probability (deviation D-29: emissions follow the same relative spread).
"""

from __future__ import annotations

from dataclasses import dataclass

from renosim.models import Building, ConstructionPeriod, EnergyCarrier
from renosim.outputs import dpe_label
from renosim.tables_io import load_table

LABELS = ("A", "B", "C", "D", "E", "F", "G")

_ERA = {
    ConstructionPeriod.BEFORE_1948: "before_1948",
    ConstructionPeriod.Y1948_1974: "1948_1974",
    ConstructionPeriod.Y1975_1977: "1975_1988",
    ConstructionPeriod.Y1978_1982: "1975_1988",
    ConstructionPeriod.Y1983_1988: "1975_1988",
    ConstructionPeriod.Y1989_2000: "1989_2005",
    ConstructionPeriod.Y2001_2005: "1989_2005",
    ConstructionPeriod.Y2006_2012: "from_2006",
    ConstructionPeriod.AFTER_2013: "from_2006",
}
_ENERGY = {
    EnergyCarrier.ELECTRICITY: "electricity",
    EnergyCarrier.NATURAL_GAS: "gas",
    EnergyCarrier.FUEL_OIL: "fuel_oil",
    EnergyCarrier.WOOD_LOGS: "wood",
    EnergyCarrier.WOOD_PELLETS: "wood",
}


@dataclass(frozen=True, slots=True)
class LabelUncertainty:
    """Label probabilities and an 80 % interval of the primary energy.

    Attributes
    ----------
    probabilities
        Probability of each class A-G (sums to 1).
    most_likely
        Class with the highest probability (ties: the engine's own label side).
    cep_interval_80_kwhep_m2y
        10th-90th percentile of the primary energy, kWhep/(m2.yr).
    group
        Distribution used, ``"<era>|<energy>"`` or ``"<era>|all"``.
    """

    probabilities: dict[str, float]
    most_likely: str
    cep_interval_80_kwhep_m2y: tuple[float, float]
    group: str


def uncertainty_group(building: Building) -> tuple[str, str]:
    """(era, energy) keys of the building; energy "all" for other carriers."""
    era = _ERA[building.construction_period]
    energy = _ENERGY.get(building.heating_system.energy_carrier, "all")
    return era, energy


def _ratios(era: str, energy: str) -> tuple[list[float], str]:
    groups = load_table("label_uncertainty")["groups"]
    key = f"{era}|{energy}"
    if key not in groups:
        key = f"{era}|all"
    return [float(r) for r in groups[key]["percentiles_1_to_99"]], key


def probabilities_from_ratios(
    building: Building,
    cep_kwhep_m2y: float,
    eges_kgco2_m2y: float,
    ratios: list[float],
) -> dict[str, float]:
    """Share of the scaled (Cep, Eges) pairs falling in each class."""
    counts = dict.fromkeys(LABELS, 0)
    for r in ratios:
        label = dpe_label(
            cep_kwhep_m2y * r,
            eges_kgco2_m2y * r,
            building.climate_zone,
            building.altitude_class,
            building.living_area_m2,
        )
        counts[label] += 1
    return {k: v / len(ratios) for k, v in counts.items()}


def label_uncertainty(
    building: Building, cep_kwhep_m2y: float, eges_kgco2_m2y: float, engine_label: str
) -> LabelUncertainty:
    """Label probabilities of a conventional result (see module docstring)."""
    era, energy = uncertainty_group(building)
    ratios, key = _ratios(era, energy)
    probs = probabilities_from_ratios(building, cep_kwhep_m2y, eges_kgco2_m2y, ratios)
    best = max(probs.values())
    candidates = [k for k in LABELS if probs[k] == best]
    most_likely = engine_label if engine_label in candidates else candidates[0]
    ordered = sorted(ratios)
    return LabelUncertainty(
        probabilities=probs,
        most_likely=most_likely,
        cep_interval_80_kwhep_m2y=(cep_kwhep_m2y * ordered[9], cep_kwhep_m2y * ordered[89]),
        group=key,
    )
