"use strict";
(() => {
  class StorageError extends Error {}
  function createStorageService(getStorage = () => window.localStorage) {
    return {
      load(key) {
        let raw;
        try { raw = getStorage().getItem(key); }
        catch { throw new StorageError("ブラウザの保存領域を読み込めません。ブラウザの設定を確認し、再読み込みしてください。"); }
        if (raw === null) return [];
        try { return JSON.parse(raw); }
        catch { throw new StorageError("保存データが壊れているため読み込めません。データの上書きを防ぐため登録を停止しています。"); }
      },
      replaceAll(values) {
        const storage = getStorage();
        const previous = new Map(Object.keys(values).map((key) => [key, storage.getItem(key)]));
        const changed = [];
        try {
          for (const [key, value] of Object.entries(values)) {
            storage.setItem(key, JSON.stringify(value));
            changed.push(key);
          }
        } catch {
          try {
            for (const key of changed.reverse()) {
              const value = previous.get(key);
              if (value === null) storage.removeItem(key); else storage.setItem(key, value);
            }
          } catch { throw new StorageError("復元と元データへの差し戻しに失敗しました。バックアップを保管し再読み込みしてください。"); }
          throw new StorageError("復元に失敗したため元のデータを保持しました。保存容量を確認してください。");
        }
      },
      save(key, items) {
        try { getStorage().setItem(key, JSON.stringify(items)); }
        catch { throw new StorageError("データの保存に失敗しました。ブラウザの空き容量や保存設定を確認し、もう一度お試しください。"); }
      },
    };
  }
  window.EquipmentLoans.createStorageService = createStorageService;
})();
