"""v1.2 conformity changes (docs/plan_validation_v1.2.md §3), hand-computed.

C1 Ujn (3CL §3.3.3), C2 dual-service heat-pump DHW (§14.2), C3 electric
tanks (§11.6.2-11.6.3), C4 boiler mixed DHW production (§14.1.2, §11.6.1,
§13.2.2). Page numbers refer to the October 2021 text of annexe 1.
"""

import math
from dataclasses import replace

import pytest

from renosim.envelope import envelope_heat_loss, ujn_w_per_m2k
from renosim.models import (
    Building,
    ClimateZone,
    DHWGeneratorType,
    DHWSystem,
    EnergyCarrier,
    HeatingGeneratorType,
    HeatingSystem,
    Window,
)
from renosim.systems import dhw_consumption
from tests.test_reference_cases import house_1970_oil_uninsulated

BECS_KWH = 2000.0
RD = 0.93  # production in the living space, adjacent rooms (§11.5.1)


class TestUjn:
    @pytest.mark.parametrize(
        ("uw", "delta_r", "expected"),
        [
            (1.8, 0.19, 1.6),  # table row 1.8
            (4.8, 0.19, 3.7),  # row 4.8
            (3.1, 0.25, 2.4),  # row 3.1
            (1.85, 0.15, 1.65),  # between rows 1.8 (1.6) and 1.9 (1.7)
            (7.0, 0.08, 5.9),  # extrapolated from rows 6.5 (5.4) and 6.6 (5.5)
            (0.7, 0.25, 0.6),  # extrapolated from rows 0.8 (0.7) and 0.9 (0.8)
        ],
    )
    def test_table(self, uw: float, delta_r: float, expected: float) -> None:
        assert ujn_w_per_m2k(uw, delta_r) == pytest.approx(expected)

    def test_unlisted_delta_r_rejected(self) -> None:
        with pytest.raises(ValueError, match="delta_r"):
            ujn_w_per_m2k(1.8, 0.2)

    def test_window_losses_use_ujn_when_closed(self) -> None:
        # 15 m2 of single glazing Uw 4.8 with roller shutters (0.19): Ujn 3.7
        base = house_1970_oil_uninsulated()
        shut = replace(
            base,
            windows=(
                Window(
                    area_m2=15.0,
                    u_value_w_per_m2k=4.8,
                    solar_factor=0.56,
                    closure_delta_r_m2k_per_w=0.19,
                ),
            ),
        )
        assert envelope_heat_loss(base).windows_w_per_k == pytest.approx(15 * 4.8)
        assert envelope_heat_loss(shut).windows_w_per_k == pytest.approx(15 * 3.7)


def _with_dhw(
    dhw: DHWSystem, heating: HeatingSystem | None = None, zone: ClimateZone | None = None
) -> Building:
    b = house_1970_oil_uninsulated()
    return replace(
        b,
        dhw_system=dhw,
        heating_system=heating or b.heating_system,
        climate_zone=zone or b.climate_zone,
    )


class TestDualServiceHeatPump:
    def _house(self, age: float | None, zone: ClimateZone = ClimateZone.H1A) -> Building:
        return _with_dhw(
            DHWSystem(DHWGeneratorType.COUPLED_TO_HEATING_SYSTEM, EnergyCarrier.ELECTRICITY),
            HeatingSystem(HeatingGeneratorType.HEAT_PUMP_AIR_WATER, EnergyCarrier.ELECTRICITY, age),
            zone,
        )

    def test_recent_h1(self) -> None:
        # from 2015 (age 3), H1-H2: COP 2.3 ; Iecs = 1/(Rd*COP), no separate storage
        out = dhw_consumption(self._house(3), BECS_KWH)
        assert out.final_energy_kwh == pytest.approx(BECS_KWH / (RD * 2.3))
        assert out.energy_carrier is EnergyCarrier.ELECTRICITY

    def test_brackets_and_h3(self) -> None:
        # installed 2010-2014 (age 14): 2.1 ; before 2010 (age 20): 2.0 ; H3 recent: 2.6
        assert dhw_consumption(self._house(14), BECS_KWH).final_energy_kwh == pytest.approx(
            BECS_KWH / (RD * 2.1)
        )
        assert dhw_consumption(self._house(20), BECS_KWH).final_energy_kwh == pytest.approx(
            BECS_KWH / (RD * 2.0)
        )
        h3 = self._house(3, ClimateZone.H3)
        assert dhw_consumption(h3, BECS_KWH).final_energy_kwh == pytest.approx(
            BECS_KWH / (RD * 2.6)
        )


