const tbody = document.getElementById("rules");
const status = document.getElementById("status");

async function getRules() {
  const data = await browser.storage.local.get("rules");
  return data.rules || [];
}

async function saveRules(rules) {
  await browser.storage.local.set({ rules });
  await render();
}

function makeCell() {
  return document.createElement("td");
}

function makeTextInput(value, label) {
  const input = document.createElement("input");
  input.type = "text";
  input.value = value || "";
  input.setAttribute("aria-label", label);
  return input;
}

async function render() {
  const rules = await getRules();
  tbody.replaceChildren();

  rules.forEach((rule, index) => {
    const row = document.createElement("tr");

    const enabledCell = makeCell();
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = rule.enabled !== false;
    toggle.setAttribute("aria-label", `Enable rule ${index + 1}`);
    toggle.addEventListener("change", async () => {
      const current = await getRules();
      current[index].enabled = toggle.checked;
      await saveRules(current);
      status.textContent = toggle.checked ? "Rule enabled." : "Rule disabled.";
    });
    enabledCell.append(toggle);
    row.append(enabledCell);

    const source = makeTextInput(rule.sourceHost, "Source host");
    const from = makeTextInput(rule.fromPrefix, "Match path prefix");
    const destination = makeTextInput(rule.destinationHost, "Destination host");
    const to = makeTextInput(rule.toPrefix, "Replace path prefix");

    for (const input of [source, from, destination, to]) {
      const cell = makeCell();
      cell.append(input);
      row.append(cell);
    }

    const actions = makeCell();
    actions.className = "actions";

    const save = document.createElement("button");
    save.textContent = "Save";
    save.addEventListener("click", async () => {
      const sourceHost = source.value.trim().toLowerCase()
        .replace(/^https?:\/\//, "").replace(/\/.*$/, "");
      const destinationHost = destination.value.trim().toLowerCase()
        .replace(/^https?:\/\//, "").replace(/\/.*$/, "");

      if (!sourceHost || !destinationHost ||
          sourceHost.includes(" ") || destinationHost.includes(" ")) {
        status.textContent = "Enter valid hostnames without paths.";
        return;
      }

      const current = await getRules();
      current[index] = {
        ...current[index],
        sourceHost,
        destinationHost,
        fromPrefix: from.value.trim(),
        toPrefix: to.value.trim()
      };
      await saveRules(current);
      status.textContent = "Changes saved.";
    });

    const remove = document.createElement("button");
    remove.textContent = "Remove";
    remove.addEventListener("click", async () => {
      const current = await getRules();
      current.splice(index, 1);
      await saveRules(current);
      status.textContent = "Rule removed.";
    });

    actions.append(save, remove);
    row.append(actions);
    tbody.append(row);
  });

  if (rules.length === 0) {
    const row = document.createElement("tr");
    const cell = makeCell();
    cell.colSpan = 6;
    cell.textContent = "No redirect rules saved.";
    row.append(cell);
    tbody.append(row);
  }
}

render();
