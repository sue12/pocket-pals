const storageKey = "pocket-pals-state";
const petInactivityWarningMs = 2 * 24 * 60 * 60 * 1000;
const petInactivityLimitMs = 4 * 24 * 60 * 60 * 1000;
const pageType = document.body.dataset.page || "saving";
const requestedPetSlot = Number(new URLSearchParams(window.location.search).get("slot"));
const activePetSlot = (pageType === "pet" || pageType === "saving") && Number.isInteger(requestedPetSlot) && requestedPetSlot >= 0 && requestedPetSlot <= 2 ? requestedPetSlot : 0;

const state = {
  name: "No name",
  pet: "rabbit",
  goal: "custom",
  goalName: "",
  target: 80,
  dueDate: "",
  note: "",
  saved: 0,
  rarity: "common",
  streak: 0,
  lastSavedAt: 0,
  lonely: false,
  dead: false,
  homeCards: [],
};

const petTypes = ["bear", "buffalo", "chick", "chicken", "cow", "crocodile", "dog", "duck", "elephant", "frog", "giraffe", "goat", "gorilla", "hippo", "horse", "monkey", "moose", "narwhal", "owl", "panda", "parrot", "penguin", "pig", "rabbit", "rhino", "sloth", "snake", "walrus", "whale", "zebra"];
const rarityTypes = [
  { key: "common", label: "Common" },
  { key: "uncommon", label: "Uncommon" },
  { key: "rare", label: "Rare" },
  { key: "epic", label: "Epic" },
  { key: "legendary", label: "Legendary" },
];
const petRarities = {
  rabbit: "common", chick: "common", chicken: "common", duck: "common", frog: "common", goat: "common", pig: "common", snake: "common",
  bear: "uncommon", buffalo: "uncommon", cow: "uncommon", crocodile: "uncommon", dog: "uncommon", horse: "uncommon", owl: "uncommon", sloth: "uncommon",
  crocodile: "rare", elephant: "rare", hippo: "rare", monkey: "rare", panda: "rare", parrot: "rare", penguin: "rare", walrus: "rare", zebra: "rare",
  giraffe: "epic", gorilla: "epic", moose: "epic", rhino: "epic",
  narwhal: "legendary", whale: "legendary",
};

function rarityInfo(value) {
  return rarityTypes.find((rarity) => rarity.key === value) || rarityTypes[0];
}

function rarityForPet(pet) {
  return petRarities[pet] || "common";
}

function rarityPercent(key) {
  const matchingPets = petTypes.filter((pet) => rarityForPet(pet) === key).length;
  return Math.round((matchingPets / petTypes.length) * 100);
}

function renderRarityOdds() {
  document.querySelectorAll("[data-rarity-odds]").forEach((oddsPanel) => {
    oddsPanel.querySelectorAll("[data-odds-key]").forEach((item) => {
      const percent = item.querySelector("[data-odds-percent]");
      if (percent) percent.textContent = `${rarityPercent(item.dataset.oddsKey)}%`;
    });
  });
}

function petSheetUrl(pet) {
  return 'url("assets/pocket-pals-pets.png")';
}

function petSpriteColumn(pet) {
  const safePet = petTypes.includes(pet) ? pet : "rabbit";
  return String(petTypes.indexOf(safePet));
}

function setPetSpriteSheet(element, pet) {
  if (!element) return;
  element.style.setProperty("--pet-sheet", petSheetUrl(pet));
  element.style.setProperty("--pet-column", petSpriteColumn(pet));
}

function getProgress(saved = state.saved) {
  return state.target ? Math.min(1, Math.max(0, saved / state.target)) : 0;
}

const petAgeLabels = ["Kid", "Teen", "Adult"];

function getPetAge(progress = getProgress()) {
  if (progress >= 0.75) return 2;
  if (progress >= 0.35) return 1;
  return 0;
}

function getPetSpriteRow(progress = getProgress()) {
  const age = getPetAge(progress);
  const powered = progress > 0 ? 1 : 0;
  return age * 2 + powered;
}

const goalForm = document.querySelector("#goalForm");
const goalModal = document.querySelector("#goalModal");
const closeGoalModalButton = document.querySelector("#closeGoalModal");
const buddyNameInput = document.querySelector("#buddyName");
const goalNameInput = document.querySelector("#goalName");
const goalAmountInput = document.querySelector("#goalAmount");
const goalDueDateInput = document.querySelector("#goalDueDate");
const goalNoteInput = document.querySelector("#goalNote");
const petIllustration = document.querySelector("#petIllustration");
const previewName = document.querySelector("#previewName");
const previewMood = document.querySelector("#previewMood");
const previewLevel = document.querySelector("#previewLevel");
const rarityText = document.querySelector("#rarityText");
const formError = document.querySelector("#formError");
const dashboard = document.querySelector("#dashboard");
const toast = document.querySelector("#toast");
const milestoneCelebration = document.querySelector("#milestoneCelebration");
const milestoneText = document.querySelector("#milestoneText");
const hatchCutscene = document.querySelector("#hatchCutscene");
const cutsceneEgg = document.querySelector("#cutsceneEgg");
const cutscenePet = document.querySelector("#cutscenePet");
const cutsceneTitle = document.querySelector("#cutsceneTitle");
const cutsceneHint = document.querySelector("#cutsceneHint");
const cutsceneRarity = document.querySelector("#cutsceneRarity");
let editingSlot = 0;
let pendingHatchSlot = 0;
let hatchStep = 0;
let lastFocusedElement = null;
let mainPetSnapshot = null;

