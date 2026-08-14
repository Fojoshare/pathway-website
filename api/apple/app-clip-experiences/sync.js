const crypto = require("crypto");

const APPLE_API_BASE = "https://api.appstoreconnect.apple.com/v1";
const SUPABASE_URL = "https://gqiaffmcpzrfdxnxflnc.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_b8E1zCfVkZ7ipQKUo23BrQ_8NDlUkE6";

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
    assertEnv();
    const userToken = getBearerToken(req);
    const user = await getSupabaseUser(userToken);
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const target = await buildExperienceTarget(body);

    await assertCanManageOrganization(user.id, target.organization.id);
    await upsertExperienceDraft(target, "syncing");

    const appleJwt = createAppleJwt();
    const appClipId = await findAppClipId(appleJwt);
    const headerImage = await uploadHeaderImage(appleJwt, target.headerImageUrl, target.imageFileName);
    const experiencePayload = buildAppleExperiencePayload(target, appClipId, headerImage.id);
    const appleExperience = await createAppleExperience(appleJwt, experiencePayload);

    await updateExperienceResult(target.invocationUrl, {
      apple_experience_id: appleExperience.data?.id || null,
      apple_header_image_id: headerImage.id,
      status: appleExperience.data?.attributes?.status || "submitted",
      last_synced_at: new Date().toISOString(),
      error_message: null
    });

    res.status(200).json({
      ok: true,
      invocationUrl: target.invocationUrl,
      appleExperienceId: appleExperience.data?.id || null,
      appleHeaderImageId: headerImage.id,
      appleStatus: appleExperience.data?.attributes?.status || null
    });
  } catch (error) {
    console.error("App Clip sync failed:", error);
    if (error.invocationUrl) {
      await updateExperienceResult(error.invocationUrl, {
        status: "failed",
        error_message: error.message
      }).catch(() => {});
    }
    res.status(error.statusCode || 500).json({ error: error.message || "App Clip sync failed." });
  }
};

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
}

function assertEnv() {
  const required = [
    "APPSTORE_CONNECT_ISSUER_ID",
    "APPSTORE_CONNECT_KEY_ID",
    "APPSTORE_CONNECT_PRIVATE_KEY",
    "APPSTORE_APP_ID",
    "APPSTORE_APP_CLIP_BUNDLE_ID",
    "SUPABASE_SERVICE_ROLE_KEY"
  ];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    throw httpError(500, `Missing server environment variables: ${missing.join(", ")}`);
  }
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

async function assertCanManageOrganization(userId, organizationId) {
  const profile = await supabaseServiceGet(
    "profiles",
    new URLSearchParams({
      select: "id,account_type",
      id: `eq.${userId}`
    })
  );
  const accountType = profile[0]?.account_type;
  if (accountType === "super_admin") return;

  const members = await supabaseServiceGet(
    "organization_members",
    new URLSearchParams({
      select: "id,role",
      organization_id: `eq.${organizationId}`,
      user_id: `eq.${userId}`
    })
  );
  const isOrgAdmin = members.some((member) => ["org_admin", "admin"].includes(member.role));
  if (!isOrgAdmin) throw httpError(403, "This account cannot manage that organization.");
}

async function buildExperienceTarget(body) {
  if (body.locationId) return buildLocationTarget(body.locationId);
  if (body.organizationId) return buildOrganizationTarget(body.organizationId);
  throw httpError(400, "Send organizationId or locationId.");
}

async function buildOrganizationTarget(organizationId) {
  const org = await getSingle("organizations", new URLSearchParams({
    select: "id,name,slug,logo_url,app_clip_card_title,app_clip_card_subtitle,app_clip_header_image_url",
    id: `eq.${organizationId}`
  }));
  if (!org) throw httpError(404, "Organization not found.");

  const slug = org.slug || org.id;
  const headerImageUrl = org.app_clip_header_image_url;
  if (!headerImageUrl) throw httpError(422, "Add an organization App Clip header image URL first.");

  return {
    organization: org,
    location: null,
    invocationUrl: `https://www.pathwaytap.com/${slug}`,
    title: org.app_clip_card_title || org.name,
    subtitle: org.app_clip_card_subtitle || "Shop this store with Pathway.",
    logoUrl: org.logo_url || null,
    headerImageUrl,
    imageFileName: `${slug}-app-clip-header.png`
  };
}

