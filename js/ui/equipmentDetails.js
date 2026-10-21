"use strict";
(() => {
  const app = window.EquipmentLoans;
  app.readEquipmentPhoto = async (file) => {
    if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error("10MB以内のJPEG・PNG・WebP画像を選んでください。");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image(); image.src = url; await image.decode();
      const scale = Math.min(1, 800 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d"); context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL("image/jpeg", 0.72);
      if (photo.length > 500000) throw new Error("写真の容量が大きすぎます。小さい画像を選んでください。");
      return photo;
    } finally { URL.revokeObjectURL(url); }
  };
  app.createEquipmentDetails = ({ catalogRepository, run, refresh }) => {
    const dialog = document.getElementById("detail-dialog");
    const form = document.getElementById("detail-form");
    const error = document.getElementById("detail-error");
    const preview = document.getElementById("detail-photo-preview");
    let photo = "";
    let loading = false;
    let photoVersion = 0;
    function showPhoto() { preview.hidden = !photo; if (photo) preview.src = photo; else preview.removeAttribute("src"); }
    function showError(message) { error.textContent = message; error.hidden = !message; }
    document.getElementById("detail-close").addEventListener("click", () => dialog.close());
    document.getElementById("detail-photo-remove").addEventListener("click", () => { photoVersion++; loading = false; photo = ""; document.getElementById("detail-photo").value = ""; showPhoto(); });
    document.getElementById("detail-photo").addEventListener("change", async (event) => {
      const file = event.target.files[0]; if (!file) return;
      const version = ++photoVersion; loading = true; showError("");
      try { const result = await app.readEquipmentPhoto(file); if (version === photoVersion) { photo = result; showPhoto(); } }
      catch (failure) { if (version === photoVersion) showError(failure.message); }
      finally { if (version === photoVersion) loading = false; }
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (loading) { showError("写真の読み込み完了を待ってください。"); return; }
      void run(async () => {
        try {
          await catalogRepository.saveDetail({ equipmentId: document.getElementById("detail-id").value, category: document.getElementById("detail-category").value, memo: document.getElementById("detail-memo").value, photo });
          await refresh(); dialog.close(); app.showMessage("備品の詳細を保存しました。");
        } catch (failure) { showError(failure.message); throw failure; }
      });
    });
    return {
      open(item, records) {
        photoVersion++; loading = false; form.reset(); showError("");
        document.getElementById("detail-title").textContent = `${item.name}の詳細・貸出履歴`;
        document.getElementById("detail-id").value = item.id;
        document.getElementById("detail-category").value = item.category || "";
        document.getElementById("detail-memo").value = item.memo || "";
        photo = item.photo || ""; showPhoto();
        const history = records.filter((record) => record.equipmentId === item.id).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        const container = document.getElementById("equipment-history"); container.replaceChildren();
        if (!history.length) container.textContent = "貸出・予約履歴はありません。";
        for (const record of history) {
          const section = document.createElement("section");
          const heading = document.createElement("strong"); heading.textContent = `${app.STATUS_LABELS[record.status]}：${record.borrowerName}`;
          const period = document.createElement("p"); period.textContent = `利用期間：${app.formatDate(record.startDate)} ～ ${app.formatDate(record.dueDate)}`;
          section.append(heading, period);
          for (const [field, label] of [["createdAt", "登録"], ["borrowedAt", "貸出開始"], ["returnedAt", "返却"], ["cancelledAt", "取消"], ["updatedAt", "変更"]]) {
            if (!record[field]) continue;
            const line = document.createElement("p"); line.textContent = `${label}：${app.formatDateTime(record[field])}`; section.append(line);
          }
          container.append(section);
        }
        dialog.showModal();
      },
    };
  };
})();
