# Trojan War short — Remotion workspace

## Files
- `SCRIPT.md`: fact notes, sources, and approved narration draft.
- `src/videos/trojan/Trojan.tsx`: original simple 3D scene and 60-second timeline.
- `public/voice.wav`: temporary macOS text-to-speech voice (50.2 seconds).
- `out/trojan-war.mp4`: final 1440×2560, 60-second render with voice muxed in.
- `out/trojan-draft.mp4`: low-resolution draft with voice muxed in.
- `out/trojan-preview.png`, `out/trojan-gate.png`, `out/trojan-ruins.png`: selected frames for preview.

## Run
- `npm install`
- `npm run start`
- `npm run render` (the configured full-resolution render uses 1440×2560 output scaling)

Narration is temporary macOS text-to-speech and is not timed to individual words. The current mp4 has voice only—no original music or designed SFX. Loudness was checked (about -19.6 LUFS before normalization); no full per-frame black/frozen/pop QA has been run. The animation is a minimal original scene, not the skill's full reference-quality pipeline. For the final 60 seconds, narration ends at about 50 seconds and silence fills the remaining video; revise and retime the narration before calling this delivery-ready.
