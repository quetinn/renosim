"""Regulatory information on renovation works (v1.2), information only.

Two checks, both sourced in ``tables/regulatory_requirements.json``:

- :func:`regulatory_check` — does an insulation or window measure meet the
  minimum performance of the « RT existante élément par élément » (arrêté du
  3 mai 2007 modifié, values in force since 1 January 2023)?
- :func:`insulation_obligation` — would a façade renovation or a re-roofing
  trigger the obligation to insulate (décrets 2016-711 and 2017-919, CCH
  R.173-4 to R.173-6), or does a presumed exemption apply?

Neither changes any energy result. No financial aid is ever computed here
(CLAUDE.md §2.2).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

from renosim.models import AltitudeClass, Building, ClimateZone
from renosim.renovation import (
    FloorInsulation,
    RoofInsulation,
    WallInsulation,
    WindowReplacement,
)
from renosim.tables_io import load_table

ObligationStatus = Literal["concerned", "not_concerned", "presumed_exempt", "depends_on_material"]

_ELEMENTS = ("wall", "roof", "floor")
_OBLIGATION_ELEMENTS = ("wall", "roof")


def _table() -> dict[str, Any]:
    table: dict[str, Any] = load_table("regulatory_requirements")
    return table


def _climate_column(zone: ClimateZone, altitude: AltitudeClass) -> str:
    """Column of the minimum-R table: H1, H2 (and H3 above 800 m), H3 below 800 m."""
    if zone is ClimateZone.H3:
        return "h2" if altitude is AltitudeClass.HIGH else "h3_below_800m"
    return "h1" if zone.value.startswith("H1") else "h2"


def minimum_added_r(element: str, zone: ClimateZone, altitude: AltitudeClass) -> float:
    """Minimum R (m2.K/W) of the insulation of an element (RT existante).

    Parameters
    ----------
    element
        ``"wall"``, ``"roof"`` (lost-attic floor) or ``"floor"`` (ground floor).
    zone, altitude
        Climate zone and altitude class of the dwelling.
    """
    if element not in _ELEMENTS:
        raise ValueError(f"unknown element {element!r} (expected one of {_ELEMENTS})")
    row = _table()["minimum_r"]["elements"][element]
    return float(row[_climate_column(zone, altitude)])


@dataclass(frozen=True, slots=True)
class RegulatoryCheck:
    """Comparison of a measure with the RT existante minimum performance.

    Attributes
    ----------
    element
        ``"wall"``, ``"roof"``, ``"floor"`` or ``"window"``.
    quantity
        ``"added_r"`` (m2.K/W, must be >= required) or ``"uw"`` (W/(m2.K),
        must be <= required).
    value
        The measure's added R or Uw.
    required
        The regulatory minimum R or maximum Uw.
    """

    element: str
    quantity: Literal["added_r", "uw"]
    value: float
    required: float

    @property
    def compliant(self) -> bool:
        """True when the measure meets the regulatory level."""
        if self.quantity == "uw":
            return self.value <= self.required
        return self.value >= self.required


def regulatory_check(building: Building, measure: object) -> RegulatoryCheck | None:
    """RT existante check of an envelope measure; ``None`` for other measures.

    Insulation measures compare their added R with the minimum R of the
    element (the existing wall's own resistance is ignored: conservative,
    deviation D-27); window replacement compares the glazing's Uw with 1.9.
    """
    zone, altitude = building.climate_zone, building.altitude_class
    insulation = {WallInsulation: "wall", RoofInsulation: "roof", FloorInsulation: "floor"}
    if isinstance(measure, WallInsulation | RoofInsulation | FloorInsulation):
        element = insulation[type(measure)]
        return RegulatoryCheck(
            element=element,
            quantity="added_r",
            value=measure.added_r_m2k_per_w,
            required=minimum_added_r(element, zone, altitude),
        )
    if isinstance(measure, WindowReplacement):
        glazing = load_table("u_values_default")["window_defaults"][measure.glazing]
        return RegulatoryCheck(
            element="window",
            quantity="uw",
            value=float(glazing["u_w_per_m2k"]),
            required=float(_table()["windows"]["max_uw_w_per_m2k"]),
        )
    return None


@dataclass(frozen=True, slots=True)
class InsulationObligation:
    """Whether façade renovation / re-roofing would trigger the obligation to insulate.

    Attributes
    ----------
    element
        ``"wall"`` (façade renovation on more than half of a façade) or
        ``"roof"`` (re-roofing of more than half of the roof).
    status
        ``"concerned"``: the obligation applies unless a case-by-case
        exemption (technical, legal, architectural, payback) is shown;
        ``"presumed_exempt"``: a presumed-exemption case applies;
        ``"not_concerned"``: outside the scope (material, small building);
        ``"depends_on_material"``: façade material unknown.
    reasons
        Reason codes: ``built_after_2001``, ``insulated_after_2008``,
        ``existing_r_sufficient``, ``wall_material_excluded``,
        ``small_building``.
    """

    element: str
    status: ObligationStatus
    reasons: tuple[str, ...] = ()


def insulation_obligation(
    element: str,
    building: Building,
    wall_material: str | None = None,
    existing_insulation_r_m2k_per_w: float | None = None,
    insulated_after_2008: bool = False,
) -> InsulationObligation:
    """Insulation obligation for a façade renovation or a re-roofing (CCH R.173-4).

    Parameters
    ----------
    element
        ``"wall"`` or ``"roof"``.
    building
        The dwelling (period, zone and living area are used).
    wall_material
        Façade material key (``tables/u_values_default.json`` ``umur0_by_material``),
        ``None`` or ``"unknown"`` when not declared.
    existing_insulation_r_m2k_per_w
        R of the existing insulation when known (0 if uninsulated).
    insulated_after_2008
        The element was insulated after 2008 (presumed exemption).
    """
    if element not in _OBLIGATION_ELEMENTS:
        raise ValueError(f"unknown element {element!r} (expected one of {_OBLIGATION_ELEMENTS})")
    rules = _table()["insulation_obligation"]
    if building.living_area_m2 < float(rules["min_surface_m2"]):
        return InsulationObligation(element, "not_concerned", ("small_building",))
    if element == "wall" and wall_material in rules["wall_materials_excluded"]:
        return InsulationObligation(element, "not_concerned", ("wall_material_excluded",))

    exempt = rules["presumed_exempt"]
    reasons: list[str] = []
    if building.construction_period.value in exempt["periods_after_2001"]:
        reasons.append("built_after_2001")
    if insulated_after_2008:
        reasons.append("insulated_after_2008")
    thresholds = exempt["existing_r_m2k_per_w"]
    if element == "wall":
        key = "wall_h3" if building.climate_zone is ClimateZone.H3 else "wall"
    else:
        key = "roof"
    if existing_insulation_r_m2k_per_w is not None and existing_insulation_r_m2k_per_w >= float(
        thresholds[key]
    ):
        reasons.append("existing_r_sufficient")
    if reasons:
        return InsulationObligation(element, "presumed_exempt", tuple(reasons))
    if element == "wall" and wall_material not in rules["wall_materials_concerned"]:
        return InsulationObligation(element, "depends_on_material")
    return InsulationObligation(element, "concerned")


__all__ = [
    "InsulationObligation",
    "RegulatoryCheck",
    "insulation_obligation",
    "minimum_added_r",
    "regulatory_check",
]
