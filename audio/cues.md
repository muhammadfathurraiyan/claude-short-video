# The Horse That Ended a War - soundtrack cue sheet

All sound is original: synthesized in numpy/scipy by `sfx_gen.py` / `instruments.py`, placed by `sfx.py` / `music.py`, mixed by `mix.py`.
Voice = `voice/voice.wav`, gain only (no EQ, no compression, no pitch).

## Files
| file | content |
|---|---|
| `mix.wav` | final mix, 48 kHz, stereo, 24-bit, 3,361,909 samples = 70.040 s |
| `stem_voice.wav` / `stem_music.wav` / `stem_sfx.wav` | stems at mix gain (they sum to the mix before the master limiter) |

## Master loudness (own BS.1770-4 meter)
- Integrated **-15.0 LUFS**, true peak **-1.2 dBTP**, LRA 1.9 LU, max momentary -11.0 LUFS, max short-term -13.9 LUFS
- Stems: voice -15.2 LUFS, music -25.8 LUFS, sfx -30.9 LUFS (voice gain +6.10 dB, same gain on every stem)
- Master limiter (4x oversampled look-ahead, ceiling -1.2 dBTP): max gain reduction 2.36 dB, active (>0.1 dB) on 3.86 % of samples, >0.5 dB on 1.36 %

ffmpeg ebur128 cross-check:
```
Summary:
  Integrated loudness:
    I:         -15.0 LUFS
    Threshold: -25.3 LUFS
  Loudness range:
    LRA:         1.9 LU
    Threshold: -35.3 LUFS
    LRA low:   -16.2 LUFS
    LRA high:  -14.3 LUFS
  True peak:
    Peak:       -1.2 dBFS
```

## Voice on top: per-section loudness (LUFS, integrated per stem, at mix gain)
bed = music + sfx. margin = voice - bed (integrated over the section). speech median / p10 = median and 10th percentile of the 400 ms momentary margin (voice - bed) over windows centred on spoken words.

| section (shots) | time s | voice | music | sfx | bed | margin LU | speech median LU | speech p10 LU |
|---|---|---|---|---|---|---|---|---|
| hook (1) | 0.00-3.97 | -15.2 | -25.2 | -40.9 | -25.1 | 9.9 | 10.0 | 3.1 |
| aerial (2) | 3.97-8.97 | -14.7 | -24.5 | -34.7 | -24.2 | 9.6 | 9.8 | 6.4 |
| build (3) | 8.97-14.23 | -15.4 | -26.4 | -28.3 | -24.5 | 9.1 | 9.8 | 3.4 |
| sail (4) | 14.23-19.13 | -15.5 | -25.5 | -33.9 | -24.9 | 9.4 | 9.4 | 5.9 |
| caution (5) | 19.13-29.10 | -14.8 | -25.4 | -32.3 | -24.8 | 9.9 | 10.0 | 5.3 |
| drag+cheer (6) | 29.10-34.47 | -14.6 | -25.2 | -28.5 | -24.0 | 9.4 | 9.9 | 5.8 |
| reveal (7) | 34.47-39.27 | -14.8 | -27.2 | -27.1 | -24.7 | 9.9 | 10.4 | 4.8 |
| pour (8) | 39.27-45.67 | -15.8 | -25.8 | -31.1 | -24.9 | 9.1 | 10.1 | 2.9 |
| trust (9) | 45.67-49.83 | -15.3 | -26.3 | -32.9 | -25.5 | 10.1 | 10.1 | 5.9 |
| key (10) | 49.83-55.67 | -15.9 | -26.4 | -34.2 | -25.8 | 9.9 | 9.6 | 6.7 |
| gatein (11) | 55.67-60.70 | -15.3 | -26.8 | -41.6 | -26.6 | 11.4 | 11.5 | 7.0 |
| dig (12) | 60.70-66.20 | -15.3 | -27.3 | -32.1 | -26.3 | 11.0 | 13.2 | 4.4 |
| ending (13) | 66.20-70.04 | -14.6 | -25.1 | -37.6 | -24.9 | 10.3 | 11.7 | 6.6 |

