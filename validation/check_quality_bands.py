"""R1 of the v1.2 validation plan: M-14 against the official quality bands.

The DPE publishes, for each element, an insulation-quality label whose bands
are fixed by annexe 8 §2.3 of the arrêté du 31 mars 2021 (JORF n° 87 du
13 avril 2021, texte 28, p.28; see tables/quality_label_bands.json). The
mapping turns each label into a U-value (M-2/M-6) then multiplies it by the
M-14 factor fitted on the per-element losses. This script reports, per
element and label, the U actually used by the engine (before the b
coefficient) and the share of dwellings whose U lies inside the official
band. Reads the calibration sample only; changes nothing in the engine.

Usage:
    python validation/check_quality_bands.py data/dpe_calib_v3.jsonl \
        --out validation/report/quality_bands_check_calib_v3.json
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).parent))

import mapping
from mapping import map_row
from renosim.tables_io import load_table

ROOF_FIELDS = {
    "qualite_isolation_plancher_haut_comble_perdu": "roof_lost_attic",
    "qualite_isolation_plancher_haut_comble_amenage": "roof_converted_attic",
    "qualite_isolation_plancher_haut_toit_terrasse": "roof_flat",
}


def _inside(u: float, band: dict[str, float | None]) -> bool:
    low, high = band["min_inclusive"], band["max_exclusive"]
    return (low is None or u >= low) and (high is None or u < high)


def check(sample: Path, factors: bool = True) -> dict[str, Any]:
    if not factors:
        mapping.QUALITY_LABEL_FACTORS = {}
    bands = load_table("quality_label_bands")["elements"]
    groups: dict[tuple[str, str], list[float]] = defaultdict(list)
    for line in sample.open(encoding="utf-8"):
        row = json.loads(line)
        b = map_row(row).building
        if b is None or b.dwelling_type.value != "house":
            continue
        groups[("wall", str(row.get("qualite_isolation_murs")))].append(
            b.walls[0].u_value_w_per_m2k
        )
        groups[("floor", str(row.get("qualite_isolation_plancher_bas")))].append(
            b.floor.u_value_w_per_m2k
        )
        for field, key in ROOF_FIELDS.items():
            if row.get(field):
                groups[(key, str(row[field]))].append(b.roof.u_value_w_per_m2k)
                break
        groups[("windows", str(row.get("qualite_isolation_menuiseries")))].append(
            b.windows[0].u_value_w_per_m2k
        )
    out: dict[str, Any] = {}
    for (element, label), us in sorted(groups.items()):
        band = bands.get(element, {}).get(label)
        if band is None or len(us) < 30:
            continue
        out[f"{element}|{label}"] = {
            "n": len(us),
            "official_band": band,
            "u_median": round(statistics.median(us), 3),
            "u_p10_p90": [
                round(statistics.quantiles(us, n=10)[0], 3),
                round(statistics.quantiles(us, n=10)[-1], 3),
            ],
            "share_inside_band": round(sum(_inside(u, band) for u in us) / len(us), 3),
        }
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("sample", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    result = {
        "sample": str(args.sample).replace("\\", "/"),
        "with_m14": check(args.sample, factors=True),
    }
    result["without_m14"] = check(args.sample, factors=False)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for k, v in result["with_m14"].items():
        w = result["without_m14"].get(k, {})
        print(
            f"{k:38} n={v['n']:5} band={v['official_band']['min_inclusive']}-"
            f"{v['official_band']['max_exclusive']}  U med {w.get('u_median')} -> {v['u_median']}"
            f"  inside {w.get('share_inside_band')} -> {v['share_inside_band']}"
        )


if __name__ == "__main__":
    main()
