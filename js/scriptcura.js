const HEAL_DURATION_SEC = 10;
const HEAL_MAX_SOUL = 100;

const HEAL_THRESHOLDS = {
  oneMask: 28,
  twoMasks: 56,
  threeMasks: 83,
  allMasks: 98
};

const HEAL_BASE_GAIN_PER_PRESS = 3.05;
const HEAL_BASE_DECAY_PER_SEC = 17.2;
const HEAL_DECAY_ACCEL_PER_SEC = 3.0;

const HEAL_CHARMS = [
  {
    id: "foco_rapido",
    label: "Foco Rápido",
    gainMultiplier: 1.24,
    decayMultiplier: 0.84
  },
  {
    id: "foco_profundo",
    label: "Foco Profundo",
    gainMultiplier: 1.18,
    decayMultiplier: 0.72
  }
];

const btnHealReturn = document.getElementById("btn-heal-return");
const healGameViewEl = document.getElementById("heal-game-view");
const healDialogueViewEl = document.getElementById("heal-dialogue-view");
const healDialogueTextEl = document.getElementById("heal-dialogue-text");
const healTimerEl = document.getElementById("heal-timer");
const healSoulFillEl = document.getElementById("heal-soul-fill");
const healSoulPctEl = document.getElementById("heal-soul-pct");
const healTierLabelEl = document.getElementById("heal-tier-label");
const healStatusEl = document.getElementById("heal-status");
const healCharmsListEl = document.getElementById("heal-charms-list");
const healCharmsNoteEl = document.getElementById("heal-charms-note");

let healStage = "game";
let healSoul = 0;
let healRemainingSec = HEAL_DURATION_SEC;
let healActiveRun = false;
let healFinished = false;
let healIdleSeconds = 0;
let healRafId = null;
let healLastFrameTime = null;
let healDialogueTimer = null;
let healDialogueLockedUntilMs = 0;
let healLastMasksText = "0";

function isHealScreenActive() {
  if (typeof activeScreen !== "undefined") {
    return activeScreen === "heal";
  }
  const healSection = document.getElementById("heal-screen");
  return Boolean(healSection && healSection.classList.contains("is-active"));
}

function clearHealDialogueTimer() {
  if (healDialogueTimer !== null) {
    clearTimeout(healDialogueTimer);
    healDialogueTimer = null;
  }
}

function syncHealStage() {
  if (healGameViewEl) {
    healGameViewEl.classList.toggle("is-hidden", healStage !== "game");
    healGameViewEl.style.display = healStage === "game" ? "grid" : "none";
  }
  if (healDialogueViewEl) {
    healDialogueViewEl.classList.toggle("is-hidden", healStage !== "dialogue");
    healDialogueViewEl.style.display = healStage === "dialogue" ? "flex" : "none";
  }
}

function syncHealCharmsWithStorage() {
  if (typeof state === "undefined") return [];
  const validIds = HEAL_CHARMS.map((c) => c.id);

  if (!state.selectedCharms || typeof state.selectedCharms !== "object") {
    state.selectedCharms = { ferrao: [], alma: [], cura: [] };
  }

  let savedCura = [];
  if (typeof STORAGE_KEY === "string") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.selectedCharms?.cura)) {
          savedCura = parsed.selectedCharms.cura;
        }
      }
    } catch {
      savedCura = [];
    }
  }

  const currentCura = Array.isArray(state.selectedCharms.cura)
    ? state.selectedCharms.cura
    : savedCura;

  state.selectedCharms.cura = [
    ...new Set(currentCura.filter((id) => validIds.includes(id)))
  ];

  return state.selectedCharms.cura;
}

function getEquippedHealCharms() {
  const ids = syncHealCharmsWithStorage();
  return HEAL_CHARMS.filter((c) => ids.includes(c.id));
}

function getHealModifiers() {
  const equipped = getEquippedHealCharms();
  let gainMult = 1;
  let decayMult = 1;
  equipped.forEach((charm) => {
    gainMult *= charm.gainMultiplier;
    decayMult *= charm.decayMultiplier;
  });
  return { gainMult, decayMult, count: equipped.length };
}

function getNormalizedSoulValue(soulValue) {
  if (soulValue >= HEAL_THRESHOLDS.allMasks) {
    return HEAL_MAX_SOUL;
  }
  return Math.max(0, Math.min(HEAL_MAX_SOUL, soulValue));
}

function getReachedHealTier(soulValue) {
  const normalized = getNormalizedSoulValue(soulValue);
  if (normalized >= HEAL_MAX_SOUL) {
    return { key: "all", label: "TODAS AS MÁSCARAS", masksText: "todas as" };
  }
  if (normalized >= HEAL_THRESHOLDS.threeMasks) {
    return { key: "three", label: "3 MÁSCARAS", masksText: "3" };
  }
  if (normalized >= HEAL_THRESHOLDS.twoMasks) {
    return { key: "two", label: "2 MÁSCARAS", masksText: "2" };
  }
  if (normalized >= HEAL_THRESHOLDS.oneMask) {
    return { key: "one", label: "1 MÁSCARA", masksText: "1" };
  }
  return { key: "none", label: "SEM CURA", masksText: "0" };
}

