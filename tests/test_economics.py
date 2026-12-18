"""Tests for renosim.economics — investment ranges, savings, simple payback.

Hand-computed cost reference (test_cost_range_hand_computed):
House walls 120 m2, roof 100 m2, windows 15 m2.
WallInsulation: 120 * [18, 238] = [2160, 28560] EUR
RoofInsulation: 100 * [17, 93] = [1700, 9300] EUR
WindowReplacement: 15 * [170, 1070] = [2550, 16050] EUR
HeatingReplacement PAC: [9000, 18000] EUR (lump sum)
Bundle total: low 2160+1700+2550+9000 = 15410 ; high 28560+9300+16050+18000 = 71910
(all in the source price years).

Indexation to the reference date (INSEE BT01, base 2010; audit §3.3):
  ONRE ranges (2019 prices): x 139.1 / 111.05 = 1.252589  (Sept. 2026 / 2019 mean)
  professional guides (2025 prices): x 139.1 / 133.01 = 1.045786 (Sept. 2026 / 2025 mean)
  -> walls [2705.59, 35773.94], roof [2129.40, 11649.08], windows [3194.10, 20104.05],
     PAC [9412.07, 18824.15]; bundle low 17441.17, high 86351.22
"""

import pytest

from renosim.economics import assess_scenario, measure_cost_range
from renosim.models import HeatingGeneratorType
from renosim.renovation import (
    HeatingReplacement,
    RenovationMeasure,
    RoofInsulation,
    WallInsulation,
    WindowReplacement,
)
from tests.test_reference_cases import house_1970_oil_uninsulated

#: BT01 indexation factors (see module docstring).
ONRE = 139.1 / 111.05
GUIDES = 139.1 / 133.01


def test_cost_range_hand_computed() -> None:
    base = house_1970_oil_uninsulated()
    low, high = measure_cost_range(base, WallInsulation())
    assert (low, high) == pytest.approx((2160.0 * ONRE, 28560.0 * ONRE))
    assert (low, high) == pytest.approx((2705.59, 35773.94), abs=0.01)
    low, high = measure_cost_range(base, RoofInsulation())
    assert (low, high) == pytest.approx((2129.40, 11649.08), abs=0.01)
    low, high = measure_cost_range(base, WindowReplacement())
    assert (low, high) == pytest.approx((3194.10, 20104.05), abs=0.01)
    low, high = measure_cost_range(
        base, HeatingReplacement(new_generator=HeatingGeneratorType.HEAT_PUMP_AIR_WATER)
    )
    assert (low, high) == pytest.approx((9000.0 * GUIDES, 18000.0 * GUIDES))
    assert (low, high) == pytest.approx((9412.07, 18824.15), abs=0.01)


def test_scenario_assessment_full_bundle() -> None:
    base = house_1970_oil_uninsulated()
    measures: list[RenovationMeasure] = [
        WallInsulation(),
        RoofInsulation(),
        WindowReplacement(),
        HeatingReplacement(new_generator=HeatingGeneratorType.HEAT_PUMP_AIR_WATER),
    ]
    assessment = assess_scenario(base, measures)

    assert assessment.investment_low_eur == pytest.approx(17441.17, abs=0.02)
    assert assessment.investment_high_eur == pytest.approx(86351.22, abs=0.02)
    assert assessment.annual_savings_eur > 0
    assert assessment.annual_co2_savings_kg > 0
    assert assessment.before.label in ("F", "G")
    assert assessment.after.label in ("B", "C", "D")
    # payback bounds ordered: cheaper investment pays back faster
    assert assessment.payback_years_low < assessment.payback_years_high
    assert assessment.payback_years_low > 0


def test_scenario_with_no_savings_has_infinite_payback() -> None:
    base = house_1970_oil_uninsulated()
    assessment = assess_scenario(base, [])  # empty bundle: nothing changes
    assert assessment.annual_savings_eur == pytest.approx(0.0)
    assert assessment.payback_years_low == float("inf")
    assert assessment.payback_years_high == float("inf")


def test_energy_savings_consistency() -> None:
    base = house_1970_oil_uninsulated()
    assessment = assess_scenario(base, [RoofInsulation()])
    manual = assessment.before.annual_cost_eur - assessment.after.annual_cost_eur
    assert assessment.annual_savings_eur == pytest.approx(manual)


def test_heat_pump_sizing_against_the_cost_reference_power() -> None:
    """Design load vs the 10-12 kW reference of the heat-pump cost (audit §4.4).

    Reference house, heat pump alone: Pnc = 29.348 kW (test_systems) > 12 kW.
    After walls + roof + windows (GV 994.83 -> 391.96 W/K):
      Pnc = 391.96 * 29.5 / 1000 = 11.563 kW, within the reference range.
    """
    from renosim.economics import heat_pump_sizing
    from renosim.renovation import apply_measures

    base = house_1970_oil_uninsulated()
    hp = HeatingReplacement(new_generator=HeatingGeneratorType.HEAT_PUMP_AIR_WATER)

    alone = heat_pump_sizing(base, apply_measures(base, [hp]))
    assert alone is not None
    assert alone.design_heat_load_kw == pytest.approx(29.348, abs=0.001)
    assert (alone.reference_power_low_kw, alone.reference_power_high_kw) == (10.0, 12.0)
    assert alone.above_reference

    bundle = apply_measures(base, [WallInsulation(), RoofInsulation(), WindowReplacement(), hp])
    insulated = heat_pump_sizing(base, bundle)
    assert insulated is not None
    assert insulated.design_heat_load_kw == pytest.approx(11.563, abs=0.001)
    assert not insulated.above_reference

    # No new heat pump in the scenario -> no sizing check.
    assert heat_pump_sizing(base, apply_measures(base, [WallInsulation()])) is None
    condensing = HeatingReplacement(new_generator=HeatingGeneratorType.CONDENSING_BOILER)
    assert heat_pump_sizing(base, apply_measures(base, [condensing])) is None


def test_floor_insulation_cost_per_floor_m2() -> None:
    # Trelo 2023 interquartile 23-100 EUR/m2 (works 2022-2023), BT01 139.1 / 127.95
    # over the 100 m2 floor: low = 23 x 100 x 1.087143 = 2500.4 ; high = 10 871.4
    from renosim.renovation import FloorInsulation

    low, high = measure_cost_range(house_1970_oil_uninsulated(), FloorInsulation())
    assert low == pytest.approx(23 * 100 * 139.1 / 127.95)
    assert high == pytest.approx(100 * 100 * 139.1 / 127.95)
    assert low == pytest.approx(2500.4, abs=0.1)
