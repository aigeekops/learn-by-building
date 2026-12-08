#!/usr/bin/env python3
"""Assemble a pinned native ARM64 CPython userland for the browser guest."""

import argparse
import gzip
import hashlib
import io
import os
from pathlib import Path, PurePosixPath
import tarfile
import tempfile
import urllib.request
import zipfile
import zlib


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "web/runtime/python-root.tar.gz"
ALPINE = "https://dl-cdn.alpinelinux.org/alpine/v3.23/main/aarch64/"
PACKAGES = {
    "python3-3.12.16-r0.apk": "a4ea335bd189fca31e002e63cb2b9a11679b302934d4c326aa0433948fb65af9",
    "musl-1.2.5-r24.apk": "d7043c549029c98d438e9bc94213b006e5c88540eb58d1f5b0f0d1d56dbf9c98",
    "sqlite-libs-3.53.4-r0.apk": "badbc86e4586a716f98a1da9087a694a276a002e3c9f73d4a8efd14f3a9881e2",
    "zlib-1.4-r0.apk": "c9bc3c75104ffba5785277b38eb83bf90ea83539e3bb26c617864fb78dcb4462",
}
NOTICES = {
    "musl-source.tar.gz": (
        "https://distfiles.alpinelinux.org/distfiles/v3.23/musl-1.2.5.tar.gz",
        "a9a118bbe84d8764da0ea0d28b3ab3fae8477fc7e4085d90102b8596fc7c75e4",
    ),
    "cpython-third-party.html": (
        "https://docs.python.org/release/3.12.16/license.html",
        "d4f32ab051c63e765a460f85ecf8282ad9783f4f89a1e6c3354663051567c2c2",
    ),
    "sqlite.LICENSE": (
        "https://raw.githubusercontent.com/sqlite/sqlite/version-3.53.4/LICENSE.md",
        "ee6af51062b30d532991face5164136ae6f84e265ecf8abe89dc69dac45ca1e7",
    ),
    "zlib.LICENSE": (
        "https://raw.githubusercontent.com/madler/zlib/v1.4/LICENSE",
        "e32ff4e00d9d94930537635291da39e7e612703334bf6fde8c7f1686fe8a45a2",
    ),
}
PYLIB = "usr/lib/python3.12/"
LICENSE_DIR = "usr/share/licenses/aiew-python/"
BINARIES = {
    "lib/ld-musl-aarch64.so.1", "lib/libc.musl-aarch64.so.1",
    "usr/bin/python3.12", "usr/bin/python3", "usr/lib/libpython3.12.so.1.0",
    "usr/lib/libsqlite3.so.0", "usr/lib/libsqlite3.so.3.53.4",
    "usr/lib/libz.so.1", "usr/lib/libz.so.1.4",
}
# Modules here depend only on the binary libraries shipped above.
EXTENSIONS = set("""
_asyncio _bisect _blake2 _codecs_cn _codecs_hk _codecs_iso2022 _codecs_jp _codecs_kr
_codecs_tw _contextvars _csv _datetime _heapq _json _md5 _multibytecodec _multiprocessing
_opcode _pickle _posixshmem _posixsubprocess _queue _random _sha1 _sha2 _sha3 _socket
_sqlite3 _statistics _struct _zoneinfo array binascii cmath fcntl grp math mmap
resource select termios unicodedata zlib
""".split())
SKIP_MODULES = set("""
ctypes curses dbm ensurepip idlelib lib2to3 pydoc_data site-packages test tkinter turtledemo
venv
""".split())


def pinned_input(cache, name, url, sha, offline):
    path = cache / name
    if path.is_file():
        data = path.read_bytes()
    elif offline:
        raise SystemExit(f"Missing pinned input in offline cache: {path}")
    else:
        with urllib.request.urlopen(url, timeout=90) as response:
            data = response.read(16 * 1024 * 1024)
    if hashlib.sha256(data).hexdigest() != sha:
        raise SystemExit(f"SHA-256 mismatch for {name}")
    if not path.exists():
        path.write_bytes(data)
    return data


def apk_payload(data):
    # APK v2 has separate gzip members for signature, control and payload.
    members = []
    while data:
        decoder = zlib.decompressobj(16 + zlib.MAX_WBITS)
        members.append(decoder.decompress(data))
        if not decoder.eof:
            raise ValueError("Incomplete APK gzip member")
        data = decoder.unused_data
    if len(members) != 3:
        raise ValueError("Unexpected APK format")
    return tarfile.open(fileobj=io.BytesIO(members[-1]), mode="r:")