function defaultHomeCard() {
  return { name: "No name", goalName: "", target: 0, dueDate: "", note: "", pet: "rabbit", rarity: "common", saved: 0, streak: 0, lastSavedAt: 0, lonely: false, dead: false, hatched: false };
}

function defaultMainPet() {
  return { name: "No name", pet: "rabbit", goal: "custom", goalName: "", target: 80, dueDate: "", note: "", saved: 0, rarity: "common", streak: 0, lastSavedAt: 0, lonely: false, dead: false };
}

function getMainPetSnapshot(record = state) {
  return {
    name: record.name,
    pet: record.pet,
    goal: record.goal,
    goalName: record.goalName,
    target: record.target,
    dueDate: record.dueDate,
    note: record.note,
    saved: record.saved,
    rarity: record.rarity,
    streak: record.streak,
    lastSavedAt: record.lastSavedAt,
    lonely: record.lonely,
    dead: record.dead,
  };
}

function hasCreatedGoal() {
  return Boolean(state.goalName && state.target > 0);
}

function getNextPetSlot() {
  if (!hasCreatedGoal()) return 0;
  const emptyIndex = state.homeCards.findIndex((card) => !card.hatched);
  return emptyIndex >= 0 ? emptyIndex + 1 : -1;
}

function resetPetSlot(slot) {
  const savedMainPet = mainPetSnapshot || getMainPetSnapshot();
  if (slot === 0) {
    const homeCards = state.homeCards;
    Object.assign(state, defaultMainPet());
    state.homeCards = homeCards;
  } else if (slot >= 1 && slot <= state.homeCards.length) {
    state.homeCards[slot - 1] = defaultHomeCard();
    Object.assign(state, savedMainPet);
  }
  mainPetSnapshot = getMainPetSnapshot(state);
  localStorage.setItem(storageKey, JSON.stringify({ ...mainPetSnapshot, homeCards: state.homeCards }));
}

function money(value) {
  return `$${Number(value).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

function todayString() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function persist() {
  if (activePetSlot > 0) {
    const currentCard = state.homeCards[activePetSlot - 1] || defaultHomeCard();
    state.homeCards[activePetSlot - 1] = {
      ...currentCard,
      name: state.name,
      goalName: state.goalName,
      target: state.target,
      dueDate: state.dueDate,
      note: state.note,
      pet: state.pet,
      rarity: state.rarity,
      saved: state.saved,
      streak: state.streak,
      lastSavedAt: state.lastSavedAt,
      lonely: state.lonely,
      dead: state.dead,
      hatched: true,
    };
  }
  if (activePetSlot === 0) mainPetSnapshot = getMainPetSnapshot(state);
  const savedState = activePetSlot > 0
    ? { ...mainPetSnapshot, homeCards: state.homeCards }
    : state;
  localStorage.setItem(storageKey, JSON.stringify(savedState));
}

function loadState() {
  try {
    const savedState = JSON.parse(localStorage.getItem(storageKey));
    if (savedState && typeof savedState === "object") Object.assign(state, savedState);
  } catch (error) {
    localStorage.removeItem(storageKey);
  }
  state.target = Math.max(1, Number(state.target) || 80);
  state.saved = Math.min(state.target, Math.max(0, Number(state.saved) || 0));
  state.streak = Math.max(0, Number(state.streak) || 0);
  state.dueDate = typeof state.dueDate === "string" ? state.dueDate : "";
  state.note = typeof state.note === "string" ? state.note : "";
  state.name = typeof state.name === "string" && state.name.trim() ? state.name.trim() : "No name";
  state.pet = petTypes.includes(state.pet) ? state.pet : "rabbit";
  state.rarity = rarityForPet(state.pet);
  state.lastSavedAt = Number(state.lastSavedAt) || Date.now();
  state.lonely = Boolean(state.lonely);
  state.dead = Boolean(state.dead);
  const savedCards = Array.isArray(state.homeCards) ? state.homeCards : [];
  state.homeCards = [0, 1].map((index) => {
    const card = { ...defaultHomeCard(), ...(savedCards[index] || {}) };
    card.name = typeof card.name === "string" && card.name.trim() ? card.name.trim() : "No name";
    card.goalName = typeof card.goalName === "string" ? card.goalName : "";
    card.note = typeof card.note === "string" ? card.note : "";
    card.target = Math.max(0, Number(card.target) || 0);
    card.saved = Math.min(card.target || 0, Math.max(0, Number(card.saved) || 0));
    card.streak = Math.max(0, Number(card.streak) || 0);
    card.lastSavedAt = Number(card.lastSavedAt) || 0;
    card.lonely = Boolean(card.lonely);
    card.dead = Boolean(card.dead);
    card.pet = petTypes.includes(card.pet) ? card.pet : "rabbit";
    card.rarity = rarityForPet(card.pet);
    card.hatched = Boolean(card.hatched);
    return card;
  });
  mainPetSnapshot = getMainPetSnapshot(state);
  if (activePetSlot > 0) {
    const selectedCard = state.homeCards[activePetSlot - 1];
    if (selectedCard?.hatched) Object.assign(state, selectedCard);
  }
}

function updateLifeRecord(record) {
  if (!record || record.dead || !record.lastSavedAt) return false;
  const inactiveFor = Date.now() - record.lastSavedAt;
  const shouldBeLonely = inactiveFor >= petInactivityWarningMs;
  if (inactiveFor >= petInactivityLimitMs) {
    record.dead = true;
    record.lonely = false;
    return true;
  }
  if (record.lonely !== shouldBeLonely) {
    record.lonely = shouldBeLonely;
    return true;
  }
  return false;
}

function updatePetLife() {
  const activePetHasGoal = activePetSlot > 0 ? Boolean(state.homeCards[activePetSlot - 1]?.hatched) : Boolean(state.goalName);
  if (!activePetHasGoal || state.dead || !state.lastSavedAt) return false;
  const changed = updateLifeRecord(state);
  if (changed) persist();
  return changed;
}

function updateHomeCardLifecycles() {
  let changed = false;
  state.homeCards.forEach((card) => {
    if (!card.hatched) return;
    const wasDead = card.dead;
    const wasLonely = card.lonely;
    if (!updateLifeRecord(card)) return;
    changed = true;
    if (!wasDead && card.dead) triggerMoment("life-ending", 1800);
    else if (!wasLonely && card.lonely) triggerMoment("life-warning", 1400);
  });
  if (changed) persist();
  return changed;
}

function formatDueDate(value) {
  if (!value) return "No due date";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  const today = new Date(`${todayString()}T00:00:00`);
  const days = Math.round((date - today) / 86400000);
  if (days < 0) return `Overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"}`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `${days} days left`;
}

