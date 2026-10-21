const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const createBrowser = require('./helpers/browser.cjs');

test('HTML直接起動で利用者・写真・セット検索・一括返却・履歴・バックアップ復元', { timeout: 60000 }, async (t) => {
  const { evaluate, settle, navigate, reload, command } = await createBrowser(t);
  async function input(selector, value) {
    await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  }
  async function click(selector) { await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); await settle(); }
  async function submit(selector) { await evaluate(`document.querySelector(${JSON.stringify(selector)}).requestSubmit()`); await settle(); }
  await input('#bulk-equipment-names', 'PC-01\n充電器\nケーブル'); await submit('#bulk-equipment-form');
  await input('#user-name', '山田 太郎'); await submit('#user-form');
  assert.equal(await evaluate("document.querySelector('#user-list li').textContent"), '山田 太郎');
  await click('[data-detail-id]');
  await input('#detail-category', 'PC'); await input('#detail-memo', '<img src=x onerror=alert(1)> 注意事項');
  await evaluate(`(() => {
    const canvas = document.createElement('canvas'); canvas.width = 40; canvas.height = 40;
    canvas.getContext('2d').fillRect(0, 0, 40, 40);
    const bytes = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), c => c.charCodeAt(0));
    const transfer = new DataTransfer(); transfer.items.add(new File([bytes], '備品.png', { type: 'image/png' }));
    document.getElementById('detail-photo').files = transfer.files;
    document.getElementById('detail-photo').dispatchEvent(new Event('change'));
  })()`);
  for (let i = 0; i < 40 && await evaluate("document.getElementById('detail-photo-preview').hidden"); i++) await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(await evaluate("document.getElementById('detail-photo-preview').hidden"), false);
  await submit('#detail-form');
  assert.equal(await evaluate("document.getElementById('detail-dialog').open"), false);
  assert.equal(await evaluate("document.querySelectorAll('#equipment-list img').length"), 1);
  assert.match(await evaluate("document.querySelector('#equipment-list').textContent"), /<img src=x/);
  assert.equal(await evaluate("document.querySelectorAll('#equipment-list img[onerror]').length"), 0);
  await input('#set-name', '出張セット'); await input('#set-category', '出張');
  await evaluate("Array.from(document.querySelectorAll('#set-members input')).slice(0, 2).forEach(el => el.checked = true)");
  await submit('#set-form');
  assert.equal(await evaluate("document.querySelectorAll('#equipment-list li').length"), 4);
  await input('#catalog-kind', 'set'); assert.equal(await evaluate("document.querySelectorAll('#equipment-list li').length"), 1);
  await input('#category-search', '出張'); assert.equal(await evaluate("document.querySelectorAll('#equipment-list li').length"), 1);
  await input('#catalog-kind', 'single'); assert.equal(await evaluate("document.querySelectorAll('#equipment-list li').length"), 0);
  await input('#category-search', 'PC'); assert.equal(await evaluate("document.querySelectorAll('#equipment-list li').length"), 1);
  await click('#clear-search');
  await navigate('reservation.html');
  assert.equal(await evaluate("document.querySelector('#registered-users option').value"), '山田 太郎');
  await input('#reservation-kind', 'set'); await input('#reservation-category', '出張');
  assert.equal(await evaluate("document.querySelectorAll('#item-name option').length"), 2);
  const setId = await evaluate("document.querySelectorAll('#item-name option')[1].value");
  await input('#item-name', setId);
  assert.equal(await evaluate("document.querySelectorAll('.selection-chip').length"), 2);
  await input('#reservation-kind', 'single'); await input('#reservation-category', '');
  const singleId = await evaluate("document.querySelectorAll('#item-name option')[1].value");
  await input('#item-name', singleId);
  assert.equal(await evaluate("document.querySelectorAll('.selection-chip').length"), 2, '単品とセットの重複選択を除く');
  await input('#registration-type', 'borrowed'); await input('#borrower-name', '山田 太郎'); await submit('#loan-form');
  assert.equal(await evaluate("document.querySelectorAll('#item-list tr').length"), 2);
  assert.match(await evaluate("document.querySelector('.record-time').textContent"), /貸出開始：\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}/);
  await click('#select-all-returns'); await input('#borrower-search', '誰もいない');
  assert.equal(await evaluate("document.getElementById('return-selected').disabled"), true, '検索変更で返却選択を解除');
  await input('#borrower-search', '山田'); await click('#select-all-returns'); await click('#return-selected');
  assert.equal(await evaluate("document.getElementById('count-returned').textContent"), '2');
  await click('#clear-search'); await click('[data-detail-id]');
  assert.match(await evaluate("document.getElementById('equipment-history').textContent"), /返却済み：山田 太郎/);
  assert.match(await evaluate("document.getElementById('equipment-history').textContent"), /貸出開始：/);
  assert.match(await evaluate("document.getElementById('equipment-history').textContent"), /返却：/);
  await click('#detail-close');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'equipment-backup-'));
  await command('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }); await click('#backup-export');
  let file;
  for (let i = 0; i < 50; i++) { file = fs.readdirSync(dir).find(name => name.endsWith('.json')); if (file) break; await new Promise(resolve => setTimeout(resolve, 40)); }
  assert.ok(file, 'JSONバックアップをローカルファイルにダウンロード');
  const raw = fs.readFileSync(path.join(dir, file), 'utf8');
  assert.equal(JSON.parse(raw).data['equipment-loan-catalog'].sets.length, 1);
  await input('#user-name', '復元で戻す名前'); await submit('#user-form');
  async function upload(rawText) {
    await evaluate(`(() => { const transfer = new DataTransfer(); transfer.items.add(new File([${JSON.stringify(rawText)}], 'backup.json', { type: 'application/json' })); const el = document.getElementById('backup-file'); el.files = transfer.files; el.dispatchEvent(new Event('change')); })()`); await settle();
  }
  await upload('{broken'); assert.equal(await evaluate("document.getElementById('restore-dialog').open"), false);
  assert.equal(await evaluate("document.querySelectorAll('#user-list li').length"), 2);
  await upload(raw); assert.equal(await evaluate("document.getElementById('restore-dialog').open"), true);
  await click('#restore-cancel'); assert.equal(await evaluate("document.querySelectorAll('#user-list li').length"), 2);
  await upload(raw); await click('#restore-confirm');
  assert.equal(await evaluate("document.querySelectorAll('#user-list li').length"), 1);
  await reload(); assert.equal(await evaluate("document.querySelectorAll('#equipment-list img').length"), 1);
  await input('#category-search', 'PC'); assert.equal(await evaluate("document.querySelectorAll('#equipment-list li').length"), 1);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  await evaluate("localStorage.setItem(EquipmentLoans.STORAGE_KEY, '{broken')"); await reload();
  assert.equal(await evaluate("document.getElementById('equipment-register-button').disabled"), true);
  assert.equal(await evaluate("document.getElementById('backup-file').disabled"), false);
  await upload(raw); await click('#restore-confirm');
  assert.equal(await evaluate("document.getElementById('equipment-register-button').disabled"), false);
  assert.equal(await evaluate("document.querySelectorAll('#equipment-list li').length"), 4);
  const shot = await command('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync('/tmp/bihinkanri-catalog.png', Buffer.from(shot.data, 'base64'));
});
