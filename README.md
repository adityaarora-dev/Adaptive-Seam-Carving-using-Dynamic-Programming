# Adaptive Seam Carving (Enhanced)

## Overview
Content-aware image resizing using Dynamic Programming with an adaptive seam selection mechanism that dynamically chooses the optimal direction.

---

## Key Enhancements
- Introduced adaptive seam direction selection (vertical + horizontal)
- Algorithm evaluates both seam directions and removes the minimum energy path dynamically
- Eliminated fixed-direction limitation
- Enabled terminal-based input for flexible image processing
- Improved visualization robustness

---

## Features
- Dynamic Programming based seam computation
- Adaptive content-aware resizing
- Step-by-step visualization
- Naive vs seam carving comparison

---

## Project Structure
<img width="1057" height="202" alt="image" src="https://github.com/user-attachments/assets/da68d50b-4b4e-47d9-bbbf-49535c388a94" />


## Run
python run.py image.jpg auto

---

## Modes
- auto        → adaptive seam selection (recommended)  
- vertical    → width reduction  
- horizontal  → height reduction  

---

## Author
Aditya
