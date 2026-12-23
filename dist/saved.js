const savedItemsKey = "pathway.web.savedItems";
const sessionKey = "pathway.web.session";

const listEl = document.querySelector("#saved-items");
saveSessionFromHash();
let savedItems = loadSavedItems();

render();

function render() {
  if (!savedItems.length) {
    listEl.innerHTML = `
      <article class="saved-empty">
        <h2>No saved items yet</h2>
        <p>Tap the Pathway mark in store, then the heart beside a piece to save it here. No app download needed.</p>
        <a class="button button-primary" href="/shoppers.html#how">How it works ↓</a>
      </article>
    `;
    return;
  }

  listEl.replaceChildren(...savedItems.map(renderItem));
}

function renderItem(item) {
  const card = document.createElement("article");
  card.className = "saved-item-card";

  const image = document.createElement("img");
  image.src = item.imageUrl || "";
  image.alt = item.name || "";
  image.loading = "lazy";
  image.onerror = () => image.classList.add("is-empty");

  const copy = document.createElement("div");
  copy.className = "saved-item-copy";

  const brand = document.createElement("p");
  brand.textContent = item.brand || "Saved item";

  const title = document.createElement("h2");
  title.textContent = splitCommerceTitle(item.name).title || item.name || "Product";

  const price = document.createElement("span");
  price.textContent = item.price || "";

  const actions = document.createElement("div");
  actions.className = "saved-item-actions";

  const view = document.createElement("a");
  view.className = "button button-primary";
  view.href = item.url || "#";
  view.target = "_blank";
  view.rel = "noopener noreferrer";
  view.textContent = "View item";

  const remove = document.createElement("button");
  remove.className = "button button-secondary";
  remove.type = "button";
  remove.textContent = "Remove";
  remove.addEventListener("click", () => {
    savedItems = savedItems.filter((saved) => saved.productId !== item.productId);
    persistSavedItems();
    render();
  });

  copy.append(brand, title);
  if (price.textContent) copy.append(price);
  actions.append(view, remove);
  copy.append(actions);
  card.append(image, copy);
  return card;
}

function loadSavedItems() {
  try {
    const items = JSON.parse(localStorage.getItem(savedItemsKey) || "[]");
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

function persistSavedItems() {
  localStorage.setItem(savedItemsKey, JSON.stringify(savedItems));
}

function saveSessionFromHash() {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  if (!accessToken) return;

  localStorage.setItem(sessionKey, JSON.stringify({
    accessToken,
    refreshToken: params.get("refresh_token"),
    userId: null,
    savedAt: new Date().toISOString()
  }));

  window.history.replaceState(null, "", window.location.pathname + window.location.search);
}

function splitCommerceTitle(value) {
  const cleaned = String(value || "")
    .replaceAll("–", "-")
    .replaceAll("—", "-")
    .trim();

  for (const separator of [" | ", " - "]) {
    const parts = cleaned.split(separator).map((part) => part.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return { title: parts[0], subtitle: parts.slice(1).join(" - ") };
    }
  }

  return { title: cleaned, subtitle: "" };
}