async function buildLocationTarget(locationId) {
  const location = await getSingle("locations", new URLSearchParams({
    select: "id,store_id,name,slug,city,region,country,app_clip_header_image_url",
    id: `eq.${locationId}`
  }));
  if (!location) throw httpError(404, "Location not found.");

  const store = await getSingle("stores", new URLSearchParams({
    select: "id,organization_id,name",
    id: `eq.${location.store_id}`
  }));
  if (!store?.organization_id) throw httpError(422, "Location is missing an organization.");

  const org = await getSingle("organizations", new URLSearchParams({
    select: "id,name,slug,logo_url,app_clip_card_title,app_clip_card_subtitle,app_clip_header_image_url",
    id: `eq.${store.organization_id}`
  }));
  if (!org) throw httpError(404, "Organization not found.");

  const orgSlug = org.slug || org.id;
  const locationSlug = location.slug || location.id;
  const headerImageUrl = location.app_clip_header_image_url || org.app_clip_header_image_url;
  if (!headerImageUrl) throw httpError(422, "Add a store or organization App Clip header image URL first.");

  return {
    organization: org,
    location,
    invocationUrl: `https://www.pathwaytap.com/${orgSlug}/${locationSlug}`,
    title: org.app_clip_card_title || org.name,
    subtitle: org.app_clip_card_subtitle || location.name || "Shop this location with Pathway.",
    logoUrl: org.logo_url || null,
    headerImageUrl,
    imageFileName: `${orgSlug}-${locationSlug}-app-clip-header.png`
  };
}

async function upsertExperienceDraft(target, status) {
  const row = {
    organization_id: target.organization.id,
    location_id: target.location?.id || null,
    invocation_url: target.invocationUrl,
    card_title: target.title,
    card_subtitle: target.subtitle,
    header_image_url: target.headerImageUrl,
    logo_url: target.logoUrl,
    status,
    error_message: null,
    updated_at: new Date().toISOString()
  };

  const response = await fetch(`${SUPABASE_URL}/rest/v1/app_clip_experiences?on_conflict=invocation_url`, {
    method: "POST",
    headers: serviceHeaders({ Prefer: "resolution=merge-duplicates,return=minimal" }),
    body: JSON.stringify(row)
  });
  await readJson(response);
}

