"""Builds data.js + copies files + renders plans for the МТК-2 teacher portal.
usage: python3 -I build_data.py RAR_DIR PROJECT_DIR SITE_DIR SOURCE_DIR
"""
import sys, os, json, shutil, subprocess, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import docx
from docx.document import Document
from docx.table import Table
from docx.text.paragraph import Paragraph

RAR, PRJ, SITE, SRC = sys.argv[1:5]
FILES = os.path.join(SITE, 'files')
PLANS = os.path.join(SITE, 'plans')
for d in (FILES, PLANS):
    shutil.rmtree(d, ignore_errors=True); os.makedirs(d)

def blocks(d):
    for ch in d.element.body.iterchildren():
        if ch.tag.endswith('}p'): yield Paragraph(ch, d)
        elif ch.tag.endswith('}tbl'): yield Table(ch, d)

def rows(t):
    out = []
    for r in t.rows:
        cells, prev = [], None
        for c in r.cells:
            if c._tc is prev: continue
            prev = c._tc
            cells.append('\n'.join(x.strip() for x in c.text.split('\n') if x.strip()))
        out.append(cells)
    return out

def size(p): return os.path.getsize(p)

def copy(src, rel):
    dst = os.path.join(FILES, rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copyfile(src, dst)
    parent = os.path.basename(os.path.dirname(src))
    extra = {}
    if src.endswith('.docx') and not os.path.exists(src[:-5] + '.pdf'):
        os.makedirs(os.path.join(PLANS, 'v'), exist_ok=True)
        vn = 'v/' + rel.replace('/', '_')[:-5] + '.html'
        render_plan(src, vn, os.path.basename(src)[:-5])
        extra['html'] = 'plans/' + vn
    return {**extra, 'path': 'files/' + rel, 'size': size(src), 'src': os.path.basename(src), 'rar': os.path.abspath(src).startswith(os.path.abspath(RAR)), 'dir': parent if os.path.dirname(src).rstrip('/') != RAR.rstrip('/') else ''}

# ---------------- program ----------------
prog_doc = docx.Document(os.path.join(RAR, '7_анги_хөтөлбөр.docx'))
program = []
for b in blocks(prog_doc):
    if not isinstance(b, Table): continue
    for r in rows(b):
        if len(r) < 4 or not re.match(r'^[IV]+ улирал', r[0]): continue
        r = r + [''] * (9 - len(r))
        if len(r) >= 9 and r[1].isdigit():
            program.append({'term': r[0], 'week': int(r[1]), 'unit': r[2], 'topic': r[3], 'hours': r[4],
                            'goal': r[5], 'act': r[6], 'crit': r[7], 'res': r[8]})
# fix short rows (merged cells: "14 | Үнэлгээ | 1 | ...")
for p in program:
    if p['topic'].strip() == '1' or (p['hours'] and not re.match(r'^\d', p['hours'])):
        # shifted: unit cell missing
        p['unit'], p['topic'], p['hours'], p['goal'] = '', p['unit'], p['topic'], p['hours']
last=''
for p in program:
    if not p['unit'] and p['week'] < 40: p['unit'] = last
    last = p['unit'] or last
# de-duplicate identical week 26 rows (keep both, they differ in pages)
print('program rows', len(program))

# ---------------- units / lessons ----------------
GH = 'https://dotuul8-creator.github.io/'
U = [
 dict(id='u1', n=1, dir='1.Мэдээлэл харилцааны технологи 7 цаг', title='Мэдээлэл, загвар', hours='7 цаг', color='#38bdf8',
      plan='Нэгж1.Мэдээлэл,загвар.docx', png='Мэдээлэл ба Загварын агуулга.png',
      extra=[('нэгж1 Ажлын хуудас.docx', 'Нэгжийн ажлын хуудас (3 түвшинтэй даалгавар)', 'ws')],
      el=dict(key='zagvar', name='Мэдээлэл ба загвар', url=GH + '7class-zagvar/', pkg='medeelel-zagvar-7'),
      L=[('1. Мэдээлэл хүлээн авах-боловсруулах хадгалах.docx', 'Мэдээлэл хүлээн авах, боловсруулах, хадгалах', [1], 1, []),
         ('2. Мэдээллийн-шинж-чанар.docx', 'Мэдээллийн шинж чанар', [2], 2, []),
         ('3.Мэдээллийг-кодчилох.docx', 'Мэдээллийг кодчилох', [3], 3, []),
         ('4. гарааны-үнэлгээ.docx', 'Гарааны үнэлгээ', [4], None, []),
         ('5.Хоёртын-кодчтлол.docx', 'Хоёртын кодчилол', [5], 4, []),
         ('6.Мэдээллэн-загварыг-дүрслэх-арга.docx', 'Мэдээллэн загварыг дүрслэх арга', [6], 5, []),
         ('7.Мэдээллэн-загвар-бүтээх-жишээ.docx', 'Мэдээллэн загвар бүтээх жишээ', [7], 6, [])]),
 dict(id='u2', n=2, dir='2.Компьютер 6цаг', title='Компьютер', hours='6 цаг', color='#818cf8',
      plan='Нэгж2.Компьютер.docx', png='Компьютерийн нэгж агуулга.png',
      extra=[('нэгж2 Ажлын хуудас.docx', 'Нэгжийн ажлын хуудас (3 түвшинтэй даалгавар)', 'ws')],
      prj_extra=[('komputer-ajlyn-khuudas/Ajlyn_khuudas_1.2_Kompyuter_BUGD.pdf', 'Ажлын хуудас – бүх 6 хичээл (нэг PDF)', 'ws'),
                 ('komputer-ajlyn-khuudas/Ajlyn_khuudas_Word_6.zip', 'Ажлын хуудас – Word 6 файл (zip)', 'ws')],
      el=dict(key='computer', name='Компьютер', url=GH + '7Computer/', pkg='kompyuter-7'),
      L=[('1.Компьютер мэдээллийг дүрслэх, мэдээлэл боловсруулах.docx', 'Компьютерт мэдээллийг дүрслэх, мэдээлэл боловсруулах', [8, 9], 1,
          ['komputer-ajlyn-khuudas/Ajlyn_khuudas_1_Medeelel_durslekh']),
         ('2.Файл удирдах систем.docx', 'Файл удирдах систем', [10], 2, ['komputer-ajlyn-khuudas/Ajlyn_khuudas_2_Fail_udirdakh']),
         ('3.Дадлага хичээл.docx', 'Дадлага хичээл: файл удирдах (бататгал)', [11], 3, ['komputer-ajlyn-khuudas/Ajlyn_khuudas_3_Fail_udirdakh_batatgal']),
         ('4.Мэдээлэл хадгалах төхөөрөмж, хадгалах.docx', 'Мэдээлэл хадгалах төхөөрөмж', [12], 4, ['komputer-ajlyn-khuudas/Ajlyn_khuudas_4_Khadgalakh_tukhuurumj']),
         ('5.Вирус, хөнөөлт программаас хамгаалах.docx', 'Вирус, хөнөөлт программаас хамгаалах', [13], 5, ['komputer-ajlyn-khuudas/Ajlyn_khuudas_5_Virusees_khamgaalakh']),
         ('6. Үнэлгээ.docx', 'Нэгжийн үнэлгээ', [14], 6, ['komputer-ajlyn-khuudas/Ajlyn_khuudas_6_Bulgiin_unelgee'])]),
 dict(id='u3', n=3, dir='3.Бичвэр мэдээлэл боловсруулах технологи 9 цаг', title='Баримт бичиг боловсруулах технологи', hours='9 цаг', color='#22d3ee',
      plan='Нэгж3.Баримт бичиг боловсруулах технологи.docx', png='Баримт бичиг нэгж агуулга.png',
      extra=[('нэгж3 Ажлын хуудас.docx', 'Нэгжийн ажлын хуудас', 'ws'), ('түвшинтэй даалгавар.docx', '3 түвшинтэй даалгавар', 'tier')],
      prj_extra=[('bytsan-nom-video/Byatskhan_nom_sedeljuulekh.mp4', 'Видео: Бяцхан ном – сэдэлжүүлэх', 'video'),
                 ('bytsan-nom-video/hadmal.srt', 'Видеоны хадмал (.srt)', 'video')],
      el=dict(key='word', name='Баримт бичиг (MS Word)', url=GH + '7WORD/', pkg='barimt-bichig-7, word-2010-2013-7'),
      L=[('1.Бяцхан ном бүтээцгээе.docx', 'Бяцхан ном бүтээцгээе!', [15], 1, ['bytsan-nom-video/ajlyn-khuudas/Ajlyn_khuudas_Byatskhan_nom']),
         ('2.Бататгал.docx', 'Бататгал: мэдээллээ зөв дүрсэлье', [16], 2, ['bytsan-nom-batatgal/Ajlyn_khuudas_Batatgal_Medeelel_durslekh']),
         ('3.Цуглуулсан мэдээллээ боловсруулцгаая.docx', 'Цуглуулсан мэдээллээ боловсруулцгаая', [17], 3, ['bytsan-nom-b3-ajlyn-khuudas/Ajlyn_khuudas_B3_Medeelel_bolovsruulakh']),
         ('4.Баримтад зураг дүрс оруулах.docx', 'Баримтад зураг, дүрс оруулах', [21], 4, ['bytsan-nom-b4-ajlyn-khuudas/Ajlyn_khuudas_B4_Zurag_durs_oruulakh']),
         ('5.Бататгал.docx', 'Бататгал: зураг, дүрс', [22], 5, ['bytsan-nom-b5-ajlyn-khuudas/Ajlyn_khuudas_B5_Batatgal_Zurag_durs']),
         ('6.Баримтад хүснэгт оруулах.docx', 'Баримтад хүснэгт оруулах', [23], 6, ['bytsan-nom-b6-ajlyn-khuudas/Ajlyn_khuudas_B6_Khusnegt_oruulakh']),
         ('7.Бататгал.docx', 'Бататгал: хүснэгт', [24], 7, ['bytsan-nom-b7-ajlyn-khuudas/Ajlyn_khuudas_B7_Batatgal_Khusnegt']),
         ('8.Бие даалт.docx', 'Бие даалт: «Усаа хайрлая» бяцхан ном', [25], 8, ['bytsan-nom-b8-ajlyn-khuudas/Ajlyn_khuudas_B8_Bie_daalt_Usaa_hairlaya']),
         ('9.Баримт хэвлэх.docx', 'Баримт хэвлэх', [26], 9, ['bytsan-nom-b9-ajlyn-khuudas/Ajlyn_khuudas_B9_Barimt_khevlekh'])]),
 dict(id='u4', n=4, dir='4.Зураг боловсруулах технологи 7 цаг', title='Зураг боловсруулах технологи', hours='7 цаг', color='#a78bfa',
      plan='Нэгж4.Зураг боловсруулах технологи.docx', png='Зураг боловсруулах технологи агуулга.png',
      extra=[('нэгж4 Ажлын хуудас.docx', 'Нэгжийн ажлын хуудас', 'ws'), ('түвшинтэй даалгавар.docx', '3 түвшинтэй даалгавар', 'tier')],
      prj_extra=[('zurag-infographic/Zurag_bolovsruulakh_tekhnologi.png', 'Инфографик: Зураг боловсруулах технологи', 'img')],
      el=dict(key='zurag', name='Зураг боловсруулах (Paint.NET)', url=GH + '7ZURAG-BOLOVSRUULAH-/', pkg='zurag-bolovsruulakh-7'),
      L=[('1. Зургийн давхарга.docx', 'Зургийн давхарга гэж юу вэ?', [27], 1, ['zurgiin-davkharga-ajlyn-khuudas/Ajlyn_khuudas_Zurgiin_davkharga']),
         ('2. БАТАТГАЛ (Зургийн давхарга ба давхаргатай зураглал).docx', 'Бататгал: давхарга ба давхаргатай зураглал', [28], 2, ['zurgiin-davkharga-batatgal-ajlyn-khuudas/Ajlyn_khuudas_Batatgal_Zurgiin_davkharga']),
         ('3. Зураг зурах засварлах.docx', 'Зураг зурах, засварлах', [29], 3, ['zurag-zurakh-zasvarlakh-ajlyn-khuudas/Ajlyn_khuudas_Zurag_zurakh_zasvarlakh']),
         ('4. Бие даалт.docx', 'Бие даалт: давхарга ашиглан бүтээл', [30], 4, ['bie-daalt-davkharga-ajlyn-khuudas/Ajlyn_khuudas_Bie_daalt_Davkharga']),
         ('5. Зураг болон бичвэрийг хэлбэржүүлэх.docx', 'Зураг болон бичвэрийг хэлбэржүүлэх', [32], 5, ['zurag-bichver-khelberjuulekh-ajlyn-khuudas/Ajlyn_khuudas_Zurag_bichver_khelberjuulekh']),
         ('6. Бататгал.docx', 'Бататгал: зураг засвар ба хэлбэржүүлэлт', [33], 6, ['batatgal-zurag-bolovsruulakh-ajlyn-khuudas/Ajlyn_khuudas_Batatgal_Zurag_bolovsruulakh']),
         ('7. Үнэлгээ.docx', 'Нэгжийн үнэлгээ', [34], 7, [])]),
 dict(id='u5', n=5, dir='5.Танилцуулга бэлтгэх технологи 3 цаг', title='Танилцуулга боловсруулах технологи', hours='3 цаг', color='#2dd4bf',
      plan='Нэгж5.Танилцуулга боловсруулах технологи.docx', png='Танилцуулга боловсруулах технологи агуулга.png',
      extra=[('нэгж5 Ажлын хуудас.docx', 'Нэгжийн ажлын хуудас', 'ws'), ('танилцуулга боловсруулах технологи ажлын хуудас.docx', 'Танилцуулга боловсруулах технологи ажлын хуудас', 'ws')],
      prj_extra=[('taniltsuulga-3-ajlyn-khuudas/Ajlyn_khuudas_Taniltsuulga_3_khicheel.pdf', 'Ажлын хуудас – 3 хичээл (PDF)', 'ws'),
                 ('taniltsuulga-3-ajlyn-khuudas/Ajlyn_khuudas_Taniltsuulga_3_khicheel.docx', 'Ажлын хуудас – 3 хичээл (Word)', 'ws')],
      el=dict(key='ppt', name='Танилцуулга (PowerPoint)', url=GH + '7Taniltsuulga-suuli/', pkg='powerpoint-tanilcuulga-7'),
      L=[('1. Танилцуулгын бүтэц онцлог. Танилцуулга бэлтгэх.docx', 'Танилцуулгын бүтэц, онцлог. Танилцуулга бэлтгэх', [35], 1, []),
         ('2. Танилцуулга дахь төрөл бүрийн объект.docx', 'Танилцуулга дахь төрөл бүрийн объект', [36], 3, []),
         ('3. Танилцуулга дахь объектод хөдөлгөөн оруулах.docx', 'Танилцуулга дахь объектод хөдөлгөөн оруулах', [37], 4, [])]),
 dict(id='u6', n=6, dir='6.Цахим харилцаа интернэт технологи 3 цаг', title='Цахим харилцаа, интернэт технологи', hours='3 цаг', color='#60a5fa',
      plan='Нэгж6.Цахим харилцаа, интернэт технологи.docx', png='Цахим харилцааны соёл ба аюулгүй байдал агуулга.png',
      extra=[('нэгж6 Ажлын хуудас.docx', 'Нэгжийн ажлын хуудас', 'ws')],
      prj_extra=[('tsakhim-khariltsaa-ajlyn-khuudas/Ajlyn_khuudas_Tsakhim_khariltsaa_Internet.pdf', 'Ажлын хуудас – цахим харилцаа, интернэт (PDF)', 'ws'),
                 ('tsakhim-khariltsaa-ajlyn-khuudas/Ajlyn_khuudas_Tsakhim_khariltsaa_Internet.docx', 'Ажлын хуудас – цахим харилцаа, интернэт (Word)', 'ws')],
      el=dict(key='tsakhim', name='Цахим харилцаа, интернэт', url=GH + '7tsahim-hariltsaa-/', pkg='tsakhim-khariltsaa-7-v2'),
      L=[('1. Цахим харилцаа интернэтээс мэдээлэл татах.docx', 'Цахим харилцаа, интернэтээс мэдээлэл татах', [38], 1, []),
         ('2. Цахим шуудан түүний хэрэглээ цахим харилцан яриа.docx', 'Цахим шуудан, цахим харилцан яриа', [39], 2, []),
         ('3. Үнэлгээ.docx', 'Нэгжийн үнэлгээ', [40], 3, [])]),
]

PLAN_CSS = open(os.path.join(SRC, 'plan.css')).read()

def render_plan(src, out_name, title):
    html = subprocess.run(['pandoc', '-f', 'docx', '-t', 'html5', '--embed-resources', '--standalone',
                           '--metadata', 'title=' + title, src], capture_output=True, text=True, cwd='/tmp').stdout
    m = re.search(r'<body>(.*)</body>', html, re.S)
    body = m.group(1) if m else ''
    body = re.sub(r'<header id="title-block-header">.*?</header>', '', body, flags=re.S)
    body = re.sub(r'<script.*?</script>', '', body, flags=re.S | re.I)
    body = re.sub(r'\son\w+="[^"]*"', '', body)
    text_len = len(re.sub(r'<[^>]+>', '', body).strip())
    page = ('<!DOCTYPE html><html lang="mn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; font-src \'self\'; style-src \'unsafe-inline\'">'
            f'<title>{title}</title><style>{PLAN_CSS}</style></head><body><main>{body}</main></body></html>')
    open(os.path.join(PLANS, out_name), 'w').write(page)
    return text_len

def unit_meta(path):
    d = docx.Document(path)
    paras = [p.text.strip() for p in d.paragraphs if p.text.strip()]
    meta = {'goal': '', 'obj': [], 'result': '', 'keys': '', 'span': ''}
    mode = None
    for t in paras:
        low = t.lower()
        if t.startswith('Хугацаа'): meta['span'] = t.split(':', 1)[-1].strip(); continue
        if t.startswith('Сэдэв') or t.startswith('Хамрах'): continue
        if t == 'Зорилго': mode = 'goal'; continue
        if t == 'Зорилт': mode = 'obj'; continue
        if t.startswith('Хүлээгдэж'):
            rest = t.split(':', 1)[1].strip() if ':' in t else ''
            mode = 'result'
            if rest: meta['result'] = rest; mode = None
            continue
        if t.startswith('Түлхүүр'): meta['keys'] = t.split(':', 1)[-1].strip(); mode = None; continue
        if 'суралцахуйн зорилт' in low or t.startswith('Агуулгын') or t.startswith('НЭГЖ') or t.startswith('Сэдвийн'): mode = None; continue
        if mode == 'goal': meta['goal'] += (' ' if meta['goal'] else '') + t
        elif mode == 'obj': meta['obj'].append(t)
        elif mode == 'result': meta['result'] += (' ' if meta['result'] else '') + t
    if len(meta['obj']) > 12: meta['obj'] = meta['obj'][:12]
    return meta

def prj_ws(base, lid, idx):
    out = []
    for ext in ('pdf', 'docx'):
        p = os.path.join(PRJ, base + '.' + ext)
        if os.path.exists(p):
            f = copy(p, f'ws/{lid}/{os.path.basename(p)}')
            f.update(kind=ext, label=('Ажлын хуудас (PDF)' if ext == 'pdf' else 'Ажлын хуудас (Word)'))
            out.append(f)
    if not out: print('MISSING ws', base)
    return out

units, lessons = [], []
for u in U:
    ud = os.path.join(RAR, u['dir'])
    res = []
    f = copy(os.path.join(ud, u['plan']), f"{u['id']}/negj-tolovlogoo.docx"); f.update(kind='docx', label='Нэгж хичээлийн хөтөлбөр (Word)', type='plan'); res.append(f)
    render_plan(os.path.join(ud, u['plan']), f"{u['id']}.html", 'Нэгж ' + str(u['n']) + '. ' + u['title'])
    f = copy(os.path.join(ud, u['png']), f"{u['id']}/agulga.png"); f.update(kind='png', label='Нэгжийн агуулгын зураглал', type='img'); res.append(f)
    for i, (fn, label, typ) in enumerate(u.get('extra', [])):
        f = copy(os.path.join(ud, fn), f"{u['id']}/{typ}-{i+1}.docx"); f.update(kind='docx', label=label, type=typ); res.append(f)
    for i, (rel, label, typ) in enumerate(u.get('prj_extra', [])):
        p = os.path.join(PRJ, rel); ext = rel.rsplit('.', 1)[1]
        f = copy(p, f"{u['id']}/{os.path.basename(p)}"); f.update(kind=ext, label=label, type=typ); res.append(f)
    meta = unit_meta(os.path.join(ud, u['plan']))
    lids = []
    for i, (fn, title, weeks, site_l, wsl) in enumerate(u['L']):
        lid = f"{u['id']}-l{i+1}"
        src = os.path.join(ud, fn)
        plan = copy(src, f"{u['id']}/{lid}-eelj.docx")
        tl = render_plan(src, f'{lid}.html', title)
        ws = []
        for b in wsl: ws += prj_ws(b, lid, i)
        prow = [p for p in program if p['week'] in weeks]
        lessons.append(dict(id=lid, unit=u['id'], n=i + 1, title=title, weeks=weeks, site=site_l,
                            plan=plan['path'], planRar=plan['rar'], planSrc=plan['src'], planDir=plan['dir'], planHtml=f'plans/{lid}.html', planEmpty=tl < 40, ws=ws,
                            prog=[program.index(p) for p in prow]))
        lids.append(lid)
    units.append(dict(id=u['id'], n=u['n'], title=u['title'], hours=u['hours'], color=u['color'], meta=meta,
                      planHtml=f"plans/{u['id']}.html", res=res, el=u['el'], lessons=lids))

general = []
for src, rel, label, kind in [
    ('7_анги_хөтөлбөр.docx', 'hotolbor/7-r-angi-hotolbor-2026-2027.docx', 'Сургалтын хөтөлбөр 2026–2027 (Word)', 'docx'),
    ('Мэдээллийн технологи_ 7-р ангийн хөтөлбөр (1).png', 'hotolbor/7-r-angi-hotolbor.png', 'Хөтөлбөрийн зураглал', 'png'),
    ('7-р анги сурах бичиг.pdf', 'hotolbor/7-r-angi-surah-bichig.pdf', 'Сурах бичиг – Мэдээллийн технологи 7 (PDF)', 'pdf')]:
    f = copy(os.path.join(RAR, src), rel); f.update(kind=kind, label=label); general.append(f)

data = dict(program=program, units=units, lessons=lessons, general=general)
open(os.path.join(SRC, 'data.js'), 'w').write('const DATA=' + json.dumps(data, ensure_ascii=False) + ';\n')
empty = [l['id'] for l in lessons if l['planEmpty']]
print('units', len(units), 'lessons', len(lessons), 'empty plans', empty)
print('program weeks', [p['week'] for p in program])

# thumbnails
from PIL import Image
IMG = os.path.join(SITE, 'img')
def thumb(src, name, w=560):
    im = Image.open(src).convert('RGB'); r = w / im.width
    im.resize((w, int(im.height * r)), Image.LANCZOS).save(os.path.join(IMG, name), quality=82, optimize=True)
for u in U: thumb(os.path.join(RAR, u['dir'], u['png']), f"thumb-{u['id']}.jpg")
thumb(os.path.join(RAR, 'Мэдээллийн технологи_ 7-р ангийн хөтөлбөр (1).png'), 'thumb-hotolbor.jpg', 720)
