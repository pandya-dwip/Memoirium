# components/atmosphere

| File | Milestone | Role |
| --- | --- | --- |
| `DeskEnvironment.tsx` | M2, M4 | Full-screen walnut desk; sets `data-atmosphere` (morning / afternoon / evening / night) from `useAtmosphere`; daylight and candlelight layers under the diary; an `overlay` slot above the shading for the desk tools and lock plate. |
| `Lighting.tsx` | M2, M4 | Day wash, lamplight warmth, night shading, vignette and drifting dust motes. |

Each light layer is always present; only its opacity changes, cross-fading over 3.5 s (instant
with reduced motion). Only the candle flame flickers, and only in the evening and at night.
Styles: `src/styles/atmosphere.css`. Period logic: `src/services/atmosphere/atmosphere.ts`.
