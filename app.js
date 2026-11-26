(() => {
  "use strict";

  const DB_KEY = "carnetizacion_db_v1";
  const SESSION_KEY = "carnetizacion_session";
  const REMEMBER_KEY = "carnetizacion_remember";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const state = {
    companySearch: "",
    personSearch: "",
    companyFilter: "all",
    selectedCompanyId: "",
    selectedPersonId: ""
  };

  const defaultDesign = (accent = "#4f46e5") => ({
    image: null,
    backImage: null,
    accent,
    textColor: "#000000",
    showPhoto: true,
    photoPosition: "middle",
    photoSize: 42,
    photoHeight: 38,
    photoX: 50,
    photoY: 38,
    textX: 50,
    textY: 68,
    textBold: true,
    textAlign: "center",
    dimBackground: false
  });

  const seedDb = () => ({
    printCount: 0,
    users: [
      {
        id: "usr-jesus",
        name: "Jesus Aldazoro",
        username: "jesus.aldazoro",
        salt: "jesus-aldazoro",
        passwordHash: passwordHash("Admin123", "jesus-aldazoro"),
        role: "owner",
        personId: null
      }
    ],
    companies: [
      {
        id: "emp-1",
        name: "Grupo Aurora",
        ruc: "RUC 20123456789",
        sector: "Tecnología",
        email: "contacto@aurora.com",
        color: "#4f46e5",
        design: defaultDesign("#4f46e5")
      },
      {
        id: "emp-2",
        name: "Constructora Delta",
        ruc: "RUC 20987654321",
        sector: "Construcción",
        email: "rrhh@delta.com",
        color: "#0f766e",
        design: defaultDesign("#0f766e")
      },
      {
        id: "emp-3",
        name: "Clínica Vital",
        ruc: "RUC 20556677889",
        sector: "Salud",
        email: "accesos@vital.com",
        color: "#e11d48",
        design: defaultDesign("#e11d48")
      },
      {
        id: "emp-4",
        name: "Logística Sur",
        ruc: "RUC 20334455667",
        sector: "Transporte",
        email: "administracion@logisticasur.com",
        color: "#f59e0b",
        design: defaultDesign("#f59e0b")
      }
    ],
    persons: [
      { id: "per-1", name: "María Gómez", position: "Gerente de Operaciones", department: "Operaciones", cardId: "1", companyId: "emp-1", email: "maria@aurora.com", photo: null },
      { id: "per-2", name: "Luis Ramírez", position: "Desarrollador de Software", department: "Tecnología", cardId: "2", companyId: "emp-1", email: "luis@aurora.com", photo: null },
      { id: "per-3", name: "Ana Torres", position: "Arquitecta de Proyectos", department: "Proyectos", cardId: "3", companyId: "emp-2", email: "ana@delta.com", photo: null },
      { id: "per-4", name: "Carlos Medina", position: "Médico Especialista", department: "Salud", cardId: "4", companyId: "emp-3", email: "carlos@vital.com", photo: null },
      { id: "per-5", name: "Sofía Herrera", position: "Coordinadora de Flota", department: "Logística", cardId: "5", companyId: "emp-4", email: "sofia@logisticasur.com", photo: null }
    ]
  });

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

  const sanitizeColor = (value, fallback = "#4f46e5") => /^#[0-9a-f]{6}$/i.test(String(value || "")) ? value : fallback;

  const ROLES = {
    owner: "Administrador",
    editor: "Coordinador de Carnetización",
    printer: "Consultor de Impresión"
  };

  const roleOf = (user) => ROLES[user?.role] ? user.role : (user?.admin ? "editor" : "printer");

  function passwordHash(password, salt) {
    const value = `${salt}:${password}`;
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    for (let index = 0; index < 2000; index += 1) {
      hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
      hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }

  const uid = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const initials = (name) => String(name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] || "")
    .join("")
    .toUpperCase() || "US";

  const slug = (value) => String(value || "carnet")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "carnet";

  function nextPersonId() {
    let max = 0;
    db.persons.forEach((person) => {
      const value = Number(person.cardId);
      if (Number.isInteger(value) && value > max) max = value;
    });
    return String(max + 1);
  }

  function toast(message, type = "success") {
    const root = $("#toastRoot");
    if (!root) return;
    const element = document.createElement("div");
    element.className = `toast ${type}`;
    element.textContent = message;
    root.appendChild(element);
    window.setTimeout(() => {
      element.classList.add("hide");
      window.setTimeout(() => element.remove(), 250);
    }, 3200);
  }

  let db = loadDb();
  let serverSync = false;

  function loadDb() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (!raw) return seedDb();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.companies) || !Array.isArray(parsed.persons)) return seedDb();
      const seed = seedDb();
      parsed.printCount = Number(parsed.printCount) || 0;
      parsed.users = Array.isArray(parsed.users) ? parsed.users : [];
      if (!parsed.users.some((user) => user.id === seed.users[0].id)) parsed.users.push(seed.users[0]);
      parsed.users = parsed.users.map((user) => user.id === seed.users[0].id
        ? { ...seed.users[0], ...user, role: "owner" }
        : { ...user, role: roleOf(user) });
      parsed.companies = parsed.companies.map((company) => ({
        ...company,
        color: sanitizeColor(company.color),
        design: { ...defaultDesign(company.color), ...(company.design || {}) }
      }));
      return parsed;
    } catch (error) {
      return seedDb();
    }
  }

  function saveDb() {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(db));
    } catch (error) {
      toast("No se pudo guardar. La imagen puede ser demasiado grande.", "error");
    }
    if (serverSync) {
      fetch("/api/db", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: db })
      }).catch(() => {
        serverSync = false;
      });
    }
  }

  function normalizePersons() {
    const usedIds = new Set();
    db.persons.forEach((person) => {
      person.department = person.department || "";
      const value = Number(person.cardId);
      if (!Number.isInteger(value) || value < 1 || usedIds.has(value)) {
        let candidate = 1;
        while (usedIds.has(candidate)) candidate += 1;
        person.cardId = String(candidate);
      } else {
        person.cardId = String(value);
      }
      usedIds.add(Number(person.cardId));
    });
  }

  async function syncServerDb() {
    try {
      const response = await fetch("/api/db");
      if (!response.ok) return;
      const payload = await response.json();
      serverSync = true;
      if (payload.data && Array.isArray(payload.data.companies) && Array.isArray(payload.data.persons) && Array.isArray(payload.data.users) && payload.data.users.length) {
        db = payload.data;
        normalizePersons();
        localStorage.setItem(DB_KEY, JSON.stringify(db));
        renderAll();
        restoreSession();
      }
      saveDb();
    } catch (error) {
      serverSync = false;
    }
  }

  function fileToDataUrl(file, maxSide = 1400, quality = 0.86) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error("Selecciona un archivo."));
      if (!file.type.startsWith("image/")) return reject(new Error("El archivo debe ser una imagen."));

      if (file.type === "image/svg+xml") {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("No se pudo leer el archivo SVG."));
        reader.readAsDataURL(file);
        return;
      }

      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        let data = canvas.toDataURL("image/webp", quality);
        if (!data.startsWith("data:image/webp")) data = canvas.toDataURL("image/jpeg", quality);
        resolve(data);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("No se pudo abrir la imagen."));
      };
      image.src = url;
    });
  }

  function emptyState(title, text) {
    return `<div class="empty-state"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(text)}</p></div>`;
  }

  function cardStyle(company, side = "front") {
    const accent = sanitizeColor(company.design?.accent || company.color);
    const text = sanitizeColor(company.design?.textColor, "#000000");
    const image = side === "back"
      ? (company.design?.backImage || company.design?.image)
      : company.design?.image;
    const dim = image
      ? (company.design?.dimBackground ? "0.22" : "0")
      : (company.design?.dimBackground === false ? "0" : "0.42");
    const background = image
      ? `url('${image}')`
      : `linear-gradient(135deg, ${accent}, #0f172a)`;
    const align = ["left", "right"].includes(company.design?.textAlign) ? company.design.textAlign : "center";
    const weight = company.design?.textBold === false ? "400" : "800";
    const infoBg = "transparent";
    const infoPad = "0";
    const photoSize = Math.min(60, Math.max(20, Number(company.design?.photoSize) || 42));
    const pos = (value, fallback) => Math.min(96, Math.max(4, Number(value) || fallback));
    const photoX = pos(company.design?.photoX, 50);
    const photoY = pos(company.design?.photoY, 38);
    const textX = pos(company.design?.textX, 50);
    const textY = pos(company.design?.textY, 68);
    const photoHeight = Math.min(60, Math.max(10, Number(company.design?.photoHeight) || 38));
    return `--accent:${accent};--text:${text};--dim:${dim};--text-align:${align};--text-weight:${weight};--info-bg:${infoBg};--info-pad:${infoPad};--photo-size:${photoSize}%;--photo-height:${photoHeight}%;--photo-x:${photoX}%;--photo-y:${photoY}%;--text-x:${textX}%;--text-y:${textY}%;background-image:${background};`;
  }

  function personCardData(person) {
    return [
      person.name ? `<h4>${escapeHtml(person.name)}</h4>` : "",
      person.position ? `<p>${escapeHtml(person.position)}</p>` : "",
      person.department ? `<p class="card-department">${escapeHtml(person.department)}</p>` : "",
      person.email ? `<p class="card-email">${escapeHtml(person.email)}</p>` : ""
    ].filter(Boolean).join("");
  }

  function renderCard(person, company, extraClass = "") {
    const design = company.design || defaultDesign(company.color);
    const photo = design.showPhoto === false || !person.photo ? "" : `
      <div class="card-photo" data-drag="photo" style="left:var(--photo-x);top:var(--photo-y)"><img src="${person.photo}" alt=""></div>`;

    return `
      <div class="card ${extraClass}" style="${cardStyle(company)}">
        ${company.design?.image ? `<img class="card-bg" src="${company.design.image}" alt="">` : ""}
        <div class="card-inner">
          <div class="card-body">
            ${photo}
            <div class="card-info" data-drag="text" style="left:var(--text-x);top:var(--text-y)">${personCardData(person)}</div>
          </div>
        </div>
      </div>`;
  }

  function renderCardBack(person, company, extraClass = "") {
    const backImage = company.design?.backImage || company.design?.image;
    return `
      <div class="card card-back ${extraClass}" style="${cardStyle(company, 'back')}">
        ${backImage ? `<img class="card-bg" src="${backImage}" alt="">` : ""}
        <div class="back-inner"></div>
      </div>`;
  }

  function modalShell(title, subtitle, body, footer, wide = false) {
    return `
      <div class="modal${wide ? " wide" : ""}">
        <div class="modal-head">
          <div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(subtitle)}</p></div>
          <button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button>
        </div>
        ${body}
        ${footer}
      </div>`;
  }

  function openModal(content) {
    const root = $("#modalRoot");
    root.innerHTML = `<div class="modal-backdrop">${content}</div>`;
    document.body.style.overflow = "hidden";
    const firstField = root.querySelector("input:not([type=hidden]), select, textarea, button");
    if (firstField) window.setTimeout(() => firstField.focus(), 60);
  }

  function closeModal() {
    $("#modalRoot").innerHTML = "";
    document.body.style.overflow = "";
  }

  function openConfirm(title, message, confirmText, onConfirm) {
    const body = `<div class="modal-body"><p style="margin:0;color:#475569;font-size:13px;line-height:1.6">${escapeHtml(message)}</p></div>`;
    const footer = `
      <div class="modal-foot">
        <button type="button" class="btn ghost" data-action="close-modal">Cancelar</button>
        <button type="button" class="btn danger" id="confirmAccept">${escapeHtml(confirmText)}</button>
      </div>`;
    openModal(modalShell(title, "Confirma esta acción", body, footer));
    $("#confirmAccept").addEventListener("click", () => {
      closeModal();
      onConfirm();
    });
  }

  function showView(view) {
    $$(".view").forEach((section) => section.classList.toggle("active", section.id === `view-${view}`));
    $$(".nav-btn").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function currentUser() {
    const id = sessionStorage.getItem(SESSION_KEY);
    return db.users.find((user) => user.id === id) || null;
  }

  function isOwner() {
    return roleOf(currentUser()) === "owner";
  }

  function canEdit() {
    return ["owner", "editor"].includes(roleOf(currentUser()));
  }

  function requireEdit() {
    if (canEdit()) return true;
    toast("Tu usuario solo puede imprimir carnets.", "error");
    return false;
  }

  function requireOwner() {
    if (isOwner()) return true;
    toast("Solo el administrador puede gestionar usuarios.", "error");
    return false;
  }

  function renderUserBadge() {
    const user = currentUser();
    if (!user) return;
    $(".user-avatar").textContent = initials(user.name);
    $(".topbar-user strong").textContent = user.name;
    $(".topbar-user small").textContent = ROLES[roleOf(user)];
    $$("[data-edit-only]").forEach((element) => {
      element.hidden = !canEdit();
    });
    $$("[data-owner-only]").forEach((element) => {
      element.hidden = !isOwner();
    });
  }

  function showApp() {
    $("#loginScreen").classList.add("hidden");
    $("#appScreen").classList.remove("hidden");
    renderUserBadge();
    renderAll();
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(REMEMBER_KEY);
    closeModal();
    $("#appScreen").classList.add("hidden");
    $("#loginScreen").classList.remove("hidden");
    $("#loginForm").reset();
    $("#loginError").textContent = "";
    $("#loginPass").type = "password";
    $("#togglePass").textContent = "Ver";
  }

  function renderAll() {
    renderCompanyFilterOptions();
    renderDashboard();
    renderCompanies();
    renderPersons();
    renderUsers();
    renderPrintControls();
  }

  function renderDashboard() {
    const stats = [
      { label: "Empresas registradas", value: db.companies.length, foot: "Organizaciones activas", icon: "E" },
      { label: "Personas registradas", value: db.persons.length, foot: "Listas para carnetizar", icon: "P" },
      { label: "Diseños personalizados", value: db.companies.filter((company) => company.design?.image).length, foot: "Arte cargado en el sistema", icon: "D" },
      { label: "Carnets impresos", value: db.printCount || 0, foot: "Generados desde el panel", icon: "I" }
    ];

    $("#stats").innerHTML = stats.map((stat) => `
      <article class="stat-card">
        <div class="stat-top"><span class="stat-label">${escapeHtml(stat.label)}</span><span class="stat-icon">${stat.icon}</span></div>
        <div class="stat-value">${stat.value}</div>
        <p class="stat-foot">${escapeHtml(stat.foot)}</p>
      </article>`).join("");

    $("#recentCompanies").innerHTML = db.companies.length
      ? db.companies.slice(0, 3).map((company) => `
        <div class="compact-item">
          <div><strong>${escapeHtml(company.name)}</strong><small>${escapeHtml(company.sector || "Sin sector")} · ${db.persons.filter((person) => person.companyId === company.id).length} personas</small></div>
          <button type="button" class="btn ghost small" data-action="people-company" data-id="${escapeHtml(company.id)}" style="margin-left:auto">Ver</button>
        </div>`).join("")
      : emptyState("Aún no hay empresas", "Registra la primera empresa para comenzar.");
  }

  function renderCompanies() {
    const query = state.companySearch.trim().toLowerCase();
    const editable = canEdit();
    const list = db.companies.filter((company) => [company.name, company.ruc, company.sector]
      .some((value) => String(value || "").toLowerCase().includes(query)));

    $("#companyCount").textContent = `${list.length} empresa${list.length === 1 ? "" : "s"}`;
    $("#companiesGrid").innerHTML = list.length
      ? list.map((company) => {
        const thumb = company.design?.image
          ? ""
          : `background-image:linear-gradient(135deg, ${sanitizeColor(company.color)}, #0f172a)`;
        const badge = company.design?.image ? "Diseño personalizado" : "Diseño predeterminado";
        return `
          <article class="company-card">
            <div class="company-thumb" style="${thumb}">${company.design?.image ? `<img class="thumb-img" src="${company.design.image}" alt="">` : ""}<span class="thumb-badge"><span></span>${badge}</span></div>
            <div class="company-content">
              <div class="company-title">
                <div><h3>${escapeHtml(company.name)}</h3><p>${escapeHtml(company.sector || "Sin sector")}</p></div>
              </div>
              <div class="company-meta">
                <span>RUC / NIT <b>${escapeHtml(company.ruc || "—")}</b></span>
                <span>Correo <b>${escapeHtml(company.email || "—")}</b></span>
                <span>Personas <b>${db.persons.filter((person) => person.companyId === company.id).length}</b></span>
              </div>
              <div class="company-actions">
                 ${editable ? `<button type="button" class="btn ghost small" data-action="edit-company" data-id="${escapeHtml(company.id)}">Editar</button>` : ""}
                <button type="button" class="btn ghost small" data-action="people-company" data-id="${escapeHtml(company.id)}">Personas</button>
                ${editable ? `<button type="button" class="btn danger small" data-action="delete-company" data-id="${escapeHtml(company.id)}">Eliminar</button>` : ""}
              </div>
            </div>
          </article>`;
      }).join("")
      : emptyState("No encontramos empresas", "Prueba con otro término o registra una nueva empresa.");
  }

  function renderCompanyFilterOptions() {
    const select = $("#personCompanyFilter");
    if (state.companyFilter !== "all" && !db.companies.some((company) => company.id === state.companyFilter)) {
      state.companyFilter = "all";
    }
    select.innerHTML = `<option value="all">Todas las empresas</option>` + db.companies
      .map((company) => `<option value="${escapeHtml(company.id)}">${escapeHtml(company.name)}</option>`).join("");
    select.value = state.companyFilter;
  }

  function renderPersons() {
    const query = state.personSearch.trim().toLowerCase();
    const editable = canEdit();
    const list = db.persons.filter((person) => {
      const company = db.companies.find((item) => item.id === person.companyId);
      const matchesCompany = state.companyFilter === "all" || person.companyId === state.companyFilter;
      const matchesSearch = [person.name, person.position, person.department, person.cardId, person.email, company?.name]
        .some((value) => String(value || "").toLowerCase().includes(query));
      return matchesCompany && matchesSearch;
    });

    $("#personCount").textContent = `${list.length} persona${list.length === 1 ? "" : "s"}`;
    $("#personsList").innerHTML = list.length
      ? list.map((person) => {
        const company = db.companies.find((item) => item.id === person.companyId);
        const color = sanitizeColor(company?.color);
        const linkedUser = db.users.find((user) => user.personId === person.id);
        const role = linkedUser ? `<span class="role-badge ${roleOf(linkedUser)}">${ROLES[roleOf(linkedUser)]}</span>` : "";
        return `
          <article class="person-row">
            <span class="person-avatar">${person.photo ? `<img src="${person.photo}" alt="">` : escapeHtml(initials(person.name))}</span>
            <div class="person-main"><strong>${escapeHtml(person.name)} ${role}</strong><span>${escapeHtml(person.position || "Colaborador")}${person.department ? ` · ${escapeHtml(person.department)}` : ""}</span></div>
            <div class="person-company"><span class="company-dot" style="--dot-color:${color}"></span><strong>${escapeHtml(company?.name || "Sin empresa")}</strong></div>
            <div class="person-code"><small>ID del carnet</small><code>${escapeHtml(person.cardId || "—")}</code></div>
            <div class="person-actions">
              <button type="button" class="btn primary small" data-action="print-person" data-id="${escapeHtml(person.id)}">Imprimir</button>
              ${editable ? `<button type="button" class="btn ghost small" data-action="edit-person" data-id="${escapeHtml(person.id)}">Editar</button>
              <button type="button" class="btn danger small" data-action="delete-person" data-id="${escapeHtml(person.id)}">Eliminar</button>` : ""}
            </div>
          </article>`;
      }).join("")
      : emptyState("No encontramos personas", "Ajusta los filtros o registra una nueva persona.");
  }

  function renderUsers() {
    const container = $("#usersList");
    if (!container) return;
    const users = db.users;
    const count = $("#userCount");
    if (count) count.textContent = `${users.length} usuario${users.length === 1 ? "" : "s"}`;

    container.innerHTML = users.length
      ? users.map((user) => {
        const role = roleOf(user);
        const person = db.persons.find((item) => item.id === user.personId);
        const isSelf = user.id === currentUser()?.id;
        return `
          <article class="person-row">
            <span class="person-avatar">${escapeHtml(initials(user.name))}</span>
            <div class="person-main"><strong>${escapeHtml(user.name)} <span class="role-badge ${role}">${ROLES[role]}</span></strong><span>@${escapeHtml(user.username)}</span></div>
            <div class="person-company"><strong>${escapeHtml(person?.name || "Sin persona vinculada")}</strong></div>
            <div class="person-code"><small>Permiso</small><code>${ROLES[role]}</code></div>
            <div class="person-actions">
              <button type="button" class="btn ghost small" data-action="edit-user" data-id="${escapeHtml(user.id)}">Editar</button>
              ${role === "owner" ? "" : `<button type="button" class="btn danger small" data-action="delete-user" data-id="${escapeHtml(user.id)}">Eliminar</button>`}
              ${isSelf ? `<span class="hint">Tu cuenta</span>` : ""}
            </div>
          </article>`;
      }).join("")
      : emptyState("No hay usuarios", "Crea el primer usuario para compartir el acceso.");
  }

  function renderPrintControls() {
    const companySelect = $("#printCompany");
    const previousCompany = state.selectedCompanyId || companySelect.value;
    companySelect.innerHTML = db.companies.length
      ? db.companies.map((company) => `<option value="${escapeHtml(company.id)}">${escapeHtml(company.name)}</option>`).join("")
      : `<option value="">No hay empresas registradas</option>`;
    if (previousCompany && db.companies.some((company) => company.id === previousCompany)) {
      companySelect.value = previousCompany;
    }
    state.selectedCompanyId = companySelect.value || "";

    const persons = db.persons.filter((person) => person.companyId === state.selectedCompanyId);
    const personSelect = $("#printPerson");
    const previousPerson = state.selectedPersonId;
    personSelect.innerHTML = `<option value="">Seleccione una persona</option>` + persons
      .map((person) => `<option value="${escapeHtml(person.id)}">${escapeHtml(person.name)} · ${escapeHtml(person.cardId || "—")}</option>`).join("");
    if (previousPerson && persons.some((person) => person.id === previousPerson)) {
      personSelect.value = previousPerson;
    } else {
      personSelect.value = persons[0]?.id || "";
    }
    state.selectedPersonId = personSelect.value;
    renderPreview();
  }

  function renderPreview() {
    const company = db.companies.find((item) => item.id === state.selectedCompanyId);
    const person = db.persons.find((item) => item.id === state.selectedPersonId && item.companyId === state.selectedCompanyId);

    if (!company || !person) {
      $("#printDetails").innerHTML = `<p class="hint">Selecciona una empresa y una persona registrada para ver el carnet.</p>`;
      $("#previewCards").innerHTML = emptyState("Sin vista previa", "No hay datos suficientes para generar el carnet.");
      return;
    }

    $("#printDetails").innerHTML = `
      <div class="detail-grid">
        <div><span>ID del carnet</span><strong>${escapeHtml(person.cardId || "—")}</strong></div>
        <div><span>Persona</span><strong>${escapeHtml(person.name)}</strong></div>
        <div><span>Puesto</span><strong>${escapeHtml(person.position || "—")}</strong></div>
        <div><span>Departamento</span><strong>${escapeHtml(person.department || "—")}</strong></div>
        <div><span>Empresa</span><strong>${escapeHtml(company.name)}</strong></div>
        <div><span>Diseño</span><strong>${company.design?.image ? "Personalizado" : "Predeterminado"}</strong></div>
      </div>`;

    $("#previewCards").innerHTML = `
      <div class="preview-item"><span class="preview-label">Frente</span>${renderCard(person, company)}</div>
      <div class="preview-item"><span class="preview-label">Reverso</span>${renderCardBack(person, company)}</div>`;
  }

  function openCompanyModal(id) {
    const company = id ? db.companies.find((item) => item.id === id) : null;
    const isEdit = Boolean(company);
    const colors = ["#4f46e5", "#0f766e", "#e11d48", "#f59e0b", "#0ea5e9", "#7c3aed"];

    const body = `
      <div class="modal-body">
        <div class="person-layout">
          <div class="form-grid">
            <label class="field full"><span>Nombre de la empresa *</span><input id="companyName" value="${escapeHtml(company?.name || "")}" placeholder="Ej. Grupo Aurora" required></label>
            <label class="field"><span>RUC / NIT</span><input id="companyRuc" value="${escapeHtml(company?.ruc || "")}" placeholder="RUC 20123456789"></label>
            <label class="field"><span>Sector</span><input id="companySector" value="${escapeHtml(company?.sector || "")}" placeholder="Tecnología, salud, etc."></label>
            <label class="field"><span>Correo</span><input id="companyEmail" type="email" value="${escapeHtml(company?.email || "")}" placeholder="contacto@empresa.com"></label>
            <div class="field full">
              <span>Color principal</span>
              <div class="color-field">
                <input type="color" id="companyColor" value="${sanitizeColor(company?.color)}">
                <div class="swatch-row">${colors.map((color) => `<button type="button" class="swatch" data-color="${color}" style="--swatch:${color}" aria-label="Color ${color}"></button>`).join("")}</div>
              </div>
            </div>
          </div>
          <div class="person-preview">
            <strong class="preview-heading">Así quedará el carnet</strong>
            <div class="preview-tabs">
              <button type="button" class="preview-tab active" data-preview-side="front">Frente</button>
              <button type="button" class="preview-tab" data-preview-side="back">Reverso</button>
            </div>
            <div id="companyPreviewCards" class="person-preview-card"></div>
          </div>
        </div>
      </div>`;
    const footer = `
      <div class="modal-foot">
        <button type="button" class="btn ghost" data-action="close-modal">Cancelar</button>
        <button type="submit" class="btn primary">${isEdit ? "Guardar cambios" : "Crear empresa"}</button>
      </div>`;

    openModal(`<form id="companyForm">${modalShell(isEdit ? "Editar empresa" : "Nueva empresa", "Datos para organizar los carnets de la empresa.", body, footer, true)}</form>`);

    const blankPerson = {};
    let previewSide = "front";

    const updatePreview = () => {
      const color = $("#companyColor").value;
      const previewCompany = {
        ...(company || {}),
        name: $("#companyName").value.trim() || "Nombre empresa",
        ruc: $("#companyRuc").value.trim(),
        sector: $("#companySector").value.trim(),
        email: $("#companyEmail").value.trim(),
        color,
        design: {
          ...(company?.design || defaultDesign(color)),
          accent: company?.design?.image ? company.design.accent : color
        }
      };
      $("#companyPreviewCards").innerHTML = previewSide === "front"
        ? renderCard(blankPerson, previewCompany)
        : renderCardBack(blankPerson, previewCompany);
    };

    $$("#companyForm .preview-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        previewSide = tab.dataset.previewSide;
        $$("#companyForm .preview-tab").forEach((item) => item.classList.toggle("active", item === tab));
        updatePreview();
      });
    });

    $("#companyForm").addEventListener("input", (event) => {
      if (event.target.matches("#companyName, #companyRuc, #companySector, #companyEmail, #companyColor")) updatePreview();
    });

    $$("#companyForm .swatch").forEach((button) => button.addEventListener("click", () => {
      $("#companyColor").value = button.dataset.color;
      updatePreview();
    }));

    updatePreview();

    $("#companyForm").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = $("#companyName").value.trim();
      if (!name) {
        toast("Escribe el nombre de la empresa.", "error");
        return;
      }
      const color = $("#companyColor").value;
      const data = {
        id: company?.id || uid("emp"),
        name,
        ruc: $("#companyRuc").value.trim(),
        sector: $("#companySector").value.trim(),
        email: $("#companyEmail").value.trim(),
        color,
        design: {
          ...(company?.design || defaultDesign(color)),
          accent: company?.design?.image ? company.design.accent : color
        }
      };

      if (isEdit) {
        db.companies = db.companies.map((item) => item.id === company.id ? data : item);
      } else {
        db.companies.push(data);
      }
      saveDb();
      closeModal();
      renderAll();
      toast(isEdit ? "Empresa actualizada." : "Empresa creada.");
    });
  }

  function openPersonModal(id, preselectCompanyId) {
    if (!db.companies.length) {
      toast("Primero registra una empresa.", "error");
      showView("empresas");
      return;
    }

    const person = id ? db.persons.find((item) => item.id === id) : null;
    const isEdit = Boolean(person);
    let photoData = person?.photo || null;
    const selectedCompany = person?.companyId || preselectCompanyId || state.selectedCompanyId || db.companies[0].id;
    const initialCompany = db.companies.find((item) => item.id === selectedCompany) || db.companies[0];
    let designSettings = { ...defaultDesign(initialCompany.color), ...(initialCompany.design || {}) };
    let frontImage = designSettings.image || null;
    let backImage = designSettings.backImage || null;

    const body = `
      <div class="modal-body">
        <div class="person-layout">
          <div class="form-stack">
          <div class="person-design">
            <div class="person-design-head"><strong>Diseño del carnet</strong><small>Se guarda en la empresa seleccionada</small></div>
            <div class="person-design-files">
              <button type="button" class="design-mini" id="personDesignFrontDrop"><span>Frente</span><img id="personDesignFrontThumb" src="${frontImage || ""}" alt=""></button>
              <button type="button" class="design-mini" id="personDesignBackDrop"><span>Reverso</span><img id="personDesignBackThumb" src="${backImage || ""}" alt=""></button>
              <input id="personDesignFrontFile" type="file" accept="image/png" hidden>
              <input id="personDesignBackFile" type="file" accept="image/png" hidden>
            </div>
            <div class="form-grid">
              <label class="field full"><span>Color del texto</span>
                <input type="color" id="personDesignTextColor" value="${sanitizeColor(designSettings.textColor, "#000000")}">
                <div class="swatch-row text-swatch-row">
                  <button type="button" class="swatch" data-text-color="#000000" style="--swatch:#000000" aria-label="Texto negro"></button>
                  <button type="button" class="swatch" data-text-color="#ffffff" style="--swatch:#ffffff" aria-label="Texto blanco"></button>
                  <button type="button" class="swatch" data-text-color="#1f2937" style="--swatch:#1f2937" aria-label="Texto gris oscuro"></button>
                  <button type="button" class="swatch" data-text-color="#0f172a" style="--swatch:#0f172a" aria-label="Texto azul oscuro"></button>
                </div>
              </label>
              <label class="field"><span>Alineación del texto</span><select id="personDesignTextAlign">
                <option value="left"${designSettings.textAlign === "left" ? " selected" : ""}>Izquierda</option>
                <option value="center"${designSettings.textAlign !== "left" && designSettings.textAlign !== "right" ? " selected" : ""}>Centro</option>
                <option value="right"${designSettings.textAlign === "right" ? " selected" : ""}>Derecha</option>
              </select></label>
              <label class="check-field"><input id="personDesignTextBold" type="checkbox"${designSettings.textBold === false ? "" : " checked"}><span>Negrilla</span></label>
              <label class="check-field"><input id="personDesignShowPhoto" type="checkbox"${designSettings.showPhoto === false ? "" : " checked"}><span>Mostrar foto</span></label>
              <label class="field"><span>Ancho de la foto (%)</span><input id="personDesignPhotoSize" type="range" min="20" max="60" step="1" value="${Math.min(60, Math.max(20, Number(designSettings.photoSize) || 42))}"></label>
              <label class="field"><span>Alto de la foto (%)</span><input id="personDesignPhotoHeight" type="range" min="10" max="60" step="1" value="${Math.min(60, Math.max(10, Number(designSettings.photoHeight) || 38))}"></label>
              <p class="field-hint full">Arrastra la foto y el texto dentro del carnet para colocarlos donde quieras.</p>
            </div>
            <button type="button" class="btn ghost small" data-action="download-template" data-id="${escapeHtml(selectedCompany)}">Descargar plantilla</button>
          </div>
          <div class="form-grid">
            <div class="field full person-photo-field">
              <span>Foto de la persona que recibirá el carnet</span>
              <div class="photo-upload" id="photoDrop">
                <div class="photo-upload-preview" id="photoPreview">${photoData ? `<img src="${photoData}" alt="">` : "Foto"}</div>
                <div class="photo-upload-text">
                  <strong>Agrega su foto</strong>
                  <small id="photoName">${photoData ? "Foto cargada" : "Se mostrará en el carnet"}</small>
                  <div class="photo-upload-actions">
                    <button type="button" class="btn ghost small" id="choosePhoto">Elegir archivo</button>
                    <button type="button" class="btn ghost small" id="takePhoto">Tomar foto</button>
                    <button type="button" class="btn ghost small" id="removePhoto">Quitar</button>
                  </div>
                </div>
              </div>
              <input id="personPhotoFile" type="file" accept="image/*" hidden>
              <input id="personPhotoCamera" type="file" accept="image/*" capture="user" hidden>
            </div>
            <label class="field full"><span>Nombre completo *</span><input id="personName" value="${escapeHtml(person?.name || "")}" placeholder="Nombre y apellido" required></label>
            <label class="field"><span>Puesto (opcional)</span><input id="personPosition" value="${escapeHtml(person?.position || "")}" placeholder="Gerente, analista, etc."></label>
            <label class="field"><span>Departamento (opcional)</span><input id="personDepartment" value="${escapeHtml(person?.department || "")}" placeholder="Operaciones, tecnología, etc."></label>
            <label class="field full"><span>Empresa *</span><select id="personCompany">${db.companies.map((company) => `<option value="${escapeHtml(company.id)}"${company.id === selectedCompany ? " selected" : ""}>${escapeHtml(company.name)}</option>`).join("")}</select></label>
            <label class="field"><span>ID del carnet *</span><input id="personCardId" value="${escapeHtml(person?.cardId || (isEdit ? "" : nextPersonId()))}" placeholder="Ej. 6" required><small id="cardIdHint" class="field-hint">Asignado automáticamente</small></label>
            <label class="field"><span>Correo</span><input id="personEmail" type="email" value="${escapeHtml(person?.email || "")}" placeholder="correo@empresa.com"></label>
          </div>
          </div>
          <div class="person-preview">
            <strong class="preview-heading">Así quedará el carnet</strong>
            <div class="preview-tabs">
              <button type="button" class="preview-tab active" data-preview-side="front">Frente</button>
              <button type="button" class="preview-tab" data-preview-side="back">Reverso</button>
            </div>
            <div id="personPreviewCards" class="person-preview-card"></div>
          </div>
        </div>
      </div>`;
    const footer = `
      <div class="modal-foot">
        <button type="button" class="btn ghost" data-action="close-modal">Cancelar</button>
        <button type="submit" class="btn primary">${isEdit ? "Guardar carnet" : "Registrar carnet"}</button>
      </div>`;

    openModal(`<form id="personForm">${modalShell(isEdit ? "Editar carnet" : "Nuevo carnet", "Diseño y datos del trabajador en un solo lugar. La vista previa se actualiza al escribir.", body, footer, true)}</form>`);

    let previewSide = "front";

    const syncPersonDesign = () => {
      designSettings.textColor = $("#personDesignTextColor").value;
      designSettings.textAlign = $("#personDesignTextAlign").value;
      designSettings.textBold = $("#personDesignTextBold").checked;
      designSettings.showPhoto = $("#personDesignShowPhoto").checked;
      designSettings.photoSize = Number($("#personDesignPhotoSize").value);
      designSettings.photoHeight = Number($("#personDesignPhotoHeight").value);
    };

    const persistPersonDesign = () => {
      syncPersonDesign();
      const company = db.companies.find((item) => item.id === $("#personCompany").value);
      if (!company) return;
      company.design = { ...(company.design || {}), ...designSettings, image: frontImage, backImage };
      saveDb();
    };

    const syncPersonDesignInputs = () => {
      $("#personDesignTextColor").value = sanitizeColor(designSettings.textColor, "#000000");
      $("#personDesignTextAlign").value = ["left", "right"].includes(designSettings.textAlign) ? designSettings.textAlign : "center";
      $("#personDesignTextBold").checked = designSettings.textBold !== false;
      $("#personDesignShowPhoto").checked = designSettings.showPhoto !== false;
      $("#personDesignPhotoSize").value = Math.min(60, Math.max(20, Number(designSettings.photoSize) || 42));
      $("#personDesignPhotoHeight").value = Math.min(60, Math.max(10, Number(designSettings.photoHeight) || 38));
      $("#personDesignFrontThumb").src = frontImage || "";
      $("#personDesignBackThumb").src = backImage || "";
    };

    const loadPersonDesignImage = async (file, side) => {
      try {
        const data = await fileToDataUrl(file, 1600, 0.86);
        if (side === "back") {
          backImage = data;
          $("#personDesignBackThumb").src = data;
        } else {
          frontImage = data;
          $("#personDesignFrontThumb").src = data;
        }
        persistPersonDesign();
        updatePreview();
        toast(`${side === "back" ? "Diseño del reverso" : "Diseño del frente"} aplicado y guardado.`);
      } catch (error) {
        toast(error.message, "error");
      }
    };

    const bindDesignUpload = (dropId, fileId, side) => {
      $(`#${dropId}`).addEventListener("click", () => $(`#${fileId}`).click());
      $(`#${fileId}`).addEventListener("change", (event) => {
        const file = event.target.files[0];
        if (file) loadPersonDesignImage(file, side);
      });
    };

    bindDesignUpload("personDesignFrontDrop", "personDesignFrontFile", "front");
    bindDesignUpload("personDesignBackDrop", "personDesignBackFile", "back");

    $$("#personForm [data-text-color]").forEach((swatch) => {
      swatch.addEventListener("click", () => {
        $("#personDesignTextColor").value = swatch.dataset.textColor;
        persistPersonDesign();
        updatePreview();
      });
    });

    const bindPreviewDrag = () => {
      $("#personPreviewCards").querySelectorAll("[data-drag]").forEach((block) => {
        block.addEventListener("pointerdown", (event) => {
          event.preventDefault();
          const card = block.closest(".card");
          const rect = card.getBoundingClientRect();
          const kind = block.dataset.drag;
          const keyX = kind === "photo" ? "photoX" : "textX";
          const keyY = kind === "photo" ? "photoY" : "textY";
          block.setPointerCapture(event.pointerId);

          const move = (moveEvent) => {
            const x = Math.min(96, Math.max(4, ((moveEvent.clientX - rect.left) / rect.width) * 100));
            const y = Math.min(96, Math.max(4, ((moveEvent.clientY - rect.top) / rect.height) * 100));
            designSettings[keyX] = x;
            designSettings[keyY] = y;
            block.style.left = `${x}%`;
            block.style.top = `${y}%`;
          };
          const end = () => {
            block.removeEventListener("pointermove", move);
            block.removeEventListener("pointerup", end);
            block.removeEventListener("pointercancel", end);
            persistPersonDesign();
          };
          block.addEventListener("pointermove", move);
          block.addEventListener("pointerup", end);
          block.addEventListener("pointercancel", end);
        });
      });
    };

    const updateIdHint = () => {
      $("#cardIdHint").textContent = "Asignado automáticamente";
    };

    const autoFillCardId = () => {
      const input = $("#personCardId");
      if (!input.value.trim()) input.value = nextPersonId();
    };

    const updatePreview = () => {
      const company = db.companies.find((item) => item.id === $("#personCompany").value) || db.companies[0];
      const sample = {
        name: $("#personName").value.trim(),
        position: $("#personPosition").value.trim(),
        department: $("#personDepartment").value.trim(),
        cardId: $("#personCardId").value.trim(),
        email: $("#personEmail").value.trim(),
        photo: photoData
      };
      $("#personPreviewCards").innerHTML = previewSide === "front"
        ? renderCard(sample, company)
        : renderCardBack(sample, company);
      bindPreviewDrag();
    };

    $$("#personForm .preview-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        previewSide = tab.dataset.previewSide;
        $$("#personForm .preview-tab").forEach((item) => item.classList.toggle("active", item === tab));
        updatePreview();
      });
    });

    $("#personForm").addEventListener("input", (event) => {
      if (event.target.matches("#personName, #personPosition, #personDepartment, #personCardId, #personEmail")) updatePreview();
      if (event.target.matches("#personDesignTextColor, #personDesignPhotoSize, #personDesignPhotoHeight")) {
        persistPersonDesign();
        updatePreview();
      }
    });
    $("#personForm").addEventListener("change", (event) => {
      if (event.target.matches("#personCompany")) {
        const company = db.companies.find((item) => item.id === event.target.value) || db.companies[0];
        designSettings = { ...defaultDesign(company.color), ...(company.design || {}) };
        frontImage = designSettings.image || null;
        backImage = designSettings.backImage || null;
        syncPersonDesignInputs();
        autoFillCardId();
        updateIdHint();
        updatePreview();
      }
      if (event.target.matches("#personDesignTextAlign, #personDesignTextBold, #personDesignShowPhoto")) {
        persistPersonDesign();
        updatePreview();
      }
    });

    $("#personCardId").addEventListener("blur", autoFillCardId);

    $("#photoDrop").addEventListener("click", () => $("#personPhotoFile").click());

    [["#choosePhoto", "#personPhotoFile"], ["#takePhoto", "#personPhotoCamera"]].forEach(([buttonId, inputId]) => {
      $(buttonId).addEventListener("click", (event) => {
        event.stopPropagation();
        $(inputId).click();
      });
    });

    ["#personPhotoFile", "#personPhotoCamera"].forEach((inputId) => {
      $(inputId).addEventListener("change", async (event) => {
        try {
          photoData = await fileToDataUrl(event.target.files[0], 600, 0.86);
          $("#photoPreview").innerHTML = `<img src="${photoData}" alt="">`;
          $("#photoName").textContent = "Foto cargada";
          designSettings.showPhoto = true;
          persistPersonDesign();
          syncPersonDesignInputs();
          updatePreview();
          toast("Foto agregada al carnet.");
        } catch (error) {
          toast(error.message, "error");
        }
      });
    });

    $("#removePhoto").addEventListener("click", (event) => {
      event.stopPropagation();
      photoData = null;
      $("#personPhotoFile").value = "";
      $("#personPhotoCamera").value = "";
      $("#photoPreview").textContent = "Foto";
      $("#photoName").textContent = "Se mostrará en el carnet";
      updatePreview();
    });

    syncPersonDesignInputs();
    autoFillCardId();
    updatePreview();

    $("#personForm").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = $("#personName").value.trim();
      const companyId = $("#personCompany").value;
      const rawId = $("#personCardId").value.trim();
      if (!name || !companyId || !rawId) {
        toast("Completa el nombre, la empresa y el ID del carnet.", "error");
        return;
      }
      if (!/^\d+$/.test(rawId)) {
        toast("El ID debe ser un número, por ejemplo 6.", "error");
        return;
      }
      const cardId = String(Number(rawId));
      if (db.persons.some((item) => String(item.cardId) === cardId && item.id !== person?.id)) {
        toast("Ese ID de carnet ya está asignado a otra persona.", "error");
        return;
      }

      const data = {
        id: person?.id || uid("per"),
        name,
        position: $("#personPosition").value.trim(),
        department: $("#personDepartment").value.trim(),
        cardId,
        companyId,
        email: $("#personEmail").value.trim(),
        photo: photoData
      };

      if (isEdit) {
        db.persons = db.persons.map((item) => item.id === person.id ? data : item);
      } else {
        db.persons.push(data);
      }

      saveDb();
      closeModal();
      renderAll();
      toast(isEdit ? "Persona actualizada." : "Persona registrada.");
    });

    updatePreview();
  }

  function openUserModal(id) {
    const user = id ? db.users.find((item) => item.id === id) : null;
    const isEdit = Boolean(user);
    const role = roleOf(user);
    const isOwnerUser = role === "owner";
    const body = `
      <div class="modal-body">
        <div class="form-grid">
          <label class="field full"><span>Nombre completo *</span><input id="userName" value="${escapeHtml(user?.name || "")}" placeholder="Nombre y apellido" required></label>
          <label class="field"><span>Usuario *</span><input id="userUsername" value="${escapeHtml(user?.username || "")}" placeholder="nombre.usuario" autocomplete="off"${isOwnerUser ? " disabled" : ""} required></label>
          <label class="field"><span>Contraseña ${isEdit ? "(dejar vacío para mantener)" : "*"}</span><input id="userPassword" type="password" placeholder="Contraseña de acceso" autocomplete="new-password"></label>
          <label class="field full"><span>Persona vinculada (opcional)</span><select id="userPerson"${isOwnerUser ? " disabled" : ""}>
            <option value="">Ninguna</option>
            ${db.persons.map((person) => `<option value="${escapeHtml(person.id)}"${person.id === user?.personId ? " selected" : ""}>${escapeHtml(person.name)} · ${escapeHtml(person.cardId || "—")}</option>`).join("")}
          </select></label>
          <label class="field full"><span>Permiso</span><select id="userRole"${isOwnerUser ? " disabled" : ""}>
            <option value="printer"${role === "printer" ? " selected" : ""}>Consultor de Impresión</option>
            <option value="editor"${role === "editor" ? " selected" : ""}>Coordinador de Carnetización</option>
          </select></label>
        </div>
      </div>`;
    const footer = `
      <div class="modal-foot">
        <button type="button" class="btn ghost" data-action="close-modal">Cancelar</button>
        <button type="submit" class="btn primary">${isEdit ? "Guardar cambios" : "Crear usuario"}</button>
      </div>`;

    openModal(`<form id="userForm">${modalShell(isEdit ? "Editar usuario" : "Nuevo usuario", "Define quién puede ingresar y qué puede hacer.", body, footer)}</form>`);

    $("#userForm").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = $("#userName").value.trim();
      const username = $("#userUsername").value.trim().toLowerCase();
      const password = $("#userPassword").value;
      const personId = $("#userPerson").value || null;
      const newRole = isOwnerUser ? "owner" : $("#userRole").value;

      if (!name || !username || (!isEdit && !password)) {
        toast("Completa el nombre, el usuario y la contraseña.", "error");
        return;
      }
      if (db.users.some((item) => item.username.toLowerCase() === username && item.id !== user?.id)) {
        toast("Ese nombre de usuario ya está en uso.", "error");
        return;
      }
      if (personId && db.users.some((item) => item.personId === personId && item.id !== user?.id)) {
        toast("Esa persona ya tiene un usuario vinculado.", "error");
        return;
      }

      const salt = user?.salt || uid("salt");
      const data = {
        id: user?.id || uid("usr"),
        name,
        username,
        personId,
        salt,
        passwordHash: password ? passwordHash(password, salt) : user.passwordHash,
        role: newRole
      };

      if (isEdit) {
        db.users = db.users.map((item) => item.id === user.id ? data : item);
      } else {
        db.users.push(data);
      }
      saveDb();
      closeModal();
      renderAll();
      renderUserBadge();
      toast(isEdit ? "Usuario actualizado." : "Usuario creado.");
    });
  }

  function openDesignModal(id) {
    const company = db.companies.find((item) => item.id === id);
    if (!company) {
      toast("No se encontró la empresa.", "error");
      return;
    }

    const currentDesign = { ...defaultDesign(company.color), ...(company.design || {}) };
    let imageData = currentDesign.image || null;
    let backImageData = currentDesign.backImage || null;

    const body = `
      <div class="modal-body">
        <div class="design-layout">
          <div class="design-controls">
            <div class="design-uploads">
              <div class="dropzone" id="designDrop">
                <span class="dropzone-icon">↑</span>
                <strong>Diseño del frente</strong>
                <small id="designImageName">${imageData ? "Imagen cargada. Haz clic para cambiarla." : "Imagen PNG del frente"}</small>
                <img id="designThumb" class="design-thumb" src="${imageData || ""}" alt="Diseño del frente">
              </div>
              <input id="designFile" type="file" accept="image/png" hidden>
              <div class="dropzone" id="designBackDrop">
                <span class="dropzone-icon">↑</span>
                <strong>Diseño del reverso</strong>
                <small id="designBackImageName">${backImageData ? "Imagen cargada. Haz clic para cambiarla." : "Imagen PNG del reverso"}</small>
                <img id="designBackThumb" class="design-thumb" src="${backImageData || ""}" alt="Diseño del reverso">
              </div>
              <input id="designBackFile" type="file" accept="image/png" hidden>
            </div>
            <div class="instructions">
              <strong>Prepara tu diseño</strong>
              <ol>
                <li>Diseña el frente y el reverso a 54 × 85.6 mm (vertical).</li>
                <li>Guarda cada lado en formato PNG.</li>
                <li>Sube ambos y ajusta la lectura de los datos.</li>
              </ol>
              <button type="button" class="btn ghost small" data-action="download-template" data-id="${escapeHtml(company.id)}" style="margin-top:10px">Descargar plantilla</button>
            </div>
            <div class="form-grid">
              <label class="field"><span>Color de realce</span><input type="color" id="designAccent" value="${sanitizeColor(currentDesign.accent)}"></label>
              <label class="field"><span>Color del texto</span><input type="color" id="designTextColor" value="${sanitizeColor(currentDesign.textColor, "#ffffff")}"></label>
              <label class="check-field full"><input id="designShowPhoto" type="checkbox"${currentDesign.showPhoto === false ? "" : " checked"}><span>Mostrar foto de la persona</span></label>
              <label class="field full"><span>Zona de la foto y los datos</span><select id="designPhotoPosition">
                <option value="top"${currentDesign.photoPosition === "top" ? " selected" : ""}>Arriba</option>
                <option value="middle"${currentDesign.photoPosition !== "top" && currentDesign.photoPosition !== "bottom" ? " selected" : ""}>Centro (zona naranja)</option>
                <option value="bottom"${currentDesign.photoPosition === "bottom" ? " selected" : ""}>Abajo</option>
              </select></label>
              <label class="field full"><span>Tamaño de la foto (%)</span><input id="designPhotoSize" type="range" min="20" max="60" step="1" value="${Math.min(60, Math.max(20, Number(currentDesign.photoSize) || 42))}"></label>
              <label class="field full"><span>Alineación del texto</span><select id="designTextAlign">
                <option value="left"${currentDesign.textAlign === "left" ? " selected" : ""}>Izquierda</option>
                <option value="center"${currentDesign.textAlign !== "left" && currentDesign.textAlign !== "right" ? " selected" : ""}>Centro</option>
                <option value="right"${currentDesign.textAlign === "right" ? " selected" : ""}>Derecha</option>
              </select></label>
              <label class="check-field full"><input id="designTextBold" type="checkbox"${currentDesign.textBold === false ? "" : " checked"}><span>Texto en negrilla</span></label>
              <label class="check-field full"><input id="designDim" type="checkbox"${currentDesign.dimBackground ? " checked" : ""}><span>Atenuar el fondo para que los datos se lean mejor</span></label>
              <button type="button" class="btn ghost small" id="removeDesign">Quitar diseño del frente</button>
              <button type="button" class="btn ghost small" id="removeBackDesign">Quitar diseño del reverso</button>
            </div>
          </div>
          <div class="design-preview" id="designPreview"></div>
        </div>
      </div>`;
    const footer = `
      <div class="modal-foot">
        <button type="button" class="btn ghost" data-action="close-modal">Cerrar</button>
        <button type="submit" class="btn primary">Listo</button>
      </div>`;

    openModal(`<form id="designForm">${modalShell("Diseño del carnet", company.name, body, footer, true)}</form>`);

    const syncForm = () => {
      currentDesign.accent = $("#designAccent").value;
      currentDesign.textColor = $("#designTextColor").value;
      currentDesign.showPhoto = $("#designShowPhoto").checked;
      currentDesign.photoPosition = $("#designPhotoPosition").value;
      currentDesign.photoSize = Number($("#designPhotoSize").value);
      currentDesign.textAlign = $("#designTextAlign").value;
      currentDesign.textBold = $("#designTextBold").checked;
      currentDesign.dimBackground = $("#designDim").checked;
    };

    const persistDesign = () => {
      syncForm();
      company.color = currentDesign.accent;
      company.design = { ...currentDesign, image: imageData, backImage: backImageData };
      saveDb();
    };

    const updatePreview = () => {
      const previewCompany = {
        ...company,
        color: currentDesign.accent,
        design: { ...currentDesign, image: imageData, backImage: backImageData }
      };
      const blankPerson = {};
      $("#designPreview").innerHTML = `
        <div class="preview-cards">
          <div class="preview-item"><span class="preview-label">Frente</span>${renderCard(blankPerson, previewCompany)}</div>
          <div class="preview-item"><span class="preview-label">Reverso</span>${renderCardBack(blankPerson, previewCompany)}</div>
        </div>`;
    };

    const loadImage = async (file, side) => {
      try {
        const data = await fileToDataUrl(file, 1600, 0.86);
        if (side === "back") {
          backImageData = data;
          $("#designBackImageName").textContent = `${file.name} · imagen cargada`;
          $("#designBackThumb").src = data;
        } else {
          imageData = data;
          $("#designImageName").textContent = `${file.name} · imagen cargada`;
          $("#designThumb").src = data;
        }
        updatePreview();
        persistDesign();
        toast(`${side === "back" ? "Diseño del reverso" : "Diseño del frente"} aplicado y guardado.`);
      } catch (error) {
        toast(error.message, "error");
      }
    };

    const setupUpload = (dropId, fileId, side) => {
      const drop = $(`#${dropId}`);
      drop.addEventListener("click", () => $(`#${fileId}`).click());
      ["dragenter", "dragover"].forEach((eventName) => drop.addEventListener(eventName, (event) => {
        event.preventDefault();
        drop.classList.add("dragover");
      }));
      ["dragleave", "drop"].forEach((eventName) => drop.addEventListener(eventName, (event) => {
        event.preventDefault();
        drop.classList.remove("dragover");
      }));
      drop.addEventListener("drop", (event) => {
        const file = event.dataTransfer.files[0];
        if (file) loadImage(file, side);
      });
      $(`#${fileId}`).addEventListener("change", (event) => {
        const file = event.target.files[0];
        if (file) loadImage(file, side);
      });
    };

    setupUpload("designDrop", "designFile", "front");
    setupUpload("designBackDrop", "designBackFile", "back");

    const clearImage = (side) => {
      if (side === "back") {
        backImageData = null;
        $("#designBackFile").value = "";
        $("#designBackImageName").textContent = "Sin imagen cargada. Usando el frente como reverso.";
        $("#designBackThumb").removeAttribute("src");
      } else {
        imageData = null;
        $("#designFile").value = "";
        $("#designImageName").textContent = "Sin imagen cargada. Usando diseño predeterminado.";
        $("#designThumb").removeAttribute("src");
      }
      updatePreview();
      persistDesign();
    };

    $("#removeDesign").addEventListener("click", () => clearImage("front"));
    $("#removeBackDesign").addEventListener("click", () => clearImage("back"));

    $("#designForm").addEventListener("input", (event) => {
      if (event.target.matches("#designAccent, #designTextColor, #designShowPhoto, #designPhotoPosition, #designPhotoSize, #designTextAlign, #designTextBold, #designDim")) {
        updatePreview();
        persistDesign();
      }
    });
    $("#designForm").addEventListener("change", (event) => {
      if (event.target.matches("#designAccent, #designTextColor, #designShowPhoto, #designPhotoPosition, #designPhotoSize, #designTextAlign, #designTextBold, #designDim")) {
        updatePreview();
        persistDesign();
      }
    });

    $("#designForm").addEventListener("submit", (event) => {
      event.preventDefault();
      persistDesign();
      closeModal();
      renderAll();
      toast("Diseño listo para usar.");
    });

    updatePreview();
  }

  function downloadTemplate(id) {
    const company = db.companies.find((item) => item.id === id);
    const name = escapeHtml(company?.name || "EMPRESA");
    const color = sanitizeColor(company?.color);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="638" height="1011" viewBox="0 0 638 1011">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#0f172a"/></linearGradient></defs>
  <rect width="638" height="1011" fill="url(#g)"/>
  <rect x="38" y="38" width="562" height="935" fill="none" stroke="#ef4444" stroke-width="4" stroke-dasharray="14 10"/>
  <rect x="76" y="76" width="486" height="859" fill="none" stroke="#facc15" stroke-width="3" stroke-dasharray="8 8"/>
  <text x="319" y="500" text-anchor="middle" font-family="Arial" font-size="30" font-weight="bold" fill="#ffffff">ZONA SEGURA</text>
  <text x="319" y="540" text-anchor="middle" font-family="Arial" font-size="22" fill="#e2e8f0">${name}</text>
  <text x="319" y="980" text-anchor="middle" font-family="Arial" font-size="18" fill="#ffffff">54 × 85.6 mm · 638 × 1011 px a 300 dpi</text>
</svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `plantilla-carnet-${slug(company?.name)}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Plantilla descargada.");
  }

  function printCarnet() {
    const company = db.companies.find((item) => item.id === state.selectedCompanyId);
    const person = db.persons.find((item) => item.id === state.selectedPersonId && item.companyId === state.selectedCompanyId);
    if (!company || !person) {
      toast("Selecciona una persona y su empresa.", "error");
      return;
    }
    $("#printArea").innerHTML = `<div class="print-pair">${renderCard(person, company, "print-card")}${renderCardBack(person, company, "print-card")}</div>`;
    db.printCount = (db.printCount || 0) + 1;
    saveDb();
    renderDashboard();
    window.setTimeout(() => window.print(), 120);
  }

  function handleActions(event) {
    if (event.target.classList && event.target.classList.contains("modal-backdrop")) {
      closeModal();
      return;
    }

    const element = event.target.closest("[data-action]");
    if (!element) return;
    const action = element.dataset.action;
    const id = element.dataset.id;

    switch (action) {
      case "close-modal":
        closeModal();
        break;
      case "logout":
        logout();
        break;
      case "go-dashboard":
        showView("dashboard");
        break;
      case "go-companies":
        showView("empresas");
        break;
      case "go-people":
        showView("personas");
        break;
      case "go-print":
        showView("imprimir");
        break;
      case "go-users":
        if (requireOwner()) showView("usuarios");
        break;
      case "new-user":
        if (requireOwner()) openUserModal();
        break;
      case "edit-user":
        if (requireOwner()) openUserModal(id);
        break;
      case "delete-user": {
        if (!requireOwner()) break;
        const target = db.users.find((item) => item.id === id);
        if (!target || roleOf(target) === "owner") {
          toast("No puedes eliminar al administrador principal.", "error");
          break;
        }
        openConfirm("Eliminar usuario", `Se quitará el acceso de ${target.name}.`, "Eliminar", () => {
          db.users = db.users.filter((item) => item.id !== id);
          saveDb();
          renderAll();
          toast("Usuario eliminado.");
        });
        break;
      }
      case "new-company":
        if (requireEdit()) openCompanyModal();
        break;
      case "new-person":
        if (requireEdit()) openPersonModal();
        break;
      case "run-sql":
        fetch("/api/sql/run", { method: "POST" })
          .then((response) => response.json())
          .then((payload) => {
            if (!payload.ok || !payload.data) throw new Error(payload.error || "No se pudo ejecutar.");
            db = payload.data;
            normalizePersons();
            localStorage.setItem(DB_KEY, JSON.stringify(db));
            renderAll();
            toast("Tablas SQL ejecutadas correctamente.");
          })
          .catch((error) => toast(error.message, "error"));
        break;
      case "edit-company":
        if (requireEdit()) openCompanyModal(id);
        break;
      case "download-template":
        if (requireEdit()) downloadTemplate(id);
        break;
      case "people-company":
        state.companyFilter = id;
        state.personSearch = "";
        $("#personSearch").value = "";
        renderCompanyFilterOptions();
        renderPersons();
        showView("personas");
        break;
      case "delete-company": {
        if (!requireEdit()) break;
        const company = db.companies.find((item) => item.id === id);
        if (!company) return;
        const count = db.persons.filter((person) => person.companyId === id).length;
        openConfirm(
          "Eliminar empresa",
          `Se eliminará ${company.name}${count ? ` y ${count} persona(s) asociada(s)` : ""}. Esta acción no se puede deshacer.`,
          "Eliminar",
          () => {
            const removedPersonIds = db.persons.filter((person) => person.companyId === id).map((person) => person.id);
            db.companies = db.companies.filter((item) => item.id !== id);
            db.persons = db.persons.filter((person) => person.companyId !== id);
            db.users = db.users.filter((user) => !user.personId || !removedPersonIds.includes(user.personId));
            saveDb();
            renderAll();
            toast("Empresa eliminada.");
          }
        );
        break;
      }
      case "edit-person":
        if (requireEdit()) openPersonModal(id);
        break;
      case "print-person": {
        const person = db.persons.find((item) => item.id === id);
        if (!person) return;
        state.selectedCompanyId = person.companyId;
        state.selectedPersonId = person.id;
        renderPrintControls();
        showView("imprimir");
        break;
      }
      case "delete-person": {
        if (!requireEdit()) break;
        const person = db.persons.find((item) => item.id === id);
        if (!person) return;
        const linkedUser = db.users.find((user) => user.personId === id);
        if (linkedUser && linkedUser.id === currentUser()?.id) {
          toast("No puedes eliminar tu propio usuario.", "error");
          break;
        }
        if (roleOf(linkedUser) === "owner") {
          toast("No puedes eliminar al administrador principal.", "error");
          break;
        }
        openConfirm("Eliminar persona", `Se eliminará el registro de ${person.name}${linkedUser ? " y su acceso al sistema" : ""}.`, "Eliminar", () => {
          db.persons = db.persons.filter((item) => item.id !== id);
          db.users = db.users.filter((user) => user.id !== linkedUser?.id);
          saveDb();
          renderAll();
          toast("Persona eliminada.");
        });
        break;
      }
      case "print-now":
        printCarnet();
        break;
      case "preview-refresh":
        renderPreview();
        break;
      default:
        break;
    }
  }

  function restoreSession() {
    const remembered = localStorage.getItem(REMEMBER_KEY);
    if (remembered === "true") {
      localStorage.setItem(REMEMBER_KEY, "usr-jesus");
    }
    if (sessionStorage.getItem(SESSION_KEY) === "true") {
      sessionStorage.setItem(SESSION_KEY, "usr-jesus");
    }
    const restoredUser = remembered && remembered !== "true" ? remembered : sessionStorage.getItem(SESSION_KEY);
    if (restoredUser && db.users.some((user) => user.id === restoredUser)) {
      sessionStorage.setItem(SESSION_KEY, restoredUser);
      showApp();
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  }

  function init() {
    normalizePersons();
    saveDb();
    syncServerDb();

    $("#loginForm").addEventListener("submit", (event) => {
      event.preventDefault();
      const username = $("#loginUser").value.trim().toLowerCase();
      const password = $("#loginPass").value;
      const user = db.users.find((item) => item.username.toLowerCase() === username);
      if (user && passwordHash(password, user.salt) === user.passwordHash) {
        sessionStorage.setItem(SESSION_KEY, user.id);
        if ($("#rememberMe").checked) {
          localStorage.setItem(REMEMBER_KEY, user.id);
        } else {
          localStorage.removeItem(REMEMBER_KEY);
        }
        $("#loginError").textContent = "";
        showApp();
        toast("Sesión iniciada correctamente.");
      } else {
        $("#loginError").textContent = "Usuario o contraseña incorrectos.";
      }
    });

    $("#togglePass").addEventListener("click", () => {
      const input = $("#loginPass");
      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      $("#togglePass").textContent = isHidden ? "Ocultar" : "Ver";
    });

    ["loginUser", "loginPass"].forEach((id) => {
      $("#" + id).addEventListener("input", () => {
        $("#loginError").textContent = "";
      });
    });

    $("#companySearch").addEventListener("input", (event) => {
      state.companySearch = event.target.value;
      renderCompanies();
    });

    $("#personSearch").addEventListener("input", (event) => {
      state.personSearch = event.target.value;
      renderPersons();
    });

    $("#personCompanyFilter").addEventListener("change", (event) => {
      state.companyFilter = event.target.value;
      renderPersons();
    });

    $("#printCompany").addEventListener("change", (event) => {
      state.selectedCompanyId = event.target.value;
      state.selectedPersonId = "";
      renderPrintControls();
    });

    $("#printPerson").addEventListener("change", (event) => {
      state.selectedPersonId = event.target.value;
      renderPreview();
    });

    document.addEventListener("click", handleActions);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeModal();
    });

    restoreSession();
  }

  init();
})();
