const { chromium } = require('playwright');
const { PDFDocument } = require('pdf-lib');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1400,height:1000}});
    await page.route('https://**/*', route => route.abort());
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(pathToFileURL(path.join(__dirname,'..','index.html')).href);
    await page.evaluate(() => document.getElementById('dlg-help').close());
    const ids = await page.evaluate(() => Object.keys(PAGE_MAP));
    fs.mkdirSync('print-test-output', {recursive:true});
    for (const [size, width, height] of [['a4',210,297],['a5',148,210]]) {
      await page.selectOption('#inp-page-size',size);
      let html = '', expected = 0;
      for (const id of ids) {
        await page.locator('[data-page="' + id + '"]').first().click();
        const info = await page.evaluate(() => {
          const wrapper = document.getElementById('preview-wrapper');
          const pages = [...wrapper.querySelectorAll('.planner-page')];
          return {count:pages.length, html:wrapper.innerHTML, dims:pages.map(el=>[el.offsetWidth,el.offsetHeight]), title:pages[0]?.innerText.slice(0,120)};
        });
        assert(info.count>0, size + ' ' + id);
        for (const [w,h] of info.dims) {
          assert(Math.abs(w-width*96/25.4)<=1.5, size+' '+id+' width');
          assert(Math.abs(h-height*96/25.4)<=1.5, size+' '+id+' height');
        }
        html += info.html;
        expected += info.count;
      }
      await page.evaluate(markup => {document.getElementById('preview-wrapper').innerHTML=markup;},html);
      const data = await page.pdf({path:'print-test-output/all-'+size+'.pdf',preferCSSPageSize:true, printBackground:true});
      const pdf = await PDFDocument.load(data);
      assert.equal(pdf.getPageCount(),expected,size+' page count');
      for (const p of pdf.getPages()) {
        assert(Math.abs(p.getWidth()-width*72/25.4)<1.5,size+' PDF width');
        assert(Math.abs(p.getHeight()-height*72/25.4)<1.5,size+' PDF height');
      }
      console.log(size+': '+ids.length+' templates; '+expected+' PDF pages; native media boxes verified.');
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(err=>{console.error(err); process.exitCode=1;});
