const SUPABASE_URL = "https://gqiaffmcpzrfdxnxflnc.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_b8E1zCfVkZ7ipQKUo23BrQ_8NDlUkE6";

const sessionKey = "pathway.web.session";

const authEl = document.querySelector("#portal-auth");
const appEl = document.querySelector("#portal-app");
const loginForm = document.querySelector("#portal-login-form");
const loginStatus = document.querySelector("#portal-login-status");
const signOutButton = document.querySelector("#portal-signout");
const headingEl = document.querySelector("#portal-heading");
const warningEl = document.querySelector("#portal-role-warning");
const superAdminTools = document.querySelector("#super-admin-tools");
const orgListEl = document.querySelector("#organization-list");
const orgDetailEl = document.querySelector("#organization-detail");
const createOrgForm = document.querySelector("#create-org-form");
const createOrgStatus = document.querySelector("#create-org-status");
const createOrgToggle = document.querySelector("#create-org-toggle");
const railEyebrow = document.querySelector("#rail-eyebrow");
const railTitle = document.querySelector("#rail-title");
const imageAccept = "image/png,image/jpeg";

let session = loadSession();
let state = {
  profile: null,
  organizations: [],
  stores: [],
  locations: [],
  members: [],
  invitations: [],
  events: [],
  selectedOrganizationId: null,
  selectedLocationId: null,
  editingLocationId: null,
  activeSection: "overview",
  showLocationForm: false
};

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  setStatus(loginStatus, "", false);
  const data = new FormData(loginForm);

  try {
    setFormBusy(loginForm, true);
    session = await signIn(String(data.get("email") || ""), String(data.get("password") || ""));
    saveSession(session);
    await bootPortal();
  } catch (error) {
    setStatus(loginStatus, error.message || "Unable to log in.", true);
  } finally {
    setFormBusy(loginForm, false);
  }
});

signOutButton?.addEventListener("click", () => {
  signOut();
});

createOrgForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  setStatus(createOrgStatus, "", false);
  const data = new FormData(createOrgForm);
  const orgName = clean(data.get("name"));
  const slug = clean(data.get("slug")) || slugify(orgName);
  const locationName = clean(data.get("locationName"));

  if (!orgName || !locationName) {
    setStatus(createOrgStatus, "Add an organization and first location.", true);
    return;
  }

  try {
    setFormBusy(createOrgForm, true);
    await rpc("admin_create_retailer_org", {
      org_name: orgName,
      org_slug: slug,
      location_name: locationName,
      location_city: null,
      location_region: null
    });
    createOrgForm.reset();
    createOrgForm.hidden = true;
    superAdminTools.hidden = true;
    setStatus(createOrgStatus, "Organization created.", false);
    await loadPortalData();
  } catch (error) {
    setStatus(createOrgStatus, missingSetupMessage(error, "Could not create organization."), true);
  } finally {
    setFormBusy(createOrgForm, false);
  }
});

createOrgToggle?.addEventListener("click", () => {
  toggleCreateOrgForm();
});

orgListEl?.addEventListener("click", (event) => {
  const orgCreateButton = event.target.closest("[data-toggle-org-form]");
  if (orgCreateButton) {
    toggleCreateOrgForm();
    return;
  }

  const sectionButton = event.target.closest("[data-section]");
  if (sectionButton) {
    state.activeSection = sectionButton.dataset.section;
    state.showLocationForm = false;
    state.editingLocationId = null;
    renderPortal();
    return;
  }

  const orgButton = event.target.closest("[data-org-id]");
  const locationButton = event.target.closest("[data-location-id]");
  if (!orgButton && !locationButton) return;

  if (orgButton) {
    state.selectedOrganizationId = orgButton.dataset.orgId;
    state.selectedLocationId = null;
    state.activeSection = "overview";
    state.showLocationForm = false;
  }

  if (locationButton) {
    state.selectedLocationId = locationButton.dataset.locationId;
    state.activeSection = "overview";
    state.showLocationForm = false;
  }

  renderPortal();
});

orgListEl?.addEventListener("change", (event) => {
  const orgSwitch = event.target.closest("[data-org-switch]");
  if (!orgSwitch) return;

  state.selectedOrganizationId = orgSwitch.value;
  state.selectedLocationId = null;
  state.editingLocationId = null;
  state.showLocationForm = false;
  renderPortal();
});

orgDetailEl?.addEventListener("submit", async (event) => {
  const brandingForm = event.target.closest("[data-branding-form]");
  const invocationForm = event.target.closest("[data-invocation-form]");
  const locationBrandingForm = event.target.closest("[data-location-branding-form]");
  const locationInvocationForm = event.target.closest("[data-location-invocation-form]");
  const locationExperienceForm = event.target.closest("[data-location-experience-form]");
  const locationForm = event.target.closest("[data-location-form]");
  const inviteForm = event.target.closest("[data-invite-form]");
  if (!brandingForm && !invocationForm && !locationBrandingForm && !locationInvocationForm && !locationExperienceForm && !locationForm && !inviteForm) return;

  event.preventDefault();
  if (brandingForm) await submitBrandingForm(brandingForm);
  if (invocationForm) await submitInvocationForm(invocationForm);
  if (locationBrandingForm) await submitLocationBrandingForm(locationBrandingForm);
  if (locationInvocationForm) await submitLocationInvocationForm(locationInvocationForm);
  if (locationExperienceForm) await submitLocationExperienceForm(locationExperienceForm);
  if (locationForm) await submitLocationForm(locationForm);
  if (inviteForm) await submitInviteForm(inviteForm);
});

