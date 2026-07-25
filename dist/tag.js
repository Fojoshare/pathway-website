const SUPABASE_URL = "https://gqiaffmcpzrfdxnxflnc.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_b8E1zCfVkZ7ipQKUo23BrQ_8NDlUkE6";

const stateEl = document.querySelector("#state");
const productsEl = document.querySelector("#products");
const titleEl = document.querySelector("#tag-title");
const subtitleEl = document.querySelector("#tag-subtitle");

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
  const products = normalizeProducts(tag);

  titleEl.textContent = "Available here";
  subtitleEl.textContent = tag.nickname || "Pathway Tap";
  stateEl.hidden = true;

  if (!products.length) {
    renderError("No products yet", "This rack has not been set up.");
    return;
  }

  productsEl.replaceChildren(...products.map(renderProductCard));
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
  const card = document.createElement("a");
  card.className = "product-card";
  card.href = normalizeUrl(url);

  const image = document.createElement("img");
  image.className = "product-image";
  image.alt = "";
  image.loading = "lazy";
  image.src = product.image_url || "";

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

  copy.append(brand, title);
  if (subtitle.textContent) copy.append(subtitle);
  if (price.textContent) copy.append(price);

  card.append(image, copy);
  return card;
}

function renderError(title, message) {
  titleEl.textContent = title;
  subtitleEl.textContent = "Pathway Tap";
  stateEl.hidden = false;
  stateEl.innerHTML = `<p>${escapeHtml(message)}</p>`;
  productsEl.replaceChildren();
}

function getTagIdFromPath() {
  const match = window.location.pathname.match(/\/t\/([^/]+)/);
  return match?.[1] || "";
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
