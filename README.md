# My Star

A static page for the Astronomy Unit 4 capstone (Life of a Star poster). It is Source G in the source packet; the letter is the `SOURCE_LETTER` constant at the top of `mystar/app.js`. Each student picks their starting mass, predicts the main-sequence values, then sees the MIST model's values, an H-R diagram, and a stage table.

Served at https://buchanangcsc.github.io/mystar/ by GitHub Pages. The workflow (`.github/workflows/deploy.yml`) publishes the `mystar/` folder. The page makes no network requests at run time, and student inputs stay in the browser's localStorage. No names are stored.

## Data

- **Source:** MIST v1.2 EEP tracks, [Fe/H] = 0, [α/Fe] = 0, rotating set v/v_crit = 0.4 (the MIST default). The archive is `MIST_v1.2_feh_p0.00_afe_p0.0_vvcrit0.4_EEPS.txz` from https://mist.science/model_grids.html.
- **Citation:** MIST v1.2 stellar evolution tracks, Choi et al. 2016, ApJ 823, 102; Dotter 2016, ApJS 222, 8; computed with MESA (Paxton et al. 2011 and later). The first two are the papers mist.science/references.html asks users to cite. That page also lists two 2025–2026 papers for MIST v2, which this app does not use. The site does not ask for a MESA citation; we cite MESA because MIST is built with it.
- **Terms:** the site has no license page, only the footer "© MIST. All rights reserved" and the citation request. On 2026-11-28 the teacher decided the citation is sufficient.
- **Build:** `python3 mystar-tools/process_mist.py <unpacked EEPS folder>` writes `mystar/data/tracks.js`. Each row keeps age (yr), luminosity (L☉), surface temperature (K), radius (R☉) and current mass (M☉), from ZAMS to the end of the model. The app does not display radius or current mass yet.
- **Grid:** 18 of the 19 masses are MIST grid tracks. **12.5 M☉** (from 12 and 13) is interpolated EEP by EEP, linear in log mass, applied to log age, log L, log Teff, log R and mass. The teacher approved this on 2026-11-28. The app labels it "interpolated", including in copied citation lines.
- The files also include `mass_conv_core` (convective core mass). It is not used, and it is out of scope unless the teacher asks.

## Typed masses (bracketing)

Students can choose from the list of 19 masses, or type any mass from 0.8 to 300 M☉.

- **Typed mass in the list** (including 12.5): the list entry is selected. Those students get the same numbers as everyone else with that mass.
- **Typed mass on the MIST grid:** that grid track is shown on its own.
- **Any other mass:** the two neighbouring grid tracks are shown side by side. The page says "You typed 13.4 M☉. MIST has tracks for 13 M☉ and 14 M☉. Both are shown." Typed masses are never interpolated, and no summary of how the typed mass would differ is shown. Students reason between the two tracks themselves.
- Each model value line is labelled with its grid mass, and every copied citation line names the grid track's mass, never the typed mass.
- The "differ" message appears only when the student's value is outside a factor of 1.5 of both models. Its wording is: "Your value is different from both models' values. In your phase table, write which value you will use and why."
- The H-R diagram shows both main-sequence points (● lower mass, ▲ higher mass) and, with Show full track, both tracks (solid and dashed). The two stage tables appear one above the other.
- Compare two stars is hidden in the bracket view. It applies to single-star views.
- The typed-mass data (`data/grid.js`, every MIST grid track from 0.8 to 300 M☉, 174 tracks) loads only when a mass is typed. It is about 2.9 MB, or about 0.7 MB compressed. Track points are thinned to steps of 0.02 dex in log L or log Teff. The primary EEP points are always kept, and stage boundaries and main-sequence values come from the full-resolution files.
- The grid spacing near the class masses is 0.02 M☉ from 0.9 to 2.8, 0.2 from 2.8 to 8, 1 from 8 to 20, 2 from 20 to 40, 5 from 40 to 150, and 25 from 150 to 300.

## Stage mapping (MIST primary EEPs, Dotter 2016)

| Stage | Name shown | Starts at | Ends at |
|---|---|---|---|
| A | Hydrogen fusion in the core | ZAMS (EEP 202) | TAMS (EEP 454) |
| B | Hydrogen fusion in a shell around the core | TAMS (454) | RGB tip (605), helium ignition |
| C | Helium fusion in the core | RGB tip (605) | TACHeB (707), core helium exhaustion |
| D | Later stages, to the end of the model | TACHeB (707) | last EEP in the file |

