"""Build the browser's source listing and a downloadable copy from the same lessons."""

import argparse
import base64
import gzip
import json
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
DIST = ROOT / "dist"
PRACTICUM = WEB / "practicum"
MARKER = ".aiew-build"
LEARNING_HOME = '<meta name="lbb-home" content="../index.html">'
# The guest and the source ZIP receive every teaching file. These are the
# files the static pages or the local model gateway also open directly.
PUBLIC_PRACTICUM = ("STUDIO.md", "lbb_fsdl.py", "studio_model.py")
SOURCES = (
    "starter.py", "common.py", "baseline.py", "test_workbench.py", "evaluate.py",
    "data/policies.json", "data/dev.json", "data/holdout.json", "README.md", "reference.py",
    "course.json", "data/scenarios.json", "study.py", "engineering_checks.py",
    "analysis_checks.py", "learner.py", "solutions_engine.py",
    "project_app.py", "project_complete.py", "ticketserver.py", "project_tools.py",
    "project_policy.json", "PROJECT.md", "data/custom-kb.json",
    "studio_server.py", "studio_tools.py", "studio_model.py", "studio_rag.py",
    "studio_agent.py", "studio_extract.py", "studio_solution_rag.py",
    "studio_solution_agent.py", "studio_solution_extract.py", "studio.Containerfile",
    "STUDIO.md", "data/studio-catalog.json", "data/studio-eval.json", "lbb_fsdl.py",
)


def offline_engine(esbuild):
    sdk = WEB / "runtime" / "unkernel-0.3.0-261207-8a09fc1"
    program = subprocess.check_output([
        esbuild, str(ROOT / "scripts/offline-entry.mjs"), "--bundle", "--format=iife",
        "--global-name=AIEWOfflineEngine", "--charset=utf8",
        "--define:import.meta.url=document.baseURI",
        "--external:./_chunks/vk-host.mjs", "--external:./_chunks/vk-shader.mjs",
    ])
    encode = lambda value: base64.b64encode(value).decode("ascii")
    files = {
        "kernel": encode(gzip.compress((sdk / "unkernel.wasm").read_bytes(), mtime=0)),
        "python": encode((WEB / "runtime/python-root.tar.gz").read_bytes()),
    }
    return b"window.AIEW_BUNDLED_FILES=" + json.dumps(files).encode("ascii") + b";\n" + program


def write_zip(path, entries):
    with tempfile.TemporaryDirectory(dir=path.parent) as temp:
        target = Path(temp) / path.name
        with zipfile.ZipFile(target, "w") as archive:
            for filename, content in entries:
                info = zipfile.ZipInfo(filename, date_time=(2026, 12, 8, 0, 0, 0))
                info.external_attr = 0o100644 << 16
                archive.writestr(info, content, compress_type=zipfile.ZIP_DEFLATED)
        with zipfile.ZipFile(target) as check:
            if check.testzip() is not None:
                raise ValueError("Damaged archive")
        target.replace(path)


def build(destination=DIST, *, integrated=False, offline=None, esbuild=None):
    if destination.is_symlink():
        raise ValueError("The output directory must be a real directory")
    destination = destination.resolve()
    if destination == ROOT or destination in ROOT.parents or destination.is_relative_to(WEB):
        raise ValueError("The output directory must be outside the sources")
    if destination.exists() and not (destination / MARKER).is_file():
        raise ValueError("The output directory is not a previous workbench build")
    if offline and (offline.resolve() == destination or destination in offline.resolve().parents):
        raise ValueError("Write the portable archive outside the build directory")
    if offline and not esbuild:
        raise ValueError("Install esbuild or pass --esbuild for the portable edition")

    sources = {name: (PRACTICUM / name).read_text(encoding="utf-8") for name in SOURCES}
    listing = "window.AIEW_PROJECT_FILES = " + json.dumps(sources, ensure_ascii=False, indent=2) + ";\n"
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="aiew-build-", dir=destination.parent) as tmp:
        stage = Path(tmp) / "site"
        stage.mkdir()
        for path in WEB.iterdir():
            if path.is_file() and path.suffix in {".html", ".css", ".js", ".mjs", ".py"}:
                shutil.copy2(path, stage / path.name)
        shutil.copytree(WEB / "runtime", stage / "runtime",
                        ignore=shutil.ignore_patterns(".*", "__pycache__", "*.sqlite", "*.pyc"))
        (stage / "practicum").mkdir()
        for name in PUBLIC_PRACTICUM:
            shutil.copy2(PRACTICUM / name, stage / "practicum" / name)
        (stage / "practicum-files.js").write_text(listing, encoding="utf-8")
        # The 30-week principle course ships as a folder of static pages beside
        # the workbench; its pages link to each other with relative paths only.
        course = WEB / "30-week"
        if course.is_dir():
            shutil.copytree(course, stage / "30-week",
                            ignore=shutil.ignore_patterns(".*", "__pycache__", "*.pyc"))
        write_zip(stage / "practicum.zip", ((name, source.encode("utf-8")) for name, source in sources.items()))
        if offline:
            (stage / "offline-engine.js").write_bytes(offline_engine(esbuild))
            offline.parent.mkdir(parents=True, exist_ok=True)
            prefix = Path("AI Engineering 学习工作台")
            write_zip(offline, ((str(prefix / path.relative_to(stage)), path.read_bytes())
                                for path in sorted(stage.rglob("*")) if path.is_file()))
        if integrated:
            index = stage / "index.html"
            page = index.read_text(encoding="utf-8")
            index.write_text(page.replace("</head>", LEARNING_HOME + "\n</head>", 1), encoding="utf-8")
        (stage / MARKER).write_text("Generated by scripts/package-course.py\n", encoding="utf-8")
        if destination.exists():
            shutil.rmtree(destination)
        stage.rename(destination)
    return destination


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DIST)
    parser.add_argument("--integrated", action="store_true", help="Link back to the parent Learn by Building site")
    parser.add_argument("--offline", type=Path, help="Write a portable site outside the output directory")
    parser.add_argument("--esbuild", default=shutil.which("esbuild"), help="esbuild executable for the single-file offline engine")
    options = parser.parse_args()
    try:
        print(build(options.output, integrated=options.integrated, offline=options.offline, esbuild=options.esbuild))
    except ValueError as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
