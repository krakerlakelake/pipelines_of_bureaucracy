#!/usr/bin/env python3
"""
Build the timemap events.csv from the address spreadsheet and any number of court spreadsheets.

  python3 build_events.py \
      --addresses all_addresses_geocoded.xlsx \
      --courts cases_output_ALL_COURTS_donetsk.xlsx cases_output_ALL_COURTS_luhansk.xlsx \
      --old-events events.csv \
      --out output

  --courts also takes a folder: every .xlsx/.csv in it is read.
  --old-events is optional. Rows from it that the spreadsheets don't cover (e.g. Kherson
  court cases) are kept.
  --court-table defaults to courts.csv next to this script.

Courts are matched by the court's web address in `case_link` (e.g. amv--dnr.sudrf.ru), which is
unique across regions, unlike names such as "Kirovskii". Each court's map location comes from
courts.csv. A court that isn't in courts.csv yet is written to output/courts_to_add.csv: fill in
`location`, `latitude` and `longitude`, copy the rows into courts.csv, and run the script again.
For court-area shading, `location` must be spelled exactly as in court_areas.geojson.
"""
import argparse
import re
import sys
from pathlib import Path

import pandas as pd

COLUMNS = ["description", "date", "location", "latitude", "longitude",
           "association1", "association2", "association3", "source1"]
PROPERTY = "suspected_ownerless_property"
COURT = "court_case"
COURT_COLUMNS = ["case_number", "case_link", "date_of_receipt", "judge", "decision_date",
                 "solution", "entry_into_force_date", "court_name"]

# Source column in the address spreadsheet -> administration named in the description
ADMINISTRATION = {
    "mariupol": "Mariupol",
    "donetsk": "Donetsk",
    "makiivka": "Makeevka",
    "horlivka": "Gorlovka",
    "shakhtarsk": "Shakhtersk",
    "yenakiieve": "Yenakievo",
    "khartsyzk": "Khartsyzsk",
}


def clean(v):
    """Stripped string with single spaces, or '' for empty cells."""
    return "" if pd.isna(v) else " ".join(str(v).split())


def us_date(v):
    """dd.mm.yyyy -> mm/dd/yyyy ('' if empty or unreadable)."""
    d = pd.to_datetime(clean(v), format="%d.%m.%Y", errors="coerce")
    return "" if pd.isna(d) else d.strftime("%m/%d/%Y")


def court_id(link):
    """The court's web address, e.g. 'amv--dnr.sudrf.ru'."""
    m = re.match(r"https?://([^/]+)", clean(link))
    return m.group(1).lower() if m else ""


def finish(df):
    """Add the empty association/source columns and return the standard column order."""
    for c in COLUMNS:
        if c not in df:
            df[c] = ""
    return df[COLUMNS].astype(str)


# ---------------------------------------------------------------- addresses
def address_description(r):
    admin = ADMINISTRATION.get(clean(r["Source"]).lower()) \
        or clean(r["Locality_en"]) or clean(r["Source"]).title()
    address = clean(r["Original_address"])
    english = clean(r["Original_address_en"])
    if english and english != address:
        address = f"{address} ({english})"
    text = (f"The municipal {admin} administration posted the address {address} "
            f"on their website on {r['Publication_Date']:%d.%m.%Y}, claiming it was showing signs of "
            f"being abandoned. This gave the owners 30 days to renounce their Ukrainian "
            f"citizenship and appear in person in a Russian court.")
    n = int(r["number_of_announcements"]) if pd.notna(r["number_of_announcements"]) else 1
    if n > 1:
        text += f" The address was listed in {n} separate announcements."
    return text