function renderPet() {
  if (!petIllustration) return;
  const rarity = rarityInfo(state.rarity);
  if (rarityText) {
    rarityText.textContent = `${rarity.label} rarity`;
    rarityText.className = `rarity-badge rarity-${rarity.key}`;
  }
  const petStage = document.querySelector("#petStage");
  const waitingToHatch = petStage?.classList.contains("pre-hatch");
  if (waitingToHatch) {
    petIllustration.setAttribute("aria-label", "Your Pocket Pal is waiting to hatch");
    if (previewName) previewName.textContent = "???";
    if (previewLevel) previewLevel.textContent = "Egg";
    if (previewMood) previewMood.textContent = "Waiting for your first goal";
    return;
  }
  const previewSaved = pageType === "goal" && !hasCreatedGoal() ? 0 : state.saved;
  const progress = getProgress(previewSaved);
  const petAge = getPetAge(progress);
  const spriteRow = getPetSpriteRow(progress);
  petIllustration.classList.toggle("is-dead", state.dead);
  petIllustration.classList.remove("age-kid", "age-teen", "age-adult");
  petIllustration.classList.add(`age-${petAgeLabels[petAge].toLowerCase()}`);
  setPetSpriteSheet(petIllustration, state.pet);
  petIllustration.style.setProperty("--sprite-y", `${-spriteRow * 192}px`);
  petIllustration.style.setProperty("--sprite-filter", "none");
  petIllustration.setAttribute("aria-label", `${state.name === "No name" ? "Unnamed" : state.name} ${state.pet} preview`);
  if (state.dead) {
    if (previewMood) previewMood.textContent = "This buddy has passed away";
    if (previewLevel) previewLevel.textContent = "Gone";
    return;
  }
  if (previewName) previewName.textContent = state.name;
  if (previewLevel) previewLevel.textContent = petAgeLabels[petAge];
  if (!previewMood) return;
  if (progress >= 1) previewMood.textContent = "Goal complete — you did it!";
  else if (state.lonely) previewMood.textContent = "Feeling lonely — save a little to cheer me up";
  else if (progress >= .75) previewMood.textContent = "Almost there, looking strong";
  else if (progress >= .35) previewMood.textContent = "Feeling stronger every day";
  else if (progress > 0) previewMood.textContent = "A happy little start";
  else previewMood.textContent = "Ready for a new adventure";
}

function hydrateGoalForm() {
  if (!goalForm) return;
  const source = editingSlot === 0 ? state : state.homeCards[editingSlot - 1];
  const hasExistingGoal = editingSlot === 0 ? hasCreatedGoal() : Boolean(source?.hatched);
  buddyNameInput.value = hasExistingGoal && source.name !== "No name" ? source.name : "";
  goalNameInput.value = hasExistingGoal ? source.goalName : "";
  goalAmountInput.value = hasExistingGoal ? source.target : "";
  goalDueDateInput.value = hasExistingGoal ? source.dueDate : "";
  goalNoteInput.value = hasExistingGoal ? source.note : "";
  goalDueDateInput.min = todayString();
}

function openGoalModal(slot = 0) {
  if (!goalModal) return;
  if (goalModal.hidden) lastFocusedElement = document.activeElement;
  editingSlot = Number(slot) || 0;
  goalModal.hidden = false;
  document.body.classList.add("modal-open");
  hydrateGoalForm();
  buddyNameInput?.focus();
}

function closeGoalModal() {
  if (goalModal) goalModal.hidden = true;
  document.body.classList.remove("modal-open");
  document.body.classList.remove("hatch-open");
  editingSlot = 0;
  if (lastFocusedElement && typeof lastFocusedElement.focus === "function") lastFocusedElement.focus();
  lastFocusedElement = null;
}

