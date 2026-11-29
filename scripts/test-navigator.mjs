import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

// Small original, selectable-text PDFs. Their layout is intentionally simple.
function pdf(lines) {
  const stream =
    'BT /F1 12 Tf 30 440 Td 18 TL ' +
    lines.map((s) => '(' + s.replace(/[()\\]/g, '\\$&') + ') Tj T*').join('\n') +
    ' ET';
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 500] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach((obj, i) => {
    offsets.push(out.length);
    out += i + 1 + ' 0 obj\n' + obj + '\nendobj\n';
  });
  const offset = out.length;
  return (
    out +
    'xref\n0 6\n0000000000 65535 f \n' +
    offsets
      .slice(1)
      .map((n) => String(n).padStart(10, '0') + ' 00000 n \n')
      .join('') +
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' +
    offset +
    '\n%%EOF'
  );
}
export async function checkNavigator({ root, run, click, until, send }) {
  const files = [];
  for (const [name, lines] of Object.entries({
    Syllabus: ['Module 1', 'Routing: neighbor updates', 'Checksums'],
    Lecture: ['Routing uses updates from neighbors to compare path costs.'],
    PaperA: ['Module 1', '1. Explain routing using neighbor updates. (5 marks)'],
    PaperB: ['Module 1', '1. Explain routing using neighbor updates. (3 marks)'],
  })) {
    const file = path.join(root, name + '.pdf');
    await writeFile(file, pdf(lines));
    files.push(file);
  }
  await run(
    "chrome.storage.local.set({'pki.library':{version:1,spaces:[{id:'net',name:'Networks',learningGoal:'Understand routing'}],links:[],articles:[]}})",
  );
  await click('Spaces');
  const reveal = async (prefix) =>
    until(() =>
      run(
        `(()=>{const s=[...document.querySelectorAll('summary')].find(s=>s.checkVisibility()&&s.textContent.startsWith(${JSON.stringify(prefix)}));if(!s)return false;s.parentElement.open=true;return true})()`,
      ),
    ).catch(async (e) => {
      throw Error(prefix + ' ' + (await run('document.body.innerText.slice(-3500)')) + ' ' + e.message);
    });
  const upload = async (label, files) => {
    const found = await run(
      `(()=>{const l=[...document.querySelectorAll('label')].find(l=>l.checkVisibility()&&l.textContent.startsWith(${JSON.stringify(label)}));if(!l)return false;l.querySelector('input').id='fixture-upload';return true})()`,
    );
    assert.ok(found, label);
    const dom = await send('DOM.getDocument');
    const node = await send('DOM.querySelector', { nodeId: dom.root.nodeId, selector: '#fixture-upload' });
    await send('DOM.setFileInputFiles', { nodeId: node.nodeId, files });
    await run("document.querySelector('#fixture-upload')?.removeAttribute('id')");
  };
  const obj = () =>
    run("chrome.storage.local.get('pki.library').then(d=>d['pki.library'].spaces[0].objective)");
  await reveal('Add study objective');
  await click('Save objective');
  await reveal('Syllabus and roadmap');
  await upload('Syllabus PDF', [files[0]]);
  await click('Confirm topics');
  await until(async () => (await obj())?.topics.length === 2);
  await reveal('Topic materials');
  await upload('Import lecture notes', [files[1]]);
  await until(() =>
    run("[...document.querySelectorAll('select option')].some(o=>o.textContent.includes('Lecture.pdf'))"),
  );
  await click('Suggest topic material');
  await reveal('Lecture.pdf');
  await click('Confirm mapping to Routing');
  await reveal('Previous-year question bank');
  await upload('Question paper PDFs', files.slice(2));
  for (let i = 1; i <= 2; i++) {
    await until(() =>
      run(
        "(()=>{const c=[...document.querySelectorAll('input[type=checkbox]')].find(c=>c.checkVisibility()&&c.parentElement.textContent.includes('Confirm this mapping'));if(!c)return false;c.click();return true})()",
      ),
    );
    await click('Save reviewed paper');
    await until(async () => (await obj()).papers.length === i);
  }
  await click('Home');
  await click('Study now');
  await run(
    "(()=>{const t=[...document.querySelectorAll('textarea')].find(t=>t.checkVisibility()&&t.parentElement.textContent.includes('Answer from memory'));Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'Compare neighbor costs');t.dispatchEvent(new Event('input',{bubbles:true}))})()",
  );
  await click('Record exam attempt');
  await click('Mark as studied');
  const saved = await until(async () => {
    const o = await obj();
    return o.activity.length === 2 && o;
  });
  assert.equal(saved.maps.length, 1);
  assert.deepEqual(
    saved.papers.map((p) => [p.questions[0].page, p.questions[0].marks, p.questions[0].confirmed]),
    [
      [1, 5, true],
      [1, 3, true],
    ],
  );
  await click('Spaces');
  await reveal('Progress, gaps');
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: root });
  await click('Export study report');
  const report = await until(() => readFile(path.join(root, 'PKI-study-report.md'), 'utf8').catch(() => ''));
  for (const text of ['5 marks', '3 marks', 'Not marked studied', 'attempted', 'Lecture.pdf'])
    assert.ok(report.includes(text), text);
  await reveal('Previous-year question bank');
  await reveal('Module 1 · Q1');
  await click('Read source · page 1');
  await until(() =>
    run(
      "document.body.innerText.includes('Source page 1')&&document.body.innerText.includes('Explain routing using neighbor updates')",
    ),
  );
  await click('Back to Spaces');
  console.log(
    'Chromium processed four original PDFs through the offline navigator, saved page references and marks, recorded an attempt and studied topic, verified the exported report, and opened the paper reader.',
  );
}
