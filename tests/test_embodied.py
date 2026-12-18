"""Embodied carbon of measures (D-30), hand-computed from tables/embodied_carbon.json."""

from dataclasses import replace

import pytest

from renosim.embodied import (
    carbon_payback_years,
    measure_embodied_kgco2e,
    scenario_embodied_kgco2e,
)
from renosim.models import Building, HeatingGeneratorType, OpaqueEnvelopeElement, Window
from renosim.renovation import (
    HeatingReplacement,
    RoofInsulation,
    SolarProtectionInstallation,
    WindowReplacement,
)
from tests.test_reference_cases import house_1970_oil_uninsulated


def _house() -> Building:
    b = house_1970_oil_uninsulated()
    return replace(
        b,
        roof=OpaqueEnvelopeElement(area_m2=100.0, u_value_w_per_m2k=2.5),
        windows=(Window(area_m2=15.0, u_value_w_per_m2k=4.8, solar_factor=0.56),),
    )


def test_roof_scales_with_area_and_r() -> None:
    # INIES 28086: 5.35287 kgCO2e/m2 at R = 5 -> 1.0706 per m2 per R ; 100 m2 x R 7
    assert measure_embodied_kgco2e(_house(), RoofInsulation(7.0)) == pytest.approx(1.0706 * 100 * 7)


def test_windows_by_glazing() -> None:
    # INIES 31656 double PVC 127.944 /m2 ; 32090 triple PVC 169.768 /m2 ; 15 m2
    b = _house()
    assert measure_embodied_kgco2e(b, WindowReplacement()) == pytest.approx(15 * 127.944)
    assert measure_embodied_kgco2e(b, WindowReplacement("triple_glazing")) == pytest.approx(
        15 * 169.768
    )


def test_heat_pump_excludes_operational_energy() -> None:
    # INIES 35005: total 31 987.19 - B6 15 213.34 = 16 773.85 kgCO2e
    pac = HeatingReplacement(HeatingGeneratorType.HEAT_PUMP_AIR_WATER)
    assert measure_embodied_kgco2e(_house(), pac) == pytest.approx(16773.845)


def test_bundle_and_unevaluated() -> None:
    total, missing = scenario_embodied_kgco2e(
        _house(), [RoofInsulation(7.0), SolarProtectionInstallation()]
    )
    assert total == pytest.approx(1.0706 * 700)
    assert missing == ["solar_protection_installation"]


def test_carbon_payback() -> None:
    assert carbon_payback_years(2000.0, 500.0) == pytest.approx(4.0)
    assert carbon_payback_years(2000.0, 0.0) is None