function handleModalKeydown(event) {
  if (!goalModal || goalModal.hidden || document.body.classList.contains("hatch-open")) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeGoalModal();
    return;
  }
  if (event.key !== "Tab") return;
  const focusable = [...goalModal.querySelectorAll("a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])")];
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!goalModal.contains(document.activeElement)) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function setHatchStep(step) {
  hatchStep = Math.max(0, Math.min(4, step));
  if (!cutsceneEgg) return;
  if (hatchCutscene) {
    hatchCutscene.dataset.step = String(hatchStep);
    hatchCutscene.classList.remove("text-shift");
    void hatchCutscene.offsetWidth;
    hatchCutscene.classList.add("text-shift");
  }
  if (hatchStep > 0 && hatchCutscene) {
    hatchCutscene.classList.remove("is-impact");
    cutsceneEgg.classList.remove("is-impact");
    void hatchCutscene.offsetWidth;
    hatchCutscene.classList.add("is-impact");
    cutsceneEgg.classList.add("is-impact");
    window.setTimeout(() => {
      hatchCutscene.classList.remove("is-impact");
      cutsceneEgg.classList.remove("is-impact");
    }, 420);
  }
  cutsceneEgg.style.setProperty("--hatch-frame", String(Math.min(hatchStep, 3)));
  cutsceneEgg.classList.toggle("is-open", hatchStep >= 4);
  cutsceneEgg.disabled = hatchStep >= 4;
  if (cutscenePet) cutscenePet.classList.toggle("is-revealed", hatchStep >= 4);
  const hatchTitles = ["Something is stirring...", "A heartbeat.", "The shell is cracking!", "One final push...", "Meet your new buddy!"];
  const hatchHints = ["The shell feels warm. Click to listen.", "Something inside heard you.", "The reveal is getting closer.", "This is the moment.", "Your buddy is ready to grow."];
  if (cutsceneTitle) cutsceneTitle.textContent = hatchTitles[hatchStep];
  if (cutsceneHint) cutsceneHint.textContent = hatchHints[hatchStep];
  if (cutsceneRarity) cutsceneRarity.hidden = hatchStep < 4;
}

function finishHatchCutscene(slot) {
  if (!hatchCutscene) return;
  hatchCutscene.classList.remove("is-playing");
  hatchCutscene.hidden = true;
  closeGoalModal();
  if (slot === 0) {
    window.location.href = "index.html?created=1";
    return;
  }
  renderHome();
  flashToast("Your Home card was updated! ♡");
}

function updateDashboard() {
  if (!dashboard) return;
  updatePetLife();
  const progress = getProgress();
  const percent = Math.round(progress * 100);
  const setText = (selector, value) => { const element = document.querySelector(selector); if (element) element.textContent = value; };
  setText("#dashboardTitle", state.dead ? "Your buddy has passed away." : state.lonely ? "Your buddy feels lonely." : state.name === "No name" ? "Your buddy is on a roll." : `${state.name} is on a roll.`);
  setText("#dashboardGoal", state.goalName);
  setText("#goalAmount", money(state.target));
  setText("#savedAmount", money(state.saved));
  setText("#progressPercent", `${percent}% happy`);
  setText("#remainingAmount", progress >= 1 ? "Goal complete!" : `${money(state.target - state.saved)} to go`);
  setText("#dueDateText", formatDueDate(state.dueDate));
  setText("#goalNoteText", state.note ? `“${state.note}”` : "");
  setText("#streakText", `${state.streak} day${state.streak === 1 ? "" : "s"} streak`);
  setText("#lifeText", state.dead ? "This buddy is gone. Make a new goal to hatch another one." : state.lonely ? "Your buddy feels lonely. Save soon — there is a grace period before they can pass away." : "Save at least once every 2 days to keep your buddy happy.");
  const progressBar = document.querySelector("#progressBar");
  if (progressBar) progressBar.style.width = `${percent}%`;
  const progressTrack = document.querySelector(".progress-track");
  if (progressTrack) {
    progressTrack.setAttribute("aria-valuenow", String(percent));
    progressTrack.setAttribute("aria-valuetext", `${percent}% happy`);
  }
  document.querySelectorAll(".quick-save-button, #customSaveButton, #customSaveAmount, #moneyAction").forEach((control) => { control.disabled = state.dead; });
  const goalIcon = document.querySelector("#dashboardGoalIcon .goal-sprite");
  if (goalIcon) goalIcon.className = `goal-sprite goal-${state.goal in { skateboard: 1, headphones: 1, gift: 1 } ? state.goal : "custom"}`;
}

function flashToast(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove("is-dramatic");
  void toast.offsetWidth;
  toast.classList.add("is-dramatic");
  toast.classList.add("show");
  window.clearTimeout(flashToast.timer);
  flashToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2700);
}

function triggerMoment(className, duration = 1100) {
  document.body.classList.remove(className);
  void document.body.offsetWidth;
  document.body.classList.add(className);
  window.setTimeout(() => document.body.classList.remove(className), duration);
}

function showMilestone(message) {
  if (!milestoneCelebration) return;
  if (milestoneText) milestoneText.textContent = message;
  milestoneCelebration.hidden = false;
  milestoneCelebration.classList.remove("is-celebrating");
  void milestoneCelebration.offsetWidth;
  milestoneCelebration.classList.add("is-celebrating");
  triggerMoment("milestone-mode", 3200);
  window.clearTimeout(showMilestone.timer);
  showMilestone.timer = window.setTimeout(() => {
    milestoneCelebration.hidden = true;
    milestoneCelebration.classList.remove("is-celebrating");
  }, 3200);
}

