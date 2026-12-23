const SUPABASE_URL = "https://gqiaffmcpzrfdxnxflnc.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_b8E1zCfVkZ7ipQKUo23BrQ_8NDlUkE6";

const stateEl = document.querySelector("#state");
const productsEl = document.querySelector("#products");
const orgEl = document.querySelector("#tag-org");
const titleEl = document.querySelector("#tag-title");
const subtitleEl = document.querySelector("#tag-subtitle");
const saveSheetEl = document.querySelector("#save-sheet");
const savePreviewEl = document.querySelector("#save-preview");
const saveBackdropEl = document.querySelector("#save-backdrop");
const saveCloseEl = document.querySelector("#save-close");

const savedItemsKey = "pathway.web.savedItems";
const deviceIdKey = "pathway.web.anonymousDeviceId";
const sessionId = makeId();

let returnFocus;
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !saveSheetEl.hidden) hideSaveSheet();
});
let currentTag = null;
let savedItems = loadSavedItems();

const tagId = getTagIdFromPath();

if (!tagId) {
  renderError("Tag not found", "This Pathway link is missing a valid tag ID.");
} else {
  loadTag(tagId);
}

async function loadTag(id) {
  try {
    const tag = await fetchTag(id);
    renderTag(tag);
  } catch (error) {
    console.error(error);
    renderError("Tag unavailable", "This rack has not been set up yet.");
  }
}