function buildHealEndDialogue(masksText) {
  return (
    "Nem mesmo a carapaça mais resistente permanece livre de rachaduras... " +
    "Que a seiva da vida percorra novamente suas entranhas e restaure o que foi ferido. " +
    `Você recuperou (${masksText}) máscaras.`
  );
}

function renderHealCharmsExplanation(activeCount) {
  if (!healCharmsNoteEl) return;
  if (activeCount <= 0) {
    healCharmsNoteEl.classList.add("is-hidden");
    healCharmsNoteEl.innerHTML = "";
    return;
  }

  const { gainMult, decayMult } = getHealModifiers();
  const gainPct = Math.round((gainMult - 1) * 100);
  const decayDropPct = Math.round((1 - decayMult) * 100);

  healCharmsNoteEl.classList.remove("is-hidden");
  healCharmsNoteEl.innerHTML =
    `Alívio da Alma ativo: <strong>+${gainPct}%</strong> por clique e ` +
    `<strong>-${decayDropPct}%</strong> de queda da alma ` +
    `(${activeCount} ${activeCount === 1 ? "selecionado" : "selecionados"}).`;
}

function renderHealCharms() {
  if (!healCharmsListEl) return;
  const activeIds = syncHealCharmsWithStorage();

  healCharmsListEl.innerHTML = HEAL_CHARMS.map((charm) => {
    const isActive = activeIds.includes(charm.id);
    return `
      <button
        type="button"
        class="charm-option ${isActive ? "is-active" : ""}"
        data-charm-id="${charm.id}"
        aria-pressed="${isActive ? "true" : "false"}"
      >
        <span>${charm.label}</span>
        <span class="charm-mark" aria-hidden="true">
          <span class="charm-diamond"></span>
          <img src="assets/lanterna.png" alt="" class="charm-lantern" />
        </span>
      </button>
    `;
  }).join("");

  renderHealCharmsExplanation(activeIds.length);
}

function toggleHealCharm(charmId) {
  if (healActiveRun) return;
  const currentList = syncHealCharmsWithStorage();
  const exists = currentList.includes(charmId);

  if (exists) {
    if (typeof playCharmUnequipSound === "function") playCharmUnequipSound();
  } else {
    if (typeof playCharmEquipSound === "function") playCharmEquipSound();
  }

  if (typeof state !== "undefined" && state.selectedCharms) {
    state.selectedCharms.cura = exists
      ? currentList.filter((id) => id !== charmId)
      : [...currentList, charmId];
  }

  if (typeof saveState === "function") {
    saveState();
  }

  renderHealCharms();
}

function updateHealVisuals() {
  const shownSoul = getNormalizedSoulValue(healSoul);
  if (healSoulFillEl) {
    healSoulFillEl.style.height = `${shownSoul.toFixed(2)}%`;
  }
  if (healSoulPctEl) {
    healSoulPctEl.textContent = `${Math.floor(shownSoul)}%`;
  }
  if (healTimerEl) {
    healTimerEl.textContent = `TEMPO: ${Math.max(0, healRemainingSec).toFixed(1)}S`;
  }

  const tier = getReachedHealTier(shownSoul);
  if (healTierLabelEl) {
    healTierLabelEl.textContent = `NÍVEL ATUAL: ${tier.label}`;
  }

  document.querySelectorAll("[data-heal-mark]").forEach((markEl) => {
    const req = Number.parseFloat(markEl.dataset.healMark || "0");
    markEl.classList.toggle("is-reached", shownSoul >= req);
  });
}

function stopHealLoop() {
  healActiveRun = false;
  clearHealDialogueTimer();
  if (healRafId !== null) {
    cancelAnimationFrame(healRafId);
    healRafId = null;
  }
}

function returnToMenuAfterHealDialogue() {
  clearHealDialogueTimer();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  const summary =
    healLastMasksText === "0"
      ? "CURA CONCLUÍDA — NENHUMA MÁSCARA RECUPERADA"
      : `CURA CONCLUÍDA — (${healLastMasksText}) MÁSCARAS RECUPERADAS`;

  if (typeof statusLine !== "undefined" && statusLine) {
    statusLine.textContent = summary;
  }
  if (typeof setScreen === "function") {
    setScreen("menu");
  }
}