function renderLegacyHomeCards() {
  document.querySelectorAll("[data-slot]").forEach((card) => {
    const slot = Number(card.dataset.slot);
    const data = state.homeCards[slot - 1] || defaultHomeCard();
    const sprite = card.querySelector(".tama-card-pet");
    const name = card.querySelector("[data-card-name]");
    const status = card.querySelector("[data-card-status]");
    const description = card.querySelector("[data-card-description]");
    const rarityBadge = card.querySelector("[data-card-rarity]");
    if (!sprite || !name || !status || !description) return;
    name.textContent = data.name || "No name";
    if (!data.hatched) {
      card.setAttribute("data-open-goal", "");
      card.removeAttribute("data-open-pet");
      sprite.className = "tama-card-pet egg-pet egg-yellow";
      sprite.style.removeProperty("--pet-sheet");
      sprite.style.removeProperty("--home-pet-row");
      status.className = "tama-status egg-status";
      status.textContent = "Still an egg";
      description.textContent = "Save more to hatch another buddy.";
      if (rarityBadge) {
        rarityBadge.className = "rarity-badge rarity-hidden";
        rarityBadge.textContent = "Rarity unknown";
      }
      return;
    }
    card.removeAttribute("data-open-goal");
    card.setAttribute("data-open-pet", String(slot));
    const cardProgress = data.target ? Math.min(1, Math.max(0, data.saved / data.target)) : 0;
    const cardAge = getPetAge(cardProgress);
    sprite.className = `tama-card-pet age-${petAgeLabels[cardAge].toLowerCase()}${data.dead ? " dead" : ""}`;
    setPetSpriteSheet(sprite, data.pet);
    sprite.style.setProperty("--home-pet-row", String(getPetSpriteRow(cardProgress)));
    status.className = data.dead ? "tama-status dead-status" : data.lonely ? "tama-status lonely-status" : "tama-status growing";
    status.textContent = data.dead ? "Passed away" : data.lonely ? "Lonely" : "Hatched!";
    description.textContent = data.dead ? "No savings were added in time." : data.lonely ? "Your buddy misses you." : data.goalName ? `Saving toward ${data.goalName}.` : "This buddy is ready to grow.";
    if (rarityBadge) {
      const rarity = rarityInfo(data.rarity);
      rarityBadge.className = `rarity-badge rarity-${rarity.key}`;
      rarityBadge.textContent = `${rarity.label} rarity`;
    }
  });
}

function renderLegacyHome() {
  if (pageType !== "home") return;
  const activeCard = document.querySelector("#activeTamaCard");
  const activeSprite = document.querySelector("#activeTamaSprite");
  const activeName = document.querySelector("#activeTamaName");
  const activeStatus = document.querySelector("#activeTamaStatus");
  const activeDescription = document.querySelector("#activeTamaDescription");
  if (!activeCard || !activeSprite || !activeName || !activeStatus || !activeDescription) return;
  renderLegacyHomeCards();
  if (!hasCreatedGoal()) {
    activeCard.href = "#";
    activeCard.setAttribute("data-open-goal", "");
    activeSprite.className = "tama-card-pet egg-pet egg-yellow";
    activeSprite.style.removeProperty("--pet-sheet");
    activeSprite.style.removeProperty("--home-pet-row");
    activeSprite.setAttribute("aria-label", "No name egg");
    activeName.textContent = "No name";
    activeStatus.className = "tama-status egg-status";
    activeStatus.textContent = "Still an egg";
    activeDescription.textContent = "Save more to hatch another buddy.";
    const activeRarity = document.querySelector("#activeTamaRarity");
    if (activeRarity) {
      activeRarity.className = "rarity-badge rarity-hidden";
      activeRarity.textContent = "Rarity unknown";
    }
    return;
  }
  const progress = getProgress();
  const petAge = getPetAge(progress);
  const spriteRow = getPetSpriteRow(progress);
  activeCard.removeAttribute("data-open-goal");
  activeCard.href = "pet.html?slot=0";
  if (state.dead) {
    activeCard.href = "pet.html?slot=0";
    activeSprite.className = `tama-card-pet age-${petAgeLabels[petAge].toLowerCase()} dead`;
    setPetSpriteSheet(activeSprite, state.pet);
    activeSprite.style.setProperty("--home-pet-row", spriteRow);
    activeSprite.setAttribute("aria-label", `${state.name} buddy passed away`);
    activeName.textContent = state.name;
    activeStatus.className = "tama-status dead-status";
    activeStatus.textContent = "Passed away";
    activeDescription.textContent = "No savings were added in time.";
    const activeRarity = document.querySelector("#activeTamaRarity");
    if (activeRarity) {
      const rarity = rarityInfo(state.rarity);
      activeRarity.className = `rarity-badge rarity-${rarity.key}`;
      activeRarity.textContent = `${rarity.label} rarity`;
    }
    return;
  }
  activeSprite.className = `tama-card-pet age-${petAgeLabels[petAge].toLowerCase()}${progress > 0 ? " powered" : ""}`;
  setPetSpriteSheet(activeSprite, state.pet);
  activeSprite.style.setProperty("--home-pet-row", spriteRow);
  activeSprite.setAttribute("aria-label", `${state.name} ${state.pet}`);
  activeName.textContent = state.name;
  activeStatus.textContent = state.dead ? "Passed away" : state.lonely ? "Lonely" : progress >= 1 ? "Complete" : petAgeLabels[petAge];
  activeStatus.className = state.dead ? "tama-status dead-status" : state.lonely ? "tama-status lonely-status" : `tama-status ${progress >= 1 ? "complete-status" : "growing"}`;
  activeDescription.textContent = state.dead ? "No savings were added in time." : state.lonely ? "Your buddy misses you." : progress >= 1 ? "Your buddy helped you reach your goal!" : `Your ${petAgeLabels[petAge].toLowerCase()} ${state.pet} is growing.`;
  const activeRarity = document.querySelector("#activeTamaRarity");
  if (activeRarity) {
    const rarity = rarityInfo(state.rarity);
    activeRarity.className = `rarity-badge rarity-${rarity.key}`;
    activeRarity.textContent = `${rarity.label} rarity`;
  }
}