class TestElectricTanks:
    def _final(self, tank: str, volume: float | None = 200.0) -> float:
        dhw = DHWSystem(
            DHWGeneratorType.ELECTRIC_STORAGE,
            EnergyCarrier.ELECTRICITY,
            electric_tank=tank,
            storage_volume_l=volume,
        )
        return dhw_consumption(_with_dhw(dhw), BECS_KWH).final_energy_kwh

    @staticmethod
    def _expected(cr: float, volume: float, numerator: float = 1.0) -> float:
        qgw_kwh = 8592 * 45 / 24 * volume * cr / 1000.0
        rs = numerator / (1.0 + qgw_kwh * RD / BECS_KWH)
        return BECS_KWH / (RD * rs)

    def test_category_c_200l(self) -> None:
        # Cr 0.20 (100 < V <= 200) ; Rs numerator 1.08 (§11.6.3)
        assert self._final("vertical_category_c") == pytest.approx(self._expected(0.20, 200, 1.08))

    def test_category_b_and_horizontal_300l(self) -> None:
        assert self._final("vertical_category_b", 300) == pytest.approx(self._expected(0.20, 300))
        assert self._final("horizontal", 300) == pytest.approx(self._expected(0.30, 300))

    def test_unknown_small_tank(self) -> None:
        assert self._final("vertical_unknown", 80) == pytest.approx(self._expected(0.32, 80))

    def test_instantaneous_has_no_storage_losses(self) -> None:
        assert self._final("instantaneous", None) == pytest.approx(BECS_KWH / RD)

    def test_unknown_tank_type_rejected(self) -> None:
        with pytest.raises(ValueError, match="electric_tank"):
            DHWSystem(DHWGeneratorType.ELECTRIC_STORAGE, EnergyCarrier.ELECTRICITY, "copper")


class TestMixedBoiler:
    """Rg*Rs = 1 / (1/Rpn + (1790*QP0 + Qgw)/Becs + 6970*0.5*Pveil/Becs), Pn = 24 kW."""

    LOG_PN = math.log10(24.0)

    def _final(self, heating: HeatingSystem, volume: float | None) -> float:
        dhw = DHWSystem(
            DHWGeneratorType.COUPLED_TO_HEATING_SYSTEM,
            heating.energy_carrier,
            storage_volume_l=volume,
        )
        return dhw_consumption(_with_dhw(dhw, heating), BECS_KWH).final_energy_kwh

    def _expected(self, rpn: float, qp0_w: float, pveil_w: float, volume: float | None) -> float:
        becs_wh = BECS_KWH * 1000.0
        qgw = 67662.0 * volume**0.55 if volume else 0.0
        rg_rs = 1.0 / (
            1.0 / rpn + (1790.0 * qp0_w + qgw) / becs_wh + 6970.0 * 0.5 * pveil_w / becs_wh
        )
        return BECS_KWH / (RD * rg_rs)

    def test_recent_gas_condensing_without_tank(self) -> None:
        # installed 2021: Rpn = 91 + 3 log Pn ; QP0 = 0.5 % Pn = 120 W ; no pilot
        heating = HeatingSystem(
            HeatingGeneratorType.CONDENSING_BOILER, EnergyCarrier.NATURAL_GAS, 5
        )
        rpn = (91 + 3 * self.LOG_PN) / 100
        assert self._final(heating, None) == pytest.approx(self._expected(rpn, 120.0, 0.0, None))

    def test_oil_standard_1996_with_150l_tank(self) -> None:
        # standard 1991-2015: Rpn = 84 + 2 log Pn ; QP0 = 1 % = 240 W ; Qgw = 67662 V^0.55
        heating = HeatingSystem(HeatingGeneratorType.STANDARD_BOILER, EnergyCarrier.FUEL_OIL, 30)
        rpn = (84 + 2 * self.LOG_PN) / 100
        assert self._final(heating, 150.0) == pytest.approx(self._expected(rpn, 240.0, 0.0, 150))

    def test_old_gas_boiler_with_pilot(self) -> None:
        # gas classique before 1981 (age 50): QP0 = 4 % = 960 W, pilot 240 W
        heating = HeatingSystem(HeatingGeneratorType.STANDARD_BOILER, EnergyCarrier.NATURAL_GAS, 50)
        rpn = (84 + 2 * self.LOG_PN) / 100
        assert self._final(heating, None) == pytest.approx(self._expected(rpn, 960.0, 240.0, None))

    def test_wood_pellet_boiler_default_tank(self) -> None:
        # pellets 2013-2019 (age 10): Rpn = 80 + 2 log Pn ; QP0 = 0.085 Pn^0.6 kW (from 1995);
        # no volume given -> calibrated default tank of 75 l for oil/wood (plan v1.2, Q4)
        heating = HeatingSystem(HeatingGeneratorType.WOOD_BOILER, EnergyCarrier.WOOD_PELLETS, 10)
        rpn = (80 + 2 * self.LOG_PN) / 100
        qp0_w = 0.085 * 24.0**0.6 * 1000.0
        assert self._final(heating, None) == pytest.approx(self._expected(rpn, qp0_w, 0.0, 75.0))


def test_window_replacement_keeps_closures() -> None:
    # New double glazing Uw 1.4 with closures 0.19 -> Ujn row 1.4 = 1.3 (table §3.3.3)
    from renosim.renovation import WindowReplacement

    b = replace(
        house_1970_oil_uninsulated(),
        windows=(
            Window(
                area_m2=10.0,
                u_value_w_per_m2k=4.8,
                solar_factor=0.56,
                closure_delta_r_m2k_per_w=0.19,
            ),
        ),
    )
    after = WindowReplacement().apply(b)
    assert after.windows[0].closure_delta_r_m2k_per_w == 0.19
    assert envelope_heat_loss(after).windows_w_per_k == pytest.approx(
        10 * ujn_w_per_m2k(after.windows[0].u_value_w_per_m2k, 0.19)
    )