orgDetailEl?.addEventListener("click", async (event) => {
  const signOutInlineButton = event.target.closest("[data-portal-signout]");
  if (signOutInlineButton) {
    signOut();
    return;
  }

  const orgCreateInlineButton = event.target.closest("[data-toggle-org-form]");
  if (orgCreateInlineButton) {
    toggleCreateOrgForm();
    return;
  }

  const locationToggle = event.target.closest("[data-toggle-location-form]");
  if (locationToggle) {
    state.showLocationForm = !state.showLocationForm;
    renderPortal();
    return;
  }

  const locationEditorButton = event.target.closest("[data-location-editor-id]");
  if (locationEditorButton) {
    state.editingLocationId = locationEditorButton.dataset.locationEditorId;
    state.showLocationForm = false;
    renderPortal();
    return;
  }

  const sectionButton = event.target.closest("[data-section]");
  if (sectionButton) {
    state.activeSection = sectionButton.dataset.section;
    state.showLocationForm = false;
    state.editingLocationId = null;
    renderPortal();
    return;
  }

  const button = event.target.closest("[data-sync-app-clip]");
  if (!button) return;

  await syncAppClipExperience(button);
});

orgDetailEl?.addEventListener("change", async (event) => {
  const orgSwitch = event.target.closest("[data-org-switch]");
  if (orgSwitch) {
    state.selectedOrganizationId = orgSwitch.value;
    state.selectedLocationId = null;
    state.editingLocationId = null;
    state.showLocationForm = false;
    renderPortal();
    return;
  }

  const input = event.target.closest("[data-asset-upload]");
  if (!input || !input.files?.[0]) return;

  await uploadPortalAsset(input, input.files[0]);
});

orgDetailEl?.addEventListener("input", (event) => {
  const input = event.target.closest("[data-slug-input]");
  if (!input) return;
  updateInvocationPreview(input.closest("form"));
});

if (session?.accessToken) {
  bootPortal();
} else {
  showAuth();
}

async function bootPortal() {
  showApp();
  await loadPortalData();
}

async function loadPortalData() {
  try {
    state.profile = await fetchSingle("profiles", "id,account_type,display_name", `id=eq.${session.userId}`);
    const isSuperAdmin = state.profile?.account_type === "super_admin";

    const [organizations, stores, locations, members, invitations, events] = await Promise.all([
      fetchRows("organizations", "id,name,slug,status,logo_url,app_clip_card_title,app_clip_card_subtitle,app_clip_header_image_url,app_clip_status,created_at"),
      fetchRows("stores", "id,organization_id,name,created_at"),
      fetchRows("locations", "id,store_id,name,slug,city,region,country,app_clip_header_image_url,created_at"),
      fetchRows("organization_members", "id,organization_id,user_id,role,location_id"),
      fetchRows("admin_invitations", "id,organization_id,location_id,email,role,status,created_at", "order=created_at.desc&limit=1000"),
      fetchRows("engagement_events", "event_type,organization_id,store_id,location_id,created_at", "limit=5000")
    ]);

    state.organizations = isSuperAdmin ? organizations : filterMemberOrganizations(organizations, members);
    state.stores = stores;
    state.locations = scopeLocationsForUser(locations, members, isSuperAdmin);
    state.members = members;
    state.invitations = invitations;
    state.events = events;
    state.selectedOrganizationId = state.selectedOrganizationId || state.organizations[0]?.id || null;
    state.selectedLocationId = reconcileSelectedLocation();
    state.editingLocationId = reconcileEditingLocation();
    renderPortal();
  } catch (error) {
    if (isAuthExpiredError(error)) {
      expireSession();
      return;
    }

    warningEl.hidden = false;
    warningEl.textContent = missingSetupMessage(error, "Portal data is not available for this account yet.");
    renderPortal();
  }
}

function renderPortal() {
  const isSuperAdmin = state.profile?.account_type === "super_admin";
  const selectedOrg = state.organizations.find((org) => org.id === state.selectedOrganizationId) || state.organizations[0] || null;

  headingEl.textContent = selectedOrg?.name || "Organizations";
  appEl.classList.toggle("has-super-admin-tools", isSuperAdmin);
  warningEl.hidden = isSuperAdmin || state.organizations.length > 0;
  superAdminTools.hidden = !isSuperAdmin || createOrgForm?.hidden;
  createOrgToggle.hidden = !isSuperAdmin;

  renderRail(selectedOrg, isSuperAdmin);
  renderOrganizationDetail(selectedOrg, isSuperAdmin);
}

function renderMetrics() {
  const orgIds = new Set(state.organizations.map((org) => org.id));
  const storeIds = new Set(state.stores.filter((store) => orgIds.has(store.organization_id)).map((store) => store.id));
  const locationIds = new Set(state.locations.filter((location) => storeIds.has(location.store_id)).map((location) => location.id));
  const events = scopedEvents(orgIds, storeIds, locationIds);

  setText("#metric-orgs", state.organizations.length);
  setText("#metric-locations", locationIds.size);
  setText("#metric-taps", events.filter((event) => event.event_type === "tap").length);
  setText("#metric-clicks", events.filter((event) => event.event_type === "product_click").length);
}

function renderRail(selectedOrg, isSuperAdmin) {
  railEyebrow.textContent = selectedOrg?.name || "Workspace";
  railTitle.textContent = "Workspace";
  orgListEl.innerHTML = `
    ${isSuperAdmin && selectedOrg ? `
      <div class="rail-org-controls">
        ${renderOrgSwitcher(selectedOrg)}
        <button class="sidebar-create-org" type="button" data-toggle-org-form>
          <span>Create organization</span>
          <b>+</b>
        </button>
        <div class="sidebar-count">${state.organizations.length} total organizations</div>
      </div>
      <div class="portal-side-divider"></div>
    ` : ""}
    <nav class="portal-side-nav" aria-label="Workspace sections">
      ${workspaceSections().map(([key, label]) => `
        <button class="${state.activeSection === key ? "is-active" : ""}" type="button" data-section="${key}">
          <span>${label}</span>
        </button>
      `).join("")}
    </nav>
  `;
}