function getHomePetRecord(slot) {
  return slot === 0 ? state : state.homeCards[slot - 1] || defaultHomeCard();
}

function renderPetCards() {
  document.querySelectorAll("[data-pet-card]").forEach((card) => {
    const slot = Number(card.dataset.slot);
    const data = getHomePetRecord(slot);
    const hasGoal = slot === 0 ? hasCreatedGoal() : Boolean(data.hatched);
    const sprite = card.querySelector("[data-pet-sprite]");
    const name = card.querySelector("[data-pet-name]");
    const status = card.querySelector("[data-pet-status]");
    const rarityBadge = card.querySelector("[data-pet-rarity]");
    const description = card.querySelector("[data-pet-description]");
    const goal = card.querySelector("[data-pet-goal]");
    const saved = card.querySelector("[data-pet-saved]");
    const progressBar = card.querySelector("[data-pet-progress] span");
    const progressTrack = card.querySelector("[data-pet-progress]");
    if (!sprite || !name || !status || !rarityBadge || !description || !goal || !saved || !progressBar || !progressTrack) return;

    if (!hasGoal) {
      card.classList.add("is-empty");
      card.classList.remove("is-complete", "is-lonely", "is-dead");
      card.setAttribute("data-open-goal", "");
      card.removeAttribute("data-open-pet");
      card.setAttribute("aria-label", "Hatch another buddy");
      sprite.className = "tama-card-pet egg-pet egg-yellow";
      sprite.style.removeProperty("--pet-sheet");
      sprite.style.removeProperty("--home-pet-row");
      sprite.setAttribute("aria-label", "No name egg");
      name.textContent = "No name";
      status.className = "tama-status waiting-status";
      status.textContent = "Still an egg";
      rarityBadge.className = "rarity-badge rarity-hidden";
      rarityBadge.textContent = "Rarity unknown";
      description.textContent = "Save more to hatch another buddy.";
      goal.textContent = "Your next goal";
      saved.textContent = "$0 of $0 saved";
      progressBar.style.width = "0%";
      progressTrack.setAttribute("aria-valuenow", "0");
      progressTrack.setAttribute("aria-valuetext", "0% happy");
      return;
    }

    card.removeAttribute("data-open-goal");
    card.setAttribute("data-open-pet", String(slot));
    card.classList.remove("is-empty", "is-complete", "is-lonely", "is-dead");
    const progress = data.target ? Math.min(1, Math.max(0, data.saved / data.target)) : 0;
    card.classList.toggle("is-complete", progress >= 1);
    card.classList.toggle("is-lonely", Boolean(data.lonely));
    card.classList.toggle("is-dead", Boolean(data.dead));
    const petAge = getPetAge(progress);
    const rarity = rarityInfo(data.rarity);
    sprite.className = `tama-card-pet age-${petAgeLabels[petAge].toLowerCase()}${data.dead ? " dead" : ""}`;
    setPetSpriteSheet(sprite, data.pet);
    sprite.style.setProperty("--home-pet-row", String(getPetSpriteRow(progress)));
    sprite.setAttribute("aria-label", `${data.name} ${data.pet}`);
    card.setAttribute("aria-label", `Open ${data.name} ${data.pet}`);
    name.textContent = data.name || "No name";
    status.className = data.dead ? "tama-status dead-status" : data.lonely ? "tama-status lonely-status" : "tama-status growing";
    status.textContent = data.dead ? "Passed away" : data.lonely ? "Lonely" : progress >= 1 ? "Complete" : petAgeLabels[petAge];
    rarityBadge.className = `rarity-badge rarity-${rarity.key}`;
    rarityBadge.textContent = `${rarity.label} rarity`;
    description.textContent = data.dead ? "No savings were added in time." : data.lonely ? "Your buddy misses you." : data.goalName ? `Saving toward ${data.goalName}.` : "This buddy is ready to grow.";
    goal.textContent = data.goalName || "Your next goal";
    saved.textContent = `${money(data.saved)} of ${money(data.target)} saved`;
    progressBar.style.width = `${Math.round(progress * 100)}%`;
    progressTrack.setAttribute("aria-valuenow", String(Math.round(progress * 100)));
    progressTrack.setAttribute("aria-valuetext", `${Math.round(progress * 100)}% happy`);
  });
}

function renderHome() {
  if (pageType === "home") renderPetCards();
}