Notes on the mapping:

- Helium ignition is EEP 605. The short stretch from 605 to ZACHeB (631) is counted in stage C. This applies the same way to low-mass stars (helium flash) and high-mass stars.
- How far each track goes:
  - 0.8 to 5 M☉ end at EEP 1710, the white-dwarf cooling point.
  - 6 M☉ ends at EEP 1409 (post-AGB).
  - 7 to 30 M☉ and 60 M☉ end at EEP 808, the end of core carbon burning.
  - 40 and 50 M☉ end at EEP 631 (start of core helium burning). They have no stage D, and stage C ends at "End of model".
- In every case the last row's end shows "End of model: \<age\>" and nothing more.

## Conventions

- **Main-sequence luminosity and surface temperature:** the values at the age halfway between ZAMS and TAMS, interpolated in log L and log Teff against age.
- **Main-sequence lifetime:** the model age at TAMS. MIST ages count from the start of the pre-main-sequence, so this is the stage A end age.
- **"Differ":** values differ when they are outside a factor of 1.5 of each other (`DIFFER_FACTOR` in `mystar/app.js`).
- **Significant figures:** 3. Ages use the fewest figures (3 to 6) that keep every stage boundary of that star distinct. Without this, close stage boundaries in high-mass stars would show the same rounded age at both ends. The main-sequence lifetime uses the same precision as the stage table.
- **H-R diagram:** follows the orientation of stars.ipynb: log temperature, hotter on the left, comma tick labels. The y-axis is log luminosity (L☉) rather than absolute magnitude. The temperature axis runs from 400,000 K to 2,000 K, because the late stages of low-mass tracks reach about 350,000 K. Spectral-class labels are left off (rule 2). The four zones are approximate shaded regions.
- **Zone prediction (stage table step):** a choice of the four zone labels on the diagram (Main sequence, Giants, Supergiants, White dwarfs). It is never checked. Once chosen, the zone gets a heavier dashed outline and the note "your prediction" on the H-R diagram, on screen and in print. The student can change it, including after the table appears, and the mark moves. Older free-text answers in localStorage are cleared because they cannot be placed on the diagram.
- **Print:** the full track always prints once the stage table is shown, even if "Show full track" is off on screen. Page 1 has the name line, mass and main-sequence values. Page 2 has the H-R diagram (6.6 in wide), the stage table and one Source G citation. Section numbers in print run 1 to 5 because Compare two stars is not printed.
- **0.8 M☉ only:** the teacher-approved note "Model age is longer than the age of the universe (13.8 billion years)."

## Tests

```
NODE_PATH=<dir containing playwright> node mystar-tools/ui_test.cjs http://localhost:8765/ <outdir>
python3 mystar-tools/check_values.py <unpacked EEPS folder> <outdir>
python3 mystar-tools/report_table.py > mystar-tools/key_table.md
```

`ui_test.cjs` runs Chromium at 1366 × 768 for all 19 masses (class list 0.8, 1.2, 1.4, 1.7, 2, 3, 4, 5, 6, 7, 11, 12.5, 17, 18, 26, 30, 50, 60 plus the 15 M☉ worked example; 35 and 40 were replaced by 50 and 60 on 2026-11-28). It checks:

- the prediction gates and the absence of horizontal scrolling
- that the page makes no external requests
- that inputs persist after a refresh

It also opens Compare two stars for five pairs (60 vs 50, 50 vs 60, 0.8 vs 60, 12.5 vs 1.2, 15 vs 30) and fails if any stage table is wider than its container or runs past the card edge. It also saves the displayed values, the page text, screenshots and a print PDF.

The UI test also exercises typed masses: 13.4, 2.37, 39 (between tracks that end at different stages), 5.5, an exact grid mass (3.2), a listed mass (12.5), and 35 (now bracketed by 34 and 36), 40, 52, 250, and rejected inputs (0.5, 305, abc). It also produces a print PDF of the 13.4 bracket view.

`check_values.py` also checks each typed-mass bracket against the raw files, and checks all 174 grid tracks: stage boundaries, and that every thinned point matches a MIST row. It also re-reads the MIST files and compares every displayed number (main-sequence values, all stage boundaries, all track points) against them. It also scans the page text for banned words (giant, supergiant, white dwarf, neutron star, black hole, supernova, planetary nebula, remnant, spectral types). The H-R zone labels are excluded from that scan.