def address_events(path):
    df = pd.read_excel(path, sheet_name="data")
    df["Publication_Date"] = pd.to_datetime(df["Publication_Date"], errors="coerce")

    no_xy = df["final_latitude"].isna() | df["final_longitude"].isna()
    no_date = df["Publication_Date"].isna()
    bad = no_xy | no_date
    skipped = df[bad].copy()
    skipped["skip_reason"] = (no_xy.map({True: "no coordinates; ", False: ""})
                              + no_date.map({True: "no date; ", False: ""}))[bad]
    df = df[~bad]

    events = pd.DataFrame({
        "description": df.apply(address_description, axis=1),
        "date": df["Publication_Date"].dt.strftime("%m/%d/%Y"),
        "location": df["Geocode_String"].map(clean).where(df["Geocode_String"].notna(),
                                                          df["Locality"].map(clean)),
        "latitude": df["final_latitude"].round(6),
        "longitude": df["final_longitude"].round(6),
        "association1": PROPERTY,
    })
    print(f"addresses: {len(events):,} events from {path.name}, {len(skipped):,} skipped "
          f"({no_xy.sum():,} without coordinates, {no_date.sum():,} without a date)")
    return finish(events), skipped


# ---------------------------------------------------------------- court cases
def read_court_file(path):
    """Read one court spreadsheet: the ENGLISH sheet if there is one, else the first sheet."""
    if path.suffix.lower() == ".csv":
        df = pd.read_csv(path, dtype=str)
        sheet = "csv"
    else:
        sheets = pd.ExcelFile(path).sheet_names
        sheet = next((s for s in sheets if s.strip().upper() == "ENGLISH"), sheets[0])
        if sheet.strip().upper() != "ENGLISH":
            print(f"  ! {path.name}: no ENGLISH sheet, reading '{sheet}' (judges/decisions may be in Russian)")
        df = pd.read_excel(path, sheet_name=sheet, dtype=str)
    missing = [c for c in COURT_COLUMNS if c not in df.columns]
    if missing:
        sys.exit(f"{path.name} ({sheet}) is missing the columns {missing}")
    df["source_file"] = path.name
    print(f"  {path.name}: {len(df):,} rows")
    return df


def court_files(paths):
    files = []
    for p in map(Path, paths):
        if p.is_dir():
            files += sorted(f for f in p.iterdir()
                            if f.suffix.lower() in (".xlsx", ".csv") and not f.name.startswith(("~$", ".")))
        else:
            files.append(p)
    return files


def court_description(r):
    parts = [f"Case {clean(r['case_number'])}"]
    if clean(r["judge"]):
        parts.append(f"Judge: {clean(r['judge'])}")
    if clean(r["solution"]):
        parts.append(f"Decision: {clean(r['solution'])}")
    if us_date(r["decision_date"]):
        parts.append(f"Decision date: {us_date(r['decision_date'])}")
    if us_date(r["entry_into_force_date"]):
        parts.append(f"Entry into force: {us_date(r['entry_into_force_date'])}")
    text = " — ".join(parts)
    if not clean(r["solution"]):
        text += " - decision pending"
    return text


def court_events(paths, table):
    print("court cases:")
    cases = pd.concat([read_court_file(p) for p in court_files(paths)], ignore_index=True)
    n_raw = len(cases)
    # the same case can appear twice (e.g. differing only in the spelling of `notes`),
    # also across files, so keep one row per case link
    cases = cases.drop_duplicates(subset="case_link")
    n_dupes = n_raw - len(cases)

    cases["court_id"] = cases["case_link"].map(court_id)
    cases["date"] = cases["date_of_receipt"].map(us_date)
    placed = table.dropna(subset=["location", "latitude", "longitude"])
    known = cases["court_id"].isin(placed.index)
    ok = known & (cases["date"] != "")

    # courts not (fully) in courts.csv: list them so they can be added
    new = cases[~known & (cases["court_id"] != "")]
    to_add = pd.DataFrame()
    if len(new):
        notes = new["notes"] if "notes" in new else ""
        to_add = (new.assign(notes=notes)
                  .groupby("court_id")
                  .agg(court_name=("court_name", "first"),
                       english_name_from_notes=("notes", "first"),
                       cases=("case_link", "size"),
                       example_case=("case_link", "first"))
                  .reset_index())
        to_add.insert(3, "location", "")
        to_add.insert(4, "latitude", "")
        to_add.insert(5, "longitude", "")

    skipped = cases[~ok].copy()
    skipped["skip_reason"] = ""
    skipped.loc[~known[~ok], "skip_reason"] += "court not in courts.csv; "
    skipped.loc[skipped["date"] == "", "skip_reason"] += "no receipt date; "
    cases = cases[ok]

    court = placed.loc[cases["court_id"]]
    events = pd.DataFrame({
        "description": cases.apply(court_description, axis=1).values,
        "date": cases["date"].values,
        "location": court["location"].values,
        "latitude": court["latitude"].values,
        "longitude": court["longitude"].values,
        "association1": COURT,
    })
    print(f"  -> {len(events):,} events from {cases['court_id'].nunique()} courts "
          f"({n_dupes:,} duplicate rows dropped, {len(skipped):,} skipped)")
    if len(to_add):
        print(f"  ! {len(to_add)} courts are not in courts.csv yet ({len(new):,} cases): "
              f"{', '.join(to_add['court_id'])}")
    return finish(events), skipped, to_add


