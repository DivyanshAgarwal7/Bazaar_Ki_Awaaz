const api = async (path, options = {}) => {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || "Something went wrong. Please try again.");
  return data;
};

const toast = document.querySelector("#toast");

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => toast.classList.remove("show"), 3200);
}

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));
}

function renderDashboard(data) {
  const metrics = data.metrics;
  document.querySelector("#todaySalesValue").textContent = money(metrics.sales_today);
  document.querySelector("#itemsSoldValue").textContent = metrics.items_sold;
  document.querySelector("#lowStockValue").textContent = String(metrics.low_stock_alerts).padStart(2, "0");
  document.querySelector("#shopHealthValue").textContent = metrics.shop_health;

  document.querySelector("#inventoryBody").innerHTML = data.inventory.map((item) => {
    const icon = item.category === "Beverages" ? "🥤" : item.category === "Biscuits" ? "🍪" : item.category === "Snacks" ? "🍟" : "🍵";
    const art = item.category === "Beverages" ? "art-blue" : item.category === "Biscuits" ? "art-yellow" : item.category === "Snacks" ? "art-pink" : "art-green";
    const movementClass = item.movement_percent >= 0 ? "movement-up" : "movement-down";
    const stockClass = item.status_class === "low" ? "stock-low" : "stock-ok";
    const pillClass = item.status_class === "low" ? "pill-low" : item.status_class === "slow" ? "pill-slow" : "pill-good";
    const movement = `${item.movement_percent >= 0 ? "↑" : "↓"} ${Math.abs(item.movement_percent)}%`;
    return `<tr><td><div class="product-name"><span class="product-art ${art}">${icon}</span>${escapeHtml(item.name)}</div></td><td>${item.sold_today} units</td><td class="${stockClass}">${item.stock} units</td><td class="${movementClass}">${movement}</td><td><span class="status-pill ${pillClass}">${escapeHtml(item.status)}</span></td></tr>`;
  }).join("");

  document.querySelector("#alertsList").innerHTML = data.alerts.map((alert) => {
    const icon = alert.kind === "critical" ? "!" : alert.kind === "caution" ? "◷" : "✦";
    return `<div class="alert-item ${alert.kind}"><div class="alert-icon">${icon}</div><div><strong>${escapeHtml(alert.title)}</strong><p>${escapeHtml(alert.description)}</p></div><span class="alert-arrow">→</span></div>`;
  }).join("");

  document.querySelector("#recommendationCount").textContent = `${data.recommendations.length} new`;
  document.querySelector("#recommendationList").innerHTML = data.recommendations.length ? data.recommendations.map((item) => {
    const iconClass = item.recommendation_type === "reorder" ? "reorder" : item.recommendation_type === "offer" ? "offer" : "review";
    const icon = item.recommendation_type === "reorder" ? "↗" : item.recommendation_type === "offer" ? "⌁" : "◷";
    return `<div class="recommendation" data-recommendation="${item.id}"><span class="recommendation-icon ${iconClass}">${icon}</span><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.description)}</p><button class="approve-button" data-approve="${item.id}">Approve action →</button></div></div>`;
  }).join("") : `<div class="empty-state">No pending recommendations. Your shop is up to date.</div>`;
  document.querySelectorAll("[data-approve]").forEach((button) => button.addEventListener("click", approveRecommendation));
}

async function loadDashboard() {
  try {
    renderDashboard(await api("/api/dashboard"));
  } catch (error) {
    showToast(error.message);
  }
}

async function analyzeUpdate() {
  const input = document.querySelector("#businessInput");
  const result = document.querySelector("#analysisResult");
  const message = input.value.trim();
  if (!message) { input.focus(); showToast("Write a shop update first."); return; }
  const button = document.querySelector("#analyzeButton");
  button.disabled = true;
  button.innerHTML = "<span>✦</span> Understanding your update…";
  try {
    const data = await api("/api/updates/analyze", { method: "POST", body: JSON.stringify({ message }) });
    const extracted = data.extracted;
    const actions = data.applied.length ? data.applied.join(" ") : extracted.clarification_question || "No record was changed.";
    result.innerHTML = `<strong>✓ Update understood</strong><br>${escapeHtml(extracted.summary)}<br><span style="color:#57977e">${escapeHtml(actions)} Confidence: ${Math.round(extracted.confidence * 100)}%</span>`;
    result.classList.remove("hidden");
    renderDashboard(data.dashboard);
    showToast("Gemini update processed and records refreshed.");
  } catch (error) {
    result.innerHTML = `<strong>Could not process the update</strong><br>${escapeHtml(error.message)}`;
    result.classList.remove("hidden");
    showToast(error.message);
  } finally {
    button.disabled = false;
    button.innerHTML = "<span>✦</span> Analyze update <span class=\"button-arrow\">→</span>";
  }
}

