"""Package the staged standalone extension without development files."""
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
subprocess.run(["node", str(ROOT / "scripts/build-beta.js")], cwd=ROOT, check=True)
stage = ROOT / "dist/beta"
manifest = json.loads((stage / "manifest.json").read_text())
target = ROOT / "dist" / ("myvibe-beta-" + manifest["version"] + ".zip")
with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED) as archive:
    for file in sorted(stage.rglob("*")):
        if not file.is_file():
            continue
        name = file.relative_to(stage).as_posix()
        info = zipfile.ZipInfo(name, (2020, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o100644 << 16
        archive.writestr(info, file.read_bytes())
with zipfile.ZipFile(target) as archive:
    assert archive.testzip() is None
    assert "manifest.json" in archive.namelist()
    assert not {"background.js", "ai-settings.html", "ai-settings.js"}.intersection(archive.namelist())
digest = hashlib.sha256(target.read_bytes()).hexdigest()
target.with_suffix(".zip.sha256").write_text(digest + "  " + target.name + "\n")
print(target, digest)
