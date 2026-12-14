# Operating System Page Replacement & Disk Scheduling Simulator — Website Documentation

## 1. Introduction & Purpose

The **Operating System Page Replacement and Disk Scheduling Simulator** is an interactive single-page web application designed to help students and learners visualize, analyze, and compare how an operating system manages **virtual memory pages** and **disk I/O head movement**.

The website runs as a **static, browser-based application**:
- **Browser engines (`static/js/simulator.js`)**: Validate inputs, execute all operating system algorithms (`FIFO`, `LRU`, `Optimal`, `FCFS`, `SSTF`, `SCAN`), generate seeded workloads, and compute comparative performance summaries without a server.
- **Frontend (HTML + CSS + JavaScript + Chart.js)**: Renders a responsive, theme-aware dashboard and visualizes execution traces through metric cards, interactive charts, and step-by-step tables.
- **Optional backend (Python + Flask)**: The REST API remains available for local use and automated tests; GitHub Pages does not require it.

---

## 2. System Architecture & Request Flow

```text
Browser
  ├── templates/index.html
  ├── static/js/app.js        (UI, charts, forms)
  └── static/js/simulator.js  (validation, algorithms, generators)
          │
          └── static/js/vendor/chart.umd.min.js

Optional local Flask API (app.py) ── simulator/*.py
GitHub Pages workflow ── packages the template and static assets for deployment
```

### How a Simulation Request Works
1. The user enters parameters in the web UI (or clicks a preset or **Generate & Simulate**).
2. `static/js/app.js` passes the form values to `static/js/simulator.js`.
3. The browser engine validates inputs, runs the algorithms and generators, and returns structured traces and summaries. Invalid input is shown in the UI's alert banner.
4. `app.js` updates the metric cards, redraws the Chart.js charts, and populates the step-by-step HTML table.
5. For local API users, `app.py` continues to provide the corresponding Flask endpoints and Python implementations.

### GitHub Pages Deployment

The workflow in `.github/workflows/pages.yml` packages `templates/index.html` and the `static/` assets, then deploys them through GitHub Pages. Set the repository's Pages build source to **GitHub Actions** once in **Settings → Pages**. Algorithm execution and workload generation run in the browser, so the deployed app needs no Python server.

---

## 3. Codebase Structure & File Guide

| File / Folder | Role | Key Components |
| :--- | :--- | :--- |
| `app.py` | Flask entry point & API router | Serves `index.html`, exposes `/api/*` endpoints, handles `400`/`404`/`405` JSON errors, stores `PRESETS`. |
| `simulator/page_replacement.py` | Page replacement engine | `simulate_fifo`, `simulate_lru`, `simulate_optimal`, `frame_sweep_comparison` (frames `1–8` + Belady detection), `compare_page_algorithms`. |
| `simulator/disk_scheduling.py` | Disk scheduling engine | `simulate_fcfs`, `simulate_sstf`, `simulate_scan`, `compare_disk_algorithms`. |
| `simulator/input_generator.py` | Random workload generators | `generate_page_reference` (seeded, working-set locality %), `generate_disk_queue` (seeded, cylinder range). |
| `simulator/validators.py` | Input parsing & bounds checks | `ValidationError`, `parse_integer_sequence`, `parse_int_param`, `parse_optional_seed`, `validate_scan_direction`. |
| `templates/index.html` | Single-page HTML layout | Sticky header, two accessible tab panels (`panel-page`, `panel-disk`), forms, metric cards, chart canvases, and step tables. |
| `static/css/styles.css` | Styling & theme system | CSS custom properties for `light` and `dark` themes, responsive grids, color-coded algorithm accents, and hit/fault/replaced cell badges. |
| `static/js/app.js` | Interactive client logic | Tab switching, theme persistence, browser-engine calls, Chart.js chart lifecycle management, and dynamic table rendering. |
| `static/js/simulator.js` | Browser simulation engine | Input validation, FIFO/LRU/Optimal, FCFS/SSTF/SCAN, seeded workload generators, and comparison summaries for static hosting. |
| `static/js/vendor/chart.umd.min.js` | Bundled charting library | Local copy of Chart.js v4.4.7 so graphs render completely offline. |
| `.github/workflows/pages.yml` | GitHub Pages deployment | Builds the static artifact and deploys it on pushes to `main`. |
| `tests/` | Automated test suite | `test_page_replacement.py`, `test_disk_scheduling.py`, `test_input_generator.py`, `test_api.py` (20 `pytest` cases). |