async function generateOffer() {
  const language = document.querySelector("#offerLanguage").value;
  const output = document.querySelector("#offerOutput");
  const button = document.querySelector("#generateOfferButton");
  button.disabled = true;
  button.innerHTML = "Creating…";
  try {
    const data = await api("/api/offers", { method: "POST", body: JSON.stringify({ language }) });
    output.textContent = data.message;
    output.classList.remove("hidden");
    showToast(`${language} offer created by Gemini for review.`);
  } catch (error) {
    output.textContent = error.message;
    output.classList.remove("hidden");
    showToast(error.message);
  } finally {
    button.disabled = false;
    button.innerHTML = "<span>✦</span> Create offer";
  }
}

async function askBusiness() {
  const input = document.querySelector("#chatInput");
  const output = document.querySelector("#chatOutput");
  const question = input.value.trim();
  if (!question) return;
  try {
    const data = await api("/api/chat", { method: "POST", body: JSON.stringify({ question }) });
    output.textContent = data.answer;
    output.classList.remove("hidden");
  } catch (error) {
    output.textContent = error.message;
    output.classList.remove("hidden");
  }
}

async function approveRecommendation(event) {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await api(`/api/recommendations/${button.dataset.approve}/approve`, { method: "POST" });
    button.textContent = "Approved ✓";
    button.classList.add("done");
    button.closest(".recommendation").style.opacity = ".65";
    showToast("Action approved — owner remains in control.");
    await loadDashboard();
  } catch (error) {
    button.disabled = false;
    showToast(error.message);
  }
}

document.querySelector("#analyzeButton").addEventListener("click", analyzeUpdate);
document.querySelector("#generateOfferButton").addEventListener("click", generateOffer);
document.querySelector("#askButton").addEventListener("click", askBusiness);
document.querySelector("#chatInput").addEventListener("keydown", (event) => { if (event.key === "Enter") askBusiness(); });
document.querySelector("#quickUpdateButton").addEventListener("click", () => {
  document.querySelector("#updateCard").scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => document.querySelector("#businessInput").focus(), 350);
});
document.querySelector("#tipAskButton").addEventListener("click", () => document.querySelector("#quickUpdateButton").click());

document.querySelectorAll("[data-prompt]").forEach((button) => button.addEventListener("click", () => {
  document.querySelector("#businessInput").value = button.dataset.prompt;
  document.querySelector("#businessInput").focus();
}));

document.querySelectorAll(".lang-button").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll(".lang-button").forEach((item) => item.classList.remove("active"));
  button.classList.add("active");
  showToast(`Interface language set to ${button.dataset.lang}.`);
}));

document.querySelectorAll(".nav-item[data-section]").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll(".nav-item[data-section]").forEach((item) => item.classList.remove("active"));
  button.classList.add("active");
  const target = document.querySelector(`#${button.dataset.section}Section`);
  if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  if (window.innerWidth <= 760) document.querySelector(".sidebar").classList.remove("open");
}));

document.querySelectorAll("[data-section-target]").forEach((button) => button.addEventListener("click", () => {
  const target = document.querySelector(`#${button.dataset.sectionTarget}Section`);
  if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
}));

document.querySelector("#micButton").addEventListener("click", () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { showToast("Voice input is not supported in this browser. You can still type your update."); return; }
  const button = document.querySelector("#micButton");
  const recognition = new SpeechRecognition();
  recognition.lang = "hi-IN";
  recognition.interimResults = false;
  button.classList.add("recording");
  showToast("Listening… speak your shop update.");
  recognition.onresult = (event) => { document.querySelector("#businessInput").value = event.results[0][0].transcript; };
  recognition.onerror = () => showToast("Voice input could not be captured.");
  recognition.onend = () => button.classList.remove("recording");
  recognition.start();
});

document.querySelector("#mobileMenu").addEventListener("click", () => document.querySelector(".sidebar").classList.toggle("open"));
loadDashboard();
