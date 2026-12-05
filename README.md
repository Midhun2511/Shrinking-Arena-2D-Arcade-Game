# Shrinking Arena — Phase 1: Project Setup & Game Foundation

This is Phase 1 of **Shrinking Arena**, a 2D HTML5 Canvas arcade game built with clean, beginner-friendly HTML, CSS, and vanilla JavaScript.

## Folder Structure

```text
2D game 2/
├── index.html          # Main HTML page with the 900x600 canvas element
├── style.css           # Dark arcade layout & responsive canvas sizing
├── script.js           # Game initialization, dark background, arena, and player sprite
├── README.md           # Project guide and instructions
└── assets/             # Organized folders for future sprites and audio
    ├── sprites/
    └── audio/
```

## How to Run (Chrome & Edge)

### Option 1: Double-click `index.html` (Quickest)
1. Open the project folder (`2D game 2`).
2. Double-click `index.html`, or right-click `index.html` -> **Open with** -> **Google Chrome** or **Microsoft Edge**.

### Option 2: Run with a Local Server (Recommended for future phases)
Open a terminal inside the project folder and run:
```bash
python -m http.server 8000
```
Then open `http://localhost:8000` in **Google Chrome** or **Microsoft Edge**.

## Phase 1 Scope
- Responsive `900x600` (`3:2`) single-screen HTML5 Canvas
- Dark arcade background with subtle grid
- Centered `680x440` rectangular arena
- Centered `32x32` blue player placeholder sprite
- Clean initialization system and `requestAnimationFrame` loop ready for Phase 2