---

## 4. Website Walkthrough (User Interface Guide)

### 4.1 Header, Tabs & Theme Toggle
- **Navigation Tabs**: Located in the top bar to switch smoothly between **Page Replacement** and **Disk Scheduling** without reloading the page.
- **Light / Dark Mode Toggle**: Switches CSS theme tokens (`[data-theme="light"]` / `[data-theme="dark"]`), persists the preference in `localStorage` under `os_sim_theme`, and automatically re-renders active Chart.js axes, legends, and gridlines for high contrast.

---

### 4.2 Tab 1: Page Replacement Simulator

1. **Page Reference Configuration Card**:
   - **Reference String**: Accepts space-, comma-, or semicolon-separated non-negative integers (`0–999`, up to `200` items).
   - **Memory Frames**: Stepper input from `1` to `12` frames (default `3`).
   - **Preset Buttons**:
     - **Textbook Example**: Loads `7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1` with `3` frames.
     - **Belady's Anomaly Demo**: Loads `1 2 3 4 1 2 5 1 2 3 4 5` with `4` frames.
     - **Reset**: Restores default textbook inputs and generator settings.

2. **Random Workload Generator Card**:
   - **Seed (optional)**: Integer seed for reproducible reference strings; auto-selected and shown back if omitted.
   - **Length (`1–200`)** and **Page Range (`1–50`)**: Controls total references and distinct page IDs (`0 .. page_range - 1`).
   - **Locality (`0%–100%`)**: Controls how often consecutive references stay inside an active working-set window versus jumping randomly across the full range.

3. **Summary & Belady's Anomaly Banners**:
   - **Performance Summary Banner**: Explains which algorithm achieved the fewest page faults and why (Optimal as theoretical lower bound, LRU leveraging temporal locality, FIFO ignoring recency).
   - **Belady's Anomaly Alert**: Automatically appears whenever the `1–8` frame sweep detects FIFO faults increasing as frame count increases, with a quick button to toggle between the two frame counts (e.g., `3` vs `4` frames).

4. **Color-Coded Algorithm Metric Cards**:
   - **FIFO (Amber)**, **LRU (Indigo)**, and **Optimal (Emerald)**.
   - Displays **Page Faults**, **Page Hits**, **Fault Ratio**, **Hit Ratio**, and a **Best** badge on the winning card(s).

5. **Interactive Charts**:
   - **Page Faults vs. Hits Comparison (Bar Chart)**: Side-by-side comparison for the selected frame count.
   - **Frame Sensitivity Analysis (Line Chart, 1–8 Frames)**: Plots page faults across 1 through 8 frames for all three algorithms, making Belady's anomaly spikes visually obvious.

6. **Step-by-Step Memory Frame Execution Table**:
   - Switch between **FIFO**, **LRU**, and **Optimal** traces.
   - Color legend:
     - **Green (`Page Hit`)**: Requested page is already in memory; frame slot highlighted.
     - **Red (`Page Fault - Empty Frame`)**: Page fault loaded into an unoccupied slot.
     - **Purple (`Page Fault - Replaced`)**: Memory was full; shows both the replaced slot and the evicted page number in the **Evicted / Action** column.

---

### 4.3 Tab 2: Disk Scheduling Simulator

1. **Disk I/O Queue Configuration Card**:
   - **Disk Request Queue**: Space- or comma-separated cylinder numbers within `0 .. max_cylinder` (up to `100` requests).
   - **Initial Head Position**: Starting track of the disk arm (`0 .. max_cylinder`).
   - **Max Cylinder**: Upper disk track boundary (`10–9999`, default `199` for a `0–199` disk).
   - **SCAN Initial Direction**: Choose **Upward (Toward Max Cylinder)** or **Downward (Toward Cylinder 0)**.
   - **Textbook Example / Reset**: Loads `98 183 37 122 14 124 65 67`, head `53`, max `199`, direction `up`.

2. **Random Disk Queue Generator Card**:
   - Generates a uniform random queue of cylinder requests with optional **Seed** and optional **Head Override**.

3. **Performance Summary & Algorithm Cards**:
   - **FCFS (Amber)**, **SSTF (Emerald)**, and **SCAN (Indigo)**.
   - Each card displays **Total Seek Distance (cylinders)**, **Average Seek Distance** (`total_seek_distance / request_count`), the full **Servicing Sequence**, and a **Lowest Seek** badge on the winner.

