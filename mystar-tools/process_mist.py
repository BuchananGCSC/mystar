"""Build mystar/data/tracks.json from the MIST v1.2 EEP track files.

Usage:
    python3 mystar-tools/process_mist.py /path/to/MIST_v1.2_feh_p0.00_afe_p0.0_vvcrit0.4_EEPS

Source: MIST v1.2, [Fe/H] = 0, [a/Fe] = 0, v/v_crit = 0.4 (rotating, MIST default),
https://mist.science/data/tarballs_v1.2/MIST_v1.2_feh_p0.00_afe_p0.0_vvcrit0.4_EEPS.txz

See mystar/README.md for the stage mapping and conventions.
"""
import json
import math
import os
import sys

import numpy as np

CLASS_MASSES = [0.8, 1.2, 1.4, 1.7, 2, 3, 4, 5, 6, 7, 11, 12.5, 17, 18, 26, 30, 50, 60]
EXAMPLE_MASS = 15
MASSES = sorted(CLASS_MASSES + [EXAMPLE_MASS])

# Primary EEPs (Dotter 2016), as 1-based row numbers in the .track.eep files.
ZAMS, IAMS, TAMS, RGBTIP, ZACHEB, TACHEB = 202, 353, 454, 605, 631, 707

# Stages: (letter, neutral name, start EEP, end EEP). See README for the mapping.
STAGES = [
    ("A", "Hydrogen fusion in the core", ZAMS, TAMS),
    ("B", "Hydrogen fusion in a shell around the core", TAMS, RGBTIP),
    ("C", "Helium fusion in the core", RGBTIP, TACHEB),
    ("D", "Later stages, to the end of the model", TACHEB, None),
]

# Typed-mass grid: every MIST grid track in this range (M_sun), thinned for size.
GRID_MIN, GRID_MAX = 0.8, 300
THIN_DEX = 0.02  # (about 5%) drop track points that move less than this in both log L and log Teff

COLS = ["star_age", "log_L", "log_Teff", "log_R", "star_mass"]


def fname(mass):
    return f"{int(round(mass * 100)):05d}M.track.eep"


def read_track(path):
    """Return dict of column arrays (log_age instead of star_age) and N rows."""
    with open(path) as f:
        lines = f.readlines()
    header = None
    for line in lines:
        if line.startswith("#") and "star_age" in line:
            header = line[1:].split()
    data = np.loadtxt(path, comments="#")
    out = {c: data[:, header.index(c)] for c in COLS}
    out["log_age"] = np.log10(out.pop("star_age"))
    out["star_mass"] = out["star_mass"]
    return out


def load_mass(track_dir, mass):
    """Grid track, or EEP-by-EEP interpolation (linear in log mass) between neighbours."""
    path = os.path.join(track_dir, fname(mass))
    if os.path.exists(path):
        return read_track(path), None
    grid = sorted(
        int(f[:5]) / 100 for f in os.listdir(track_dir) if f.endswith(".track.eep")
    )
    lo = max(m for m in grid if m < mass)
    hi = min(m for m in grid if m > mass)
    a = read_track(os.path.join(track_dir, fname(lo)))
    b = read_track(os.path.join(track_dir, fname(hi)))
    n = min(len(a["log_age"]), len(b["log_age"]))
    w = (math.log10(mass) - math.log10(lo)) / (math.log10(hi) - math.log10(lo))
    out = {k: (1 - w) * a[k][:n] + w * b[k][:n] for k in a}
    return out, {"between": [lo, hi], "weight_hi": round(w, 4)}


def at_eep(t, eep):
    i = eep - 1
    return {
        "age": 10 ** t["log_age"][i],
        "L": 10 ** t["log_L"][i],
        "T": 10 ** t["log_Teff"][i],
    }


def sig(x, n=4):
    return float(f"{x:.{n}g}")


