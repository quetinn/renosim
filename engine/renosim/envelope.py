"""Envelope heat losses: GV = surface losses + thermal bridges + air renewal.

Follows 3CL-DPE 2021 §3 (parois) and §4 (ventilation/infiltration) with the
documented V1 simplifications: flat thermal-bridge surcharge instead of linear
metres x psi (docs/deviations.md D-03), and a single b coefficient carried by
each envelope element.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, cast

from renosim.models import (
    Building,
    ClimateZone,
    ConstructionPeriod,
    DwellingType,
    InsulationLayout,
    ThermalBridgeInputs,
    VentilationType,
    Window,
)
from renosim.tables_io import load_table

#: V1 flat thermal-bridge surcharge applied to surface losses (deviation D-03,
#: calibrated in Phase 3; tables/conventions.json).
THERMAL_BRIDGE_SURCHARGE = float(
    load_table("conventions")["calibrated"]["thermal_bridge_surcharge"]["value"]
)

#: Conventional average ceiling height (m) when none is declared.
DEFAULT_CEILING_HEIGHT_M = float(
    load_table("conventions")["geometry"]["default_ceiling_height_m"]["value"]
)


def _umur0_table() -> dict[str, Any]:
    table: dict[str, Any] = load_table("u_values_default")["umur0_by_material"]
    return table


#: Wall materials with an official Umur0 row (3CL §3.2.1.2).
WALL_MATERIALS: tuple[str, ...] = tuple(_umur0_table()["materials"])


def uninsulated_wall_u(material: str, thickness_cm: float) -> float:
    """Uninsulated wall U, Umur_nu = min(Umur0; 2.5) (3CL §3.2.1, W/(m2.K)).

    Parameters
    ----------
    material
        One of :data:`WALL_MATERIALS`.
    thickness_cm
        Wall thickness (cm); it takes the largest tabulated column not above
        it, the first column standing for "less than or equal".
    """
    table = _umur0_table()
    columns = table["materials"].get(material)
    if columns is None:
        raise ValueError(f"unknown wall material {material!r}")
    if thickness_cm <= 0:
        raise ValueError(f"thickness_cm must be positive, got {thickness_cm}")
    u0 = float(columns[0][1])
    for column_cm, u in columns:
        if thickness_cm >= float(column_cm):
            u0 = float(u)
    return min(u0, float(table["max_u_nu"]))


#: Ground-floor adjacency types; "unknown" keeps the M-7 calibrated treatment
#: (vide sanitaire / sous-sol Ue table).
FLOOR_TYPES: tuple[str, ...] = (
    "unknown",
    "terre_plein",
    "vide_sanitaire",
    "sous_sol_non_chauffe",
    "local_non_chauffe",
)

#: Construction periods using the "à partir de 2001" terre-plein Ue table.
POST_2001_PERIODS = frozenset(
    {
        ConstructionPeriod.Y2001_2005,
        ConstructionPeriod.Y2006_2012,
        ConstructionPeriod.AFTER_2013,
    }
)


def _interpolate_ue(upb_w_per_m2k: float, table: dict[str, Any]) -> float:
    """Linear interpolation of Ue between the tabulated Upb columns."""
    upb_col = [float(v) for v in table["upb_w_per_m2k"]]
    ue_col = [float(v) for v in table["ue_w_per_m2k"]]
    if upb_w_per_m2k >= upb_col[0]:
        return ue_col[0]
    if upb_w_per_m2k <= upb_col[-1]:
        return ue_col[-1]
    for i in range(len(upb_col) - 1):
        u1, u2 = upb_col[i], upb_col[i + 1]
        if u2 <= upb_w_per_m2k <= u1:
            e1, e2 = ue_col[i], ue_col[i + 1]
            return e2 + (e1 - e2) * (upb_w_per_m2k - u2) / (u1 - u2)
    return ue_col[0]  # pragma: no cover


def ground_floor_b(
    upb_w_per_m2k: float, floor_type: str = "unknown", period: ConstructionPeriod | None = None
) -> float:
    """b coefficient of a ground floor per its adjacency (3CL §3.1/§3.2.2).

    - ``terre_plein``: official terre-plein Ue tables (p.19, pre/post 2001);
    - ``vide_sanitaire`` / ``sous_sol_non_chauffe`` / ``unknown``: the M-7
      vide-sanitaire/sous-sol Ue table (p.18) — the Phase 3 calibrated default;
    - ``local_non_chauffe``: flat b from the §3.1 b table (garage/cellier).

    Ue-based values are applied as b = Ue/Upb clamped to [0.15, 1] with the
    2S/P = 5 row (M-7 convention), so that b x Upb = Ue.

    Parameters
    ----------
    upb_w_per_m2k
        U of the floor itself (W/(m2.K)), before the ground buffering.
    floor_type
        One of :data:`FLOOR_TYPES`.
    period
        Construction period (selects the terre-plein table).
    """
    if floor_type not in FLOOR_TYPES:
        raise ValueError(f"unknown floor_type {floor_type!r} (expected one of {FLOOR_TYPES})")
    tables = load_table("u_values_default")
    if floor_type == "local_non_chauffe":
        return float(tables["floor_b_unheated_space"]["b"])
    if floor_type == "terre_plein":
        vintage = "post_2001" if period in POST_2001_PERIODS else "pre_2001"
        ue = _interpolate_ue(upb_w_per_m2k, tables["ground_contact_ue_terre_plein"][vintage])
    else:
        ue = _interpolate_ue(upb_w_per_m2k, tables["ground_contact_ue"])
    return min(1.0, max(0.15, ue / upb_w_per_m2k))


#: Closure delta R when the closure type is unknown (plan v1.2, Q1), m2.K/W.
DEFAULT_CLOSURE_DELTA_R = float(
    load_table("conventions")["calibrated"]["closure_delta_r_m2k_per_w"]["value"]
)


def ujn_w_per_m2k(uw_w_per_m2k: float, delta_r_m2k_per_w: float) -> float:
    """U of a window with its closures shut at night, Ujn (3CL §3.3.3, W/(m2.K)).

    Read in the official Ujn(Uw, delta_R) table: linear interpolation between
    Uw rows, linear extrapolation from the two nearest rows outside the table
    (as the text allows); delta_R must be one of the four tabulated columns.
    """
    table = load_table("u_values_default")["ujn"]
    columns = [float(c) for c in table["delta_r_m2k_per_w"]]
    matches = [i for i, c in enumerate(columns) if abs(c - delta_r_m2k_per_w) < 1e-9]
    if not matches:
        raise ValueError(f"delta_r {delta_r_m2k_per_w} is not a column of the Ujn table {columns}")
    col = matches[0]
    uws = [float(u) for u in table["uw_w_per_m2k"]]
    ujns = [float(row[col]) for row in table["ujn_w_per_m2k"]]
    # Segment: the two rows around Uw, or the two nearest rows at either end.
    i = 0
    while i < len(uws) - 2 and uw_w_per_m2k > uws[i + 1]:
        i += 1
    u1, u2, j1, j2 = uws[i], uws[i + 1], ujns[i], ujns[i + 1]
    return j1 + (j2 - j1) * (uw_w_per_m2k - u1) / (u2 - u1)


def window_u_w_per_m2k(window: Window) -> float:
    """Ubaie of a window: Ujn with closures, Uw otherwise (3CL §3.3, p.23)."""
    if window.closure_delta_r_m2k_per_w > 0:
        return ujn_w_per_m2k(window.u_value_w_per_m2k, window.closure_delta_r_m2k_per_w)
    return window.u_value_w_per_m2k


_EARLY_PERIODS = (ConstructionPeriod.BEFORE_1948, ConstructionPeriod.Y1948_1974)


def default_insulation_layout(
    element: str, insulated: bool | None, period: ConstructionPeriod
) -> InsulationLayout:
    """Insulation layout of a wall/roof/floor for the thermal bridges (3CL §3.4).

    ``insulated`` False -> none; None (unknown) -> none before 1975, insulated
    from 1975; insulated with an unknown layout -> walls ITI, roof and floor
    ITE (official defaults, p.33-36).
    """
    if insulated is False or (insulated is None and period in _EARLY_PERIODS):
        return InsulationLayout.NONE
    return InsulationLayout.ITI if element == "wall" else InsulationLayout.ITE


def linear_thermal_bridges_w_per_k(inputs: ThermalBridgeInputs) -> float:
    """Linear thermal bridges PT = sum k * l (W/K, 3CL §3.4).

    Ground-floor/wall, intermediate-floor/wall and top-floor/wall junctions
    along the exposed perimeter, plus the wall/joinery junctions around the
    windows. Refend/wall junctions are not counted (no partition geometry, D-03).
    """
    if not inputs.heavy_walls:
        return 0.0  # timber walls: every wall junction is neglected (§3.4.1-3.4.5)
    table = load_table("thermal_bridges")
    wall = inputs.wall_insulation.value
    perimeter = inputs.exposed_perimeter_m
    total = 0.0
    if inputs.heavy_floor:
        total += float(table["ground_floor_wall"][wall][inputs.floor_insulation.value]) * perimeter
    total += float(table["intermediate_floor_wall"][wall]) * perimeter * (inputs.levels - 1)
    if inputs.heavy_ceiling:
        total += float(table["top_floor_wall"][wall][inputs.roof_insulation.value]) * perimeter
    window_perimeter = inputs.window_area_m2 * float(table["window_perimeter_per_m2"]["value"])
    total += float(table["joinery_wall"][wall]) * window_perimeter
    return total


def ceiling_height_m(building: Building) -> float:
    """Average ceiling height Hsp (m): declared value or the convention."""
    if building.ceiling_height_m is not None:
        return building.ceiling_height_m
    return DEFAULT_CEILING_HEIGHT_M


@dataclass(frozen=True, slots=True)
class EnvelopeLosses:
    """Breakdown of the envelope heat-loss coefficient (all in W/K).

    ``gv_w_per_k`` is the total: surface + thermal bridges + ventilation +
    infiltration.
    """

    walls_w_per_k: float
    roof_w_per_k: float
    floor_w_per_k: float
    windows_w_per_k: float
    thermal_bridges_w_per_k: float
    ventilation_w_per_k: float
    infiltration_w_per_k: float

    @property
    def surface_w_per_k(self) -> float:
        """Surface (transmission) losses through opaque and glazed elements."""
        return self.walls_w_per_k + self.roof_w_per_k + self.floor_w_per_k + self.windows_w_per_k

    @property
    def gv_w_per_k(self) -> float:
        """Total envelope heat-loss coefficient GV."""
        return (
            self.surface_w_per_k
            + self.thermal_bridges_w_per_k
            + self.ventilation_w_per_k
            + self.infiltration_w_per_k
        )


@dataclass(frozen=True, slots=True)
class DefaultUValues:
    """Default U-values (W/(m2.K)) resolved from the 3CL lookup tables."""

    wall: float
    roof: float
    floor: float


_PERIOD_KEY = {
    ConstructionPeriod.BEFORE_1948: "before_1948",
    ConstructionPeriod.Y1948_1974: "1948_1974",
    ConstructionPeriod.Y1975_1977: "1975_1977",
    ConstructionPeriod.Y1978_1982: "1978_1982",
    ConstructionPeriod.Y1983_1988: "1983_1988",
    ConstructionPeriod.Y1989_2000: "1989_2000",
    ConstructionPeriod.Y2001_2005: "2001_2005",
    ConstructionPeriod.Y2006_2012: "2006_2012",
    ConstructionPeriod.AFTER_2013: "after_2013",
}

_ZONE_GROUP = {
    ClimateZone.H1A: "H1",
    ClimateZone.H1B: "H1",
    ClimateZone.H1C: "H1",
    ClimateZone.H2A: "H2",
    ClimateZone.H2B: "H2",
    ClimateZone.H2C: "H2",
    ClimateZone.H2D: "H2",
    ClimateZone.H3: "H3",
}


def default_u_values(
    period: ConstructionPeriod,
    zone: ClimateZone,
    *,
    insulated: bool,
    electric_joule: bool,
) -> DefaultUValues:
    """Default U-values for walls, roof (combles) and floor per the 3CL tables.

    Parameters
    ----------
    period
        Construction period bracket.
    zone
        DPE climate zone (collapsed onto H1/H2/H3 groups for the lookup).
    insulated
        Whether the element is insulated (at an unknown date). Per 3CL, a
        pre-1975 construction insulated at an unknown date uses the 75-77 row.
    electric_joule
        Whether the dwelling is heated by direct electric (joule) — the tables
        distinguish it.

    Returns
    -------
    DefaultUValues
        Wall, roof and floor default U in W/(m2.K).
    """
    table = load_table("u_values_default")
    if not insulated:
        base = table["uninsulated_defaults"]
        return DefaultUValues(
            wall=float(base["wall_u_nu"]),
            roof=float(base["roof_u0"]),
            floor=float(base["floor_u0"]),
        )

    period_key = _PERIOD_KEY[period]
    if period in (ConstructionPeriod.BEFORE_1948, ConstructionPeriod.Y1948_1974):
        # 3CL rule: pre-1975 construction insulated at unknown date -> 75-77 row.
        period_key = "1975_1977"
    group = _ZONE_GROUP[zone]
    heat = "joule" if electric_joule else "others"

    wall = float(table["wall_insulated_by_period"][group][heat][period_key])
    roof = float(table["roof_insulated_by_period"]["combles"][group][heat][period_key])
    floor = float(table["floor_insulated_by_period"][group][heat][period_key])
    return DefaultUValues(wall=wall, roof=roof, floor=floor)


def _q4pa_conv_per_m2(period: ConstructionPeriod, dwelling_type: DwellingType) -> float:
    """Conventional airtightness Q4Pa-conv/m2 per period (3CL §4 table p.39)."""
    if dwelling_type is DwellingType.APARTMENT:
        table = load_table("ventilation")["q4pa_conv_apartment_by_period"]
        if period is ConstructionPeriod.BEFORE_1948:
            return float(table["before_1948"])
        if period is ConstructionPeriod.Y1948_1974:
            return float(table["1948_1974"])
        if period is ConstructionPeriod.AFTER_2013:
            return float(table["after_2012"])
        return float(table["1975_2012"])
    table = load_table("ventilation")["q4pa_conv_house_by_period"]
    if period in (ConstructionPeriod.BEFORE_1948,):
        return float(table["before_1948"])
    if period is ConstructionPeriod.Y1948_1974:
        return float(table["1948_1974"])
    if period in (
        ConstructionPeriod.Y1975_1977,
        ConstructionPeriod.Y1978_1982,
        ConstructionPeriod.Y1983_1988,
        ConstructionPeriod.Y1989_2000,
        ConstructionPeriod.Y2001_2005,
    ):
        return float(table["1975_2005"])
    if period is ConstructionPeriod.Y2006_2012:
        return float(table["2006_2012"])
    return float(table["after_2012"])


def conventional_airflows(building: Building) -> tuple[float, float, float]:
    """Conventional airflow rates (Qvarep, Qvasouf, Smea) for the building.

    The installation-period bracket of the ventilation system is approximated
    by the construction period (V1 simplification: the guided journey does not
    ask for the ventilation installation year separately).

    Returns
    -------
    tuple[float, float, float]
        ``(qvarep, qvasouf, smea)`` in m3/(h.m2).
    """
    airflow = load_table("ventilation")["airflow_by_type"]
    vtype = building.ventilation_system.ventilation_type
    period = building.construction_period
    installed_recent = building.ventilation_system.installed_after_2012

    def bracket(entry: dict[str, object], *keys: str) -> dict[str, float]:
        for key in keys:
            if key in entry:
                return cast(dict[str, float], entry[key])
        raise KeyError(f"no bracket {keys} in ventilation table")

    if vtype is VentilationType.NATURAL:
        e = airflow["natural"]
        return float(e["qvarep"]), float(e["qvasouf"]), float(e["smea"])

    recent = installed_recent or period in (
        ConstructionPeriod.Y2006_2012,
        ConstructionPeriod.AFTER_2013,
    )
    if vtype is VentilationType.EXHAUST_ONLY_MANUAL:
        entry = airflow["exhaust_only_manual"]
        if installed_recent or period is ConstructionPeriod.AFTER_2013:
            b = bracket(entry, "after_2012")
        elif period is ConstructionPeriod.Y2006_2012 or period is ConstructionPeriod.Y2001_2005:
            b = bracket(entry, "2001_2012")
        elif period in (ConstructionPeriod.Y1983_1988, ConstructionPeriod.Y1989_2000):
            b = bracket(entry, "1982_2000")
        else:
            b = bracket(entry, "before_1982")
    elif vtype is VentilationType.EXHAUST_ONLY_HYGRO_A:
        entry = airflow["exhaust_only_hygro_a"]
        if recent:
            b = bracket(entry, "after_2012")
        elif period in (ConstructionPeriod.Y2001_2005,):
            b = bracket(entry, "2001_2012")
        else:
            b = bracket(entry, "before_2001")
    elif vtype is VentilationType.EXHAUST_ONLY_HYGRO_B:
        entry = airflow["exhaust_only_hygro_b"]
        if recent:
            b = bracket(entry, "after_2012")
        elif period is ConstructionPeriod.Y2001_2005:
            b = bracket(entry, "2001_2012")
        else:
            b = bracket(entry, "before_2001")
    elif vtype is VentilationType.BALANCED_HEAT_RECOVERY:
        entry = airflow["balanced_heat_recovery"]
        b = bracket(
            entry,
            "after_2012"
            if installed_recent or period is ConstructionPeriod.AFTER_2013
            else "before_2012",
        )
    else:  # pragma: no cover - exhaustive over VentilationType
        raise ValueError(f"unsupported ventilation type: {vtype}")

    return float(b["qvarep"]), float(b["qvasouf"]), float(b["smea"])


def envelope_heat_loss(building: Building) -> EnvelopeLosses:
    """Compute the envelope heat-loss breakdown and total GV (W/K).

    Surface losses: sum of U*A*b over walls, roof, floor and windows (3CL §3).
    Thermal bridges: flat surcharge (deviation D-03). Air renewal: Hvent =
    0.34*Qvarep*Sh and Hperm from the conventional airtightness (3CL §4).

    Parameters
    ----------
    building
        Building description with resolved U-values.

    Returns
    -------
    EnvelopeLosses
        Loss breakdown; ``gv_w_per_k`` is the total GV.
    """
    walls = sum(
        w.u_value_w_per_m2k * w.area_m2 * w.unheated_space_reduction_coefficient
        for w in building.walls
    )
    roof = (
        building.roof.u_value_w_per_m2k
        * building.roof.area_m2
        * building.roof.unheated_space_reduction_coefficient
    )
    floor = (
        building.floor.u_value_w_per_m2k
        * building.floor.area_m2
        * building.floor.unheated_space_reduction_coefficient
    )
    windows = sum(
        window_u_w_per_m2k(w) * w.area_m2 * w.unheated_space_reduction_coefficient
        for w in building.windows
    )
    surface = walls + roof + floor + windows
    # Thermal bridges: flat house surcharge (D-03); apartments use the higher
    # calibrated surcharge (refend x facade junctions, table note).
    if building.dwelling_type is DwellingType.APARTMENT:
        surcharge = float(
            load_table("u_values_default")["apartment_reconstruction"]["thermal_bridge_surcharge"]
        )
    else:
        surcharge = THERMAL_BRIDGE_SURCHARGE
    if building.thermal_bridge_inputs is not None:
        # Linear model of the method (§3.4, D-03 lifted for houses described enough).
        bridges = linear_thermal_bridges_w_per_k(building.thermal_bridge_inputs)
    else:
        bridges = surcharge * surface

    qvarep, qvasouf, smea = conventional_airflows(building)
    sh = building.living_area_m2
    hvent = 0.34 * qvarep * sh

    # Infiltration (3CL §4): n50 from conventional Q4Pa, wind exposure e/f.
    shelter_key = (
        "single_exposed_facade" if building.single_exposed_facade else "several_exposed_facades"
    )
    shelter = load_table("ventilation")["shelter_coefficients"][shelter_key]
    e_coef, f_coef = float(shelter["e"]), float(shelter["f"])
    hsp = ceiling_height_m(building)
    # Sdep = deperditive areas excluding the ground floor (§4); elements fully
    # adjacent to heated spaces (b = 0, apartment party walls/ceilings) are not
    # deperditive and do not leak.
    sdep = (
        sum(w.area_m2 for w in building.walls if w.unheated_space_reduction_coefficient > 0)
        + (building.roof.area_m2 if building.roof.unheated_space_reduction_coefficient > 0 else 0)
        + sum(w.area_m2 for w in building.windows if w.unheated_space_reduction_coefficient > 0)
    )
    q4pa_env = _q4pa_conv_per_m2(building.construction_period, building.dwelling_type) * sdep
    q4pa = q4pa_env + 0.45 * smea * sh
    n50 = q4pa / ((4.0 / 50.0) ** (2.0 / 3.0) * hsp * sh)
    unbalance = (qvasouf - qvarep) / (hsp * n50)
    qvinf = hsp * sh * n50 * e_coef / math.sqrt(1.0 + (f_coef / e_coef) * unbalance**2)
    hperm = 0.34 * qvinf

    return EnvelopeLosses(
        walls_w_per_k=walls,
        roof_w_per_k=roof,
        floor_w_per_k=floor,
        windows_w_per_k=windows,
        thermal_bridges_w_per_k=bridges,
        ventilation_w_per_k=hvent,
        infiltration_w_per_k=hperm,
    )
