const form = document.getElementById("rule-form");
const currentList = document.getElementById("current-rules");
const otherList = document.getElementById("other-rules");
const currentHeading = document.getElementById("current-heading");
const status = document.getElementById("status");

function cleanHost(value) {
  return value.trim().toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
}

async function getRules() {
  const data = await browser.storage.local.get("rules");
  return data.rules || [];
}

async function render() {
  const rules = await getRules();
  const [activeTab] = await browser.tabs.query({
    active: true,
    currentWindow: true
  });

  let currentHost = "";
  try {
    currentHost = new URL(activeTab?.url || "").hostname.toLowerCase();
  } catch {
    // Browser-internal pages may not have a regular website hostname.
  }

  currentHeading.textContent = currentHost
    ? `This website (${currentHost})`
    : "This website";

  currentList.replaceChildren();
  otherList.replaceChildren();

  const currentRules = [];
  const otherRules = [];

rules.forEach((rule, index) => {
  const sourceHost = (rule.sourceHost || "").toLowerCase();
  const destinationHost = (rule.destinationHost || "").toLowerCase();

  if (currentHost &&
      (sourceHost === currentHost || destinationHost === currentHost)) {
    currentRules.push({ rule, index });
  } else {
    otherRules.push({ rule, index });
  }
});

  renderGroup(currentRules, currentList, "No rules for this website.");
  renderGroup(otherRules, otherList, "No rules for other websites.");
}

function renderGroup(entries, container, emptyMessage) {
  if (entries.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = emptyMessage;
    container.append(empty);
    return;
  }

  for (const { rule, index } of entries) {
    const item = document.createElement("div");
    item.className = "rule";

    const row = document.createElement("div");
    row.className = "rule-main";

    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = rule.enabled !== false;
    toggle.setAttribute("aria-label", `Enable redirect rule ${index + 1}`);
    toggle.addEventListener("change", async () => {
      const rules = await getRules();
      rules[index].enabled = toggle.checked;
      await browser.storage.local.set({ rules });
      status.textContent = toggle.checked ? "Rule enabled." : "Rule disabled.";
      await render();
    });

    const text = document.createElement("div");
    text.className = "rule-text";
    text.textContent =
      `${rule.sourceHost}${rule.fromPrefix || ""} → ` +
      `${rule.destinationHost}${rule.toPrefix || ""}`;

    const state = document.createElement("span");
    state.className = "rule-state";
    state.textContent = rule.enabled === false ? "Off" : "On";

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.addEventListener("click", async () => {
      const rules = await getRules();
      rules.splice(index, 1);
      await browser.storage.local.set({ rules });
      status.textContent = "Rule removed.";
      await render();
    });

    const stripLabel = document.createElement("label");
    stripLabel.textContent = "Strip path";
    stripLabel.style.whiteSpace = "nowrap";

    const stripToggle = document.createElement("input");
    stripToggle.type = "checkbox";
    stripToggle.checked = rule.stripPath === true;
    stripToggle.setAttribute("aria-label", `Strip path for rule ${index + 1}`);

    stripToggle.addEventListener("change", async () => {
      const rules = await getRules();
      rules[index].stripPath = stripToggle.checked;
      await browser.storage.local.set({ rules });
      status.textContent = stripToggle.checked
        ? "Path stripping enabled."
        : "Path stripping disabled.";
      await render();
    });

    stripLabel.prepend(stripToggle);

    row.append(toggle, text, state, stripLabel, remove);
    item.append(row);
    container.append(item);
  }
}


form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const sourceHost = cleanHost(document.getElementById("source").value);
  const destinationHost = cleanHost(document.getElementById("destination").value);

  if (!sourceHost || !destinationHost ||
      sourceHost.includes(" ") || destinationHost.includes(" ")) {
    status.textContent = "Enter valid hostnames without paths.";
    return;
  }

  const rule = {
    sourceHost,
    destinationHost,
    fromPrefix: document.getElementById("from").value.trim(),
    toPrefix: document.getElementById("to").value.trim(),
    enabled: true
  };

  const rules = await getRules();
  await browser.storage.local.set({ rules: [...rules, rule] });

  form.reset();
  status.textContent = "Rule added.";
  await render();
});

render();
