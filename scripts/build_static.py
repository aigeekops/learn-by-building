#!/usr/bin/env python3
"""Build the public site with the complete learning app as the root entry.

The legacy workbench is no longer published. The learning app is built once into
``learning/`` and promoted to the site root; only the root index.html can receive
an opt-in analytics tag, while learning/ and standalone.html stay self-contained.
"""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile

ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT))
PUBLIC_CONFIG=('roadmaps','guides','electronics_paths','ee_textbook','learning_links',
               'robotics_curriculum','agent_curriculum','electronics_beginner','community')
ASSETS=('divider-load.png','divider-load.svg','diagnosis-path.png','diagnosis-path.svg',
        'load-current-tradeoff.png','load-current-tradeoff.svg','wechat-qr.jpg')
DEFAULT_TRACKING_SCRIPT='https://cloud.umami.is/script.js'
WEBSITE_ID=re.compile(r'[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\Z')
PROMOTED=('index.html','learning-map-courses-integrated.html','standalone.html',
          'build-info.json','LICENSE','.nojekyll')
PRACTICUM_ALIAS = """<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<title>AI Engineering 实训</title>
<script>location.replace("../../ai-engineering/index.html" + location.hash)</script>
<a href="../../ai-engineering/index.html#/studio">打开 AI Engineering 实训</a>
</html>
"""
COURSE_ALIAS = """<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<title>30 周原理课程</title>
<script>location.replace("../../../ai-engineering/30-week/index.html" + location.hash)</script>
<a href="../../../ai-engineering/30-week/index.html">打开 30 周原理课程</a>
</html>
"""

def tracking_script(website_id=None,script_url=None):
    """Build one analytics tag for an opted-in deploy; '' when no id is supplied.

    Repository sources and the committed dist/ never contain third-party scripts.
    An explicit CLI value overrides the environment; passing '' disables injection.
    Only the root index.html receives the tag; learning/ and standalone.html stay
    self-contained and offline-capable.
    """
    website_id=os.environ.get('UMAMI_WEBSITE_ID','') if website_id is None else website_id
    website_id=website_id.strip()
    if not website_id:return ''
    if not WEBSITE_ID.fullmatch(website_id):raise ValueError('UMAMI_WEBSITE_ID 必须是 UUID 格式')
    script_url=os.environ.get('UMAMI_SCRIPT_URL','') if script_url is None else script_url
    script_url=script_url.strip() or DEFAULT_TRACKING_SCRIPT
    if not script_url.startswith('https://') or any(c in script_url for c in ('"',"'",'<','>',' ','\n','\r','\t')):
        raise ValueError('UMAMI_SCRIPT_URL 必须是不含引号与空白的 https URL')
    return f'<script defer src="{script_url}" data-website-id="{website_id}"></script>'

def public_value(value):
    if isinstance(value,dict):return {k:public_value(v) for k,v in value.items()}
    if isinstance(value,list):return [public_value(v) for v in value]
    if isinstance(value,str) and value.startswith(('/assets/','/?')):return '.'+value
    return value

def public_configuration():
    """Public course metadata and an empty schema; never inspect runtime records."""
    # Derive backup fields from an empty temporary schema, never the real database.
    from radar import core,backup,routes,community,resources
    previous=core.DATA
    try:
        with tempfile.TemporaryDirectory(prefix='static-schema-') as tmp:
            core.DATA=Path(tmp);core.init()
            with core.connect() as db:schemas=backup.schemas(db)
    finally:core.DATA=previous
    config={name:json.loads((ROOT/'config'/f'{name}.json').read_text()) for name in PUBLIC_CONFIG}
    config['community']=community.clean(config['community'])
    config.update(learning_routes=routes.ROUTES,record_schemas=schemas)
    config['study_resources']=resources.build(ROOT)
    return config

def build(destination,tracking=''):
    """Publish the learning app at the site root, with learning/ kept as a copy."""
    destination=destination.resolve()
    if destination==ROOT or destination in ROOT.parents or destination==ROOT/'web' or destination==ROOT/'config':
        raise ValueError('构建目录不能覆盖项目源码')
    from scripts.build_learning_app import build as build_learning_app
    with tempfile.TemporaryDirectory(prefix='static-build-') as tmp:
        stage=Path(tmp)
        app=stage/'learning'
        build_learning_app(app)
        for name in PROMOTED:
            shutil.copy2(app/name,stage/name)
        shutil.copytree(app/'assets',stage/'assets')
        # Serve the large runtime once. The compatibility page retains project deep links.
        practicum = app / 'ai-engineering'
        shutil.move(practicum, stage / 'ai-engineering')
        practicum.mkdir()
        (practicum / 'index.html').write_text(PRACTICUM_ALIAS, encoding='utf-8')
        # The learning/ copy keeps working links without a second 2.7 MB course.
        (practicum / '30-week').mkdir()
        (practicum / '30-week' / 'index.html').write_text(COURSE_ALIAS, encoding='utf-8')
        (stage/'public-config.json').write_text(
            json.dumps(public_value(public_configuration()),ensure_ascii=False,separators=(',',':'))+'\n')
        if tracking:
            page=(stage/'index.html').read_text()
            if page.count('</head>')!=1:raise ValueError('index.html 缺少唯一的 </head>，无法注入部署统计脚本')
            (stage/'index.html').write_text(page.replace('</head>',tracking+'</head>',1))
        (stage/'.static-build').write_text('Generated by scripts/build_static.py\n')
        # Only replace a previous generated site, never an arbitrary user's folder.
        if destination.exists():
            if not (destination/'.static-build').is_file():raise ValueError('目标目录已存在且不是本站构建产物，请选择空目录')
            shutil.rmtree(destination)
        destination.parent.mkdir(parents=True,exist_ok=True)
        shutil.copytree(stage,destination)
    return destination

if __name__=='__main__':
    p=argparse.ArgumentParser(description='构建公开静态站点（课程地图与课件为默认页）；统计脚本只在部署时按需注入')
    p.add_argument('--output',type=Path,default=ROOT/'dist')
    p.add_argument('--umami-website-id',default=None,help='部署用 Umami website id（UUID）；缺省读取 UMAMI_WEBSITE_ID，两者皆空则不注入；传空串可显式关闭')
    p.add_argument('--umami-script-url',default=None,help='自托管 Umami 脚本的 https URL；缺省读取 UMAMI_SCRIPT_URL，默认 cloud.umami.is')
    args=p.parse_args()
    tracking=tracking_script(args.umami_website_id,args.umami_script_url)
    print('Public static site:',build(args.output,tracking))
    print('Analytics injection:','enabled' if tracking else 'disabled (default)')