function renderOrganizations(selectedOrg) {
  if (!state.organizations.length) {
    orgListEl.innerHTML = `
      <button class="sidebar-create-org" type="button" data-toggle-org-form>
        <span>Create organization</span>
        <b>+</b>
      </button>
      <div class="portal-empty is-small">No organizations available.</div>
    `;
    return;
  }

  orgListEl.innerHTML = `
    <button class="sidebar-create-org" type="button" data-toggle-org-form>
      <span>Create organization</span>
      <b>+</b>
    </button>
    <div class="sidebar-count">${state.organizations.length} total organizations</div>
    ${state.organizations.map((org) => {
      const stores = storesForOrg(org.id);
      const locations = locationsForStores(stores);
      const isSelected = selectedOrg?.id === org.id;
      return `
        <button class="organization-button ${isSelected ? "is-selected" : ""}" type="button" data-org-id="${escapeHtml(org.id)}">
          <strong>${escapeHtml(org.name)}</strong>
          <span>${locations.length} locations</span>
        </button>
      `;
    }).join("")}
  `;
}

function renderLocationRail(org) {
  if (!org) {
    orgListEl.innerHTML = `<div class="portal-empty is-small">No locations available.</div>`;
    return;
  }

  const locations = locationsForStores(storesForOrg(org.id));
  if (!locations.length) {
    orgListEl.innerHTML = `<div class="portal-empty is-small">No assigned locations.</div>`;
    return;
  }

  orgListEl.innerHTML = [
    `<button class="organization-button ${state.selectedLocationId ? "" : "is-selected"}" type="button" data-location-id="">
      <strong>All locations</strong>
      <span>${locations.length} visible stores</span>
    </button>`,
    ...locations.map((location) => `
      <button class="organization-button ${state.selectedLocationId === location.id ? "is-selected" : ""}" type="button" data-location-id="${escapeHtml(location.id)}">
        <strong>${escapeHtml(location.name || "Store location")}</strong>
        <span>${escapeHtml([location.city, location.region].filter(Boolean).join(", ") || location.country || "Location")}</span>
      </button>
    `)
  ].join("");
}

function renderOrganizationDetail(org, isSuperAdmin) {
  if (!org) {
    orgDetailEl.innerHTML = `
      <div class="portal-empty">
        <p class="eyebrow">No account selected</p>
        <h2>Create or select an organization to keep going.</h2>
      </div>
    `;
    return;
  }

  const stores = storesForOrg(org.id);
  const allLocations = locationsForStores(stores);
  const locations = state.selectedLocationId
    ? allLocations.filter((location) => location.id === state.selectedLocationId)
    : allLocations;
  const orgStoreIds = state.selectedLocationId
    ? new Set()
    : new Set(stores.map((store) => store.id));
  const locationIds = new Set(locations.map((location) => location.id));
  const eventOrgIds = state.selectedLocationId ? new Set() : new Set([org.id]);
  const orgEvents = scopedEvents(eventOrgIds, orgStoreIds, locationIds);
  const activeLocation = state.selectedLocationId ? allLocations.find((location) => location.id === state.selectedLocationId) : null;
  const title = activeLocation?.name || org.name;
  const subtitle = activeLocation
    ? [org.name, activeLocation.city, activeLocation.region].filter(Boolean).join(" · ")
    : `${allLocations.length} locations · ${memberCount(org.id)} admins · ${orgEvents.length} engagement events`;

  orgDetailEl.innerHTML = `
    <section class="organization-workspace">
      <header class="organization-summary workspace-hero">
        <div>
          <p class="workspace-status">${escapeHtml(org.status || "active")}</p>
          <h2>${escapeHtml(title)}</h2>
          <p>${escapeHtml(subtitle)}</p>
        </div>
        <div class="workspace-hero-actions">
          <button class="portal-pill" type="button" data-portal-signout>Sign out</button>
        </div>
      </header>

      <section class="portal-subpanel portal-section-panel">
        ${renderActiveSection(org, allLocations, locations, stores, isSuperAdmin, orgEvents)}
      </section>
    </section>
  `;
}

function renderOrgSwitcher(selectedOrg) {
  return `
    <label class="org-switcher">
      <span>Organization</span>
      <select data-org-switch>
        ${state.organizations.map((org) => `<option value="${escapeHtml(org.id)}" ${org.id === selectedOrg.id ? "selected" : ""}>${escapeHtml(org.name)}</option>`).join("")}
      </select>
    </label>
  `;
}

function workspaceSections() {
  return [
    ["overview", "Overview"],
    ["urls", "URLs"],
    ["admins", "Admins"],
    ["appclip", "App Clip"],
    ["locations", "Locations"]
  ];
}

function renderWorkspaceNav() {
  const sections = workspaceSections();

  return `
    <nav class="workspace-nav" aria-label="Retailer workspace">
      ${sections.map(([key, label]) => `
        <button class="${state.activeSection === key ? "is-active" : ""}" type="button" data-section="${key}">${label}</button>
      `).join("")}
    </nav>
  `;
}

function renderActiveSection(org, allLocations, visibleLocations, stores, isSuperAdmin, orgEvents = []) {
  if (state.activeSection === "urls") return renderUrlsPanel(org, allLocations, visibleLocations);
  if (state.activeSection === "admins") return renderAccessPanel(org, allLocations);
  if (state.activeSection === "appclip") return renderBrandingPanel(org);
  if (state.activeSection === "locations") return renderLocationsPanel(org, visibleLocations, stores, isSuperAdmin);
  return renderOverviewPanel(org, allLocations, visibleLocations, orgEvents);
}

