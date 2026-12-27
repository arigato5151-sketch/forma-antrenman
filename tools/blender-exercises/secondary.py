"""Run from the cached scene directory with Blender -- fast [exercise IDs]."""

from pathlib import Path
import bpy
import sys
import json
import subprocess

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
from muscle_zones import add_secondary
from render_clip import render_clip

catalog = json.loads(
    (here.parents[1] / "assets/catalog/exercises.json").read_text(encoding="utf8")
)
lookup = {entry["id"]: entry for entry in catalog}
requested = sys.argv[sys.argv.index("fast") + 1 :] or list(lookup)
with subprocess.Popen(
    ["python", str(here / "raster.py"), "--pipe"],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    text=True,
) as worker:
    for key in requested:
        path = (
            Path("Lat.blend") if key == "lat-pulldown" else Path(key) / "motion.blend"
        )
        bpy.ops.wm.open_mainfile(filepath=str(path.resolve()), load_ui=False)
        add_secondary(bpy.data.objects["Anatomi"], lookup[key])
        Path(key).mkdir(exist_ok=True)
        render_clip(key, worker)
        print("DONE", key, flush=True)
