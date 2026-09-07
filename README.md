# 🖼️ Adaptive Seam Carving using Dynamic Programming

---

## 🏛️ Core Component Architecture

The system is decoupled into four distinct, modular architectural layers to maintain separation of concerns between mathematical computation, execution orchestration, and visual diagnostics:

```mermaid
graph TD
    subgraph UI_Layer ["1. Ingestion & CLI Interface (run.py)"]
        CLI["User Terminal / CLI Options"] --> Args["Argument Parser & Path Resolver"]
        Args --> ImgRead["Image Ingestion (OpenCV BGR Matrix)"]
    end

    subgraph Core_DP ["2. Dynamic Programming Algorithmic Core (daa_core.py)"]
        ImgRead --> V_Energy["Vertical Energy Map<br/><code>compute_energy()</code><br/>Sobel Gradients: ∇I = √(Gx² + Gy²)"]
        ImgRead --> H_Rot["90° CW Matrix Rotation<br/><code>cv2.rotate()</code>"]
        H_Rot --> H_Energy["Horizontal Energy Map<br/><code>compute_energy()</code>"]

        V_Energy --> DP_V["Cumulative Cost Matrix M_v<br/><code>compute_dp_table()</code><br/>M[i,j] = e[i,j] + min(Parents)"]
        H_Energy --> DP_H["Cumulative Cost Matrix M_h<br/><code>compute_dp_table()</code>"]

        DP_V --> BT_V["Backtrack Seam Path S_v<br/><code>backtrack_seam()</code><br/>Argmin Traversal"]
        DP_H --> BT_H["Backtrack Seam Path S_h<br/><code>backtrack_seam()</code><br/>Argmin Traversal"]

        BT_V --> Adaptive["Adaptive Direction Arbiter<br/><code>find_optimal_seam()</code><br/>Evaluate min(Cost_V, Cost_H)"]
        BT_H --> Adaptive

        Adaptive -->|Cost_V ≤ Cost_H| RemoveV["Column Slicing<br/><code>remove_seam()</code><br/>Vectorized 3D Boolean Mask"]
        Adaptive -->|Cost_H < Cost_V| RemoveH["Row Slicing via Inverse 90° CCW<br/><code>remove_seam()</code> + cv2.rotate()"]
    end

    subgraph Orchestrator ["3. Pipeline Orchestrator (seam_carving.py)"]
        RemoveV --> StepEval{"Step < Target Seams?"}
        RemoveH --> StepEval
        StepEval -->|Next Iteration| Core_DP
        StepEval -->|Complete| FinalOut["Persist Final Retargeted Image<br/><code>10_final_result.png</code>"]
    end

    subgraph Analytics ["4. Diagnostic & Visualization Engine (visualizer.py)"]
        StepEval -.->|"Interval Checkpoints"| MultiPanel["6-Panel Step Decomposition"]
        StepEval -.-> Profiling["Step-Level Timing & Direction Logs"]
        FinalOut --> Strips["Progressive Summary Strips"]
        FinalOut --> Comp["Seam Carving vs. Naive Scaling"]
        FinalOut --> Plots["Empirical Time Complexity & Direction Distribution"]
        FinalOut --> GIF["Automated GIF Render Engine"]
    end
```

### Module Responsibilities

| Module | Scope | Primary Technical Responsibility |
| :--- | :--- | :--- |
| **`daa_core.py`** | Algorithmic Core | Pure dynamic programming formulation: Sobel filter gradient extraction, DP cumulative cost matrix accumulation, bottom-up argmin backtracking, and boolean tensor seam removal. |
| **`seam_carving.py`** | Execution Pipeline | State management, dual-axis geometric coordinate transformations (90° CW/CCW rotation reuse), performance telemetry logging, and checkpoint orchestration. |
| **`visualizer.py`** | Diagnostic Suite | Dark-themed visualization pipeline, heatmap colormaps (`ENERGY_CMAP`, `DP_CMAP`), numerical matrix annotations, comparison plots, and animated GIF compilation. |
| **`run.py`** | CLI Interface | Entry point handling command-line arguments, automatic fallback defaults, path verification, and execution triggering. |

---

## 📂 Repository Structure

```text
Adaptive-Seam-Carving/
│
├── samples/                         # Diverse test benchmarks
│   ├── beach.jpg                    # Wide landscape with focal horizon
│   ├── boat.png                     # High-contrast aquatic foreground
│   ├── building.png                 # Architectural vertical lines
│   ├── iffel.jpg                    # Landmark focal subject
│   ├── input.jpg                    # Default benchmark image
│   └── whale.jpg                    # Fluid background with prominent focal wildlife
│
├── daa_core.py                      # Pure DP mathematical engine (Sobel, DP Table, Backtrack, Mask)
├── seam_carving.py                  # Execution pipeline, dual-axis controller, checkpointing
├── visualizer.py                    # Dark-mode analytics, animated GIF synthesis, diagnostic figures
├── run.py                           # Production CLI entry point with input sanitization
├── Adaptive_Seam_Carving_Report.pdf # Comprehensive Project & Research Report (PDF)
└── README.md                        # Technical documentation & architectural specification
```