function renderOverviewPanel(org, allLocations, visibleLocations, orgEvents) {
  const taps = orgEvents.filter((event) => event.event_type === "tap").length;
  const clicks = orgEvents.filter((event) => event.event_type === "product_click").length;
  const monthlyTaps = monthlyTapSeries(orgEvents);
  return `
    <div class="section-heading">
      <p class="eyebrow">Overview</p>
      <h3>Retailer activity</h3>
      <p>Store-level engagement, access, and operational coverage for this workspace.</p>
    </div>
    <div class="overview-stat-grid">
      <article>
        <strong>${taps}</strong>
        <span>Taps</span>
      </article>
      <article>
        <strong>${clicks}</strong>
        <span>Product clicks</span>
      </article>
      <article>
        <strong>${allLocations.length}</strong>
        <span>Locations</span>
      </article>
      <article>
        <strong>${memberCount(org.id)}</strong>
        <span>Employees</span>
      </article>
    </div>
    <div class="overview-dashboard-grid">
      ${renderMonthlyTapChart(monthlyTaps)}
      <div class="overview-side-cards">
        <article>
          <span>App Clip card</span>
          <strong>${org.logo_url && org.app_clip_header_image_url ? "Ready" : "Needs images"}</strong>
        </article>
        <article>
          <span>Default URL pattern</span>
          <strong>${escapeHtml(tagInvocationPattern(org, visibleLocations[0] || allLocations[0]))}</strong>
        </article>
      </div>
    </div>
  `;
}

