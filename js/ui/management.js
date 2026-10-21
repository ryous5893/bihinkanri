"use strict";
(() => {
  const app = window.EquipmentLoans;
  app.createManagement = ({ storage, catalogRepository, run, runRecovery, refresh, ready, recoveryReady, afterRestore }) => {
    const details = app.createEquipmentDetails({ catalogRepository, run, refresh });
    const backup = app.createBackupService(storage);
    const setForm = document.getElementById("set-form");
    const members = document.getElementById("set-members");
    const restore = document.getElementById("restore-dialog");
    let equipment = [];
    let records = [];
    let catalog;
    let pendingBackup = "";
    function editSet(set) {
      document.getElementById("set-id").value = set.id;
      document.getElementById("set-name").value = set.name;
      document.getElementById("set-category").value = set.category;
      members.querySelectorAll("input").forEach((input) => { input.checked = set.equipmentIds.includes(input.value); });
      setForm.scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById("set-name").focus();
    }
    document.getElementById("user-form").addEventListener("submit", (event) => {
      event.preventDefault();
      void run(async () => {
        await catalogRepository.addUser(document.getElementById("user-name").value);
        event.target.reset(); await refresh(); app.showMessage("利用者を登録しました。");
      });
    });
    document.getElementById("reset-set").addEventListener("click", () => setForm.reset());
    setForm.addEventListener("reset", () => { document.getElementById("set-id").value = ""; });
    setForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void run(async () => {
        await catalogRepository.saveSet({ id: document.getElementById("set-id").value, name: document.getElementById("set-name").value,
          category: document.getElementById("set-category").value, equipmentIds: Array.from(members.querySelectorAll("input:checked"), (input) => input.value) });
        setForm.reset(); await refresh(); app.showMessage("備品セットを保存しました。");
      });
    });
    document.getElementById("equipment-list").addEventListener("click", (event) => {
      const button = event.target.closest("[data-detail-id]");
      if (button && ready()) details.open(equipment.find((item) => item.id === button.dataset.detailId), records);
      const setButton = event.target.closest("[data-set-id]");
      if (setButton && ready()) editSet(catalog.sets.find((set) => set.id === setButton.dataset.setId));
    });
    document.getElementById("backup-export").addEventListener("click", () => void run(async () => {
      app.downloadBackup(await backup.exportBackup()); app.showMessage("バックアップファイルを保存しました。");
    }));
    document.getElementById("backup-file").addEventListener("change", (event) => {
      const file = event.target.files[0]; if (!file) return;
      void runRecovery(async () => {
        try {
          if (file.size > 20 * 1024 * 1024) throw new Error("バックアップは20MB以内のファイルを選んでください。");
          const raw = await file.text(); const value = await backup.inspectBackup(raw);
          pendingBackup = raw;
          const data = value.data;
          document.getElementById("restore-preview").textContent = `${file.name}：備品${data[app.EQUIPMENT_STORAGE_KEY].length}件、貸出・予約履歴${data[app.STORAGE_KEY].length}件、利用者${data[app.CATALOG_STORAGE_KEY].users.length}名、セット${data[app.CATALOG_STORAGE_KEY].sets.length}件`;
          restore.showModal();
        } finally { event.target.value = ""; }
      });
    });
    document.getElementById("restore-cancel").addEventListener("click", () => { pendingBackup = ""; restore.close(); });
    restore.addEventListener("close", () => { pendingBackup = ""; });
    document.getElementById("restore-confirm").addEventListener("click", () => void runRecovery(async () => {
      if (!pendingBackup) return;
      await backup.restoreBackup(pendingBackup); restore.close(); setForm.reset(); await refresh(); afterRestore(); app.showMessage("バックアップから復元しました。");
    }));
    return {
      update(items, loans, value) {
        equipment = items; records = loans; catalog = value;
        const checked = new Set(Array.from(members.querySelectorAll("input:checked"), (input) => input.value));
        members.replaceChildren(...equipment.map((item) => {
          const label = document.createElement("label"); const input = document.createElement("input");
          input.type = "checkbox"; input.value = item.id; input.checked = checked.has(item.id);
          label.append(input, document.createTextNode(` ${item.name}`)); return label;
        }));
        document.getElementById("user-list").replaceChildren(...catalog.users.map((name) => { const li = document.createElement("li"); li.textContent = name; return li; }));
        document.getElementById("set-list").replaceChildren(...catalog.sets.map((set) => {
          const li = document.createElement("li"); const label = document.createElement("strong"); label.textContent = set.name;
          const line = document.createElement("span"); line.textContent = `${set.category || "カテゴリー未設定"}：${equipment.filter((item) => set.equipmentIds.includes(item.id)).map((item) => item.name).join("、")}`;
          const button = document.createElement("button"); button.type = "button"; button.className = "button button-secondary"; button.textContent = "編集";
          button.addEventListener("click", () => { if (ready()) editSet(set); }); li.append(label, line, button); return li;
        }));
      },
      sync() {
        for (const selector of ["#user-form button", "#set-form button[type=submit]", "#backup-export", "#detail-form button[type=submit]"]) document.querySelector(selector).disabled = !ready();
        document.getElementById("backup-file").disabled = !recoveryReady();
        document.getElementById("restore-confirm").disabled = !recoveryReady();
      },
    };
  };
})();
