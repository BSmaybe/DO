const API_BASE_URL = "http://localhost:8000";

const officeSelect = document.getElementById("office-select");
const floorSelect = document.getElementById("floor-select");
const desksContainer = document.getElementById("desks");
const messages = document.getElementById("messages");
const refreshButton = document.getElementById("refresh");
const apiStatus = document.getElementById("api-status");
const policyList = document.getElementById("policy-list");
const policyEmpty = document.getElementById("policy-empty");
const floorPlanPlaceholder = document.getElementById("floor-plan-placeholder");
const floorPlanFigure = document.getElementById("floor-plan-figure");
const floorPlanImage = document.getElementById("floor-plan-image");
const floorPlanCaption = document.getElementById("floor-plan-caption");
const floorPlanOverlay = document.getElementById("floor-plan-overlay");

const adminToggle = document.getElementById("admin-toggle");
const officeForm = document.getElementById("office-form");
const officeNameInput = document.getElementById("office-name");
const officeAddressInput = document.getElementById("office-address");
const floorForm = document.getElementById("floor-form");
const floorNameInput = document.getElementById("floor-name");
const planFileInput = document.getElementById("plan-file");
const uploadPlanButton = document.getElementById("upload-plan");
const planStatus = document.getElementById("plan-status");
const adminPlanPlaceholder = document.getElementById("admin-plan-placeholder");
const adminPlanCanvas = document.getElementById("admin-plan-canvas");
const adminPlanImage = document.getElementById("admin-plan-image");
const adminPlanOverlay = document.getElementById("admin-plan-overlay");
const deskLabelInput = document.getElementById("desk-label");
const deskTypeSelect = document.getElementById("desk-type");
const deskAssignedInput = document.getElementById("desk-assigned");
const deskZoneInput = document.getElementById("desk-zone");
const deskHelp = document.getElementById("desk-help");
const adminDesksList = document.getElementById("admin-desks");

const userInput = document.getElementById("user-id");
const dateInput = document.getElementById("reservation-date");
const startInput = document.getElementById("start-time");
const endInput = document.getElementById("end-time");

const deskTemplate = document.getElementById("desk-card-template");

const state = {
  offices: [],
  floors: [],
  desks: [],
  availability: new Map(),
  policies: [],
};

const today = new Date().toISOString().slice(0, 10);
dateInput.value = today;

function addMessage(text, type = "info") {
  const item = document.createElement("div");
  item.className = `message ${type}`;
  item.textContent = text;
  messages.prepend(item);
}

function setApiStatus(ok) {
  apiStatus.textContent = ok ? "API: доступно" : "API: недоступно";
  apiStatus.style.borderColor = ok ? "#bbf7d0" : "#fecaca";
  apiStatus.style.color = ok ? "#166534" : "#991b1b";
  apiStatus.style.background = ok ? "#dcfce7" : "#fee2e2";
}

async function apiRequest(path, options = {}) {
  const headers = {
    ...(options.headers || {}),
  };
  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  if (options.admin) {
    headers["X-Role"] = "admin";
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.detail || `Ошибка запроса: ${response.status}`);
  }
  if (response.status === 204) {
    return null;
  }
  return response.json();
}

async function checkApi() {
  try {
    await apiRequest("/health");
    setApiStatus(true);
  } catch (error) {
    setApiStatus(false);
    addMessage("API недоступно. Запустите backend на http://localhost:8000.", "error");
  }
}

async function loadOffices() {
  officeSelect.innerHTML = "<option value=\"\">Выберите офис</option>";
  try {
    state.offices = await apiRequest("/offices");
    for (const office of state.offices) {
      const option = document.createElement("option");
      option.value = office.id;
      option.textContent = `${office.name}${office.address ? `, ${office.address}` : ""}`;
      officeSelect.append(option);
    }
  } catch (error) {
    addMessage(`Не удалось загрузить офисы: ${error.message}`, "error");
  }
}

async function loadFloors(officeId) {
  floorSelect.innerHTML = "<option value=\"\">Выберите этаж</option>";
  floorSelect.disabled = true;
  desksContainer.innerHTML = '<div class="empty">Выберите этаж для отображения мест.</div>';
  resetFloorPlan("Выберите этаж для отображения плана.");
  resetAdminPlan("Выберите этаж для редактирования.");
  if (!officeId) {
    return;
  }
  try {
    state.floors = await apiRequest(`/floors?office_id=${officeId}`);
    for (const floor of state.floors) {
      const option = document.createElement("option");
      option.value = floor.id;
      option.textContent = floor.plan_url ? `${floor.name} (есть план)` : floor.name;
      floorSelect.append(option);
    }
    floorSelect.disabled = false;
  } catch (error) {
    addMessage(`Не удалось загрузить этажи: ${error.message}`, "error");
  }
}