function changeSavings(amount, direction = "add") {
  updatePetLife();
  if (state.dead) { flashToast("This buddy has passed away. Make a new goal to hatch another one."); return; }
  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) { flashToast(direction === "remove" ? "Enter an amount to take out first ✦" : "Try adding a little amount first ✦"); return; }
  if (direction === "remove" && parsedAmount > state.saved) { flashToast(`You only have ${money(state.saved)} saved to take out.`); return; }
  const previousProgress = getProgress();
  const wasComplete = state.saved >= state.target;
  const signedAmount = direction === "remove" ? -parsedAmount : parsedAmount;
  state.saved = Math.min(state.target, Math.max(0, Math.round((state.saved + signedAmount) * 100) / 100));
  if (direction === "add") {
    state.lastSavedAt = Date.now();
    state.lonely = false;
    if (!wasComplete) state.streak += 1;
  }
  persist();
  updateDashboard();
  renderPet();
  if (direction === "remove") {
    triggerMoment("money-removal", 900);
    flashToast(`You took out ${money(parsedAmount)}. Your savings are now ${money(state.saved)}.`);
    return;
  }
  const newProgress = getProgress();
  const milestones = [0.25, 0.5, 0.75, 1];
  const crossedMilestones = milestones.filter((milestone) => previousProgress < milestone && newProgress >= milestone);
  const latestMilestone = crossedMilestones[crossedMilestones.length - 1];
  if (petIllustration) {
    petIllustration.classList.remove("is-boosted");
    void petIllustration.offsetWidth;
    petIllustration.classList.add("is-boosted");
    window.setTimeout(() => petIllustration.classList.remove("is-boosted"), 750);
  }
  if (dashboard) {
    dashboard.classList.remove("is-saving");
    void dashboard.offsetWidth;
    dashboard.classList.add("is-saving");
    window.setTimeout(() => dashboard.classList.remove("is-saving"), 1100);
  }
  triggerMoment("save-impact", 1100);
  if (latestMilestone) {
    const milestonePercent = Math.round(latestMilestone * 100);
    showMilestone(milestonePercent === 100 ? "Goal complete — your buddy is glowing!" : `${milestonePercent}% milestone reached!`);
    flashToast(`${milestonePercent}% happy — keep going! ✦`);
  } else {
    flashToast(state.saved >= state.target ? "Your buddy is feeling super strong! ✦" : `Your buddy got a little boost! +${money(parsedAmount)}`);
  }
}

function getSavingsDirection() {
  return document.querySelector("#moneyAction")?.value === "remove" ? "remove" : "add";
}

function syncSavingsControls() {
  const direction = getSavingsDirection();
  const isRemoving = direction === "remove";
  document.querySelectorAll(".quick-save-button").forEach((button) => {
    button.textContent = `${isRemoving ? "−" : "+"}${money(button.dataset.save)}`;
    button.classList.toggle("remove-button", isRemoving);
  });
  const customAmount = document.querySelector("#customSaveAmount");
  const customButton = document.querySelector("#customSaveButton");
  if (customAmount) customAmount.setAttribute("aria-label", isRemoving ? "Other amount to take out" : "Other amount to add");
  if (customButton) {
    customButton.textContent = isRemoving ? "Take out" : "Add";
    customButton.setAttribute("aria-label", isRemoving ? "Take out other saved amount" : "Add other saved amount");
  }
  const actionGroup = document.querySelector(".money-action-group");
  if (actionGroup) actionGroup.classList.toggle("remove-money-group", isRemoving);
}

function initHomePage() {
  if (pageType !== "home") return;
  renderHome();
  document.addEventListener("click", (event) => {
    const petTrigger = event.target.closest("[data-open-pet]");
    if (petTrigger) {
      event.preventDefault();
      window.location.href = `pet.html?slot=${petTrigger.dataset.openPet}`;
      return;
    }
    const trigger = event.target.closest("[data-open-goal]");
    if (!trigger) return;
    event.preventDefault();
    const explicitSlot = trigger.dataset.slot;
    const slot = explicitSlot === undefined ? getNextPetSlot() : Number(explicitSlot);
    if (slot < 0) {
      flashToast("All three pet slots are full.");
      return;
    }
    openGoalModal(slot);
  });
  closeGoalModalButton?.addEventListener("click", closeGoalModal);
  goalModal?.addEventListener("click", (event) => { if (event.target === goalModal) closeGoalModal(); });
  document.addEventListener("keydown", handleModalKeydown);
  window.addEventListener("pageshow", () => { loadState(); renderHome(); });
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey) { loadState(); renderHome(); }
  });
  if (new URLSearchParams(window.location.search).get("created") === "1") {
    flashToast("Your buddy hatched and is ready to grow! ♡");
    window.history.replaceState({}, "", "index.html");
  }
  const editParam = new URLSearchParams(window.location.search).get("edit");
  const editSlot = Number(editParam);
  if (editParam !== null && Number.isInteger(editSlot) && editSlot >= 0 && editSlot <= 2) window.setTimeout(() => openGoalModal(editSlot), 0);
}