function renderMonthlyTapChart(series) {
  const max = Math.max(...series.map((item) => item.count), 1);
  return `
    <section class="overview-chart-card">
      <div class="overview-chart-header">
        <div>
          <span>Taps by month</span>
          <strong>${series.reduce((total, item) => total + item.count, 0).toLocaleString()}</strong>
        </div>
        <p>Grouped by date</p>
      </div>
      <div class="tap-chart" aria-label="Taps by month">
        ${series.map((item) => `
          <div class="tap-chart-bar" title="${escapeHtml(item.label)}: ${item.count.toLocaleString()} taps">
            <i style="height: ${Math.max(6, Math.round((item.count / max) * 100))}%"></i>
            <span>${escapeHtml(item.shortLabel)}</span>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

function renderUrlsPanel(org, allLocations, visibleLocations) {
  return `
    <div class="section-heading">
      <p class="eyebrow">Customer paths</p>
      <h3>Brand and location URLs</h3>
      <p>Use a brand path on its own, or add store paths when a retailer wants location-specific App Clip cards and links.</p>
    </div>
    <form class="portal-form invocation-form url-builder" data-invocation-form data-org-id="${escapeHtml(org.id)}">
      <label>
        <span>Company path</span>
        <input name="slug" value="${escapeHtml(org.slug || slugify(org.name))}" data-slug-input data-preview-target="org">
      </label>
      <div class="url-preview-grid">
        <div class="invocation-preview">
          <span>Company tag pattern</span>
          <code data-invocation-preview>${escapeHtml(`${orgInvocationUrl(org)}/{tagId}`)}</code>
        </div>
        <div class="invocation-preview is-pattern">
          <span>Location tag pattern</span>
          <code data-invocation-pattern data-location-slug="${escapeHtml((visibleLocations[0] || allLocations[0])?.slug || slugify((visibleLocations[0] || allLocations[0])?.name || "location"))}">${escapeHtml(tagInvocationPattern(org, visibleLocations[0] || allLocations[0]))}</code>
        </div>
      </div>
      <button class="button button-secondary" type="submit">Save company path</button>
      <p class="portal-status" role="status"></p>
    </form>
    <div class="location-url-list">
      ${visibleLocations.length ? visibleLocations.map(renderLocationUrlCard).join("") : `<div class="portal-empty is-small">Add a location when you want store-level URLs.</div>`}
    </div>
  `;
}

function renderBrandingPanel(org) {
  return `
    <div class="section-heading">
      <p class="eyebrow">App Clip</p>
      <h3>Default card</h3>
      <p>This is the fallback card for the retailer. Individual locations can override the header image.</p>
    </div>
    <form class="portal-form branding-form" data-branding-form data-org-id="${escapeHtml(org.id)}">
      <div class="portal-form-row">
        <label>
          <span>Card title</span>
          <input name="title" value="${escapeHtml(org.app_clip_card_title || "")}" placeholder="${escapeHtml(org.name)}">
        </label>
        <label>
          <span>Subtitle</span>
          <input name="subtitle" value="${escapeHtml(org.app_clip_card_subtitle || "")}" placeholder="Tap to shop this location">
        </label>
      </div>
      ${renderAssetUpload({
        label: "Logo",
        helper: "Square PNG or JPG.",
        fieldName: "logoUrl",
        assetType: "logo",
        organizationId: org.id,
        value: org.logo_url
      })}
      ${renderAssetUpload({
        label: "Default header",
        helper: "Wide image used when a store does not have its own header.",
        fieldName: "headerImageUrl",
        assetType: "header",
        organizationId: org.id,
        value: org.app_clip_header_image_url
      })}
      <button class="button button-primary appclip-save-button" type="submit">Save experience</button>
      <p class="portal-status" role="status"></p>
    </form>
  `;
}

function renderLocationsPanel(org, locations, stores, isSuperAdmin) {
  const canCreate = canCreateLocations(org.id, isSuperAdmin);
  const selectedLocation = activeLocationForPanel(locations);
  return `
    <div class="section-heading section-heading-with-action">
      <div>
        <p class="eyebrow">Stores</p>
        <h3>Locations</h3>
        <p>Each location can have its own URL path, header image, and App Clip experience.</p>
      </div>
      ${canCreate ? `<button class="portal-icon-button" type="button" data-toggle-location-form aria-label="Add location">+</button>` : ""}
    </div>
    <div class="locations-workspace">
      <div class="location-menu">
        ${locations.length ? locations.map((location) => renderLocationMenuItem(location, selectedLocation?.id)).join("") : `<div class="portal-empty is-small">No locations yet.</div>`}
        ${canCreate && state.showLocationForm ? renderAddLocationForm(org, stores[0]) : ""}
      </div>
      <div class="location-editor-panel">
        ${selectedLocation ? renderLocationEditor(selectedLocation) : `<div class="portal-empty is-small">Create a location to manage its URL and App Clip header.</div>`}
      </div>
    </div>
  `;
}

function renderAccessPanel(org, locations) {
  const pending = state.invitations.filter((invite) => invite.organization_id === org.id && invite.status === "pending");
  return `
    <form class="portal-form invite-form" data-invite-form data-org-id="${escapeHtml(org.id)}">
      <div class="portal-form-row">
        <label>
          <span>Email</span>
          <input name="email" type="email" placeholder="admin@brand.com" required>
        </label>
        <label>
          <span>Role</span>
          <select name="role">
            <option value="org_admin">Org admin</option>
            <option value="manager">Store manager</option>
          </select>
        </label>
      </div>
      <label>
        <span>Space</span>
        <select name="locationId">
          <option value="">All locations for this retailer</option>
          ${locations.map((location) => `<option value="${escapeHtml(location.id)}">${escapeHtml(location.name || "Store location")}</option>`).join("")}
        </select>
      </label>
      <button class="button button-secondary" type="submit">Invite admin</button>
      <p class="portal-status" role="status"></p>
    </form>
    <div class="invite-list">
      ${pending.length ? pending.map(renderInviteRow).join("") : `<p>No pending invites.</p>`}
    </div>
  `;
}

function signOut() {
  localStorage.removeItem(sessionKey);
  session = null;
  showAuth();
}

function expireSession() {
  localStorage.removeItem(sessionKey);
  session = null;
  resetPortalState();
  showAuth();
  setStatus(loginStatus, "Your session expired. Log in again.", true);
}

function resetPortalState() {
  state = {
    profile: null,
    organizations: [],
    stores: [],
    locations: [],
    members: [],
    invitations: [],
    events: [],
    selectedOrganizationId: null,
    selectedLocationId: null,
    editingLocationId: null,
    activeSection: "overview",
    showLocationForm: false
  };

  warningEl.hidden = true;
  warningEl.textContent = "";
  orgListEl.innerHTML = "";
  orgDetailEl.innerHTML = "";
}

function isAuthExpiredError(error) {
  const message = String(error?.message || "").toLowerCase();
  return (
    message.includes("jwt expired") ||
    message.includes("invalid jwt") ||
    message.includes("invalid token") ||
    message.includes("authentication expired") ||
    message.includes("request failed (401)") ||
    message.includes("request failed (403)")
  );
}

function toggleCreateOrgForm() {
  if (!createOrgForm) return;
  createOrgForm.hidden = !createOrgForm.hidden;
  superAdminTools.hidden = createOrgForm.hidden;
}

function renderInviteRow(invite) {
  const location = state.locations.find((item) => item.id === invite.location_id);
  return `
    <article class="invite-row">
      <span>${escapeHtml(invite.email)}</span>
      <small>${escapeHtml(invite.role.replace("_", " "))} · ${escapeHtml(location?.name || "All locations")}</small>
    </article>
  `;
}

function renderLocationUrlCard(location) {
  const store = state.stores.find((item) => item.id === location.store_id);
  const org = state.organizations.find((item) => item.id === store?.organization_id);
  return `
    <form class="portal-form location-url-card" data-location-invocation-form data-location-id="${escapeHtml(location.id)}">
      <div>
        <strong>${escapeHtml(location.name || "Store location")}</strong>
        <span>${escapeHtml([location.city, location.region].filter(Boolean).join(", ") || location.country || "Location")}</span>
      </div>
      <label>
        <span>Location path</span>
        <input name="slug" value="${escapeHtml(location.slug || slugify(location.name || "location"))}" data-slug-input data-preview-target="location">
      </label>
      <div class="invocation-preview is-pattern">
        <span>Tag URL pattern</span>
        <code data-invocation-preview data-org-slug="${escapeHtml(org?.slug || slugify(org?.name || "brand"))}">${escapeHtml(tagInvocationPattern(org, location))}</code>
      </div>
      <button class="button button-secondary" type="submit">Save location path</button>
      <p class="portal-status" role="status"></p>
    </form>
  `;
}

function renderLocationMenuItem(location, selectedId) {
  const label = [location.city, location.region].filter(Boolean).join(", ");
  const isSelected = location.id === selectedId;
  return `
    <button class="location-menu-item ${isSelected ? "is-selected" : ""}" type="button" data-location-editor-id="${escapeHtml(location.id)}">
      <span>
        <strong>${escapeHtml(location.name || "Store location")}</strong>
        <small>${escapeHtml(label || location.country || "Location")}</small>
      </span>
    </button>
  `;
}

function renderLocationEditor(location) {
  const label = [location.city, location.region].filter(Boolean).join(", ");
  const store = state.stores.find((item) => item.id === location.store_id);
  const org = state.organizations.find((item) => item.id === store?.organization_id);
  return `
    <form class="portal-form location-experience-card" data-location-experience-form data-location-id="${escapeHtml(location.id)}">
      <header class="location-experience-header">
        <div>
          <span>Selected location</span>
          <h4>${escapeHtml(location.name || "Store location")}</h4>
          <p>${escapeHtml(label || location.country || "Location")}</p>
        </div>
        <small>${escapeHtml(location.slug || slugify(location.name || "location"))}</small>
      </header>
      ${renderAssetUpload({
        label: "Store header image",
        helper: "Upload a wide image for this location's App Clip card.",
        fieldName: "headerImageUrl",
        assetType: "location-header",
        locationId: location.id,
        value: location.app_clip_header_image_url
      })}
      <label>
        <span>Location path</span>
        <input name="slug" value="${escapeHtml(location.slug || slugify(location.name || "location"))}" data-slug-input data-preview-target="location">
      </label>
      <div class="invocation-preview">
        <span>Location tag pattern</span>
        <code data-invocation-preview data-org-slug="${escapeHtml(org?.slug || slugify(org?.name || "org"))}">${escapeHtml(tagInvocationPattern(org, location))}</code>
      </div>
      <button class="button button-primary" type="submit">Save App Clip Experience</button>
      <p class="portal-status" role="status"></p>
    </form>
  `;
}

function renderAssetUpload({ label, helper, fieldName, assetType, organizationId = "", locationId = "", value = "" }) {
  const hasValue = Boolean(value);
  return `
    <div class="asset-upload ${hasValue ? "has-image" : ""}">
      <div class="asset-upload-copy">
        <span>${escapeHtml(label)}</span>
        <p>${escapeHtml(helper)}</p>
      </div>
      <label class="asset-dropzone">
        <input
          type="file"
          accept="${imageAccept}"
          data-asset-upload
          data-asset-type="${escapeHtml(assetType)}"
          data-target-input="${escapeHtml(fieldName)}"
          data-organization-id="${escapeHtml(organizationId)}"
          data-location-id="${escapeHtml(locationId)}"
        >
        <input type="hidden" name="${escapeHtml(fieldName)}" value="${escapeHtml(value || "")}">
        <img src="${escapeHtml(value || "")}" alt="" ${hasValue ? "" : "hidden"}>
        <strong>${hasValue ? "Replace image" : "Upload image"}</strong>
        <small>${hasValue ? "File saved" : "PNG or JPG"}</small>
      </label>
    </div>
  `;
}

function renderAddLocationForm(org, firstStore) {
  return `
    <form class="portal-form add-location-form location-create-card" data-location-form data-org-id="${escapeHtml(org.id)}" data-store-id="${escapeHtml(firstStore?.id || "")}">
      <div class="location-create-heading">
        <strong>Add location</strong>
        <span>${escapeHtml(org.name)}</span>
      </div>
      <label>
        <span>Location name</span>
        <input name="name" placeholder="West Market" required>
      </label>
      <div class="portal-form-row">
        <label>
          <span>City</span>
          <input name="city" placeholder="Austin">
        </label>
        <label>
          <span>Region</span>
          <input name="region" placeholder="TX">
        </label>
      </div>
      <button class="button button-primary" type="submit">Create location</button>
      <p class="portal-status" role="status"></p>
    </form>
  `;
}

async function submitBrandingForm(form) {
  const data = new FormData(form);
  const status = form.querySelector(".portal-status");

  try {
    setFormBusy(form, true);
    setStatus(status, "Saving experience...", false);
    await rpc("admin_update_org_app_clip_branding", {
      target_organization_id: form.dataset.orgId,
      card_title: clean(data.get("title")),
      card_subtitle: clean(data.get("subtitle")),
      logo_url: clean(data.get("logoUrl")),
      header_image_url: clean(data.get("headerImageUrl"))
    });

    const response = await fetch("/api/apple/app-clip-experiences/sync", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ organizationId: form.dataset.orgId })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Sync failed (${response.status})`);

    setStatus(status, "App Clip experience saved.", false);
    await loadPortalData();
  } catch (error) {
    setStatus(status, missingSetupMessage(error, "Could not save App Clip experience."), true);
  } finally {
    setFormBusy(form, false);
  }
}

async function submitInvocationForm(form) {
  const status = form.querySelector(".portal-status");
  const data = new FormData(form);
  const slug = slugify(data.get("slug"));

  try {
    setFormBusy(form, true);
    await rpc("admin_update_org_invocation_slug", {
      target_organization_id: form.dataset.orgId,
      org_slug: slug
    });
    setStatus(status, "URL saved.", false);
    await loadPortalData();
  } catch (error) {
    setStatus(status, error.message || "Could not save URL.", true);
  } finally {
    setFormBusy(form, false);
  }
}

async function submitLocationForm(form) {
  const data = new FormData(form);
  const status = form.querySelector(".portal-status");

  try {
    setFormBusy(form, true);
    await rpc("admin_create_location", {
      target_organization_id: form.dataset.orgId,
      target_store_id: form.dataset.storeId || null,
      location_name: clean(data.get("name")),
      location_city: clean(data.get("city")),
      location_region: clean(data.get("region"))
    });
    setStatus(status, "Location added.", false);
    state.showLocationForm = false;
    await loadPortalData();
  } catch (error) {
    setStatus(status, missingSetupMessage(error, "Could not add location."), true);
  } finally {
    setFormBusy(form, false);
  }
}

async function submitLocationBrandingForm(form) {
  const data = new FormData(form);
  const status = form.querySelector(".portal-status");

  try {
    setFormBusy(form, true);
    await rpc("admin_update_location_app_clip_branding", {
      target_location_id: form.dataset.locationId,
      header_image_url: clean(data.get("headerImageUrl"))
    });
    setStatus(status, "Store header saved.", false);
    await loadPortalData();
  } catch (error) {
    setStatus(status, missingSetupMessage(error, "Could not save store header."), true);
  } finally {
    setFormBusy(form, false);
  }
}

async function submitLocationInvocationForm(form) {
  const status = form.querySelector(".portal-status");
  const data = new FormData(form);
  const slug = slugify(data.get("slug"));

  try {
    setFormBusy(form, true);
    await rpc("admin_update_location_invocation_slug", {
      target_location_id: form.dataset.locationId,
      location_slug: slug
    });
    setStatus(status, "Location URL saved.", false);
    await loadPortalData();
  } catch (error) {
    setStatus(status, error.message || "Could not save location URL.", true);
  } finally {
    setFormBusy(form, false);
  }
}

async function submitLocationExperienceForm(form) {
  const status = form.querySelector(".portal-status");
  const data = new FormData(form);
  const slug = slugify(data.get("slug"));

  try {
    setFormBusy(form, true);
    setStatus(status, "Saving experience...", false);
    await rpc("admin_update_location_invocation_slug", {
      target_location_id: form.dataset.locationId,
      location_slug: slug
    });
    await rpc("admin_update_location_app_clip_branding", {
      target_location_id: form.dataset.locationId,
      header_image_url: clean(data.get("headerImageUrl"))
    });

    const response = await fetch("/api/apple/app-clip-experiences/sync", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ locationId: form.dataset.locationId })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Sync failed (${response.status})`);

    setStatus(status, "App Clip experience saved.", false);
    await loadPortalData();
  } catch (error) {
    setStatus(status, missingSetupMessage(error, "Could not save App Clip experience."), true);
  } finally {
    setFormBusy(form, false);
  }
}

