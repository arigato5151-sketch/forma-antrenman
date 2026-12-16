# Local source data

This directory contains local source copies used to build the offline exercise catalog. It is
ignored by Git because the source datasets have different license and redistribution terms.

Expected inputs:

- `repdb/exercises.json`, `repdb/LICENSE-DATA.md`, and paired files under `repdb/images/flat/`
- `wger/exercise-base-data.json`, `wger/translations.json`, `wger/categories.json`,
  `wger/equipment.json`, `wger/muscles.json`, `wger/licenses.json`, and `wger/languages.json`
- `free-exercise-db/exercises.json` and `free-exercise-db/LICENSE`

The importer only takes RepDB's `start`/`peak` WebP images, wger's text metadata, and free-exercise-db
instructions. It never imports wger or free-exercise-db images. See the project's `README.md` for
how to refresh these copies from the sibling checkouts.
