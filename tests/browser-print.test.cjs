const { chromium } = require('playwright');
const { PDFDocument } = require('pdf-lib');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const out = 'print-test-output';
const mm = 72/25.4;
const configs = [
  ['letter',215.9,279.4],['a4',210,297],['a5',148,210],
  ['a5-cut',297,210],['rm',6.2124*25.4,8.2832*25.4]
];
const report = {};
async function setup(page, file) {
  await page.route('https://**/*', route => route.abort());
  await page.goto(pathToFileURL(path.resolve(file)).href);
  await page.evaluate(() => {
    document.getElementById('dlg-help')?.close();
    for (const [id,value] of Object.entries({
      date:'2027-01-04',week:'2027-W01',month:'2027-01',year:'2027',quarter:'1',
      topic:'Factory operations',project:'Warehouse project',person:'Team member'
    })) document.getElementById('inp-'+id).value = value;
  });
}
async function inspect(page) {
  return page.evaluate(() => {
    const wrap = document.getElementById('preview-wrapper');
    const selectors = ['.pg-title','.pg-date','.sec-label','.wline','.cb-row','.cb','.num-row','.rtn-row','.pt th','.pt td','.wcc-line','.wp-cell-hdr','.wp-cell-lines .wline'];
    const props = ['fontFamily','fontSize','fontWeight','textTransform','letterSpacing','wordSpacing','lineHeight','marginBottom','paddingTop','paddingRight','paddingBottom','paddingLeft','borderBottomWidth'];
    const metrics = Object.fromEntries(selectors.map(sel => {
      const els = [...wrap.querySelectorAll(sel)], el = els[0];
      if (!el) return [sel,null];
      const cs = getComputedStyle(el);
      const zoom = Number(getComputedStyle(el.closest('.iso-content') || el).zoom) || 1;
      return [sel,{count:els.length, heightPx:el.offsetHeight, widthPx:el.offsetWidth, zoom,
        effectiveHeightMm: +(el.offsetHeight * zoom /96*25.4).toFixed(2),
        ...Object.fromEntries(props.map(p=>[p,cs[p]]))}];
    }));
    const pages = [...wrap.querySelectorAll('.planner-page')];
    const clipping = [];
    for (const [i,pg] of pages.entries()) {
      const pr = pg.getBoundingClientRect();
      const walker = document.createTreeWalker(pg,NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const n = walker.currentNode; if (!n.textContent.trim()) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        for (const rect of r.getClientRects()) {
          if (!rect.width || !rect.height) continue;
          let clip = pr;
          for (let el=n.parentElement; el && el!==pg; el=el.parentElement) {
            const cs=getComputedStyle(el);
            if (cs.overflowX==='hidden' || cs.overflowY==='hidden' || cs.overflowX==='clip' || cs.overflowY==='clip') {
              const q=el.getBoundingClientRect();
              clip={left:Math.max(clip.left,q.left),right:Math.min(clip.right,q.right),top:Math.max(clip.top,q.top),bottom:Math.min(clip.bottom,q.bottom)};
            }
          }
          if (rect.left<clip.left-2 || rect.right>clip.right+2 || rect.top<clip.top-2 || rect.bottom>clip.bottom+2) {
            clipping.push({page:i+1,text:n.textContent.trim().slice(0,100),outsidePaper:rect.left<pr.left-2||rect.right>pr.right+2||rect.top<pr.top-2||rect.bottom>pr.bottom+2});
            break;
          }
        }
      }
    }
    return {html:wrap.innerHTML,count:pages.length,dims:pages.map(el=>[el.offsetWidth,el.offsetHeight]),text:pages.map(p=>p.innerText.replace(/\s+/g,' ').trim()),metrics,clipping,
      zooms:pages.map(p=>Number(p.querySelector('.iso-content')?.style.zoom)||1)};
  });
}
async function pdfCheck(page, name, expected, w,h) {
  const data = await page.pdf({path:path.join(out,name+'.pdf'),preferCSSPageSize:true,printBackground:true});
  const pdf = await PDFDocument.load(data);
  assert.equal(pdf.getPageCount(),expected,name+' page count');
  for(const p of pdf.getPages()) {
    assert(Math.abs(p.getWidth()-w*mm)<1.5,name+' PDF width: '+p.getWidth());
    assert(Math.abs(p.getHeight()-h*mm)<1.5,name+' PDF height: '+p.getHeight());
  }
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser = await chromium.launch({headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1400,height:1000}});
    const errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    const baseline = process.env.PLANNER_BASELINE;
    if (baseline) {
      await setup(page,baseline);
      report.original={};
      let html='',expected=0;
      for (const id of await page.evaluate(()=>Object.keys(PAGE_MAP))) {
        await page.locator('[data-page="'+id+'"]').first().click();
        const {html:markup,...info}=await inspect(page);
        report.original[id]=info; html+=markup; expected+=info.count;
      }
      await page.evaluate(markup=>document.getElementById('preview-wrapper').innerHTML=markup,html);
      await pdfCheck(page,'original-letter',expected,215.9,279.4);
      await page.close();
    }
    const app=await browser.newPage({viewport:{width:1400,height:1000}});
    app.on('pageerror',e=>errors.push(e.message));
    await setup(app,'index.html');
    const ids=await app.evaluate(()=>Object.keys(PAGE_MAP));
    assert.equal(ids.length,47);
    for (const [size,w,h] of configs) {
      await app.selectOption('#inp-page-size',size);
      report[size]={};
      let html='', expected=0, leaves=[];
      for (const id of ids) {
        await app.locator('[data-page="'+id+'"]').first().click();
        const {html:markup,...info}=await inspect(app);
        assert(info.count>0,size+' '+id);
        report[size][id]=info;
        if(size==='letter'&&report.original) {
          assert.deepEqual(info.text,report.original[id].text,id+' Letter text regression');
          assert.deepEqual(info.metrics,report.original[id].metrics,id+' Letter metrics regression');
        }
        if(size==='a5-cut') {
          assert.deepEqual(info.text,report.a5[id].text,id+' A5 cut content');
          assert.deepEqual(info.metrics,report.a5[id].metrics,id+' A5 cut metrics');
          const fronts=await app.evaluate(()=>[...document.querySelectorAll('#preview-wrapper .planner-page')].map(p=>p.outerHTML));
          leaves.push(...fronts.map(front=>({front,back:null})));
        } else {html+=markup; expected+=info.count;}
        const logical=size==='a5-cut'?[148,210]:size==='rm'?[7*25.4,9.32*25.4]:[w,h];
        for(const [pw,ph] of info.dims) {
          assert(Math.abs(pw-logical[0]*96/25.4)<1.5,size+' '+id+' preview width');
          assert(Math.abs(ph-logical[1]*96/25.4)<1.5,size+' '+id+' preview height');
        }
      }
      if(size==='a5-cut') {
        await app.evaluate(leaves=>{cutPendingJob={leaves,duplex:false}},leaves);
        expected=Math.ceil(leaves.length/2);
      } else await app.evaluate(markup=>document.getElementById('preview-wrapper').innerHTML=markup,html);
      fs.writeFileSync(path.join(out,'layout-audit.json'),JSON.stringify(report,null,2));
      await pdfCheck(app,'all-'+size,expected,w,h);
      // Restore preview via actual UI (page.pdf dispatches afterprint).
      await app.locator('[data-page="weekly-cc"]').first().click();
      console.log(size+': '+ids.length+' templates; '+expected+' PDF pages; dimensions verified.');
    }
    // Actual Print button, queue, print week, single and double side ordering.
    await app.selectOption('#inp-page-size','a5-cut');
    await app.locator('[data-page="daily-slip"]').first().click();
    await app.evaluate(()=>{window.print=()=>{};doPrint()});
    assert.deepEqual(await app.evaluate(()=>[cutPendingJob.leaves.length,cutPendingJob.duplex]),[1,false]);
    await pdfCheck(app,'cut-single',1,297,210);
    await app.evaluate(()=>{
      printQueue=[];
      const base=captureParams();
      printQueue=[
        {id:1,pageId:'daily-slip',params:{...base,date:'2027-01-04'},margin:'right',back:'duplicate',label:'Monday'},
        {id:2,pageId:'daily-slip',params:{...base,date:'2027-01-05'},margin:'right',back:'duplicate',label:'Tuesday'},
        {id:3,pageId:'daily-slip',params:{...base,date:'2027-01-06'},margin:'right',back:'notes-dated',label:'Wednesday'}
      ];
      printQueueItems();
    });
    const order = await app.evaluate(()=>{
      const {leaves,duplex}=cutPendingJob;
      const order=planCutSides(leaves,duplex);
      return [duplex,leaves.length,order[0][0]===leaves[0].front,order[1][0]===leaves[1].back,order[1][1]===leaves[0].back,order[2][1]===null,order[3][0]===null,order[3][1]===leaves[2].back];
    });
    assert.deepEqual(order,[true,3,true,true,true,true,true,true]);
    await pdfCheck(app,'cut-duplex-odd',4,297,210);
    await app.evaluate(()=>{document.getElementById('inp-back-mode').value='notes';printWeekDays(5)});
    assert.deepEqual(await app.evaluate(()=>[cutPendingJob.leaves.length,cutPendingJob.duplex]),[5,true]);
    await pdfCheck(app,'cut-week-five-duplex',6,297,210);
    await app.evaluate(()=>{document.getElementById('inp-cut-marks').checked=false;doPrint();renderCutJob(cutPendingJob)});
    assert.equal(await app.locator('#cut-print-root .cut-mark').count(),0);
    await pdfCheck(app,'cut-no-guide',2,297,210);
    assert.deepEqual(errors,[]);
    console.log('Actual PDF checks: single, three-leaf duplex with mirrored back, five-day week, optional cut guide.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