async function submitInviteForm(form) {
  const status = form.querySelector(".portal-status");
  const data = new FormData(form);

  try {
    setFormBusy(form, true);
    await rpc("admin_invite_retailer_admin", {
      target_organization_id: form.dataset.orgId,
      invite_email: clean(data.get("email")),
      invite_role: clean(data.get("role")),
      target_location_id: clean(data.get("locationId"))
    });
    form.reset();
    setStatus(status, "Admin invited.", false);
    await loadPortalData();
  } catch (error) {
    setStatus(status, missingSetupMessage(error, "Could not invite admin."), true);
  } finally {
    setFormBusy(form, false);
  }
}

async function syncAppClipExperience(button) {
  const container = button.closest("form") || button.closest(".portal-section") || orgDetailEl;
  const status = container.querySelector(".portal-status");
  const payload = button.dataset.locationId
    ? { locationId: button.dataset.locationId }
    : { organizationId: button.dataset.organizationId };

  try {
    button.disabled = true;
    button.textContent = "Syncing...";
    setStatus(status, "", false);

    const response = await fetch("/api/apple/app-clip-experiences/sync", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Sync failed (${response.status})`);

    setStatus(status, "App Clip experience submitted to Apple.", false);
    await loadPortalData();
  } catch (error) {
    setStatus(status, error.message || "Could not create App Clip experience.", true);
  } finally {
    button.disabled = false;
    button.textContent = "Create App Clip Experience";
  }
}

async function uploadPortalAsset(input, file) {
  const dropzone = input.closest(".asset-dropzone");
  const status = input.closest("form")?.querySelector(".portal-status");
  const hiddenInput = dropzone?.querySelector(`[name="${input.dataset.targetInput}"]`);
  const image = dropzone?.querySelector("img");
  const label = dropzone?.querySelector("strong");
  const helper = dropzone?.querySelector("small");

  try {
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      throw new Error("Use a PNG or JPG image.");
    }
    if (file.size > 6 * 1024 * 1024) {
      throw new Error("Image must be smaller than 6 MB.");
    }

    setStatus(status, "Uploading image...", false);
    if (label) label.textContent = "Uploading...";

    const result = await uploadAssetRequest({
      organizationId: input.dataset.organizationId || null,
      locationId: input.dataset.locationId || null,
      assetType: input.dataset.assetType || "asset",
      fileName: file.name,
      contentType: file.type,
      dataUrl: await fileToDataUrl(file)
    });

    if (hiddenInput) hiddenInput.value = result.publicUrl;
    if (image) {
      image.src = result.publicUrl;
      image.hidden = false;
    }
    dropzone?.closest(".asset-upload")?.classList.add("has-image");
    if (label) label.textContent = "Replace image";
    if (helper) helper.textContent = "File saved";
    setStatus(status, "Image uploaded. Save the draft to apply it.", false);
  } catch (error) {
    if (label) label.textContent = dropzone?.closest(".asset-upload")?.classList.contains("has-image") ? "Replace image" : "Upload image";
    setStatus(status, error.message || "Upload failed.", true);
  } finally {
    input.value = "";
  }
}

async function uploadAssetRequest(payload) {
  const response = await fetch("/api/portal/assets/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Upload failed (${response.status})`);
  return result;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

function storesForOrg(orgId) {
  return state.stores.filter((store) => store.organization_id === orgId);
}

function locationsForStores(stores) {
  const storeIds = new Set(stores.map((store) => store.id));
  return state.locations.filter((location) => storeIds.has(location.store_id));
}

function memberCount(orgId) {
  return state.members.filter((member) => member.organization_id === orgId).length;
}

function canCreateLocations(orgId, isSuperAdmin) {
  if (isSuperAdmin) return true;
  return state.members.some((member) => (
    member.user_id === session?.userId &&
    member.organization_id === orgId &&
    !member.location_id &&
    ["org_admin", "admin"].includes(member.role)
  ));
}

function filterMemberOrganizations(organizations, members) {
  const userId = session?.userId;
  const allowedOrgIds = new Set(members.filter((member) => member.user_id === userId).map((member) => member.organization_id));
  return organizations.filter((org) => allowedOrgIds.has(org.id));
}

function scopeLocationsForUser(locations, members, isSuperAdmin) {
  if (isSuperAdmin) return locations;

  const userMembers = members.filter((member) => member.user_id === session?.userId);
  const allAccessOrgIds = new Set(
    userMembers
      .filter((member) => !member.location_id || ["org_admin", "admin"].includes(member.role))
      .map((member) => member.organization_id)
  );
  const scopedLocationIds = new Set(userMembers.map((member) => member.location_id).filter(Boolean));
  const storeOrgById = new Map(state.stores.map((store) => [store.id, store.organization_id]));

  return locations.filter((location) => (
    allAccessOrgIds.has(storeOrgById.get(location.store_id)) ||
    scopedLocationIds.has(location.id)
  ));
}

function scopedEvents(orgIds, storeIds, locationIds) {
  return state.events.filter((event) => (
    orgIds.has(event.organization_id) ||
    storeIds.has(event.store_id) ||
    locationIds.has(event.location_id)
  ));
}

function reconcileSelectedLocation() {
  if (!state.selectedLocationId) return null;
  return state.locations.some((location) => location.id === state.selectedLocationId)
    ? state.selectedLocationId
    : null;
}

function reconcileEditingLocation() {
  if (!state.editingLocationId) return null;
  return state.locations.some((location) => location.id === state.editingLocationId)
    ? state.editingLocationId
    : null;
}

function activeLocationForPanel(locations) {
  return locations.find((location) => location.id === state.editingLocationId) || locations[0] || null;
}

function monthlyTapSeries(events) {
  const taps = events.filter((event) => event.event_type === "tap" && event.created_at);
  const counts = new Map();
  const monthFormatter = new Intl.DateTimeFormat("en", { month: "short", year: "numeric" });
  const shortFormatter = new Intl.DateTimeFormat("en", { month: "short" });

  taps.forEach((event) => {
    const date = new Date(event.created_at);
    if (Number.isNaN(date.getTime())) return;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  });

  const end = new Date();
  end.setDate(1);
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(end.getFullYear(), end.getMonth() - (5 - index), 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: monthFormatter.format(date),
      shortLabel: shortFormatter.format(date),
      count: counts.get(key) || 0
    };
  });
}

