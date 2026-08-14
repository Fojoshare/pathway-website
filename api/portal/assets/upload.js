const crypto = require("crypto");

const SUPABASE_URL = "https://gqiaffmcpzrfdxnxflnc.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_b8E1zCfVkZ7ipQKUo23BrQ_8NDlUkE6";
const BUCKET = "app-clip-assets";
const MAX_FILE_BYTES = 6 * 1024 * 1024;

module.exports = async function handler(req, res) {
  setCors(res);

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw httpError(500, "Missing SUPABASE_SERVICE_ROLE_KEY.");
    }

    const token = getBearerToken(req);
    const user = await getSupabaseUser(token);
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const target = await resolveTarget(body);
    await assertCanManageOrganization(user.id, target.organizationId);

    const buffer = decodeDataUrl(body.dataUrl);
    if (buffer.length > MAX_FILE_BYTES) {
      throw httpError(413, "Image must be smaller than 6 MB.");
    }

    const contentType = normalizeContentType(body.contentType);
    const extension = contentType.includes("jpeg") ? "jpg" : "png";
    const namePart = slugify(body.fileName || body.assetType || "asset").replace(/\.(png|jpe?g)$/i, "");
    const digest = crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 12);
    const path = [
      "orgs",
      target.organizationId,
      target.locationId ? `locations/${target.locationId}` : "brand",
      `${namePart}-${digest}.${extension}`
    ].join("/");

    const uploadResponse = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": contentType,
        "Cache-Control": "31536000, immutable",
        "x-upsert": "true"
      },
      body: buffer
    });
    await readJson(uploadResponse);

    res.status(200).json({
      ok: true,
      path,
      publicUrl: `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`
    });
  } catch (error) {
    console.error("Portal asset upload failed:", error);
    res.status(error.statusCode || 500).json({ error: error.message || "Upload failed." });
  }
};

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
}

function getBearerToken(req) {
  const header = req.headers.authorization || req.headers.Authorization || "";
  const match = String(header).match(/^Bearer\s+(.+)$/i);
  if (!match) throw httpError(401, "Missing Portal authorization token.");
  return match[1];
}

async function getSupabaseUser(token) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`
    }
  });
  const payload = await readJson(response);
  if (!payload.id) throw httpError(401, "Invalid Supabase session.");
  return payload;
}

async function resolveTarget(body) {
  if (body.locationId) {
    const location = await getSingle("locations", new URLSearchParams({
      select: "id,store_id",
      id: `eq.${body.locationId}`
    }));
    if (!location) throw httpError(404, "Location not found.");

    const store = await getSingle("stores", new URLSearchParams({
      select: "id,organization_id",
      id: `eq.${location.store_id}`
    }));
    if (!store?.organization_id) throw httpError(422, "Location is missing an organization.");
    return { organizationId: store.organization_id, locationId: location.id };
  }

  if (body.organizationId) {
    const organization = await getSingle("organizations", new URLSearchParams({
      select: "id",
      id: `eq.${body.organizationId}`
    }));
    if (!organization) throw httpError(404, "Organization not found.");
    return { organizationId: organization.id, locationId: null };
  }

  throw httpError(400, "Send organizationId or locationId.");
}

async function assertCanManageOrganization(userId, organizationId) {
  const profile = await getSingle("profiles", new URLSearchParams({
    select: "id,account_type",
    id: `eq.${userId}`
  }));
  if (profile?.account_type === "super_admin") return;

  const memberships = await supabaseServiceGet("organization_members", new URLSearchParams({
    select: "id,role",
    organization_id: `eq.${organizationId}`,
    user_id: `eq.${userId}`
  }));
  const canManage = memberships.some((member) => ["org_admin", "admin"].includes(member.role));
  if (!canManage) throw httpError(403, "This account cannot manage that organization.");
}

async function getSingle(table, params) {
  const rows = await supabaseServiceGet(table, params);
  return rows[0] || null;
}

async function supabaseServiceGet(table, params) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`
    }
  });
  return readJson(response);
}

async function readJson(response) {
  const text = await response.text();
  const payload = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw httpError(response.status, payload.message || payload.msg || payload.error || `Request failed (${response.status})`);
  }
  return payload;
}

function decodeDataUrl(dataUrl) {
  const match = String(dataUrl || "").match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw httpError(400, "Upload must be a base64 data URL.");
  return Buffer.from(match[2], "base64");
}

function normalizeContentType(value) {
  const contentType = String(value || "").toLowerCase();
  if (contentType === "image/png" || contentType === "image/jpeg") return contentType;
  throw httpError(415, "Use a PNG or JPG image.");
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "asset";
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}
