# Stage 24 — bottom bar shrinks while you scroll (Sofascore style)

**What it does:** scroll down and the bottom bar shrinks into a small icons-only pill (labels hide, "+" gets smaller, active page keeps a soft highlight). Scroll up a little, or return to the top, and it expands again. Opening the "+" menu keeps it expanded. Respects "reduce motion".

**Apply:** unzip over the project, run `npm run dev`, open any page at phone width and scroll.
**Tweak:** in `MobileDock.jsx`, the `8` in `dy > 8` / `dy < -8` is how far you must scroll before it reacts; in `phonehome.css`, `.m-bar.compact { left: 16%; right: 16% }` sets how narrow the pill is.
**Files:** `src/components/MobileDock.jsx`, `src/styles/phonehome.css`.