async function loadPolicies(officeId) {
  policyList.classList.add("hidden");
  policyEmpty.textContent = "Выберите офис, чтобы увидеть правила бронирования.";
  policyEmpty.classList.remove("hidden");
  if (!officeId) {
    return;
  }
  try {
    state.policies = await apiRequest(`/policies?office_id=${officeId}`);
    renderPolicies();
  } catch (error) {
    policyEmpty.textContent = `Не удалось загрузить правила: ${error.message}`;
  }
}

function renderPolicies() {
  policyList.innerHTML = "";
  if (!state.policies.length) {
    policyEmpty.textContent = "Для выбранного офиса пока не задано правил бронирования.";
    policyEmpty.classList.remove("hidden");
    policyList.classList.add("hidden");
    return;
  }
  policyEmpty.classList.add("hidden");
  policyList.classList.remove("hidden");
  for (const policy of state.policies) {
    const card = document.createElement("article");
    card.className = "policy-card";
    const title = document.createElement("h3");
    title.textContent = policy.name;
    const details = document.createElement("div");
    details.className = "policy-details";
    details.innerHTML = `
      <div>Бронирование заранее: от ${policy.min_days_ahead} до ${policy.max_days_ahead} дней.</div>
      <div>Длительность: от ${policy.min_duration_minutes} до ${policy.max_duration_minutes} минут.</div>
      <div>Окно no-show: ${policy.no_show_timeout_minutes} минут.</div>
    `;
    card.append(title, details);
    policyList.append(card);
  }
}

async function loadDesks(floorId) {
  desksContainer.innerHTML = '<div class="empty">Загрузка мест...</div>';
  if (!floorId) {
    desksContainer.innerHTML = '<div class="empty">Выберите этаж для отображения мест.</div>';
    return;
  }
  try {
    state.desks = await apiRequest(`/desks?floor_id=${floorId}`);
    await refreshAvailability();
  } catch (error) {
    addMessage(`Не удалось загрузить места: ${error.message}`, "error");
    desksContainer.innerHTML = '<div class="empty">Не удалось получить места.</div>';
  }
}

function getAvailabilityParams() {
  return {
    reservation_date: dateInput.value,
    start_time: startInput.value,
    end_time: endInput.value,
    user_id: userInput.value || undefined,
  };
}

async function refreshAvailability() {
  const params = getAvailabilityParams();
  if (!params.reservation_date || !params.start_time || !params.end_time) {
    addMessage("Заполните дату и время, чтобы проверить доступность.", "error");
    return;
  }
  state.availability.clear();
  const tasks = state.desks.map(async (desk) => {
    const search = new URLSearchParams({
      desk_id: String(desk.id),
      reservation_date: params.reservation_date,
      start_time: params.start_time,
      end_time: params.end_time,
    });
    if (params.user_id) {
      search.append("user_id", params.user_id);
    }
    try {
      const result = await apiRequest(`/availability?${search.toString()}`);
      state.availability.set(desk.id, result);
    } catch (error) {
      state.availability.set(desk.id, { available: false, reason: error.message });
    }
  });
  await Promise.all(tasks);
  renderDesks();
}

function resetFloorPlan(message) {
  floorPlanFigure.classList.add("hidden");
  floorPlanPlaceholder.textContent = message;
  floorPlanPlaceholder.classList.remove("hidden");
  floorPlanOverlay.innerHTML = "";
}

function resetAdminPlan(message) {
  adminPlanCanvas.classList.add("hidden");
  adminPlanPlaceholder.textContent = message;
  adminPlanPlaceholder.classList.remove("hidden");
  adminPlanOverlay.innerHTML = "";
}

function renderFloorPlan(floor) {
  if (!floor || !floor.plan_url) {
    resetFloorPlan("План этажа не загружен.");
    return;
  }
  floorPlanImage.src = floor.plan_url;
  floorPlanCaption.textContent = `План: ${floor.name}`;
  floorPlanPlaceholder.classList.add("hidden");
  floorPlanFigure.classList.remove("hidden");
  renderPlanMarkers(floorPlanOverlay, state.desks);
}

