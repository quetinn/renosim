"""Tests for renosim.regulation — RT existante checks and the insulation obligation.

Expected values are read in the ADEME fiches « Les exigences réglementaires
pour les travaux de rénovation » (2023, ref. 012151) and « Ravalement,
réfection de toiture, aménagement : les travaux d'isolation » (2026,
ref. 012152), transcribed in tables/regulatory_requirements.json.
"""

from dataclasses import replace

import pytest

from renosim.models import AltitudeClass, ClimateZone, ConstructionPeriod
from renosim.regulation import (
    insulation_obligation,
    minimum_added_r,
    regulatory_check,
)
from renosim.renovation import (
    DHWUpgrade,
    FloorInsulation,
    RoofInsulation,
    WallInsulation,
    WindowReplacement,
)
from tests.test_reference_cases import house_1970_oil_uninsulated


class TestMinimumR:
    @pytest.mark.parametrize(
        ("element", "zone", "altitude", "expected"),
        [
            ("wall", ClimateZone.H1A, AltitudeClass.LOW, 3.2),
            ("wall", ClimateZone.H2C, AltitudeClass.MEDIUM, 3.2),
            ("wall", ClimateZone.H3, AltitudeClass.LOW, 2.2),
            ("wall", ClimateZone.H3, AltitudeClass.MEDIUM, 2.2),
            # H3 above 800 m takes the H2 column
            ("wall", ClimateZone.H3, AltitudeClass.HIGH, 3.2),
            ("floor", ClimateZone.H1B, AltitudeClass.LOW, 3.0),
            ("floor", ClimateZone.H3, AltitudeClass.LOW, 2.1),
            # Lost-attic floor: 5.2 in every zone
            ("roof", ClimateZone.H1C, AltitudeClass.LOW, 5.2),
            ("roof", ClimateZone.H3, AltitudeClass.LOW, 5.2),
        ],
    )
    def test_table_values(
        self, element: str, zone: ClimateZone, altitude: AltitudeClass, expected: float
    ) -> None:
        assert minimum_added_r(element, zone, altitude) == pytest.approx(expected)

    def test_unknown_element_rejected(self) -> None:
        with pytest.raises(ValueError, match="element"):
            minimum_added_r("door", ClimateZone.H1A, AltitudeClass.LOW)


class TestRegulatoryCheck:
    def test_default_wall_measure_complies_in_h1(self) -> None:
        # Default R = 3.7 >= 3.2
        check = regulatory_check(house_1970_oil_uninsulated(), WallInsulation())
        assert check is not None
        assert check.compliant
        assert check.value == pytest.approx(3.7)
        assert check.required == pytest.approx(3.2)
        assert check.quantity == "added_r"

    def test_thin_wall_insulation_flagged(self) -> None:
        check = regulatory_check(house_1970_oil_uninsulated(), WallInsulation(2.5))
        assert check is not None
        assert not check.compliant

    def test_thin_wall_insulation_complies_in_low_h3(self) -> None:
        h3 = replace(house_1970_oil_uninsulated(), climate_zone=ClimateZone.H3)
        check = regulatory_check(h3, WallInsulation(2.5))
        assert check is not None
        assert check.compliant  # 2.5 >= 2.2

    def test_roof_below_attic_minimum_flagged(self) -> None:
        check = regulatory_check(house_1970_oil_uninsulated(), RoofInsulation(4.5))
        assert check is not None
        assert not check.compliant  # 4.5 < 5.2

    def test_default_floor_measure_meets_the_minimum(self) -> None:
        check = regulatory_check(house_1970_oil_uninsulated(), FloorInsulation())
        assert check is not None
        assert check.compliant
        assert check.required == pytest.approx(3.0)

    def test_window_uw_ceiling(self) -> None:
        # Uw 1.4 (low-e) <= 1.9 ; Uw 3.1 (old double) > 1.9
        ok = regulatory_check(house_1970_oil_uninsulated(), WindowReplacement())
        bad = regulatory_check(
            house_1970_oil_uninsulated(), WindowReplacement("double_glazing_old")
        )
        assert ok is not None and ok.compliant and ok.quantity == "uw"
        assert ok.required == pytest.approx(1.9)
        assert bad is not None and not bad.compliant
        assert bad.value == pytest.approx(3.1)

    def test_systems_not_checked(self) -> None:
        assert regulatory_check(house_1970_oil_uninsulated(), DHWUpgrade()) is None


class TestInsulationObligation:
    def test_brick_wall_of_1970_is_concerned(self) -> None:
        out = insulation_obligation(
            "wall", house_1970_oil_uninsulated(), wall_material="hollow_brick"
        )
        assert out.status == "concerned"

    def test_stone_wall_is_not_concerned(self) -> None:
        out = insulation_obligation("wall", house_1970_oil_uninsulated(), wall_material="stone")
        assert out.status == "not_concerned"
        assert "wall_material_excluded" in out.reasons

    def test_unknown_material_depends_on_it(self) -> None:
        out = insulation_obligation("wall", house_1970_oil_uninsulated(), wall_material=None)
        assert out.status == "depends_on_material"

    def test_built_after_2001_presumed_exempt(self) -> None:
        recent = replace(
            house_1970_oil_uninsulated(), construction_period=ConstructionPeriod.Y2006_2012
        )
        out = insulation_obligation("roof", recent)
        assert out.status == "presumed_exempt"
        assert "built_after_2001" in out.reasons

    def test_existing_roof_r_above_threshold_presumed_exempt(self) -> None:
        # Roof: existing R >= 2.5 -> payback deemed > 10 years
        out = insulation_obligation(
            "roof", house_1970_oil_uninsulated(), existing_insulation_r_m2k_per_w=2.5
        )
        assert out.status == "presumed_exempt"
        assert "existing_r_sufficient" in out.reasons

    def test_wall_threshold_is_lower_in_h3(self) -> None:
        # Wall: R >= 2.3, R >= 2 in H3
        h1 = insulation_obligation(
            "wall",
            house_1970_oil_uninsulated(),
            wall_material="poured_concrete",
            existing_insulation_r_m2k_per_w=2.1,
        )
        h3 = insulation_obligation(
            "wall",
            replace(house_1970_oil_uninsulated(), climate_zone=ClimateZone.H3),
            wall_material="poured_concrete",
            existing_insulation_r_m2k_per_w=2.1,
        )
        assert h1.status == "concerned"
        assert h3.status == "presumed_exempt"

    def test_insulated_after_2008_presumed_exempt(self) -> None:
        out = insulation_obligation("roof", house_1970_oil_uninsulated(), insulated_after_2008=True)
        assert out.status == "presumed_exempt"
        assert "insulated_after_2008" in out.reasons

    def test_small_building_not_concerned(self) -> None:
        small = replace(house_1970_oil_uninsulated(), living_area_m2=45.0)
        out = insulation_obligation("roof", small)
        assert out.status == "not_concerned"
        assert "small_building" in out.reasons

    def test_unknown_element_rejected(self) -> None:
        with pytest.raises(ValueError, match="element"):
            insulation_obligation("floor", house_1970_oil_uninsulated())