function initGoalPage() {
  if (!goalForm) return;
  hydrateGoalForm();
  cutsceneEgg?.addEventListener("click", () => {
    if (!hatchCutscene?.classList.contains("is-playing")) return;
    setHatchStep(hatchStep + 1);
    if (hatchStep >= 4) window.setTimeout(() => finishHatchCutscene(pendingHatchSlot), 900);
  });
  goalForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const buddyName = buddyNameInput.value.trim();
    const goalName = goalNameInput.value.trim();
    const target = Number(goalAmountInput.value);
    const dueDate = goalDueDateInput.value;
    const today = todayString();
    if (!buddyName) { formError.textContent = "Give your buddy a name first."; buddyNameInput.focus(); return; }
    if (!goalName) { formError.textContent = "Give your goal a name first."; goalNameInput.focus(); return; }
    if (!Number.isFinite(target) || target < 1) { formError.textContent = "Add a goal amount of at least $1."; goalAmountInput.focus(); return; }
    if (!dueDate || dueDate < today) { formError.textContent = "Choose a due date from today onward."; goalDueDateInput.focus(); return; }

    const existingGoal = editingSlot === 0 ? hasCreatedGoal() : Boolean(state.homeCards[editingSlot - 1]?.hatched);
    const newPet = petTypes[Math.floor(Math.random() * petTypes.length)];
    const newRarity = rarityForPet(newPet);
    if (editingSlot === 0) {
      state.name = buddyName;
      state.goal = "custom";
      state.goalName = goalName;
      state.target = target;
      state.dueDate = dueDate;
      state.note = goalNoteInput.value.trim();
      if (!existingGoal) {
        state.saved = 0;
        state.streak = 0;
        state.pet = newPet;
        state.rarity = newRarity;
        state.lastSavedAt = Date.now();
        state.dead = false;
      }
    } else {
      const previousCard = state.homeCards[editingSlot - 1] || defaultHomeCard();
      state.homeCards[editingSlot - 1] = {
        ...previousCard,
        name: buddyName,
        goalName,
        target,
        dueDate,
        note: goalNoteInput.value.trim(),
        pet: existingGoal ? previousCard.pet : newPet,
        rarity: existingGoal ? rarityForPet(previousCard.pet) : newRarity,
        saved: existingGoal ? previousCard.saved : 0,
        streak: existingGoal ? previousCard.streak : 0,
        lastSavedAt: existingGoal ? previousCard.lastSavedAt : Date.now(),
        dead: existingGoal ? previousCard.dead : false,
        hatched: true,
      };
    }
    formError.textContent = "";
    persist();

    if (existingGoal) {
      const savedEditingSlot = editingSlot;
      closeGoalModal();
      if (pageType === "home") {
        renderHome();
        flashToast("Your buddy details were updated! ♡");
      } else {
        window.location.href = `pet.html?slot=${savedEditingSlot}`;
      }
      return;
    }

    const petStage = document.querySelector("#petStage");
    pendingHatchSlot = editingSlot;
    const submitButton = goalForm.querySelector("button[type='submit']");
    const submitLabel = submitButton?.querySelector(".submit-label");
    if (petStage) {
      petStage.classList.remove("pre-hatch");
      petStage.classList.add("hatching");
    }
    renderPet();
    if (submitButton) submitButton.disabled = true;
    if (submitLabel) submitLabel.textContent = "Hatching…";
    previewMood.textContent = "Your pal is hatching…";
    goalForm.setAttribute("aria-busy", "true");
    if (hatchCutscene) {
      if (cutscenePet) setPetSpriteSheet(cutscenePet, newPet);
      if (cutsceneRarity) {
        const rarity = rarityInfo(newRarity);
        cutsceneRarity.textContent = `${rarity.label} rarity revealed`;
        cutsceneRarity.className = `rarity-badge rarity-${rarity.key}`;
      }
      hatchCutscene.dataset.rarity = newRarity;
      hatchCutscene.classList.remove("is-playing");
      setHatchStep(0);
      document.body.classList.add("hatch-open");
      hatchCutscene.hidden = false;
      window.requestAnimationFrame(() => hatchCutscene.classList.add("is-playing"));
    }
  });
}

function initSavingPage() {
  if (!dashboard) return;
  if (activePetSlot > 0 && !state.homeCards[activePetSlot - 1]?.hatched) {
    window.location.replace("index.html");
    return;
  }
  if (activePetSlot === 0 && !hasCreatedGoal()) {
    window.location.replace("index.html");
    return;
  }
  const editGoalLink = document.querySelector("#editGoalLink");
  if (editGoalLink) editGoalLink.href = `index.html?edit=${activePetSlot}`;
  updateDashboard();
  const moneyAction = document.querySelector("#moneyAction");
  document.querySelectorAll(".quick-save-button").forEach((button) => button.addEventListener("click", () => changeSavings(button.dataset.save, getSavingsDirection())));
  if (moneyAction) moneyAction.addEventListener("change", syncSavingsControls);
  const customSaveButton = document.querySelector("#customSaveButton");
  const customSaveAmount = document.querySelector("#customSaveAmount");
  if (customSaveButton && customSaveAmount) {
    customSaveButton.addEventListener("click", () => { changeSavings(customSaveAmount.value, getSavingsDirection()); customSaveAmount.value = ""; });
    customSaveAmount.addEventListener("keydown", (event) => { if (event.key === "Enter") customSaveButton.click(); });
  }
  syncSavingsControls();
  const resetButton = document.querySelector("#resetButton");
  if (resetButton) resetButton.addEventListener("click", () => {
    resetPetSlot(activePetSlot);
    window.location.href = "index.html";
  });
  if (activePetSlot === 0 && new URLSearchParams(window.location.search).get("created") === "1") {
    flashToast("Your buddy is ready to grow with you! ♡");
    window.history.replaceState({}, "", "savings.html");
  }
}

loadState();
renderRarityOdds();
updatePetLife();
if (pageType === "home") updateHomeCardLifecycles();
initHomePage();
initGoalPage();
initSavingPage();
renderPet();
window.setInterval(() => {
  const wasDead = state.dead;
  const wasLonely = state.lonely;
  const homeCardsChanged = pageType === "home" ? updateHomeCardLifecycles() : false;
  updatePetLife();
  if (!wasDead && state.dead) {
    triggerMoment("life-ending", 1800);
    renderHome();
    updateDashboard();
    renderPet();
    flashToast("Your buddy has passed away from inactivity.");
  } else if (!wasLonely && state.lonely) {
    triggerMoment("life-warning", 1400);
    renderHome();
    updateDashboard();
    renderPet();
    flashToast("Your buddy feels lonely. You still have time to help.");
  } else if (homeCardsChanged) {
    renderHome();
  }
}, 60 * 1000);
