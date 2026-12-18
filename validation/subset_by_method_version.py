"""Keep the rows of a sample whose DPE was produced with a given method version.

Samples drawn before ``download_dpe.py`` recorded ``version_dpe`` only carry it
in their ``<sample>.extra.jsonl`` sidecar (``enrich_sample.py``). The version is
read from the row first, then from the sidecar (joined on ``numero_dpe``);
rows whose version is unknown are dropped. Row order and content are kept.

Usage (subset v2.6 of the test v1, validation note §9):
    python validation/subset_by_method_version.py data/dpe_test_v1.jsonl \
        --version 2.6 --out data/dpe_test_v1_v26.jsonl
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sample", type=Path)
    parser.add_argument("--version", required=True, help="method version, e.g. 2.6")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()

    sidecar = args.sample.with_suffix(".extra.jsonl")
    versions: dict[str, str] = {}
    if sidecar.exists():
        with sidecar.open(encoding="utf-8") as f:
            for line in f:
                extra = json.loads(line)
                versions[str(extra["numero_dpe"])] = str(extra.get("version_dpe"))

    kept = total = 0
    with args.sample.open(encoding="utf-8") as src, args.out.open("w", encoding="utf-8") as dst:
        for line in src:
            total += 1
            row = json.loads(line)
            version = row.get("version_dpe")
            if version is None:
                version = versions.get(str(row.get("numero_dpe")))
            if str(version) == args.version:
                dst.write(line)
                kept += 1
    print(f"{kept} / {total} rows in method version {args.version} -> {args.out}")


if __name__ == "__main__":
    main()