def read_court_table(path):
    table = pd.read_csv(path, dtype={"court_id": str, "location": str})
    table["court_id"] = table["court_id"].str.strip().str.lower()
    dup = table["court_id"][table["court_id"].duplicated()]
    if len(dup):
        sys.exit(f"{path.name}: court_id listed more than once: {sorted(set(dup))}")
    return table.set_index("court_id")


# ---------------------------------------------------------------- old rows to keep
def kept_old_events(path, table):
    """Rows of the old events.csv that the spreadsheets don't cover (e.g. other courts)."""
    if not path:
        return pd.DataFrame(columns=COLUMNS)
    old = pd.read_csv(path, dtype=str, keep_default_na=False).reindex(columns=COLUMNS, fill_value="")
    known_courts = set(table["location"].dropna())
    keep = (old["association1"] == COURT) & ~old["location"].isin(known_courts)
    keep |= ~old["association1"].isin([COURT, PROPERTY])
    kept = old[keep]
    where = ", ".join(sorted(kept["location"].unique())) or "none"
    print(f"old events: kept {len(kept):,} rows not covered by the spreadsheets ({where})")
    return kept


def main():
    here = Path(__file__).resolve().parent
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--addresses", type=Path, required=True, help="all_addresses_geocoded.xlsx")
    ap.add_argument("--courts", nargs="+", required=True, help="court spreadsheets and/or folders of them")
    ap.add_argument("--old-events", type=Path, help="previous events.csv (optional)")
    ap.add_argument("--court-table", type=Path, default=here / "courts.csv", help="default: courts.csv next to this script")
    ap.add_argument("--out", type=Path, default=Path("output"), help="output folder (default: output)")
    args = ap.parse_args()

    table = read_court_table(args.court_table)
    addresses, skipped_addresses = address_events(args.addresses)
    courts, skipped_courts, to_add = court_events(args.courts, table)
    old = kept_old_events(args.old_events, table)

    events = pd.concat([old, courts, addresses], ignore_index=True)

    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    events.to_csv(out / "events.csv", index=False, encoding="utf-8")
    for name, df in [("skipped_addresses.csv", skipped_addresses),
                     ("skipped_court_cases.csv", skipped_courts),
                     ("courts_to_add.csv", to_add)]:
        if len(df):
            df.to_csv(out / name, index=False, encoding="utf-8")
        elif (out / name).exists():
            (out / name).unlink()  # don't leave a stale list from an earlier run

    dates = pd.to_datetime(events["date"], format="%m/%d/%Y")
    print(f"\nwrote {len(events):,} events -> {out / 'events.csv'}")
    print(events["association1"].value_counts().to_string())
    print(f"dates run from {dates.min():%d.%m.%Y} to {dates.max():%d.%m.%Y}")
    if len(to_add):
        print(f"\n! fill in {out / 'courts_to_add.csv'}, copy its rows into {args.court_table.name}, and run again")


if __name__ == "__main__":
    main()
