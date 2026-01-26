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
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
    },
    ...options,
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
}

function renderDesks() {
  desksContainer.innerHTML = "";
  if (!state.desks.length) {
    desksContainer.innerHTML = '<div class="empty">На этом этаже пока нет мест.</div>';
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
});

refreshButton.addEventListener("click", () => {
  refreshAvailability();
});

checkApi();
loadOffices();
