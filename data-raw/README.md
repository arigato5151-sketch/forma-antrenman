# Local source data

This directory contains local source copies used to build the offline exercise catalog. It is
ignored by Git because the source datasets have different license and redistribution terms.

Expected inputs:

- `repdb/exercises.json`, `repdb/LICENSE-DATA.md`, and paired files under `repdb/images/flat/`
- `free-exercise-db/exercises.json` and `free-exercise-db/LICENSE`

The importer takes RepDB's text metadata and most `start`/`peak` WebP images, plus matching
free-exercise-db instruction text. Lat Pulldown uses local poster frames and a local demonstration
video in `assets/exercise-originals/` instead of RepDB images. It never imports free-exercise-db images.
See the project's `README.md` for how to refresh these copies from the sibling checkouts.