async function signIn(email, password) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: authHeaders(SUPABASE_ANON_KEY),
    body: JSON.stringify({ email, password })
  });
  const payload = await readResponse(response);
  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    userId: payload.user?.id || null,
    user: payload.user || null
  };
}

async function fetchRows(table, select, extra = "") {
  const params = new URLSearchParams({ select });
  if (extra) {
    new URLSearchParams(extra).forEach((value, key) => params.set(key, value));
  }
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
    headers: authHeaders(session.accessToken)
  });
  return readResponse(response);
}

async function fetchSingle(table, select, filter) {
  const params = new URLSearchParams({ select });
  new URLSearchParams(filter).forEach((value, key) => params.set(key, value));
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
    headers: {
      ...authHeaders(session.accessToken),
      Accept: "application/vnd.pgrst.object+json"
    }
  });
  if (response.status === 406) return null;
  return readResponse(response);
}

async function rpc(name, params) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: authHeaders(session.accessToken),
    body: JSON.stringify(params)
  });
  return readResponse(response);
}

async function readResponse(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || payload.msg || payload.error_description || payload.error || `Request failed (${response.status})`);
  }
  return payload;
}

function authHeaders(token) {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json"
  };
}

function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(sessionKey) || "null");
  } catch {
    return null;
  }
}

