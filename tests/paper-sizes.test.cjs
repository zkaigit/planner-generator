const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const js = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].at(-1)[1];
const source = js.slice(0, js.indexOf('(function init()'));
const classes = new Set();
const fields = {
  'inp-date': '2027-01-04', 'inp-week': '2027-W01', 'inp-month': '2027-01',
  'inp-year': '2027', 'inp-quarter': '1', 'inp-project': 'Example project',
  'inp-person': 'Example person', 'inp-topic': 'Example topic', 'inp-start-time': '8',
  'inp-end-time': '17', 'inp-slot-size': '30', 'inp-tasks': '10',
  'inp-bible-range': 'full', 'inp-bible-from': '0', 'inp-bible-to': '65'
};
const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, { value: fields[id] || '', checked: false, style: {}, textContent: ''});
  return elements.get(id);
};
const storage = new Map();
const context = vm.createContext({
  console, window: {addEventListener() {}},
  localStorage: {getItem: k => storage.get(k) || null, setItem: (k,v) => storage.set(k,v)},
  document: {
    getElementById: element,
    querySelector: () => ({value:'tasks-notes'}),
    addEventListener() {},
    body: {classList: {contains: name => classes.has(name), toggle: (name, on) => on ? classes.add(name) : classes.delete(name)}}
  }
});
vm.runInContext(source, context);
for (const [size, css] of Object.entries({letter:'', a4:'210mm 297mm', a5:'148mm 210mm', 'a5-cut':'297mm 210mm', rm:'6.2124in 8.2832in'})) {
  vm.runInContext(`setPageSize('${size}')`, context);
  assert.equal(element('inp-page-size').value, size);
  assert.equal(element('page-size-css').textContent, css ? `@page { size: ${css}; margin: 0; }` : '');
  assert.equal(classes.has('size-a5'), size === 'a5' || size === 'a5-cut');
  assert.equal(classes.has('size-cut'),size === 'a5-cut');
  const outputs = vm.runInContext('Object.entries(PAGE_MAP).map(([id, fn]) => [id, fn()])', context);
  for (const [id, out] of outputs) {
    assert.match(out, /class="planner-page"/, `${size}: ${id}`);
    assert.match(out, /class="page-inner"/, `${size}: ${id}`);
    assert.doesNotMatch(out, /\b(?:undefined|NaN)\b/, `${size}: ${id}`);
  }
  console.log(`${size}: ${outputs.length} template renderers passed`);
}
vm.runInContext("setPageSize('invalid')", context);
assert.equal(element('inp-page-size').value,'letter');
assert.match(html, /body\.size-a4 \.planner-page \{ width: 210mm; height: 297mm; \}/);
assert.match(html, /body\.size-a5 \.planner-page \{ width: 148mm; height: 210mm; \}/);
console.log('Paper size switching and template generation passed (DOM stub; not a visual/PDF test).');

const plan = (leaves, duplex) => JSON.parse(vm.runInContext('JSON.stringify(planCutSides(' + JSON.stringify(leaves) + ',' + duplex + '))',context));
const leaves = [{front:'F1',back:'B1'},{front:'F2',back:'B2'},{front:'F3',back:'B3'}];
assert.deepEqual(plan(leaves,false),[['F1','F2'],['F3',null]]);
assert.deepEqual(plan(leaves,true),[['F1','F2'],['B2','B1'],['F3',null],[null,'B3']]);
assert.deepEqual(plan([{front:'F1',back:null}],true),[['F1',null],[null,null]]);
assert.deepEqual(plan([],true),[]);
console.log('Simplex, mirrored short-edge duplex, and odd count padding passed.');