async function fetchTag(id) {
  const select = [
    "id",
    "store_id",
    "location_id",
    "zone_id",
    "nickname",
    "tag_products(position,active,products(id,name,url,image_url,source_url,checkout_url,brand,price_amount,price_currency))"
  ].join(",");

  const params = new URLSearchParams({
    id: `eq.${id}`,
    select
  });

  const response = await fetch(`${SUPABASE_URL}/rest/v1/tags?${params.toString()}`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`
    }
  });

  if (!response.ok) {
    throw new Error(`Supabase returned ${response.status}`);
  }

  const rows = await response.json();
  if (!rows.length) {
    throw new Error("No tag found");
  }

  return rows[0];
}

function renderTag(tag) {
  currentTag = tag;
  const products = normalizeProducts(tag);
  const orgName = deriveOrgName(products);

  titleEl.textContent = "Available here";
  orgEl.textContent = orgName || "Pathway Tap";
  subtitleEl.textContent = tag.nickname || "Products nearby";
  stateEl.hidden = true;

  if (!products.length) {
    renderError("No products yet", "This rack has not been set up.");
    return;
  }

  productsEl.replaceChildren(...products.map(renderProductCard));
  recordTagOpened(tag, products);
}

function normalizeProducts(tag) {
  const assignments = Array.isArray(tag.tag_products) ? tag.tag_products : [];
  return assignments
    .filter((assignment) => assignment.active !== false && assignment.products)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((assignment) => assignment.products);
}

function renderProductCard(product) {
  const url = product.checkout_url || product.source_url || product.url || "#";
  const destinationUrl = normalizeUrl(url);
  const card = document.createElement("article");
  card.className = "product-card";

  const image = document.createElement("img");
  image.className = "product-image";
  image.alt = product.name || "Product image";
  image.loading = "lazy";
  image.src = product.image_url || "";
  image.onerror = () => image.classList.add("is-empty");

  const copy = document.createElement("div");
  copy.className = "product-copy";

  const brand = document.createElement("div");
  brand.className = "brand";
  brand.textContent = product.brand || "";

  const title = document.createElement("div");
  title.className = "title";
  title.textContent = splitCommerceTitle(product.name || url).title;

  const subtitleText = splitCommerceTitle(product.name || "").subtitle;
  const subtitle = document.createElement("div");
  subtitle.className = "subtitle";
  subtitle.textContent = subtitleText || "";

  const price = document.createElement("div");
  price.className = "price";
  price.textContent = formatPrice(product.price_amount, product.price_currency);

  const footer = document.createElement("div");
  footer.className = "product-footer";

  const openLink = document.createElement("a");
  openLink.className = "product-open";
  openLink.href = destinationUrl;
  openLink.target = "_blank";
  openLink.rel = "noopener noreferrer";
  openLink.textContent = "View item";
  openLink.addEventListener("click", () => recordProductEvent("product_click", product, destinationUrl));

  const saveButton = document.createElement("button");
  saveButton.className = "favorite-button";
  saveButton.type = "button";
  saveButton.setAttribute("aria-label", "Save item");
  updateFavoriteButton(saveButton, product);
  saveButton.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleSavedProduct(product, saveButton);
  });

  copy.append(brand, title);
  if (subtitle.textContent) copy.append(subtitle);
  if (price.textContent) copy.append(price);
  footer.append(openLink);
  copy.append(footer);

  card.append(image, copy, saveButton);
  return card;
}

function updateFavoriteButton(button, product) {
  const isSaved = isProductSaved(product);
  button.innerHTML = isSaved ? "♥" : "♡";
  button.classList.toggle("is-saved", isSaved);
  button.setAttribute("aria-label", isSaved ? "Remove saved item" : "Save item");
  button.title = isSaved ? "Remove saved item" : "Save item";
}

function isProductSaved(product) {
  return savedItems.some((item) => item.productId === product.id);
}

function toggleSavedProduct(product, button) {
  recordProductEvent("save_attempt", product, product.checkout_url || product.source_url || product.url || null);

  if (isProductSaved(product)) {
    savedItems = savedItems.filter((item) => item.productId !== product.id);
    persistSavedItems();
    updateFavoriteButton(button, product);
    return;
  }

  const item = {
    productId: product.id,
    tagId: currentTag?.id || tagId,
    name: product.name || "",
    brand: product.brand || "",
    imageUrl: product.image_url || "",
    price: formatPrice(product.price_amount, product.price_currency),
    url: normalizeUrl(product.checkout_url || product.source_url || product.url || ""),
    savedAt: new Date().toISOString()
  };

  savedItems = [item, ...savedItems.filter((existing) => existing.productId !== item.productId)].slice(0, 50);
  persistSavedItems();
  updateFavoriteButton(button, product);
  recordProductEvent("saved_item", product, item.url);
  if (savedItems.length === 1) showSaveSheet(item);
}

function persistSavedItems() {
  localStorage.setItem(savedItemsKey, JSON.stringify(savedItems));
}

function showSaveSheet(item) {
  savePreviewEl.replaceChildren(renderSavePreview(item));
  returnFocus = document.activeElement;
  saveSheetEl.hidden = false;
  document.querySelector(".tag-shell").inert = true;
  saveCloseEl.focus();
  document.body.classList.add("sheet-open");
}

function hideSaveSheet() {
  saveSheetEl.hidden = true;
  document.querySelector(".tag-shell").inert = false;
  returnFocus?.focus();
  document.body.classList.remove("sheet-open");
}

function renderSavePreview(item) {
  const preview = document.createElement("article");
  preview.className = "save-product-preview";

  const image = document.createElement("img");
  image.src = item.imageUrl || "";
  image.alt = "";

  const copy = document.createElement("div");
  const brand = document.createElement("span");
  brand.textContent = item.brand || "Saved item";
  const title = document.createElement("strong");
  title.textContent = splitCommerceTitle(item.name).title || item.name || "Product";
  const price = document.createElement("p");
  price.textContent = item.price || "";

  copy.append(brand, title);
  if (price.textContent) copy.append(price);
  preview.append(image, copy);
  return preview;
}

function renderError(title, message) {
  titleEl.textContent = title;
  subtitleEl.textContent = "Check the tag or try tapping again.";
  stateEl.hidden = false;
  stateEl.innerHTML = `<p>${escapeHtml(message)}</p>`;
  productsEl.replaceChildren();
}

function getTagIdFromPath() {
  const parts = window.location.pathname.split("/").filter(Boolean);
  const tIndex = parts.indexOf("t");
  if (tIndex >= 0 && parts[tIndex + 1]) return parts[tIndex + 1];
  if (parts.length >= 3) return parts[parts.length - 1];
  return "";
}

function deriveOrgName(products) {
  const brands = [...new Set(products.map((product) => product.brand).filter(Boolean))];
  if (brands.length === 1) return brands[0];
  if (brands.length > 1) return "Collection";
  return "";
}

function normalizeUrl(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "#";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function formatPrice(amount, currency = "USD") {
  if (amount === null || amount === undefined || amount === "") return "";
  const numeric = Number(amount);
  if (Number.isNaN(numeric)) return "";

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "USD"
  }).format(numeric);
}

function splitCommerceTitle(value) {
  const cleaned = String(value || "")
    .replaceAll("–", "-")
    .replaceAll("—", "-")
    .trim();

  for (const separator of [" | ", " - "]) {
    const parts = cleaned.split(separator).map((part) => part.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return {
        title: parts[0],
        subtitle: parts.slice(1).join(" - ")
      };
    }
  }

  return { title: cleaned, subtitle: "" };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function loadSavedItems() {
  try {
    return JSON.parse(localStorage.getItem(savedItemsKey) || "[]");
  } catch {
    return [];
  }
}

async function recordTagOpened(tag, products) {
  await recordEvents([
    eventRow("tap", tag, null),
    ...products.map((product) => eventRow("product_impression", tag, product, product.checkout_url || product.source_url || product.url))
  ]);
}

async function recordProductEvent(type, product, destinationUrl) {
  if (!currentTag) return;
  await recordEvents([eventRow(type, currentTag, product, destinationUrl)]);
}

function eventRow(type, tag, product, destinationUrl = null) {
  return {
    event_type: type,
    store_id: tag.store_id,
    location_id: tag.location_id,
    zone_id: tag.zone_id,
    tag_id: tag.id,
    product_id: product?.id || null,
    anonymous_device_id: anonymousDeviceId(),
    session_id: sessionId,
    device_type: deviceType(),
    source: "web",
    destination_url: destinationUrl || null,
    metadata: product ? { product_name: product.name || "" } : {}
  };
}

async function recordEvents(rows) {
  if (!rows.length) return;

  try {
    await fetch(`${SUPABASE_URL}/rest/v1/engagement_events`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify(rows)
    });
  } catch (error) {
    console.warn("Could not record web engagement event", error);
  }
}

function anonymousDeviceId() {
  let value = localStorage.getItem(deviceIdKey);
  if (!value) {
    value = makeId();
    localStorage.setItem(deviceIdKey, value);
  }
  return value;
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function deviceType() {
  const userAgent = navigator.userAgent.toLowerCase();
  if (userAgent.includes("android")) return "android";
  if (userAgent.includes("iphone")) return "iphone_web";
  if (userAgent.includes("ipad")) return "ipad_web";
  return "web";
}

saveBackdropEl.addEventListener("click", hideSaveSheet);
saveCloseEl.addEventListener("click", hideSaveSheet);