function saveSession(value) {
  localStorage.setItem(sessionKey, JSON.stringify({
    accessToken: value.accessToken,
    refreshToken: value.refreshToken,
    userId: value.userId,
    savedAt: new Date().toISOString()
  }));
}

function showAuth() {
  authEl.hidden = false;
  appEl.hidden = true;
}

function showApp() {
  authEl.hidden = true;
  appEl.hidden = false;
}

function setFormBusy(form, isBusy) {
  form.querySelectorAll("button, input, select").forEach((el) => {
    el.disabled = isBusy;
  });
}

function setStatus(el, message, isError) {
  if (!el) return;
  el.textContent = message;
  el.classList.toggle("is-error", isError);
}

function missingSetupMessage(error, fallback) {
  const message = error.message || "";
  if (message.includes("Could not find the function") || message.includes("schema cache")) {
    return `${fallback} Run the portal SQL setup in Supabase first.`;
  }
  return `${fallback} ${message}`.trim();
}

function setText(selector, value) {
  const el = document.querySelector(selector);
  if (el) el.textContent = Number(value || 0).toLocaleString();
}

function updateInvocationPreview(form) {
  if (!form) return;
  const preview = form.querySelector("[data-invocation-preview]");
  const input = form.querySelector("[data-slug-input]");
  const pattern = form.querySelector("[data-invocation-pattern]");
  if (!preview || !input) return;

  const slug = slugify(input.value);
  if (input.dataset.previewTarget === "location") {
    const orgSlug = preview.dataset.orgSlug || "brand";
    preview.textContent = `https://www.pathwaytap.com/${orgSlug}/${slug || "location"}/{tagId}`;
    if (pattern) {
      pattern.textContent = `https://www.pathwaytap.com/${orgSlug}/${slug || "location"}/{tagId}`;
    }
    return;
  }

  preview.textContent = `https://www.pathwaytap.com/${slug || "brand"}/{tagId}`;
  if (pattern) {
    const locationSlug = pattern.dataset.locationSlug || "location";
    pattern.textContent = `https://www.pathwaytap.com/${slug || "brand"}/${locationSlug}/{tagId}`;
  }
}

function orgInvocationUrl(org) {
  return `https://www.pathwaytap.com/${org?.slug || slugify(org?.name || "brand")}`;
}

function locationInvocationUrl(org, location) {
  return `${orgInvocationUrl(org)}/${location?.slug || slugify(location?.name || "location")}`;
}

function tagInvocationPattern(org, location) {
  const locationSlug = location?.slug || slugify(location?.name || "location");
  return `${orgInvocationUrl(org)}/${locationSlug}/{tagId}`;
}

function clean(value) {
  return String(value || "").trim() || null;
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}
