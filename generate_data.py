#!/usr/bin/env python3
"""
Generate dummy measurement data for the poster demo.

Physical context (electrical-steel BH-curve identification with cutting-edge effect):
  * BHdata/omega{1..4}.csv  -- local anhysteretic magnetization curves B(H) for the
                               four subdomains Omega_1..Omega_4. Omega_1 sits closest to
                               the cutting edge (degraded material -> lower permeability),
                               Omega_4 is furthest away (best material).
  * BiHidata.csv            -- measured *internal* field/flux (H_i, B_i) traced over one
                               excitation period -> a hysteresis loop.
  * Bodata.csv              -- flux density B_o measured *outside* the sample by the Hall
                               sensor array, over one excitation period (a waveform).

The numbers are physically plausible but entirely synthetic.
"""
import math
import os

MU0 = 4.0e-7 * math.pi  # vacuum permeability [T*m/A]

HERE = os.path.dirname(os.path.abspath(__file__))


def anhysteretic(H, Bsat, mu_r):
    """Saturating single-valued magnetization curve."""
    return Bsat * math.tanh(MU0 * mu_r * H / Bsat) + MU0 * H


def write_csv(path, header, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True) if os.path.dirname(path) else None
    with open(path, "w") as f:
        f.write(",".join(header) + "\n")
        for r in rows:
            f.write(",".join(f"{v:.6g}" for v in r) + "\n")
    print(f"wrote {path} ({len(rows)} rows)")


def gen_bh_curves():
    # (Bsat [T], mu_r [-]) per subdomain -- degradation grows toward the cutting edge.
    params = {
        1: (1.74, 1800),   # closest to the cutting edge -> most degraded
        2: (1.80, 3200),
        3: (1.83, 5000),
        4: (1.86, 7200),   # furthest from the edge -> best material
    }
    n = 60
    Hmax = 5000.0  # A/m
    for idx, (Bsat, mu_r) in params.items():
        rows = []
        for i in range(n):
            # denser sampling near the knee of the curve
            frac = i / (n - 1)
            H = Hmax * (frac ** 1.6)
            rows.append((H, anhysteretic(H, Bsat, mu_r)))
        write_csv(os.path.join(HERE, "BHdata", f"omega{idx}.csv"), ["H", "B"], rows)


def gen_bihi_loop():
    # Internal measured hysteresis loop over one period.
    Hmax = 900.0   # A/m
    Hc = 90.0      # coercivity-like lag [A/m]
    Bsat = 1.72    # T
    a = 320.0      # shape / saturation scale
    n = 181
    rows = []
    for i in range(n):
        t = 2.0 * math.pi * i / (n - 1)
        H = Hmax * math.sin(t)
        # cos(t) term opens the curve into a closed, periodic hysteresis loop
        B = Bsat * math.tanh((H + Hc * math.cos(t)) / a)
        rows.append((t, H, B))
    write_csv(os.path.join(HERE, "BiHidata.csv"), ["t", "H_i", "B_i"], rows)


def gen_bo_waveform():
    # External flux density measured above the sample (air region, ~no hysteresis),
    # slightly flat-topped due to core saturation (3rd harmonic).
    Bo_max = 1.15  # T
    n = 181
    rows = []
    for i in range(n):
        t = 2.0 * math.pi * i / (n - 1)
        Bo = Bo_max * (math.sin(t) - 0.12 * math.sin(3.0 * t))
        rows.append((t, Bo))
    write_csv(os.path.join(HERE, "Bodata.csv"), ["t", "B_o"], rows)


if __name__ == "__main__":
    gen_bh_curves()
    gen_bihi_loop()
    gen_bo_waveform()
    print("done.")