async function updateExperienceResult(invocationUrl, values) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/app_clip_experiences?invocation_url=eq.${encodeURIComponent(invocationUrl)}`, {
    method: "PATCH",
    headers: serviceHeaders({ Prefer: "return=minimal" }),
    body: JSON.stringify({ ...values, updated_at: new Date().toISOString() })
  });
  await readJson(response);
}

function createAppleJwt() {
  const now = Math.floor(Date.now() / 1000);
  const header = {
    alg: "ES256",
    kid: process.env.APPSTORE_CONNECT_KEY_ID,
    typ: "JWT"
  };
  const payload = {
    iss: process.env.APPSTORE_CONNECT_ISSUER_ID,
    iat: now,
    exp: now + 20 * 60,
    aud: "appstoreconnect-v1"
  };
  const encoded = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  const key = normalizePrivateKey(process.env.APPSTORE_CONNECT_PRIVATE_KEY);
  const signature = crypto.sign("sha256", Buffer.from(encoded), {
    key,
    dsaEncoding: "ieee-p1363"
  });
  return `${encoded}.${base64url(signature)}`;
}

async function findAppClipId(token) {
  const params = new URLSearchParams({
    "filter[bundleId]": process.env.APPSTORE_APP_CLIP_BUNDLE_ID,
    "fields[appClips]": "bundleId",
    limit: "1"
  });
  const payload = await appleFetch(token, `/apps/${process.env.APPSTORE_APP_ID}/appClips?${params}`);
  const appClip = Array.isArray(payload.data) ? payload.data[0] : payload.data;
  if (!appClip?.id) throw httpError(422, "Apple could not find the App Clip resource for this bundle ID.");
  return appClip.id;
}

async function uploadHeaderImage(token, imageUrl, fileName) {
  const imageResponse = await fetch(imageUrl);
  if (!imageResponse.ok) throw httpError(422, `Could not fetch header image: ${imageResponse.status}`);

  const contentType = imageResponse.headers.get("content-type") || "image/png";
  const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
  const cleanFileName = ensureImageFileName(fileName, contentType);

  const reservation = await appleFetch(token, "/appClipAdvancedExperienceImages", {
    method: "POST",
    body: {
      data: {
        type: "appClipAdvancedExperienceImages",
        attributes: {
          fileName: cleanFileName,
          fileSize: imageBuffer.byteLength
        }
      }
    }
  });

  const imageId = reservation.data?.id;
  const uploadOperations = reservation.data?.attributes?.uploadOperations || [];
  if (!imageId || !uploadOperations.length) {
    throw httpError(422, "Apple did not return header image upload operations.");
  }

  for (const operation of uploadOperations) {
    const headers = Object.fromEntries((operation.requestHeaders || []).map((header) => [header.name, header.value]));
    const start = operation.offset || 0;
    const end = start + (operation.length || imageBuffer.byteLength);
    const uploadResponse = await fetch(operation.url, {
      method: operation.method || "PUT",
      headers,
      body: imageBuffer.subarray(start, end)
    });
    if (!uploadResponse.ok) {
      throw httpError(422, `Apple header image upload failed: ${uploadResponse.status}`);
    }
  }

  const checksum = crypto.createHash("md5").update(imageBuffer).digest("hex");
  await appleFetch(token, `/appClipAdvancedExperienceImages/${imageId}`, {
    method: "PATCH",
    body: {
      data: {
        type: "appClipAdvancedExperienceImages",
        id: imageId,
        attributes: {
          uploaded: true,
          sourceFileChecksum: checksum
        }
      }
    }
  });

  return { id: imageId };
}

function buildAppleExperiencePayload(target, appClipId, headerImageId) {
  return {
    data: {
      type: "appClipAdvancedExperiences",
      attributes: {
        action: "VIEW",
        businessCategory: "SHOPPING",
        defaultLanguage: "EN",
        isPoweredBy: process.env.APPSTORE_APP_CLIP_IS_POWERED_BY === "true",
        link: target.invocationUrl
      },
      relationships: {
        appClip: {
          data: {
            type: "appClips",
            id: appClipId
          }
        },
        headerImage: {
          data: {
            type: "appClipAdvancedExperienceImages",
            id: headerImageId
          }
        }
      },
      included: {
        type: "appClipAdvancedExperienceLocalizations",
        attributes: {
          language: "EN",
          title: target.title,
          subtitle: target.subtitle
        }
      }
    }
  };
}

async function createAppleExperience(token, payload) {
  return appleFetch(token, "/appClipAdvancedExperiences", {
    method: "POST",
    body: payload
  });
}

async function appleFetch(token, path, options = {}) {
  const response = await fetch(`${APPLE_API_BASE}${path}`, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  return readJson(response);
}

async function getSingle(table, params) {
  const rows = await supabaseServiceGet(table, params);
  return rows[0] || null;
}

async function supabaseServiceGet(table, params) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
    headers: serviceHeaders()
  });
  return readJson(response);
}

function serviceHeaders(extra = {}) {
  return {
    apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json",
    ...extra
  };
}

async function readJson(response) {
  const text = await response.text();
  const payload = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const message = payload.errors?.map((error) => error.detail || error.title).filter(Boolean).join(" ") ||
      payload.message ||
      payload.msg ||
      payload.error_description ||
      payload.error ||
      `Request failed (${response.status})`;
    throw httpError(response.status, message);
  }
  return payload;
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function normalizePrivateKey(value) {
  return String(value || "").replace(/\\n/g, "\n");
}

function base64url(value) {
  return Buffer.from(value)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function ensureImageFileName(fileName, contentType) {
  const extension = contentType.includes("jpeg") || contentType.includes("jpg") ? "jpg" : "png";
  const clean = String(fileName || `pathway-app-clip-header.${extension}`)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return /\.(png|jpg|jpeg)$/i.test(clean) ? clean : `${clean}.${extension}`;
}
