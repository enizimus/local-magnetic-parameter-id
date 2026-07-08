# BH-Curve Identification — Interactive Demo

An interactive web app demonstrating the measurement pipeline for cutting-edge
BH-curve identification of electrical steel. It has five stages shown as tabs at
the top of the page:

1. **Cutting Effects** — fully interactive (see below)
2. **FEM Simulation** — fully interactive (see below)
3. **Bo to Bi** — blank placeholder (to be filled in later)
4. **Bi to Hi** — blank placeholder (to be filled in later)
5. **Parameter Identification** — blank placeholder (to be filled in later)

Click a tab to switch stages.

## Cutting Effects stage

Recreates the material-degradation profile as an interactive widget:

- **Material strip** with a jagged cut edge on the left. Its colour reddens with
  local damage — controlled by both δ and γ.
- **Drag the δ marker** (the handle on top of the material) to set the
  damaged-zone depth; the curve below and the strip colouring update live. Two
  presets (*Punching* ≈ 750 µm, *Spark erosion* ≈ 200 µm) are also provided, plus
  a δ slider for fine control.
- **γ slider** sets the edge factor, i.e. where the curve starts
  (μ_edge = μ_bulk · γ).
- **Hover the material** to locate that position on the μ_r(x) curve below (a
  linked indicator shows the x-coordinate and permeability).

The model is μ_r(x) = μ_bulk · (1 − (1 − γ)·e^(−x/δ)) with μ_bulk = 8000.

## FEM Simulation stage

Recreates the reference figure as an interactive SVG. Hover (or keyboard-focus)
any of these to plot the associated data in the panel on the right:

- **Ω₁–Ω₄ subdomains** (right half of the sample bar) → local **BH curve**
  from `BHdata/omega{1..4}.csv`
- **Bₒ sensor points** (dots in the Hall-sensor array above the sample) →
  external flux waveform from `Bodata.csv`
- **Bᵢ, Hᵢ points** (dots inside the sample cells) → internal hysteresis loop
  from `BiHidata.csv`

## Requirements

- Any modern web browser.
- A way to serve the folder over HTTP. The app loads the `.csv` files with
  `fetch()` and uses JavaScript ES modules, both of which browsers block when a
  page is opened directly via `file://`. Any static file server works; two
  common options are shown below (both are already available on this machine).

## Run it

From the project directory (`poster_demo/`):

### Option A — Python (built-in)

```bash
python3 -m http.server 8000
```

### Option B — Node

```bash
npx --yes http-server -p 8000 -c-1
```

Then open:

```
http://localhost:8000/
```

Press `Ctrl+C` in the terminal to stop the server.

## Regenerating the sample data

All measurement data is synthetic. To regenerate it:

```bash
python3 generate_data.py
```

This rewrites `BHdata/omega{1..4}.csv`, `BiHidata.csv`, and `Bodata.csv`.

## Project layout

```
poster_demo/
├── index.html            # page shell
├── css/style.css         # styling
├── js/
│   ├── app.js            # stage tabs + view router
│   ├── cuttingView.js    # interactive Cutting Effects widget
│   ├── femView.js        # interactive FEM figure + hover wiring
│   ├── chart.js          # dependency-free SVG line-chart renderer
│   └── dataLoader.js     # CSV fetch + parse (cached)
├── BHdata/omega1..4.csv  # local BH curves per subdomain
├── BiHidata.csv          # internal B_i / H_i hysteresis loop
├── Bodata.csv            # external B_o waveform
└── generate_data.py      # regenerates all of the above
```

No build step and no third-party dependencies — it is plain HTML/CSS/JS.
