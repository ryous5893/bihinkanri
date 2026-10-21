"use strict";
(() => {
  const app = window.EquipmentLoans;
  app.createEquipmentPicker = (select) => {
    const search = document.getElementById("reservation-search");
    const chips = document.getElementById("selected-equipment");
    const count = document.getElementById("selection-count");
    const category = document.getElementById("reservation-category");
    const kind = document.getElementById("reservation-kind");
    let catalog = { sets: [] };
    let equipment = [];
    let selected = new Set();
    let editing = false;
    function render() {
      const value = select.value;
      const query = search.value.trim().normalize("NFKC").toLocaleLowerCase();
      const matches = app.catalogEntries(equipment, catalog).filter((item) => (!editing || !item.isSet) && app.matchesCatalog(item, query, category.value, kind.value));
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = !equipment.length ? "一覧ページで備品を登録してください" : !matches.length ? "一致する備品がありません" : "備品を選択してください";
      const options = matches.map((item) => {
        const option = document.createElement("option");
        option.value = item.isSet ? `set:${item.id}` : item.id;
        option.textContent = item.isSet ? `【セット】${item.name}（${item.members.map((member) => member.name).join("、")}）` : item.name;
        return option;
      });
      select.replaceChildren(placeholder, ...options);
      select.value = Array.from(select.options).some((option) => option.value === value) ? value : "";
      select.disabled = !equipment.length;
      chips.replaceChildren(...Array.from(selected, (id) => {
        const item = equipment.find((entry) => entry.id === id);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "selection-chip";
        button.textContent = `${item.name} ×`;
        button.setAttribute("aria-label", `${item.name}の選択を解除`);
        button.addEventListener("click", () => {
          selected.delete(id);
          if (select.value === id) select.value = "";
          render();
        });
        return button;
      }));
      count.textContent = `${selected.size}件選択中`;
    }
    search.addEventListener("input", render);
    category.addEventListener("change", render);
    kind.addEventListener("change", render);
    select.addEventListener("change", () => {
      if (select.value) {
        if (editing) selected.clear();
        const set = select.value.startsWith("set:") ? catalog.sets.find((entry) => `set:${entry.id}` === select.value) : null;
        if (set) set.equipmentIds.forEach((id) => selected.add(id));
        else selected.add(select.value);
      } else if (editing) selected.clear();
      render();
    });
    return {
      setEquipment(items, value) { equipment = items; catalog = value || { sets: [] }; app.fillCategories(category, app.catalogEntries(equipment, catalog)); render(); },
      edit(item) { editing = true; kind.value = "single"; kind.disabled = true; selected = new Set([item.equipmentId]); select.value = item.equipmentId; render(); },
      getSelected: () => equipment.filter((item) => selected.has(item.id)),
    };
  };
})();
