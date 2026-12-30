# uSort-M recovery animation

The source of the animated thumbnail on the uSort-M paper entry. This folder is
kept for provenance and isn't published: `_config.yml` excludes `bin/`.

| File in `assets/img/publication_preview/` | What it is | Added in |
| --- | --- | --- |
| `usortm_recovery.webp` | 352 px animation, the thumbnail | 3cf97f0 |
| `usortm_recovery_large.webp` | 1280 px animation, the enlarged view | 6ebb46f |
| `usortm_recovery_large_still.webp` | its first frame, shown while it loads | 6ebb46f |

## Where the data comes from

- **Blue curve and band:** the median and 99% interval of 2,000 simulated sorts at
  each depth, from `usortm.simulate.sortm`, with the hAcyP2 parameters in the
  paper's Figure 3B.
- **"Actual" points:** sample data, not measurements. `sample_points.csv` is one
  more simulated sort (seed 7), downsampled by `make_sample_points()`. The picture
  shows 12 of its 36 points and labels them "(sample)".
- **Plate:** a drawing. Its colors and empty wells are random (seed 3).

## Rebuild the files

From this folder:

```sh
git clone https://github.com/FordyceLab/usortm
git -C usortm checkout 58d2e84a7d8be34f521d5359e4afe5cc5209db0b
pip install -r requirements.txt
PYTHONPATH=usortm/src python make_recovery_animation.py --out rebuilt
```

With those versions and the Liberation Sans font on Linux, this gives exactly the
files on the site, byte for byte (checked Dec 29, 2026). The script uses Arial
first if it is installed, so a Mac gives slightly different lettering.
