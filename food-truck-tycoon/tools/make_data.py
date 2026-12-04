#!/usr/bin/env python3
"""Generate the truck's data files (data/*.csv) — deterministic, standard library only.

    python3 tools/make_data.py           # writes data/truck_orders.csv, truck_stops.csv, truck_days.csv

The files are dirty on purpose, in the same five ways as the course's class dataset
(docs/DESIGN.md §7). Running this again gives byte-identical files. After changing it, run
node tools/build_data.js (FTT.DATA for the game) and node tools/render_outputs.js.
"""

import csv
import io
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(os.path.dirname(HERE), "data")

STOPS = ["station", "market", "campus", "office", "park"]        # the order the file is written in
ITEMS = ["burger", "falafel", "noodles", "taco"]
DEALS = ["none", "sauce", "combo"]
SPICES = ["mild", "medium", "hot"]

# The nine spellings of the three deals, and how many orders use each (100 per deal).
SPELLINGS = {
    "none": [("none", 46), ("None", 22), (" none ", 16), ("NONE", 16)],
    "sauce": [("sauce", 52), ("Sauce", 28), (" sauce", 20)],
    "combo": [("combo", 64), ("Combo ", 36)],
}

ITEM_BASE = {"burger": 11.40, "falafel": 10.10, "noodles": 10.60, "taco": 9.70}
DEAL_LIFT = {"none": 0.00, "sauce": 0.45, "combo": 2.85}
STOP_LIFT = {"station": 0.20, "market": 0.55, "campus": -0.95, "office": 0.95, "park": 0.00}


def balanced(values, n, rng):
    """n values cycling through `values` evenly, then shuffled."""
    out = [values[i % len(values)] for i in range(n)]
    rng.shuffle(out)
    return out


def make_orders(rng):
    rows = []
    for stop in STOPS:
        n = 60
        items = balanced(ITEMS, n, rng)          # 15 each
        deals = balanced(DEALS, n, rng)          # 20 each
        spices = balanced(SPICES, n, rng)        # 20 each
        weeks = sorted(balanced([1, 2, 3, 4], n, rng))   # 15 each, in week order within the stop
        for i in range(n):
            total = ITEM_BASE[items[i]] + DEAL_LIFT[deals[i]] + STOP_LIFT[stop] + rng.gauss(0, 1.9)
            total = round(max(total, 4.5), 2)
            rows.append({"stop": stop, "item": items[i], "deal": deals[i], "week": weeks[i],
                         "order_total": total, "spice": spices[i],
                         "rating": rng.choices([2, 3, 4, 5], weights=[1, 3, 5, 4])[0]})

    # Dirty spellings of `deal`: hand out the counts per deal across that deal's rows.
    for deal, spellings in SPELLINGS.items():
        idx = [i for i, r in enumerate(rows) if r["deal"] == deal]
        labels = [s for s, k in spellings for _ in range(k)]
        rng.shuffle(labels)
        for i, label in zip(idx, labels):
            rows[i]["deal_text"] = label

    # 15 missing totals: 9 at the station (its card reader kept failing), 6 elsewhere.
    station = [i for i, r in enumerate(rows) if r["stop"] == "station"]
    others = [i for i, r in enumerate(rows) if r["stop"] != "station"]
    for i in rng.sample(station, 9) + rng.sample(others, 6):
        rows[i]["order_total"] = None

    # 3 ratings recorded as -1 ("not rated").
    for i in rng.sample(range(len(rows)), 3):
        rows[i]["rating"] = -1
    return rows


def write_csv(path, header, rows):
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n", quoting=csv.QUOTE_MINIMAL)
    w.writerow(header)
    for r in rows:
        w.writerow(r)
    with open(path, "w", encoding="utf-8", newline="") as fh:
        fh.write(buf.getvalue())


def fmt_money(x):
    return "NA" if x is None else "%.2f" % x


def main():
    rng = random.Random(20512)
    os.makedirs(DATA, exist_ok=True)

    orders = make_orders(rng)
    write_csv(os.path.join(DATA, "truck_orders.csv"),
              ["order_id", "stop", "item", "deal", "week_text", "order_total", "rating", "spice"],
              [["TR-%04d" % (i + 1), r["stop"], r["item"], r["deal_text"], "W%02d" % r["week"],
                fmt_money(r["order_total"]), r["rating"], r["spice"]] for i, r in enumerate(orders)])

    stops = [
        ["market", "old town", 35, 260],
        ["campus", "university", 20, 340],
        ["office", "business park", 30, 210],
        ["park", "riverside", 25, 180],
        ["station", "transport hub", 40, 380],
    ]
    write_csv(os.path.join(DATA, "truck_stops.csv"), ["stop", "area", "pitch_fee", "foot_traffic"], stops)

    days = []
    temps = [14.5, 16.0, 19.5, 22.0, 18.0, 13.0, 12.5, 17.5, 21.0, 24.5, 26.0, 23.5, 20.0, 15.5,
             18.5, 22.5, 25.5, 28.0, 30.5, 29.0, 27.0, 24.0, 21.5, 19.0, 16.5, 20.5, 23.0, 26.5]
    for day, temp in enumerate(temps, start=1):
        drinks = round(4.6 * temp - 22 + rng.gauss(0, 7))
        takings = round(560 + 11.5 * temp + rng.gauss(0, 45), 2)
        if day == 20:
            takings = 2465.50          # the street festival
        days.append([day, "%.1f" % temp, drinks, "%.2f" % takings])
    for day in (9, 23):                # the drinks counter jammed
        days[day - 1][2] = "NA"
    write_csv(os.path.join(DATA, "truck_days.csv"), ["day", "temp_c", "drinks_sold", "takings"], days)
    print("Wrote data/truck_orders.csv (%d rows), data/truck_stops.csv (%d rows), data/truck_days.csv (%d rows)"
          % (len(orders), len(stops), len(days)))


if __name__ == "__main__":
    main()