function renderPlanMarkers(container, desks) {
  if (!container) {
    return;
  }
  container.innerHTML = "";
  desks
    .filter((desk) => typeof desk.position_x === "number" && typeof desk.position_y === "number")
    .forEach((desk) => {
      const marker = document.createElement("div");
      marker.className = "plan-marker";
      marker.style.left = `${desk.position_x * 100}%`;
      marker.style.top = `${desk.position_y * 100}%`;
      marker.title = desk.label;
      marker.textContent = desk.label.slice(0, 2).toUpperCase();
      container.append(marker);
    });
}

function renderAdminPlan(floor) {
  if (!floor || !floor.plan_url) {
    resetAdminPlan("План не загружен. Загрузите PNG, чтобы начать расстановку.");
    return;
  }
  adminPlanImage.src = floor.plan_url;
  adminPlanPlaceholder.classList.add("hidden");
  adminPlanCanvas.classList.remove("hidden");
  renderPlanMarkers(adminPlanOverlay, state.desks);
}

function renderAdminDeskList() {
  adminDesksList.innerHTML = "";
  if (!state.desks.length) {
    adminDesksList.innerHTML = '<div class="empty">Рабочие места еще не добавлены.</div>';
    return;
  }
  state.desks.forEach((desk) => {
    const item = document.createElement("div");
    item.className = "admin-desk-item";
    const label = document.createElement("span");
    label.textContent = desk.label;
    const meta = document.createElement("span");
    meta.textContent = `${desk.type === "fixed" ? "Закрепл." : "Гибкое"} · ${desk.zone || "без зоны"}`;
    item.append(label, meta);
    adminDesksList.append(item);
  });
}

function requireAdminMode() {
  if (!adminToggle.checked) {
    addMessage("Включите режим администратора, чтобы выполнять действия.", "error");
    return false;
  }
  return true;
}

function getSelectedOfficeId() {
  return officeSelect.value ? Number(officeSelect.value) : null;
}

function getSelectedFloorId() {
  return floorSelect.value ? Number(floorSelect.value) : null;
}

function validateDeskPayload() {
  const label = deskLabelInput.value.trim();
  const type = deskTypeSelect.value;
  const assigned = deskAssignedInput.value.trim();
  const zone = deskZoneInput.value.trim();
  if (!label) {
    addMessage("Укажите название места.", "error");
    return null;
  }
  if (type === "fixed" && !assigned) {
    addMessage("Для закрепленного места укажите сотрудника.", "error");
    return null;
  }
  return {
    label,
    type,
    assigned_to: assigned || null,
    zone: zone || null,
  };
}

function renderDesks() {
  desksContainer.innerHTML = "";
  if (!state.desks.length) {
    desksContainer.innerHTML = '<div class="empty">На этом этаже пока нет мест.</div>';
    renderPlanMarkers(floorPlanOverlay, []);
    renderPlanMarkers(adminPlanOverlay, []);
    renderAdminDeskList();
    return;
  }
  for (const desk of state.desks) {
    const fragment = deskTemplate.content.cloneNode(true);
    fragment.querySelector(".desk-title").textContent = desk.label;
    fragment.querySelector(".desk-type").textContent = desk.type === "fixed" ? "Закреплённое" : "Гибкое";
    fragment.querySelector(".desk-zone").textContent = desk.zone || "Не указано";
    fragment.querySelector(".desk-assigned").textContent = desk.assigned_to || "Нет";

    const badge = fragment.querySelector(".badge");
    const availability = state.availability.get(desk.id);
    if (availability?.available) {
      badge.textContent = "Доступно";
      badge.classList.add("available");
    } else {
      badge.textContent = "Занято";
      badge.classList.add("busy");
    }

    const button = fragment.querySelector(".reserve");
    button.disabled = !availability?.available;
    button.addEventListener("click", () => reserveDesk(desk.id));

    desksContainer.append(fragment);
  }
  renderPlanMarkers(floorPlanOverlay, state.desks);
  renderPlanMarkers(adminPlanOverlay, state.desks);
  renderAdminDeskList();
}

async function reserveDesk(deskId) {
  const params = getAvailabilityParams();
  if (!params.user_id) {
    addMessage("Укажите пользователя для бронирования.", "error");
    return;
  }
  try {
    await apiRequest("/reservations", {
      method: "POST",
      body: JSON.stringify({
        desk_id: deskId,
        user_id: params.user_id,
        reservation_date: params.reservation_date,
        start_time: params.start_time,
        end_time: params.end_time,
      }),
    });
    addMessage("Бронь успешно создана.", "success");
    await refreshAvailability();
  } catch (error) {
    addMessage(`Не удалось создать бронь: ${error.message}`, "error");
  }
}

