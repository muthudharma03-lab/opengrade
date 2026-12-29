# Next Gen Stats lane check (local only)

Compares exact throw spots digitized from NFL Next Gen Stats pass charts with the
left / middle / right lanes the live site uses. It answers two questions:

1. Where do nflverse's "left / middle / right" labels really fall on the field?
2. How far off are the lanes drawn on our pass maps?

**Keep it local.** The chart data belongs to the NFL. `data/` and `out/` are in
`.gitignore`, nothing here is loaded by the API, and nothing goes on the site.
Only the findings (for example "middle means within about 6 yards of the center")
should ever be used, by changing how we draw our own lanes.

## Run it

1. Put your friend's export in `experiments/ngs/data/` as a CSV or Parquet file.
2. From the project folder:

   ```
   python -m experiments.ngs.compare experiments/ngs/data/charts.csv
   ```

   Try `python -m experiments.ngs.compare --demo` first to check it runs (fake dots).

The file needs one row per dot with: season, week, team, passer, x (yards from the
middle of the field, left negative), y (air yards), result. If the names differ,
edit `COLUMNS` at the top of `compare.py`. If x runs from the left sideline (0 to
53.3), set `X_FROM_SIDELINE = True`.

Dots are matched to plays within each game and passer by air yards and outcome.
Two throws with the same depth and result can swap, so lane agreement is a slight
underestimate.