## Music map (original score, Bb major, 120 bpm: quarter note = one footfall on the 2 steps/s grid)
Music target per section, LU under the voice (after a -3 dB speech duck keyed from words.json): hook -10.0, aerial -9.5, build -11.0, sail -10.0, caution -10.5, drag -10.5, reveal -12.0, pour -10.0, trust -11.0, key -10.5, gatein -11.5, dig -12.0, ending -10.5. Applied section gains (dB): hook -8.1, aerial -9.2, build -8.8, sail -10.0, caution -7.6, drag -10.8, reveal -10.6, pour -11.8, trust -10.8, key -12.0, gatein -7.0, dig -5.0, ending -10.5.

Rides (music only, dB): 3.98-4.60 s -3.0, 23.62-24.36 s -2.0, 34.01-34.46 s -4.0, 69.74-70.04 s -3.0 - so quiet sentence-final words stay on top and the music returns in the gaps after them.

| time s | frame | music |
|---|---|---|
| 0.00 | 0 | hook: low Gm drone + ticking glock + snare roll into the flash |
| 4.40 | 132 | Bb button + light clash exactly on the white flash (frame 112) |
| 4.40 | 132 | aerial: warm Bb pad, soft fife theme, tuba roots - the whole plain at peace |
| 8.97 | 269 | build: chugging F7 tuba eighths + drive snare; brass stab + timpani on each hammer blow (9.98/10.53/11.09/12.25) |
| 14.23 | 427 | sail: wonder pad Bb -> Eb, vibes arpeggio (2/s), glock sparkles - the sea, the fleet away |
| 19.13 | 574 | caution: pizzicato bass alone; a lone whistler tries the theme and it droops dead (23.3) |
| 29.10 | 873 | chromatic climb F7 - F#dim7 - Gm - G#dim7, glock ticking 16ths, snare roll |
| 29.10 | 873 | drag: F7 pedal + snare drive crescendo as the ropes take the strain |
| 34.42 | 1033 | DEAD STOP as the trapdoor groans open - silence through the dusk reveal |
| 34.80 | 1044 | dark dusk: Gm pad out of silence, sparse vibes - the soldiers climb out |
| 38.35 | 1150 | gate impact: dark brass stab + timpani, then the music breathes |
| 39.27 | 1178 | the pour: full band theme A3-A6, bouncing tuba octaves = the army's boots through the gate |
| 45.67 | 1370 | trust: warm half-time pad + soft vibes melody - 'the trick is about trust' |
| 49.83 | 1495 | the key: wry music-box melody + pizzicato bass - locking every door, carrying the stranger's key |
| 55.67 | 1670 | gate from within: one held pad chord, two lone music-box notes - air and a choice |
| 60.70 | 1821 | the dig: brushes at a walking pulse, two distant vibes notes - millennia later |
| 66.40 | 1992 | ending: the theme returns wry on music-box + vibes (a fifth down), final Bb chord at 68.8 |