officeSelect.addEventListener("change", (event) => {
  loadFloors(event.target.value);
  loadPolicies(event.target.value);
});

floorSelect.addEventListener("change", (event) => {
  const floorId = event.target.value;
  loadDesks(floorId);
  const selectedFloor = state.floors.find((floor) => String(floor.id) === String(floorId));
  renderFloorPlan(selectedFloor);
  renderAdminPlan(selectedFloor);
});

refreshButton.addEventListener("click", () => {
  refreshAvailability();
});

officeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!requireAdminMode()) {
    return;
  }
  const name = officeNameInput.value.trim();
  if (!name) {
    addMessage("Введите название офиса.", "error");
    return;
  }
  try {
    await apiRequest("/offices", {
      method: "POST",
      body: JSON.stringify({
        name,
        address: officeAddressInput.value.trim() || null,
      }),
      admin: true,
    });
    officeNameInput.value = "";
    officeAddressInput.value = "";
    addMessage("Офис успешно создан.", "success");
    await loadOffices();
  } catch (error) {
    addMessage(`Не удалось создать офис: ${error.message}`, "error");
  }
});

floorForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!requireAdminMode()) {
    return;
  }
  const officeId = getSelectedOfficeId();
  if (!officeId) {
    addMessage("Выберите офис перед добавлением этажа.", "error");
    return;
  }
  const name = floorNameInput.value.trim();
  if (!name) {
    addMessage("Введите название этажа.", "error");
    return;
  }
  try {
    await apiRequest("/floors", {
      method: "POST",
      body: JSON.stringify({
        office_id: officeId,
        name,
      }),
      admin: true,
    });
    floorNameInput.value = "";
    addMessage("Этаж добавлен.", "success");
    await loadFloors(officeId);
  } catch (error) {
    addMessage(`Не удалось создать этаж: ${error.message}`, "error");
  }
});

planFileInput.addEventListener("change", () => {
  const file = planFileInput.files?.[0];
  planStatus.textContent = file ? `Выбран файл: ${file.name}` : "План не выбран.";
});

uploadPlanButton.addEventListener("click", async () => {
  if (!requireAdminMode()) {
    return;
  }
  const floorId = getSelectedFloorId();
  if (!floorId) {
    addMessage("Выберите этаж для загрузки плана.", "error");
    return;
  }
  const file = planFileInput.files?.[0];
  if (!file) {
    addMessage("Выберите PNG файл для загрузки.", "error");
    return;
  }
  const formData = new FormData();
  formData.append("file", file);
  try {
    const updatedFloor = await apiRequest(`/floors/${floorId}/plan`, {
      method: "POST",
      body: formData,
      admin: true,
    });
    addMessage("План успешно загружен.", "success");
    await loadFloors(updatedFloor.office_id);
    floorSelect.value = String(updatedFloor.id);
    renderFloorPlan(updatedFloor);
    renderAdminPlan(updatedFloor);
  } catch (error) {
    addMessage(`Не удалось загрузить план: ${error.message}`, "error");
  }
});

adminPlanOverlay.addEventListener("click", async (event) => {
  if (!requireAdminMode()) {
    return;
  }
  const floorId = getSelectedFloorId();
  if (!floorId) {
    addMessage("Выберите этаж для редактирования.", "error");
    return;
  }
  const deskPayload = validateDeskPayload();
  if (!deskPayload) {
    return;
  }
  const rect = adminPlanOverlay.getBoundingClientRect();
  const positionX = (event.clientX - rect.left) / rect.width;
  const positionY = (event.clientY - rect.top) / rect.height;
  try {
    await apiRequest("/desks", {
      method: "POST",
      body: JSON.stringify({
        floor_id: floorId,
        position_x: positionX,
        position_y: positionY,
        ...deskPayload,
      }),
      admin: true,
    });
    addMessage("Рабочее место добавлено.", "success");
    deskLabelInput.value = "";
    deskAssignedInput.value = "";
    deskZoneInput.value = "";
    await loadDesks(floorId);
  } catch (error) {
    addMessage(`Не удалось добавить место: ${error.message}`, "error");
  }
});

adminToggle.addEventListener("change", () => {
  deskHelp.textContent = adminToggle.checked
    ? "Заполните параметры и кликните по плану, чтобы сохранить место."
    : "Режим администратора выключен.";
});

checkApi();
loadOffices();
