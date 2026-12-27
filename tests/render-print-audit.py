"""Rasterize the actual Chromium PDFs and generate per-template comparisons."""
import json, pathlib, fitz
from PIL import Image, ImageDraw
out=pathlib.Path('print-test-output')
report=json.loads((out/'layout-audit.json').read_text())
pngdir=out/'raster-pages'; pngdir.mkdir(exist_ok=True)
for pdf in sorted(out.glob('*.pdf')):
    with fitz.open(pdf) as doc:
        for i,page in enumerate(doc):
            pix=page.get_pixmap(matrix=fitz.Matrix(1.2,1.2),alpha=False)
            pix.save(pngdir/f'{pdf.stem}-{i+1:03}.png')
sizes=['original','letter','a4','a5','a5-cut']
ids=list(report['letter'])
sheets={s:0 for s in sizes}
comp=out/'template-comparisons';comp.mkdir(exist_ok=True)
for id in ids:
    cells=[]
    for size in sizes:
        if size not in report: continue
        info=report[size][id]
        if size=='a5-cut':
            # Imposed leaf shares a sheet with the previous or next template.
            leaf=sheets[size]; idx=leaf//2+1
            source=Image.open(pngdir/f'all-a5-cut-{idx:03}.png').convert('RGB')
            w,h=source.size
            source=source.crop((0 if leaf%2==0 else w//2,0,w//2 if leaf%2==0 else w,h))
        else:
            stem='original-letter' if size=='original' else 'all-'+size
            source=Image.open(pngdir/f'{stem}-{sheets[size]+1:03}.png').convert('RGB')
        sheets[size]+=info['count']
        source.thumbnail((430,610))
        cells.append((size,source,info))
    board=Image.new('RGB',(450*len(cells),660),'#eaeaea');draw=ImageDraw.Draw(board)
    for i,(size,source,info) in enumerate(cells):
        x=i*450
        draw.text((x+10,8),f'{id} | {size}',fill='black')
        draw.text((x+10,25),f'{info["count"]} page(s), fit {min(info["zooms"]):.2f}, clip flags {len(info["clipping"])}',fill='black')
        board.paste(source,(x+(450-source.width)//2,43))
    board.save(comp/f'{id}.png')
# Overview contact sheets per paper size. Actual full-resolution pages remain in raster-pages.
for stem in ['original-letter','all-letter','all-a4','all-a5','all-a5-cut','all-rm','cut-duplex-odd','cut-week-five-duplex']:
    images=sorted(pngdir.glob(stem+'-*.png'))
    for start in range(0,len(images),12):
        group=images[start:start+12]
        board=Image.new('RGB',(4*250,3*340),'#e5e5e5');draw=ImageDraw.Draw(board)
        for j,file in enumerate(group):
            im=Image.open(file).convert('RGB'); im.thumbnail((240,310))
            x=(j%4)*250;y=(j//4)*340
            board.paste(im,(x+(250-im.width)//2,y+20))
            draw.text((x+5,y+4),file.stem,fill='black')
        board.save(out/f'contact-{stem}-{start//12+1}.png')
lines=['# Layout audit (actual Chromium PDFs)','',
       'CSS metrics include effective zoom and physical row height. Text clipping flags use browser geometry; inspect raster pages to confirm.',
       '', '| Size | Templates | Pages | Lowest fit | Text clip flags | Outside paper flags |','|---|---:|---:|---:|---:|---:|']
for s,data in report.items():
    clips=[c for x in data.values() for c in x['clipping']]
    pages=sum(x['count'] for x in data.values())
    lines.append(f'| {s} | {len(data)} | {pages} | {min(z for x in data.values() for z in x["zooms"]):.3f} | {len(clips)} | {sum(c["outsidePaper"] for c in clips)} |')
lines+=['','## Per-template comparison','','| Template | A4 fit | A5 fit | Letter/A5 title size | Letter/A5 writing-line height (mm) | Letter/A5 checkbox count | A4/A5 clip flags |','|---|---:|---:|---|---|---|---|']
def m(row,key,prop):
    return (row['metrics'].get(key) or {}).get(prop,'—')
for id in ids:
    l,a,b=(report[s][id] for s in ['letter','a4','a5'])
    lines.append(f'| {id} | {min(a["zooms"]):.3f} | {min(b["zooms"]):.3f} | {m(l,".pg-title","fontSize")} / {m(b,".pg-title","fontSize")} | {m(l,".wline","effectiveHeightMm")} / {m(b,".wline","effectiveHeightMm")} | {m(l,".cb","count")} / {m(b,".cb","count")} | {len(a["clipping"])} / {len(b["clipping"])} |')
lines+=['','## Text clipping flags','','These are geometric flags, not automatically confirmed defects.']
for s,data in report.items():
    for id,x in data.items():
        for c in x['clipping']:
            lines.append(f'- {s} / {id} / page {c["page"]}: {c["text"]} (outside paper: {c["outsidePaper"]})')
(out/'layout-audit.md').write_text('\n'.join(lines)+'\n')
print('\n'.join(lines[:15]))
