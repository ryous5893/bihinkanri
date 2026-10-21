"use strict";
(() => {
  const app = window.EquipmentLoans;
  const key = app.CATALOG_STORAGE_KEY;
  const text = (value, max = 100) => typeof value === "string" && value === value.trim() && value.length <= max;
  const photoValid = (value) => typeof value === "string" && (value === "" || (value.length <= 500000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/u.test(value)));
  app.validateCatalog = (value, equipment) => {
    const ids = new Set(equipment.map((item) => item.id));
    if (!value || !Array.isArray(value.users) || !Array.isArray(value.sets) || !Array.isArray(value.details) ||
      !value.users.every((name) => text(name) && name) || new Set(value.users).size !== value.users.length ||
      !value.details.every((entry) => entry && ids.has(entry.equipmentId) && text(entry.category) && text(entry.memo, 2000) && photoValid(entry.photo)) ||
      new Set(value.details.map((entry) => entry.equipmentId)).size !== value.details.length ||
      !value.sets.every((entry) => entry && text(entry.id) && entry.id && text(entry.name) && entry.name && text(entry.category) &&
        Array.isArray(entry.equipmentIds) && entry.equipmentIds.length >= 2 && new Set(entry.equipmentIds).size === entry.equipmentIds.length && entry.equipmentIds.every((id) => ids.has(id))) ||
      new Set(value.sets.map((entry) => entry.id)).size !== value.sets.length || new Set(value.sets.map((entry) => entry.name)).size !== value.sets.length) {
      throw new Error("利用者・セット・備品詳細の保存データが不正です。上書きを停止しました。");
    }
    return value;
  };
  app.createCatalogRepository = (storage) => {
    const equipmentRepository = app.createEquipmentRepository(storage);
    async function read() {
      const stored = storage.load(key);
      const value = Array.isArray(stored) && !stored.length ? { users: [], sets: [], details: [] } : stored;
      return app.validateCatalog(value, await equipmentRepository.getAllEquipment());
    }
    async function update(change) {
      const value = await read();
      change(value);
      app.validateCatalog(value, await equipmentRepository.getAllEquipment());
      storage.save(key, value);
      return value;
    }
    return {
      getCatalog: read,
      addUser(name) { return update((value) => {
        name = typeof name === "string" ? name.trim() : "";
        if (!name || name.length > 100) throw new Error("利用者名を100文字以内で入力してください。");
        if (value.users.includes(name)) throw new Error("この利用者名は登録済みです。");
        value.users.push(name);
      }); },
      saveSet(input) { return update((value) => {
        const entry = { id: input.id || app.createId(), name: input.name.trim(), category: input.category.trim(), equipmentIds: input.equipmentIds };
        if (value.sets.some((set) => set.name === entry.name && set.id !== entry.id)) throw new Error("同じ名前のセットが登録済みです。");
        if (!entry.name || entry.equipmentIds.length < 2) throw new Error("セット名と2点以上の備品を指定してください。");
        value.sets = [...value.sets.filter((set) => set.id !== entry.id), entry];
      }); },
      saveDetail(input) { return update((value) => {
        const entry = { equipmentId: input.equipmentId, category: input.category.trim(), memo: input.memo.trim(), photo: input.photo };
        value.details = [...value.details.filter((detail) => detail.equipmentId !== entry.equipmentId), entry];
      }); },
    };
  };
  app.enrichEquipment = (equipment, catalog) => equipment.map((item) => {
    const detail = catalog.details.find((entry) => entry.equipmentId === item.id);
    return { id: item.id, name: item.name, createdAt: item.createdAt, category: detail?.category || "", memo: detail?.memo || "", photo: detail?.photo || "" };
  });
  app.catalogEntries = (equipment, catalog) => [...equipment, ...catalog.sets.map((set) => ({ id: set.id, name: set.name, category: set.category, equipmentIds: set.equipmentIds, isSet: true,
    members: equipment.filter((item) => set.equipmentIds.includes(item.id)) }))];
  app.matchesCatalog = (entry, query, category, kind = "all") =>
    (!category || entry.category === category) && (kind === "all" || (kind === "set") === Boolean(entry.isSet)) &&
    app.matchesSearch(query, entry.name, ...(entry.members || []).map((member) => member.name));
  app.fillCategories = (select, entries) => {
    const selected = select.value;
    const categories = [...new Set(entries.map((entry) => entry.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ja"));
    select.replaceChildren(...["", ...categories].map((category) => {
      const option = document.createElement("option"); option.value = category; option.textContent = category || "すべてのカテゴリー"; return option;
    }));
    select.value = categories.includes(selected) ? selected : "";
  };
})();
