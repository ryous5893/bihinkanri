const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const setup = require('./helpers/repository.cjs');
function extended() {
  const environment = setup();
  const { app } = environment;
  const context = vm.createContext({ window: { EquipmentLoans: app } });
  for (const file of ['utils/report', 'repositories/catalogRepository', 'services/backup']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', file + '.js'), 'utf8'), context);
  environment.localStorage.removeItem = (key) => environment.data.delete(key);
  environment.storage = app.createStorageService();
  environment.catalog = app.createCatalogRepository(environment.storage);
  environment.backup = app.createBackupService(environment.storage);
  return environment;
}
async function fixtures(env) {
  const equipment = await env.equipmentRepository.addEquipmentBatch(['PC', '充電器', 'ケーブル']);
  await env.catalog.addUser(' 山田 ');
  await env.catalog.saveSet({ name: '出張セット', category: '出張', equipmentIds: equipment.slice(0, 2).map((item) => item.id) });
  await env.catalog.saveDetail({ equipmentId: equipment[0].id, category: 'PC', memo: '持ち運び用', photo: 'data:image/png;base64,YQ==' });
  return equipment;
}
test('利用者・セット・カテゴリー・写真・メモを保存し、単品とセットを検索できる', async () => {
  const env = extended(); const equipment = await fixtures(env);
  const catalog = await env.catalog.getCatalog();
  assert.equal(catalog.users[0], '山田');
  await assert.rejects(env.catalog.addUser('山田'), /登録済み/);
  await assert.rejects(env.catalog.saveSet({ name: '不正', category: '', equipmentIds: [equipment[0].id] }));
  await assert.rejects(env.catalog.saveSet({ name: '不正', category: '', equipmentIds: [equipment[0].id, 'missing'] }));
  const entries = env.app.catalogEntries(env.app.enrichEquipment(equipment, catalog), catalog);
  const untrusted = JSON.parse(JSON.stringify(catalog));
  untrusted.details[0].id = 'fake'; untrusted.details[0].name = 'fake';
  untrusted.sets[0].photo = 'https://example.invalid/tracker.png';
  const safe = env.app.catalogEntries(env.app.enrichEquipment(equipment, untrusted), untrusted);
  assert.equal(safe[0].id, equipment[0].id);
  assert.equal(safe[0].name, 'PC');
  assert.equal(safe.at(-1).photo, undefined);
  assert.equal(entries.filter((entry) => env.app.matchesCatalog(entry, 'ｐｃ', '', 'all')).length, 2);
  assert.equal(entries.filter((entry) => env.app.matchesCatalog(entry, '', '出張', 'set')).length, 1);
  assert.equal(entries.filter((entry) => env.app.matchesCatalog(entry, '', 'PC', 'single')).length, 1);
  await assert.rejects(env.catalog.saveDetail({ equipmentId: equipment[0].id, category: '', memo: '', photo: 'data:image/svg+xml;base64,YQ==' }));
  assert.equal((await env.catalog.getCatalog()).details[0].memo, '持ち運び用');
  await env.catalog.saveSet({ ...catalog.sets[0], name: '更新セット', equipmentIds: equipment.map((item) => item.id) });
  assert.equal((await env.catalog.getCatalog()).sets.length, 1);
});
test('ローカルバックアップを別の保存領域に復元し、不正な復元は既存データを保持する', async () => {
  const env = extended(); const equipment = await fixtures(env);
  await env.rawRepository.addItems(equipment.slice(0, 2).map((entry) => ({ equipmentId: entry.id, borrowerName: '山田', status: 'borrowed' })));
  const raw = await env.backup.exportBackup();
  const other = extended(); await other.equipmentRepository.addEquipment('別データ');
  await other.backup.restoreBackup(raw);
  assert.equal((await other.equipmentRepository.getAllEquipment()).length, 3);
  assert.equal((await other.rawRepository.getAllItems()).length, 2);
  assert.equal((await other.catalog.getCatalog()).details[0].photo, 'data:image/png;base64,YQ==');
  const before = [...other.data];
  for (const invalid of ['broken', '{}', raw.replace('"version": 1', '"version": 999'), raw.replace('"equipmentIds": [', '"equipmentIds": ["missing",')]) {
    await assert.rejects(other.backup.restoreBackup(invalid)); assert.deepEqual([...other.data], before);
  }
  const original = other.localStorage.setItem; let fail = true;
  other.localStorage.setItem = (key, value) => { if (key === other.app.CATALOG_STORAGE_KEY && fail) { fail = false; throw Error('quota'); } original(key, value); };
  await assert.rejects(other.backup.restoreBackup(raw), /元のデータを保持/);
  assert.deepEqual([...other.data], before);
  other.localStorage.setItem = (key, value) => { if (key === other.app.CATALOG_STORAGE_KEY) throw Error('quota'); original(key, value); };
  await assert.rejects(other.backup.restoreBackup(raw), /元のデータを保持/);
  assert.deepEqual([...other.data], before);
});
test('一括返却は全件成功または全件保持とし、同じ返却日時を保存する', async () => {
  const env = extended(); const equipment = await fixtures(env);
  const records = await env.rawRepository.addItems(equipment.map((entry) => ({ equipmentId: entry.id, borrowerName: '山田', status: 'borrowed' })));
  await assert.rejects(env.rawRepository.returnItems([records[0].id, 'missing']));
  await assert.rejects(env.rawRepository.returnItems([records[0].id, records[0].id]));
  assert.equal((await env.rawRepository.getAllItems()).filter((item) => item.status === 'borrowed').length, 3);
  env.setTime('2026-10-07T12:34:56+09:00');
  const returned = await env.rawRepository.returnItems(records.slice(0, 2).map((item) => item.id));
  assert.equal(returned[0].returnedAt, '2026-10-07T03:34:56.000Z');
  assert.equal(returned[0].returnedAt, returned[1].returnedAt);
  await assert.rejects(env.rawRepository.returnItems([records[2].id, records[0].id]));
  assert.equal((await env.rawRepository.getAllItems()).filter((item) => item.status === 'borrowed').length, 1);
});