def source_zip(modules):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w", compression=zipfile.ZIP_STORED) as archive:
        for path, data in sorted(modules.items()):
            member = zipfile.ZipInfo(path, (1980, 1, 1, 0, 0, 0))
            member.create_system = 3
            member.external_attr = 0o100644 << 16
            archive.writestr(member, data)
    return stream.getvalue()


def archive_members(cache, offline):
    files = {}
    modules = {}
    for filename, sha in PACKAGES.items():
        data = pinned_input(cache, filename, ALPINE + filename, sha, offline)
        with apk_payload(data) as tar:
            for member in tar:
                name = member.name
                module = name.removeprefix(PYLIB)
                if name == PYLIB + "LICENSE.txt":
                    files[LICENSE_DIR + "cpython.LICENSE"] = (tar.extractfile(member).read(), 0o644)
                elif name.startswith(PYLIB) and module.endswith(".py"):
                    if module.split("/")[0] not in SKIP_MODULES and "test" not in module.split("/")[:-1]:
                        modules[module] = tar.extractfile(member).read()
                elif name in BINARIES or (
                    name.startswith(PYLIB + "lib-dynload/")
                    and name.endswith(".so")
                    and PurePosixPath(name).name.split(".")[0] in EXTENSIONS
                ):
                    if member.issym():
                        if "/" in member.linkname or member.linkname in {".", ".."}:
                            raise ValueError(f"Unexpected link target: {name}")
                        files[name] = (member.linkname, 0o777)
                    elif member.isfile():
                        files[name] = (tar.extractfile(member).read(), member.mode & 0o777)
                    else:
                        raise ValueError(f"Unexpected binary entry: {name}")
    ext_dir = PYLIB + "lib-dynload/"
    present = {PurePosixPath(name).name.split(".")[0] for name in files if name.startswith(ext_dir)}
    if not BINARIES <= files.keys() or not EXTENSIONS <= present or "encodings/__init__.py" not in modules:
        raise ValueError("Missing required native libraries or Python source")
    files["usr/lib/python312.zip"] = (source_zip(modules), 0o644)
    for name, (url, sha) in NOTICES.items():
        data = pinned_input(cache, name, url, sha, offline)
        if name == "musl-source.tar.gz":
            with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as src:
                data = src.extractfile("musl-1.2.5/COPYRIGHT").read()
            name = "musl.COPYRIGHT"
        files[LICENSE_DIR + name] = (data, 0o644)
    entries = [f"{sha}  {ALPINE}{name}" for name, sha in PACKAGES.items()]
    entries += [f"{sha}  {url}" for url, sha in NOTICES.values()]
    files[LICENSE_DIR + "SOURCES.txt"] = (("\n".join(entries) + "\n").encode(), 0o644)
    return files


def write_bundle(files, output):
    directories = {str(parent) for path in files for parent in PurePosixPath(path).parents if str(parent) != "."}
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as staging:
        path = Path(staging) / "root.tar.gz"
        with path.open("wb") as raw, gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0, compresslevel=9) as gz:
            with tarfile.open(fileobj=gz, mode="w|", format=tarfile.USTAR_FORMAT) as archive:
                for name in sorted(directories | files.keys()):
                    item = tarfile.TarInfo(name)
                    if name in directories:
                        item.type = tarfile.DIRTYPE
                        item.mode = 0o755
                        archive.addfile(item)
                        continue
                    data, item.mode = files[name]
                    if isinstance(data, str):
                        item.type = tarfile.SYMTYPE
                        item.linkname = data
                        archive.addfile(item)
                    else:
                        item.size = len(data)
                        archive.addfile(item, io.BytesIO(data))
        os.replace(path, output)
    print(f"{hashlib.sha256(output.read_bytes()).hexdigest()}  {output} ({output.stat().st_size:,} bytes)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="Keep verified upstream inputs in this directory")
    parser.add_argument("--offline", action="store_true", help="Read all pinned inputs from --cache")
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if args.offline and not args.cache:
        parser.error("--offline requires --cache")
    with tempfile.TemporaryDirectory() as temp:
        cache = args.cache or Path(temp)
        cache.mkdir(parents=True, exist_ok=True)
        write_bundle(archive_members(cache, args.offline), args.output)