4. **Interactive Charts**:
   - **Disk Head Movement Trajectory (Line Chart)**: Plots cylinder track (`0 .. max_cylinder`) horizontally against step progression top-to-bottom (`Step 0, 1, 2, ...`). Users can toggle between **Compare All** (overlaid trajectories) or individual **FCFS**, **SSTF**, and **SCAN** views.
   - **Total Seek Distance Comparison (Bar Chart)**: Highlights the optimal algorithm with `★ Best` and a stronger border.

5. **Step-by-Step Head Movement Table**:
   - Switch between **FCFS**, **SSTF**, and **SCAN** traces.
   - Displays **Step**, **Current Position**, **Next Position** (marking SCAN's end-of-disk turnaround with a **Boundary** badge), **Movement Distance `|Δ|`**, and **Cumulative Seek Distance**.

---

## 5. Algorithms & Validated Textbook Examples

### Page Replacement Algorithms
- **FIFO (First-In First-Out)**: Replaces the oldest loaded page in memory. Simple queue behavior, but ignores frequency/recency and is vulnerable to Belady's anomaly.
- **LRU (Least Recently Used)**: Tracks the last step each frame slot was accessed and evicts the page unused for the longest time.
- **Optimal (Belady's MIN)**: Looks ahead in the reference string and evicts the page needed farthest in the future (breaking ties among never-used-again pages by earliest load time).

**Textbook Validation (`7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1`, 3 frames)**:
- **FIFO**: `15` page faults (`5` hits)
- **LRU**: `12` page faults (`8` hits)
- **Optimal**: `9` page faults (`11` hits)

**Belady's Anomaly Validation (`1 2 3 4 1 2 5 1 2 3 4 5`)**:
- **FIFO with 3 frames**: `9` page faults
- **FIFO with 4 frames**: `10` page faults (more frames caused more faults)

### Disk Scheduling Algorithms
- **FCFS (First-Come First-Served)**: Services requests in arrival order. Fair, but causes large arm swings.
- **SSTF (Shortest Seek Time First)**: Greedily picks the pending track with minimum `|request - current_head|`.
- **SCAN (Elevator)**: Sweeps in the chosen direction servicing all tracks along the way, travels to the disk boundary (`max_cylinder` or `0`) if requests exist on the opposite side, and reverses.

**Textbook Validation (`98 183 37 122 14 124 65 67`, Head = `53`, Range `0–199`, SCAN = `up`)**:
- **FCFS**: `640` cylinders (`53 → 98 → 183 → 37 → 122 → 14 → 124 → 65 → 67`)
- **SSTF**: `236` cylinders (`53 → 65 → 67 → 37 → 14 → 98 → 122 → 124 → 183`)
- **SCAN**: `331` cylinders (`53 → 65 → 67 → 98 → 122 → 124 → 183 → 199 → 37 → 14`)

---

## 6. REST API Reference

| Endpoint | Method | Request Body (JSON) | Response |
| :--- | :--- | :--- | :--- |
| `/` | `GET` | — | Rendered `templates/index.html` dashboard |
| `/api/health` | `GET` | — | `{"status": "ok"}` |
| `/api/presets` | `GET` | — | Built-in textbook and Belady presets |
| `/api/page-replacement/simulate` | `POST` | `{"reference_string": "...", "num_frames": 3}` | Results for FIFO, LRU, Optimal, `frame_sweep` (`1–8`), and `summary` |
| `/api/page-replacement/generate` | `POST` | `{"seed": null, "length": 20, "page_range": 10, "locality": 70}` | Generated `reference_string` and parameters used |
| `/api/disk-scheduling/simulate` | `POST` | `{"request_queue": "...", "initial_head": 53, "max_cylinder": 199, "direction": "up"}` | Results for FCFS, SSTF, SCAN, and `summary` |
| `/api/disk-scheduling/generate` | `POST` | `{"seed": null, "length": 10, "max_cylinder": 199, "initial_head": null}` | Generated `request_queue`, `initial_head`, and `seed` |

---

## 7. Running & Testing Locally

1. **Start the Flask server** (Windows PowerShell, without needing script execution policy changes):
   ```powershell
   .\.venv\Scripts\python.exe app.py
   ```
   Then open `http://127.0.0.1:5000` in your browser.

2. **Run the automated test suite** (`20` unit & API integration tests):
   ```powershell
   .\.venv\Scripts\python.exe -m pytest -v
   ```
