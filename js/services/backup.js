"use strict";
(() => {
  const app = window.EquipmentLoans;
  const keys = [app.STORAGE_KEY, app.EQUIPMENT_STORAGE_KEY, app.CATALOG_STORAGE_KEY];
  app.createBackupService = (storage) => {
    async function validate(data) {
      if (!data || keys.some((key) => !Object.hasOwn(data, key))) throw new Error("バックアップのデータが不足しています。");
      const staged = { load: (key) => data[key] };
      app.readLoanRecords(staged);
      const equipment = await app.createEquipmentRepository(staged).getAllEquipment();
      app.validateCatalog(data[app.CATALOG_STORAGE_KEY], equipment);
      return data;
    }
    return {
      async exportBackup() {
        const catalog = await app.createCatalogRepository(storage).getCatalog();
        const data = Object.fromEntries(keys.map((key) => [key, key === app.CATALOG_STORAGE_KEY ? catalog : storage.load(key)]));
        await validate(data);
        return JSON.stringify({ format: "equipment-loans-backup", version: 1, exportedAt: new Date().toISOString(), data }, null, 2);
      },
      async inspectBackup(raw) {
        let backup;
        try { backup = JSON.parse(raw); } catch { throw new Error("JSON形式のバックアップファイルを選んでください。"); }
        if (backup?.format !== "equipment-loans-backup" || backup.version !== 1) throw new Error("対応していないバックアップ形式です。");
        await validate(backup.data);
        return backup;
      },
      async restoreBackup(raw) {
        const backup = await this.inspectBackup(raw);
        storage.replaceAll(Object.fromEntries(keys.map((key) => [key, backup.data[key]])));
      },
    };
  };
  app.downloadBackup = (raw) => {
    const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = `備品バックアップ_${app.today()}_${Date.now()}.json`;
    document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
})();
