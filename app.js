const inventory = [
  { name: "Cold drink", icon: "🥤", art: "art-blue", sold: 20, stock: 12, movement: "↑ 24%", movementClass: "movement-up", status: "Low stock", statusClass: "pill-low", stockClass: "stock-low" },
  { name: "Parle-G biscuits", icon: "🍪", art: "art-yellow", sold: 4, stock: 38, movement: "↓ 18%", movementClass: "movement-down", status: "Slow moving", statusClass: "pill-slow", stockClass: "stock-ok" },
  { name: "Potato chips", icon: "🍟", art: "art-pink", sold: 31, stock: 56, movement: "↑ 24%", movementClass: "movement-up", status: "Healthy", statusClass: "pill-good", stockClass: "stock-ok" },
  { name: "Tea powder", icon: "🍵", art: "art-green", sold: 12, stock: 24, movement: "↑ 6%", movementClass: "movement-up", status: "Healthy", statusClass: "pill-good", stockClass: "stock-ok" }
];

const recommendations = [
  { icon: "↗", iconClass: "reorder", title: "Reorder cold drinks", description: "Stock may run out in 2 days. Suggested order: 50 bottles.", action: "Approve reorder" },
  { icon: "⌁", iconClass: "offer", title: "Create a biscuit offer", description: "Try a buy-2-get-1 offer to move older stock.", action: "Create offer" },
  { icon: "◷", iconClass: "review", title: "Review slow-moving stock", description: "Parle-G has not moved much in the last 5 days.", action: "Review items" }
];

const inventoryBody = document.querySelector("#inventoryBody");
const recommendationList = document.querySelector("#recommendationList");
const toast = document.querySelector("#toast");

function renderInventory() {
  inventoryBody.innerHTML = inventory.map((item) => `
    <tr>
      <td><div class="product-name"><span class="product-art ${item.art}">${item.icon}</span>${item.name}</div></td>
      <td>${item.sold} units</td>
      <td class="${item.stockClass}">${item.stock} units</td>
      <td class="${item.movementClass}">${item.movement}</td>
      <td><span class="status-pill ${item.statusClass}">${item.status}</span></td>
    </tr>
  `).join("");
}

function renderRecommendations() {
  recommendationList.innerHTML = recommendations.map((item, index) => `
    <div class="recommendation" data-recommendation="${index}">
      <span class="recommendation-icon ${item.iconClass}">${item.icon}</span>
      <div><strong>${item.title}</strong><p>${item.description}</p><button class="approve-button" data-approve="${index}">${item.action} →</button></div>
    </div>
  `).join("");
  document.querySelectorAll("[data-approve]").forEach((button) => button.addEventListener("click", approveRecommendation));
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => toast.classList.remove("show"), 3000);
}

function approveRecommendation(event) {
  const button = event.currentTarget;
  button.textContent = "Approved ✓";
  button.classList.add("done");
  button.disabled = true;
  const card = button.closest(".recommendation");
  card.style.opacity = ".7";
  showToast("Action approved — Anita stays in control.");
}

function analyzeUpdate() {
  const input = document.querySelector("#businessInput");
  const result = document.querySelector("#analysisResult");
  const value = input.value.trim();
  if (!value) {
    input.focus();
    showToast("Write a shop update first.");
    return;
  }
  result.innerHTML = `<strong>✓ Update understood</strong><br>Detected a sales and inventory update. Records are ready to be updated. <span style="color:#57977e">Confidence: 94%</span>`;
  result.classList.remove("hidden");
  showToast("Gemini-style analysis complete.");
}

function generateOffer() {
  const language = document.querySelector("#offerLanguage").value;
  const output = document.querySelector("#offerOutput");
  const messages = {
    Hindi: "आज ही लें! Parle-G के 2 पैकेट खरीदें और 1 पैकेट पर पाएं खास बचत। आपकी अपनी Anita Kirana पर।",
    Marathi: "आजच घ्या! Parle-G चे 2 पॅकेट खरेदी करा आणि 1 पॅकेटवर खास बचत मिळवा. आपल्या Anita Kirana मध्ये.",
    English: "Stock up and save! Buy 2 Parle-G packs and get a special saving on your next pack. Only at Anita Kirana."
  };
  output.textContent = messages[language];
  output.classList.remove("hidden");
  showToast(`${language} offer created for review.`);
}

document.querySelector("#analyzeButton").addEventListener("click", analyzeUpdate);
document.querySelector("#generateOfferButton").addEventListener("click", generateOffer);
document.querySelector("#quickUpdateButton").addEventListener("click", () => {
  document.querySelector("#updateCard").scrollIntoView({ behavior: "smooth", block: "center" });
  window.setTimeout(() => document.querySelector("#businessInput").focus(), 350);
});
document.querySelector("#tipAskButton").addEventListener("click", () => document.querySelector("#quickUpdateButton").click());

document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelector("#businessInput").value = button.dataset.prompt;
    document.querySelector("#businessInput").focus();
  });
});

document.querySelectorAll(".lang-button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".lang-button").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    showToast(`Interface language set to ${button.dataset.lang}.`);
  });
});

document.querySelectorAll(".nav-item[data-section]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav-item[data-section]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    const target = document.querySelector(`#${button.dataset.section}Section`);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    if (window.innerWidth <= 760) document.querySelector(".sidebar").classList.remove("open");
  });
});

document.querySelectorAll("[data-section-target]").forEach((button) => button.addEventListener("click", () => {
  const target = document.querySelector(`#${button.dataset.sectionTarget}Section`);
  if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
}));

document.querySelector("#micButton").addEventListener("click", (event) => {
  const button = event.currentTarget;
  button.classList.toggle("recording");
  if (button.classList.contains("recording")) {
    showToast("Voice input demo active — speak your update.");
    window.setTimeout(() => {
      button.classList.remove("recording");
      document.querySelector("#businessInput").value = "Aaj cold drink ke 20 bottles bike, aur biscuits ka stock kam hai.";
      showToast("Voice update captured.");
    }, 1300);
  }
});

document.querySelector("#mobileMenu").addEventListener("click", () => document.querySelector(".sidebar").classList.toggle("open"));

renderInventory();
renderRecommendations();