## SFX events
Level convention: every EVENT has a naive level (LU vs the voice stem, as the event's max momentary loudness); applied = naive - 6 dB (standard mix rule) + distance/intensity offsets. BEDS are integrated loudness, not reduced. 'mix LUFS' = the event's max momentary loudness in the final mix (voice stem = -15.2 LUFS integrated). Column sounds also get the camera-distance low-pass and more valley reverb.

| # | time s | frame | cue | what | naive LU | applied LU | mix LUFS | pan |
|---|---|---|---|---|---|---|---|---|
| 1 | 0.000 | 0.0 | amb_plain (bed, integrated) | daytime plain outside Troy: breeze, sparrows, camp flags, faint sea (shots 1-3) | -30 | -30.0 | -45.2 | +0.00 |
| 2 | 1.833 | 55.0 | whoosh_cam | camera push-in on the horse's head | -12 | -18.0 | -33.2 | +0.00 |
| 3 | 3.967 | 119.0 | whoosh_cam | camera cut up to the aerial plain | -12 | -18.0 | -33.2 | +0.00 |
| 4 | 3.967 | 119.0 | whoosh_xfade | crossfade to the aerial plain | -12 | -18.0 | -33.2 | +0.00 |
| 5 | 4.350 | 130.5 | flash_whoosh | reverse swell into the white flash (frame 112) + soft low whoomp | -5 | -11.0 | -26.2 | +0.00 |
| 6 | 8.967 | 269.0 | whoosh_cam | camera cut to the build site | -11 | -17.0 | -32.2 | +0.00 |
| 7 | 9.400 | 282.0 | saw_creak | sawing / plank creaks while the horse takes shape | -10 | -16.0 | -32.1 | -0.49 |
| 8 | 9.890 | 296.7 | hammer_swish | hammer swing | -20 | -26.0 | -41.2 | +0.30 |
| 9 | 9.980 | 299.4 | hammer | hammer blow 1/4 on the great plank: steel 'tink' + timber 'thock' + frame | -5 | -11.0 | -26.2 | +0.30 |
| 10 | 10.440 | 313.2 | hammer_swish | hammer swing | -20 | -26.0 | -41.2 | +0.30 |
| 11 | 10.530 | 315.9 | hammer | hammer blow 2/4 on the great plank: steel 'tink' + timber 'thock' + frame | -5 | -11.0 | -26.2 | +0.30 |
| 12 | 11.000 | 330.0 | hammer_swish | hammer swing | -20 | -26.0 | -41.2 | +0.30 |
| 13 | 11.090 | 332.7 | hammer | hammer blow 3/4 on the great plank: steel 'tink' + timber 'thock' + frame | -5 | -11.0 | -26.2 | +0.30 |
| 14 | 11.367 | 341.0 | whoosh_cam | camera cut closer on the hammer beats | -11 | -17.0 | -32.2 | +0.00 |
| 15 | 11.400 | 342.0 | saw_creak | sawing / plank creaks while the horse takes shape | -10 | -16.0 | -32.1 | +0.32 |
| 16 | 11.600 | 348.0 | build_clatter | tools and offcuts clattering around the build site | -12 | -18.0 | -33.5 | +0.00 |
| 17 | 12.160 | 364.8 | hammer_swish | hammer swing | -20 | -26.0 | -41.2 | +0.30 |
| 18 | 12.250 | 367.5 | hammer | hammer blow 4/4 on the great plank: steel 'tink' + timber 'thock' + frame | -4 | -10.0 | -25.2 | +0.30 |
| 19 | 12.900 | 387.0 | saw_creak | sawing / plank creaks while the horse takes shape | -10 | -16.0 | -32.1 | -0.03 |
| 20 | 13.900 | 417.0 | saw_creak | sawing / plank creaks while the horse takes shape | -10 | -16.0 | -32.1 | -0.20 |
| 21 | 14.033 | 421.0 | amb_sea (bed, integrated) | the shore: waves washing, hull timbers, gulls (shot 4) | -20 | -20.0 | -35.2 | +0.00 |
| 22 | 14.233 | 427.0 | whoosh_cam | camera cut to the finished horse | -11 | -17.0 | -32.2 | +0.00 |
| 23 | 14.233 | 427.0 | whoosh_xfade | crossfade to the finished horse | -12 | -18.0 | -33.2 | +0.00 |
| 24 | 14.900 | 447.0 | ship_groan | a beached hull groaning as the fleet pulls away | -10 | -22.0 | -38.1 | +0.00 |
| 25 | 16.600 | 498.0 | ship_groan | a beached hull groaning as the fleet pulls away | -10 | -24.0 | -40.0 | +0.00 |
| 26 | 16.633 | 499.0 | whoosh_cam | camera cut to the sea and the sails | -11 | -17.0 | -32.2 | +0.00 |
| 27 | 18.100 | 543.0 | ship_groan | a beached hull groaning as the fleet pulls away | -10 | -25.0 | -41.0 | +0.00 |
| 28 | 18.933 | 568.0 | amb_city (bed, integrated) | daytime inside the walls: warm air, sparrows on the roofs (shots 5-6) | -30 | -30.0 | -45.2 | +0.00 |
| 29 | 19.133 | 574.0 | whoosh_cam | camera cut to the swarm | -11 | -17.0 | -32.2 | +0.00 |
| 30 | 19.133 | 574.0 | whoosh_xfade | crossfade to the swarm | -12 | -18.0 | -33.2 | +0.00 |
| 31 | 19.300 | 579.0 | crowd_murmur | Trojans milling around the horse: murmur of ~20 voices, awe (shot 5) | -10 | -16.0 | -31.3 | +0.00 |
| 32 | 19.750 | 592.5 | gasp | 'whoa' / gasps at the horse | -12 | -18.0 | -33.4 | +0.00 |
| 33 | 20.300 | 609.0 | gasp | 'whoa' / gasps at the horse | -12 | -18.0 | -33.4 | +0.00 |
| 34 | 24.867 | 746.0 | whoosh_cam | camera push to the cautious man's face | -11 | -17.0 | -32.2 | +0.00 |
| 35 | 24.900 | 747.0 | cautious_shh (bed, integrated) | the cautious man's warning lands: the murmur hushes for a beat | -22 | -22.0 | -37.2 | +0.00 |
| 36 | 29.100 | 873.0 | whoosh_cam | camera cut to the drag | -11 | -17.0 | -32.2 | +0.00 |
| 37 | 31.033 | 931.0 | drag_rumble | the horse scraping over the ground: slow grainy rumble that follows the pull | -9 | -15.0 | -30.2 | +0.00 |
| 38 | 31.033 | 931.0 | rope_groan | ropes and the great skids take the strain: creak + low rumble, riding the pull | -7 | -13.0 | -28.2 | -0.20 |
| 39 | 32.000 | 960.0 | pull_grunts | the pullers heave together: 'oof' / 'ugh' on the rope beat | -12 | -18.0 | -33.6 | +0.00 |
| 40 | 32.700 | 981.0 | pull_grunts | the pullers heave together: 'oof' / 'ugh' on the rope beat | -12 | -18.0 | -33.7 | +0.00 |
| 41 | 32.833 | 985.0 | whoosh_cam | camera cut inside for the celebration | -11 | -17.0 | -32.2 | +0.00 |
| 42 | 33.300 | 999.0 | pull_grunts | the pullers heave together: 'oof' / 'ugh' on the rope beat | -12 | -18.0 | -33.7 | +0.00 |
| 43 | 33.800 | 1014.0 | pull_grunts | the pullers heave together: 'oof' / 'ugh' on the rope beat | -12 | -18.0 | -33.7 | +0.00 |
| 44 | 33.950 | 1018.5 | crowd_cheer | it is inside: celebration cheers + applause swell (shot 6 ends) | -6 | -12.0 | -27.3 | +0.00 |
| 45 | 34.467 | 1034.0 | amb_dusk (bed, integrated) | golden-dusk calm: soft breeze, faint crickets, a late blackbird (shots 7-8) | -29 | -29.0 | -44.2 | +0.00 |
| 46 | 34.467 | 1034.0 | whoosh_cam | camera cut to the dusk flank | -11 | -17.0 | -32.2 | +0.00 |
| 47 | 34.467 | 1034.0 | whoosh_xfade | crossfade to golden dusk | -12 | -18.0 | -33.2 | +0.00 |
| 48 | 34.800 | 1044.0 | door_groan | the hollow flank's trapdoor swings down: long low wood groan | -7 | -13.0 | -28.2 | -0.30 |
| 49 | 35.200 | 1056.0 | climber | soldier 1/7 drops from the flank onto the ground | -12 | -18.0 | -33.2 | -0.50 |
| 50 | 35.560 | 1066.8 | climber | soldier 2/7 drops from the flank onto the ground | -12 | -18.0 | -33.2 | -0.34 |
| 51 | 35.920 | 1077.6 | climber | soldier 3/7 drops from the flank onto the ground | -12 | -18.0 | -33.2 | -0.18 |
| 52 | 36.280 | 1088.4 | climber | soldier 4/7 drops from the flank onto the ground | -12 | -18.0 | -33.2 | -0.02 |
| 53 | 36.640 | 1099.2 | climber | soldier 5/7 drops from the flank onto the ground | -12 | -18.0 | -33.2 | +0.14 |
| 54 | 36.867 | 1106.0 | whoosh_cam | camera cut wide as the gate opens | -11 | -17.0 | -32.2 | +0.00 |
| 55 | 37.000 | 1110.0 | climber | soldier 6/7 drops from the flank onto the ground | -12 | -18.0 | -33.2 | +0.30 |
| 56 | 37.360 | 1120.8 | climber | soldier 7/7 drops from the flank onto the ground | -12 | -18.0 | -33.2 | +0.46 |
| 57 | 37.800 | 1134.0 | gate_creak | the gate leaves pushed from within: rising timber + hinge strain | -6 | -12.0 | -27.2 | +0.10 |
| 58 | 38.350 | 1150.5 | gate_thud | GATE IMPACT: deep timber boom + iron-hinge clank + dust (kick at 35.45) | -3 | -9.0 | -24.2 | +0.00 |
| 59 | 39.267 | 1178.0 | whoosh_cam | camera cut to the army pouring in | -11 | -17.0 | -32.2 | +0.00 |
| 60 | 41.500 | 1245.0 | pour_step | the army pours in, a rank of boots (cam 17 m) | -8 | -23.6 | -38.8 | +0.00 |
| 61 | 41.567 | 1247.0 | whoosh_cam | camera second pour framing | -11 | -17.0 | -32.2 | +0.00 |
| 62 | 41.600 | 1248.0 | pour_roar | the returning army's war-roar rolling in through the gate | -7 | -13.0 | -28.4 | +0.00 |
| 63 | 42.000 | 1260.0 | pour_step | the army pours in, a rank of boots (cam 15 m) | -8 | -22.9 | -38.2 | +0.00 |
| 64 | 42.500 | 1275.0 | pour_step | the army pours in, a rank of boots (cam 13 m) | -8 | -22.2 | -37.4 | +0.00 |
| 65 | 43.000 | 1290.0 | pour_step | the army pours in, a rank of boots (cam 12 m) | -8 | -21.3 | -36.5 | +0.00 |
| 66 | 43.500 | 1305.0 | pour_step | the army pours in, a rank of boots (cam 10 m) | -8 | -20.3 | -35.5 | +0.00 |
| 67 | 44.000 | 1320.0 | pour_step | the army pours in, a rank of boots (cam 8 m) | -8 | -19.1 | -34.3 | +0.00 |
| 68 | 44.500 | 1335.0 | pour_step | the army pours in, a rank of boots (cam 6 m) | -8 | -17.6 | -32.8 | +0.00 |
| 69 | 45.000 | 1350.0 | pour_step | the army pours in, a rank of boots (cam 5 m) | -8 | -15.6 | -30.8 | +0.00 |
| 70 | 45.467 | 1364.0 | amb_city2 (bed, integrated) | city day air around the trophy: breeze, doves, low voices (shots 9-10) | -30 | -30.0 | -45.2 | +0.00 |
| 71 | 45.500 | 1365.0 | pour_step | the army pours in, a rank of boots (cam 4 m) | -8 | -14.0 | -29.2 | +0.00 |
| 72 | 45.667 | 1370.0 | whoosh_cam | camera cut to the trophy street | -11 | -17.0 | -32.2 | +0.00 |
| 73 | 45.667 | 1370.0 | whoosh_xfade | crossfade to the citizens | -12 | -18.0 | -33.2 | +0.00 |
| 74 | 45.900 | 1377.0 | citizens_murmur | citizens strolling past the trophy: light murmur, a child's hurrah | -11 | -17.0 | -32.3 | +0.00 |
| 75 | 49.833 | 1495.0 | whoosh_cam | camera cut to the key bearer | -11 | -17.0 | -32.2 | +0.00 |
| 76 | 49.900 | 1497.0 | reveal_swell | a soft airy shimmer - 'it looks like a trophy' / the stranger's key | -9 | -15.0 | -32.5 | +0.00 |
| 77 | 52.367 | 1571.0 | whoosh_cam | camera loving push-in on the key | -11 | -17.0 | -32.2 | +0.00 |
| 78 | 52.550 | 1576.5 | reveal_swell | a soft airy shimmer - 'it looks like a trophy' / the stranger's key | -9 | -15.0 | -32.5 | +0.00 |
| 79 | 55.467 | 1664.0 | amb_still (bed, integrated) | the gate from within: still air, a city breathing outside (shot 11) | -32 | -32.0 | -47.2 | +0.00 |
| 80 | 55.667 | 1670.0 | whoosh_cam | camera cut inside the gate | -11 | -17.0 | -32.2 | +0.00 |
| 81 | 59.300 | 1779.0 | gate_echo | a faint echo of that gate creak - someone chooses to open it from within | -12 | -18.0 | -35.6 | -0.20 |
| 82 | 60.500 | 1815.0 | amb_dig (bed, integrated) | the dig site, millennia later: wind over earth, crickets, one distant bird (shots 12-13) | -26 | -26.0 | -41.2 | +0.00 |
| 83 | 60.700 | 1821.0 | whoosh_cam | camera cut to the dig site | -11 | -17.0 | -32.2 | +0.00 |
| 84 | 60.700 | 1821.0 | whoosh_xfade | crossfade to the dig site, millennia later | -12 | -18.0 | -33.2 | +0.00 |
| 85 | 61.300 | 1839.0 | brush_sweep | an archaeologist's brush sweeping soil | -10 | -16.0 | -32.4 | -0.41 |
| 86 | 61.850 | 1855.5 | brush_sweep | an archaeologist's brush sweeping soil | -10 | -16.0 | -32.4 | -0.28 |
| 87 | 62.400 | 1872.0 | brush_sweep | an archaeologist's brush sweeping soil | -10 | -16.0 | -32.4 | +0.01 |
| 88 | 62.400 | 1872.0 | trowel | a trowel scraping soil | -12 | -18.0 | -34.3 | -0.44 |
| 89 | 62.950 | 1888.5 | brush_sweep | an archaeologist's brush sweeping soil | -10 | -16.0 | -32.4 | +0.42 |
| 90 | 63.233 | 1897.0 | whoosh_cam | camera closer over the trenches | -11 | -17.0 | -32.2 | +0.00 |
| 91 | 63.500 | 1905.0 | brush_sweep | an archaeologist's brush sweeping soil | -10 | -16.0 | -32.4 | +0.29 |
| 92 | 64.050 | 1921.5 | brush_sweep | an archaeologist's brush sweeping soil | -10 | -16.0 | -32.4 | -0.49 |
| 93 | 64.200 | 1926.0 | trowel | a trowel scraping soil | -12 | -18.0 | -34.3 | -0.18 |
| 94 | 64.600 | 1938.0 | brush_sweep | an archaeologist's brush sweeping soil | -10 | -16.0 | -32.4 | +0.01 |
| 95 | 65.150 | 1954.5 | brush_sweep | an archaeologist's brush sweeping soil | -10 | -16.0 | -32.4 | +0.45 |
| 96 | 65.700 | 1971.0 | brush_sweep | an archaeologist's brush sweeping soil | -10 | -16.0 | -32.4 | +0.12 |
| 97 | 66.200 | 1986.0 | whoosh_cam | camera cut to the low-angle ruins | -11 | -17.0 | -32.2 | +0.00 |
| 98 | 66.900 | 2007.0 | dig_bird | one distant bird over the ruins | -16 | -22.0 | -294.6 | +0.00 |
| 99 | 68.533 | 2056.0 | whoosh_cam | camera crane out, ending | -11 | -17.0 | -32.2 | +0.00 |