function enterHealDialogueStage(masksText) {
  clearHealDialogueTimer();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  healLastMasksText = masksText;
  healStage = "dialogue";
  healDialogueLockedUntilMs = performance.now() + 350;

  if (healDialogueTextEl) {
    healDialogueTextEl.textContent = buildHealEndDialogue(masksText);
    healDialogueTextEl.style.animation = "none";
    void healDialogueTextEl.offsetWidth;
    healDialogueTextEl.style.animation = "";
  }

  syncHealStage();
  if (typeof startDreamDialogueSound === "function") startDreamDialogueSound();

  const durationMs =
    typeof DREAM_DIALOGUE_DURATION_MS === "number"
      ? Math.max(DREAM_DIALOGUE_DURATION_MS, 5000)
      : 6600;

  healDialogueTimer = setTimeout(() => {
    if (!isHealScreenActive() || healStage !== "dialogue") {
      return;
    }
    returnToMenuAfterHealDialogue();
  }, durationMs);
}

function skipHealDialogue() {
  if (!isHealScreenActive() || healStage !== "dialogue") {
    return;
  }
  if (performance.now() < healDialogueLockedUntilMs) {
    return;
  }
  returnToMenuAfterHealDialogue();
}

function finishHealSession() {
  stopHealLoop();
  healFinished = true;
  healRemainingSec = 0;
  updateHealVisuals();

  const tier = getReachedHealTier(healSoul);

  if (typeof playParrySound === "function" && tier.masksText !== "0") {
    playParrySound();
  }

  enterHealDialogueStage(tier.masksText);
}

function stepHealFrame(now) {
  if (!healActiveRun || !isHealScreenActive() || healStage !== "game") {
    healRafId = null;
    return;
  }

  const dt = Math.min((now - healLastFrameTime) / 1000, 0.05);
  healLastFrameTime = now;

  healRemainingSec = Math.max(0, healRemainingSec - dt);
  healIdleSeconds += dt;

  const { decayMult } = getHealModifiers();
  const dynamicDecay =
    (HEAL_BASE_DECAY_PER_SEC + Math.min(16, healIdleSeconds * HEAL_DECAY_ACCEL_PER_SEC)) *
    decayMult;

  healSoul = Math.max(0, healSoul - dynamicDecay * dt);
  updateHealVisuals();

  if (healRemainingSec <= 0) {
    finishHealSession();
    return;
  }

  healRafId = requestAnimationFrame(stepHealFrame);
}

function beginHealTimerAndPulse() {
  if (healActiveRun || healFinished || healStage !== "game") return;
  healActiveRun = true;
  healIdleSeconds = 0;
  healLastFrameTime = performance.now();

  if (healStatusEl) {
    healStatusEl.textContent = "ALMA EM QUEDA — NÃO PARE";
  }

  healRafId = requestAnimationFrame(stepHealFrame);
}

function pulseHealFromSpace() {
  if (!isHealScreenActive()) return;

  if (healStage === "dialogue") {
    skipHealDialogue();
    return;
  }

  if (healFinished || healStage !== "game") {
    return;
  }

  if (!healActiveRun) {
    beginHealTimerAndPulse();
  }

  const { gainMult } = getHealModifiers();
  const gain = HEAL_BASE_GAIN_PER_PRESS * gainMult;
  healSoul = Math.min(HEAL_MAX_SOUL, healSoul + gain);
  healIdleSeconds = Math.max(0, healIdleSeconds - 0.12);

  if (healSoulFillEl) {
    healSoulFillEl.classList.remove("is-pulsing");
    void healSoulFillEl.offsetWidth;
    healSoulFillEl.classList.add("is-pulsing");
  }

  updateHealVisuals();
}

function resetHealSession() {
  stopHealLoop();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  healStage = "game";
  healFinished = false;
  healDialogueLockedUntilMs = 0;
  healLastMasksText = "0";
  healSoul = 0;
  healRemainingSec = HEAL_DURATION_SEC;
  healIdleSeconds = 0;
  healLastFrameTime = null;

  if (healStatusEl) {
    healStatusEl.textContent = "ESPAÇO INICIA O TIMER DE 10S";
  }

  syncHealStage();
  renderHealCharms();
  updateHealVisuals();
}

function handleHealKeydown(event) {
  if (!isHealScreenActive()) return false;

  if (healStage === "dialogue") {
    event.preventDefault();
    skipHealDialogue();
    return true;
  }

  if (event.code === "Space") {
    event.preventDefault();
    if (event.repeat) return true;
    pulseHealFromSpace();
    return true;
  }
  return false;
}

if (healDialogueViewEl) {
  healDialogueViewEl.addEventListener("click", () => {
    skipHealDialogue();
  });
}

if (healCharmsListEl) {
  healCharmsListEl.addEventListener("click", (event) => {
    const optionBtn = event.target.closest(".charm-option");
    if (!optionBtn) return;
    toggleHealCharm(optionBtn.dataset.charmId);
  });
}

if (btnHealReturn) {
  btnHealReturn.addEventListener("click", () => {
    stopHealLoop();
    if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
    if (typeof setScreen === "function") {
      setScreen("menu");
    }
  });
}

renderHealCharms();
syncHealStage();