def record(t, m, interp, full=True):
    """One star's summary. full=False keeps a thinned track ([age, L, Teff] only) for the typed-mass grid."""
    n = len(t["log_age"])  # last EEP reached
    # Main sequence values: L and Teff at the age midway between ZAMS and TAMS.
    a0, a1 = 10 ** t["log_age"][ZAMS - 1], 10 ** t["log_age"][TAMS - 1]
    mid = 0.5 * (a0 + a1)
    seg = slice(ZAMS - 1, TAMS)
    ages = 10 ** t["log_age"][seg]
    msL = 10 ** np.interp(mid, ages, t["log_L"][seg])
    msT = 10 ** np.interp(mid, ages, t["log_Teff"][seg])
    stages = []
    for letter, name, s, e in STAGES:
        if s > n:
            break
        end_eep = n if (e is None or e > n) else e
        start, end = at_eep(t, s), at_eep(t, end_eep)
        stages.append({
            "letter": letter,
            "name": name,
            "startEEP": s,
            "endEEP": end_eep,
            "endOfModel": end_eep == n,
            "start": {k: sig(v) for k, v in start.items()},
            "end": {k: sig(v) for k, v in end.items()},
        })
        if end_eep == n:
            break
    pts = []
    last = None
    keep_always = {ZAMS - 1, TAMS - 1, RGBTIP - 1, TACHEB - 1, n - 1}
    for i in range(ZAMS - 1, n):
        if not full and last is not None and i not in keep_always:
            dl = abs(t["log_L"][i] - t["log_L"][last])
            dt = abs(t["log_Teff"][i] - t["log_Teff"][last])
            if max(dl, dt) < THIN_DEX:
                continue
        last = i
        row = [sig(10 ** t["log_age"][i], 5), sig(10 ** t["log_L"][i]), sig(10 ** t["log_Teff"][i])]
        if full:
            row += [sig(10 ** t["log_R"][i]), sig(t["star_mass"][i])]
        pts.append(row)
    rec = {
        "mass": m,
        "label": f"{m:g} (worked example)" if m == EXAMPLE_MASS else f"{m:g}",
        "interpolated": interp,
        "lastEEP": n,
        "ms": {"L": sig(msL), "T": sig(msT), "lifetime": sig(a1), "midAge": sig(mid)},
        "stages": stages,
        "points": pts,  # full: [age yr, L Lsun, Teff K, R Rsun, M Msun]; grid: [age, L, Teff]
    }
    return rec


def build(track_dir):
    stars = []
    for m in MASSES:
        t, interp = load_mass(track_dir, m)
        stars.append(record(t, m, interp))
    return {
        "source": "MIST v1.2 EEP tracks, [Fe/H]=0, [a/Fe]=0, v/vcrit=0.4",
        "columns": ["age_yr", "L_Lsun", "Teff_K", "R_Rsun", "M_Msun"],
        "stars": stars,
    }


def grid_masses(track_dir):
    return sorted(int(f[:5]) / 100 for f in os.listdir(track_dir) if f.endswith(".track.eep")
                  and GRID_MIN <= int(f[:5]) / 100 <= GRID_MAX)


def build_grid(track_dir):
    stars = []
    for m in grid_masses(track_dir):
        rec = record(read_track(os.path.join(track_dir, fname(m))), m, None, full=False)
        rec["label"] = f"{m:g}"
        stars.append(rec)
    return {"source": "MIST v1.2 EEP tracks, [Fe/H]=0, [a/Fe]=0, v/vcrit=0.4 (grid tracks, thinned)",
            "columns": ["age_yr", "L_Lsun", "Teff_K"], "range": [GRID_MIN, GRID_MAX], "stars": stars}


def write_js(obj, name, var):
    here = os.path.dirname(os.path.abspath(__file__))
    dest = os.path.join(here, "..", "mystar", "data", name)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, "w") as f:
        f.write("// Generated by mystar-tools/process_mist.py. Do not edit.\n")
        f.write(f"window.{var} = ")
        json.dump(obj, f, separators=(",", ":"))
        f.write(";\n")
    print("wrote", os.path.normpath(dest), os.path.getsize(dest), "bytes")


if __name__ == "__main__":
    out = build(sys.argv[1])
    write_js(out, "tracks.js", "MYSTAR_DATA")
    grid = build_grid(sys.argv[1])
    write_js(grid, "grid.js", "MYSTAR_GRID")
    print(len(grid["stars"]), "grid tracks,", sum(len(s["points"]) for s in grid["stars"]), "points")
    for s in out["stars"]:
        print(s["label"], s["lastEEP"], s["ms"], [st["letter"] for st in s["stages"]])