---

## 🚀 Getting Started

### 1. Prerequisites & Environment Setup
Ensure you have Python 3.8+ installed. Clone this repository and navigate to the project directory:

```bash
git clone https://github.com/your-username/Adaptive-Seam-Carving-using-Dynamic-Programming.git
cd Adaptive-Seam-Carving-using-Dynamic-Programming
```

Install the required computer vision and scientific computing libraries:
```bash
pip install opencv-python numpy matplotlib pillow
```

### 2. Execution & CLI Options

Run with default parameters (`input.jpg`, 50 seams):
```bash
python run.py
```

Process a specific image with a custom seam budget:
```bash
python run.py samples/beach.jpg 80
```

Specify any target resolution reduction:
```bash
python run.py samples/boat.png 120
```

---

## 📊 Diagnostic Visual Artifacts

Every run automatically populates an `./output/` directory with a 10-stage diagnostic report:

| Artifact | Filename | Description |
| :---: | :--- | :--- |
| **01** | `1_energy_map.png` | Sobel gradient magnitude heatmap displaying pixel saliency distribution. |
| **02** | `2_dp_table.png` | Cumulative energy cost surface overlaid with the optimal least-energy path. |
| **03** | `3_dp_annotated.png` | High-magnification diagnostic grid rendering numeric cell values and choices. |
| **04** | `4_seam_highlighted.png` | Ground-truth image overlay illustrating the primary targeted seam. |
| **05** | `step_XXXX.png` | 6-panel comprehensive telemetry sheet generated at regular intervals. |
| **06** | `5_summary_strip.png` | Multi-stage progressive thumbnail filmstrip tracking image reduction. |
| **07** | `6_comparison.png` | Direct side-by-side evaluation: Original vs. Naive Scaling vs. Seam Carving. |
| **08** | `7_animation.gif` | High-framerate animated visualization capturing continuous seam removal. |
| **09** | `8_direction_log.png` | Chronological step timeline & pie distribution tracking Vertical vs. Horizontal decisions. |
| **10** | `9_time_complexity.png` | Mathematical model validation plotting theoretical bounds vs. empirical runtime. |
| **11** | `10_final_result.png` | High-fidelity retargeted image ready for deployment or export. |

---

## 🖼️ Visual Showcase & Comparisons

### 1. Step Panel Telemetry & Diagnostic Decomposition
The engine visualizes each stage of the dynamic programming process in real time:

<p align="center">
  <img src="https://github.com/user-attachments/assets/8d65f4d6-eea6-489a-b9c4-bbed73bb7633" alt="Step Panel Breakdown" width="90%" />
</p>

### 2. Seam Carving vs. Naive Resizing
Unlike traditional interpolation which squashes structural subjects, adaptive seam carving preserves aspect ratios of focal objects:

<p align="center">
  <img src="https://github.com/user-attachments/assets/9b782dcc-c095-4f89-bc65-55c1809f7d9f" alt="Comparison: Original vs Seam Carved vs Naive Scaling" width="95%" />
</p>

### 3. Empirical Performance & Algorithmic Validation
Measured step times validate the theoretical $\mathcal{O}(H \cdot W)$ polynomial progression:

<p align="center">
  <img src="https://github.com/user-attachments/assets/021b6258-79b4-4aef-975f-a9656cbbc8c4" alt="Time Complexity Analysis" width="90%" />
</p>

---

## 📄 Technical Report & Project Status

> [!NOTE]
> **Research & Publication Notice:**  
> This project represents an in-depth, dedicated algorithmic research and engineering undertaking exploring dynamic programming optimizations and multi-directional content-aware retargeting. While **not formally published in an academic journal or conference**, it was pursued with rigorous academic methodology, exhaustive empirical complexity analysis, and production-standard software engineering.

* 📑 **Full Project Report (PDF)**: [Download / View Technical Report (`Adaptive_Seam_Carving_Report.pdf`)](./Adaptive_Seam_Carving_Report.pdf)

---

## 👤 Author & Acknowledgments

* **Aditya**
* **Akshat Wadagbalkar**
* Based on the foundational work *“Seam Carving for Content-Aware Image Resizing”* by Shai Avidan and Ariel Shamir (SIGGRAPH 2007).
