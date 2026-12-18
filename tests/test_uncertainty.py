"""Label uncertainty (docs/plan_incertitude_etiquette.md), hand-checked cases."""

from dataclasses import replace

import pytest

from renosim.models import ConstructionPeriod, EnergyCarrier
from renosim.uncertainty import (
    LABELS,
    label_uncertainty,
    probabilities_from_ratios,
    uncertainty_group,
)
from tests.test_reference_cases import house_1970_oil_uninsulated


def test_group_keys() -> None:
    b = house_1970_oil_uninsulated()  # 1948-1974, fuel oil
    assert uncertainty_group(b) == ("1948_1974", "fuel_oil")
    other = replace(
        b,
        construction_period=ConstructionPeriod.Y2001_2005,
        heating_system=replace(b.heating_system, energy_carrier=EnergyCarrier.DISTRICT_HEATING),
    )
    assert uncertainty_group(other) == ("1989_2005", "all")


def test_no_spread_gives_certainty() -> None:
    # r = 1 everywhere -> the engine's own label with probability 1.
    # Cep 200 kWhep/m2 (D: 180-250), Eges 40 kg (D: 30-50) -> D.
    b = house_1970_oil_uninsulated()
    probs = probabilities_from_ratios(b, 200.0, 40.0, [1.0] * 99)
    assert probs["D"] == 1.0
    assert sum(probs.values()) == pytest.approx(1.0)


def test_split_spread() -> None:
    # 33 ratios 0.8 -> Cep 160 (C, < 180) Eges 32 (D) -> D ;
    # 33 ratios 1.0 -> D ; 33 ratios 1.4 -> Cep 280 (E: 250-330), Eges 56 (E: 50-70) -> E.
    b = house_1970_oil_uninsulated()
    probs = probabilities_from_ratios(b, 200.0, 40.0, [0.8] * 33 + [1.0] * 33 + [1.4] * 33)
    assert probs["D"] == pytest.approx(66 / 99)
    assert probs["E"] == pytest.approx(33 / 99)


def test_tabulated_distribution() -> None:
    b = house_1970_oil_uninsulated()
    out = label_uncertainty(b, 300.0, 90.0, "F")
    assert sum(out.probabilities.values()) == pytest.approx(1.0)
    assert set(out.probabilities) == set(LABELS)
    lo, hi = out.cep_interval_80_kwhep_m2y
    assert lo < 300.0 < hi
    assert out.group == "1948_1974|fuel_oil"
