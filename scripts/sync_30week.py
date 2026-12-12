#!/usr/bin/env python3
"""Publish the 30-week principle course as /ai-engineering/30-week/.

The course workbench is authored in the writing repository. This script copies
the built pages into the site sources, brings the lecture notes the pages link
to, and rewrites the two prefixes that pointed outside the folder. Copies are
plain files: the published pages keep working without a build step.
"""

import argparse
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = Path('/Users/pam/projects/Learn-by-Building-完整资料包')
TARGET = ROOT / 'ai-engineering' / 'web' / '30-week'
WORKBENCH = Path('design/learning-workbench')
# Pages, styles, scripts and the screenshots they reference; build_*.py stays out.
SUFFIXES = {'.html', '.css', '.js', '.png'}
ASSET_DIRS = ('lecture-assets', 'labs')
# The career workbench pages open these sample projects and fixtures directly.
CAREER_DIR = 'career'
EXTRA_DOCS = ('docs/09-学习评估与验收标准.md', 'docs/14-求职实战路线.md',
              'docs/16-Agent全栈七周实战.md')
REWRITES = (('../../lectures/', 'lectures/'), ('../../docs/', 'docs/'),
            ('../../career/', 'career/'))
# The studio page asked the workbench server for /assets/; in the static copy its
# styles and scripts sit beside it, so the same three links become relative.
STUDIO_INDEX = Path('career/studio/index.html')
STUDIO_REWRITES = (('"/assets/studio.css"', '"studio.css"'),
                   ('"/assets/studio.js"', '"studio.js"'),
                   ('"/assets/stream.js"', '"stream.js"'))
# The course home links back to the workbench it now sits beside.
HOME_LINK = ('<a href="workbench.html">学习工作台 ↗</a></nav>',
             '<a href="workbench.html">学习工作台 ↗</a><a href="../index.html">AI 工作台</a></nav>')
HOME_PAGE = Path('index.html')


def sync(source=DEFAULT_SOURCE, target=TARGET):
    src = Path(source) / WORKBENCH
    if not src.is_dir():
        raise SystemExit(f'找不到课程工作台源码：{src}')
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    for path in sorted(src.iterdir()):
        if path.is_file() and path.suffix in SUFFIXES:
            shutil.copy2(path, target / path.name)
    for name in ASSET_DIRS:
        if (src / name).is_dir():
            shutil.copytree(src / name, target / name)
    shutil.copytree(Path(source) / CAREER_DIR, target / CAREER_DIR,
                    ignore=shutil.ignore_patterns('__pycache__', '*.pyc'))
    notes = target / 'lectures'
    notes.mkdir()
    for path in sorted((Path(source) / 'lectures').glob('*.md')):
        shutil.copy2(path, notes / path.name)
    for name in EXTRA_DOCS:
        path = Path(source) / name
        if path.is_file():
            (target / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, target / name)
    for path in target.rglob('*'):
        if path.suffix in {'.html', '.js'}:
            text = path.read_text(encoding='utf-8')
            for old, new in REWRITES:
                text = text.replace(old, new)
            path.write_text(text, encoding='utf-8')
    studio = target / STUDIO_INDEX
    if studio.is_file():
        text = studio.read_text(encoding='utf-8')
        for old, new in STUDIO_REWRITES:
            text = text.replace(old, new)
        studio.write_text(text, encoding='utf-8')
    home = target / HOME_PAGE
    if home.is_file():
        text = home.read_text(encoding='utf-8')
        if HOME_LINK[0] in text:
            home.write_text(text.replace(HOME_LINK[0], HOME_LINK[1]), encoding='utf-8')
    return target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=DEFAULT_SOURCE,
                        help='写作仓库根目录（内含 design/learning-workbench 与 lectures）')
    options = parser.parse_args()
    target = sync(options.source, TARGET)
    files = [p for p in target.rglob('*') if p.is_file()]
    size = sum(p.stat().st_size for p in files)
    print(f'30 周课程：{len(files)} 个文件，{size / 1024 / 1024:.1f} MB -> {target}')


if __name__ == '__main__':
    main()
