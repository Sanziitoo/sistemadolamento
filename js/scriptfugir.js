const FLEE_DECK_SIZE = 24;
const FLEE_MAX_DRAWN_CARDS = 6;
const FLEE_MAX_SWAPS = 2;

const FLEE_OUTCOMES = [
  {
    id: "capturado",
    title: "Capturado",
    weight: 42,
    summary: "CAPTADO PELAS SOMBRAS — FUGA INTERROMPIDA",
    dialogue:
      "As correntes da escuridão se fecham ao seu redor antes mesmo do último passo. Capturado."
  },
  {
    id: "fuga_falhou",
    title: "Sua Fuga Falhou",
    weight: 38,
    summary: "SUA FUGA FALHOU — O CAMINHO SE FECHOU",
    dialogue:
      "O terreno cede e o vulto bloqueia a passagem no último instante. Sua fuga falhou."
  },
  {
    id: "fuga_sucesso",
    title: "Fuga com Sucesso",
    weight: 20,
    summary: "FUGA COM SUCESSO — VOCÊ ESCAPOU DA RUÍNA",
    dialogue:
      "Você desliza pelas fendas da névoa enquanto os ecos ficam para trás. Fuga com sucesso."
  }
];

const btnFleeReturn = document.getElementById("btn-flee-return");
const fleeDeckViewEl = document.getElementById("flee-deck-view");
const fleeDialogueViewEl = document.getElementById("flee-dialogue-view");
const fleeDialogueTextEl = document.getElementById("flee-dialogue-text");
const fleeStatusEl = document.getElementById("flee-status");
const fleeDeckPileEl = document.getElementById("flee-deck-pile");
const fleeDrawnSlotsEl = document.getElementById("flee-drawn-slots");
const fleeFinalBannerEl = document.getElementById("flee-final-banner");
const fleeFinalTitleEl = document.getElementById("flee-final-title");

let fleeStage = "deck";
let fleeRemainingCount = FLEE_DECK_SIZE;
let fleeDrawnCards = [];
let fleeChosenIndex = null;
let fleeSwapsUsed = 0;
let fleeDealingIndex = null;
let fleeDealAnimTimer = null;
let fleeSwappingIndex = null;
let fleeSwapAnimTimer = null;
let fleeDialogueTimer = null;
let fleeDialogueLockedUntilMs = 0;

function isFleeScreenActive() {
  if (typeof activeScreen !== "undefined") {
    return activeScreen === "flee";
  }
  const fleeSection = document.getElementById("flee-screen");
  return Boolean(fleeSection && fleeSection.classList.contains("is-active"));
}

function clearFleeDialogueTimer() {
  if (fleeDialogueTimer !== null) {
    clearTimeout(fleeDialogueTimer);
    fleeDialogueTimer = null;
  }
}

function clearFleeDealAnimTimer() {
  if (fleeDealAnimTimer !== null) {
    clearTimeout(fleeDealAnimTimer);
    fleeDealAnimTimer = null;
  }
}

function clearFleeSwapAnimTimer() {
  if (fleeSwapAnimTimer !== null) {
    clearTimeout(fleeSwapAnimTimer);
    fleeSwapAnimTimer = null;
  }
}

function syncFleeStage() {
  if (fleeDeckViewEl) {
    fleeDeckViewEl.classList.toggle("is-hidden", fleeStage !== "deck");
    fleeDeckViewEl.style.display = fleeStage === "deck" ? "flex" : "none";
  }
  if (fleeDialogueViewEl) {
    fleeDialogueViewEl.classList.toggle("is-hidden", fleeStage !== "dialogue");
    fleeDialogueViewEl.style.display = fleeStage === "dialogue" ? "flex" : "none";
  }
}

function drawRandomFleeOutcome() {
  const totalWeight = FLEE_OUTCOMES.reduce(
    (sum, outcome) => sum + Math.max(0, outcome.weight ?? 1),
    0
  );

  if (totalWeight <= 0) {
    const fallbackIdx = Math.floor(Math.random() * FLEE_OUTCOMES.length);
    return { ...FLEE_OUTCOMES[fallbackIdx] };
  }

  let roll = Math.random() * totalWeight;
  for (let i = 0; i < FLEE_OUTCOMES.length; i += 1) {
    const outcome = FLEE_OUTCOMES[i];
    const weight = Math.max(0, outcome.weight ?? 1);
    roll -= weight;
    if (roll <= 0) {
      return { ...outcome };
    }
  }

  return { ...FLEE_OUTCOMES[FLEE_OUTCOMES.length - 1] };
}

function canSwapFleeCards() {
  return (
    fleeStage === "deck" &&
    fleeChosenIndex === null &&
    fleeSwapsUsed < FLEE_MAX_SWAPS
  );
}

function renderShuffleIconSvg() {
  return `
    <svg class="flee-shuffle-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="16 3 21 3 21 8"></polyline>
      <line x1="4" y1="20" x2="21" y2="3"></line>
      <polyline points="21 16 21 21 16 21"></polyline>
      <line x1="15" y1="15" x2="21" y2="21"></line>
      <line x1="4" y1="4" x2="9" y2="9"></line>
    </svg>
  `;
}

function renderFleeDeckPile() {
  if (!fleeDeckPileEl) return;
  const canDrawMore =
    fleeStage === "deck" &&
    fleeChosenIndex === null &&
    fleeDrawnCards.length < FLEE_MAX_DRAWN_CARDS &&
    fleeRemainingCount > 0;

  fleeDeckPileEl.disabled = !canDrawMore;
  fleeDeckPileEl.classList.toggle("is-disabled", !canDrawMore);
  fleeDeckPileEl.innerHTML = `
    <img src="assets/mask.png" alt="" class="flee-card-mask" aria-hidden="true" />
    <span class="flee-deck-title">BARALHO</span>
    <span class="flee-deck-count">${fleeRemainingCount} / ${FLEE_DECK_SIZE} CARTAS</span>
  `;
}

function renderFleeDrawnCards() {
  if (!fleeDrawnSlotsEl) return;
  const showSwapButtons = canSwapFleeCards();

  const slots = Array.from({ length: FLEE_MAX_DRAWN_CARDS }, (_, slotIdx) => {
    const card = fleeDrawnCards[slotIdx];
    const isChosen = fleeChosenIndex === slotIdx;
    const isDiscarded = fleeChosenIndex !== null && !isChosen && Boolean(card);
    const isDealing = fleeDealingIndex === slotIdx;
    const isSwapping = fleeSwappingIndex === slotIdx;
    const canFlip = Boolean(card) && fleeChosenIndex === null;

    if (!card) {
      return `
        <div class="flee-card-column">
          <div class="flee-card-top-spacer" aria-hidden="true"></div>
          <div class="flee-card-slot is-empty" aria-label="Espaço de carta ${slotIdx + 1} vazio">
            <span class="flee-empty-label">CARTA ${slotIdx + 1}</span>
          </div>
        </div>
      `;
    }

    const animClass = isSwapping
      ? "is-swapping"
      : isDealing
        ? "is-dealing"
        : "";

    const swapButtonHtml = showSwapButtons
      ? `
        <button
          type="button"
          class="flee-swap-btn"
          data-flee-swap-index="${slotIdx}"
          title="Aleatório (${FLEE_MAX_SWAPS - fleeSwapsUsed} restantes)"
          aria-label="Trocar carta ${slotIdx + 1} por uma aleatória"
        >
          ${renderShuffleIconSvg()}
          <span>ALEATÓRIO</span>
        </button>
      `
      : `<div class="flee-card-top-spacer" aria-hidden="true"></div>`;

    return `
      <div class="flee-card-column">
        ${swapButtonHtml}
        <button
          type="button"
          class="flee-drawn-card ${isChosen ? "is-chosen" : ""} ${isDiscarded ? "is-discarded" : ""} ${animClass}"
          data-flee-card-index="${slotIdx}"
          ${canFlip ? "" : "disabled"}
          aria-pressed="${isChosen ? "true" : "false"}"
        >
          <div class="flee-card-inner">
            <div class="flee-card-face flee-card-back">
              <img src="assets/mask.png" alt="" class="flee-card-mask" aria-hidden="true" />
              <span class="flee-card-tag">CARTA ${slotIdx + 1}</span>
              <span class="flee-card-hint">CLIQUE PARA VIRAR</span>
            </div>
            <div class="flee-card-face flee-card-front">
              <span class="flee-card-outcome">${card.title}</span>
            </div>
          </div>
        </button>
      </div>
    `;
  });

  fleeDrawnSlotsEl.innerHTML = slots.join("");

  if (fleeFinalBannerEl && fleeFinalTitleEl) {
    if (fleeChosenIndex !== null && fleeDrawnCards[fleeChosenIndex]) {
      fleeFinalBannerEl.classList.remove("is-hidden");
      fleeFinalTitleEl.textContent = fleeDrawnCards[fleeChosenIndex].title.toUpperCase();
    } else {
      fleeFinalBannerEl.classList.add("is-hidden");
      fleeFinalTitleEl.textContent = "—";
    }
  }
}

function updateFleePromptStatus() {
  if (!fleeStatusEl) return;
  const drawnCount = fleeDrawnCards.length;
  const swapsLeft = FLEE_MAX_SWAPS - fleeSwapsUsed;

  if (drawnCount < FLEE_MAX_DRAWN_CARDS) {
    const swapInfo =
      swapsLeft > 0
        ? ` — ${swapsLeft} ${swapsLeft === 1 ? "TROCA" : "TROCAS"} ALEATÓRIAS`
        : " — SEM TROCAS RESTANTES";
    fleeStatusEl.textContent =
      `${drawnCount} / ${FLEE_MAX_DRAWN_CARDS} CARTAS PUXADAS${swapInfo}`;
  } else {
    const swapInfo =
      swapsLeft > 0
        ? ` — ATÉ ${swapsLeft} ${swapsLeft === 1 ? "TROCA" : "TROCAS"} DISPONÍVEIS`
        : "";
    fleeStatusEl.textContent =
      `6 CARTAS PUXADAS — ESCOLHA APENAS 1 PARA VIRAR${swapInfo}`;
  }
}

function drawCardFromFleeDeck() {
  if (!isFleeScreenActive() || fleeStage !== "deck") return;
  if (fleeChosenIndex !== null) return;
  if (fleeDrawnCards.length >= FLEE_MAX_DRAWN_CARDS || fleeRemainingCount <= 0) return;

  if (typeof playCharmEquipSound === "function") {
    playCharmEquipSound();
  }

  fleeRemainingCount -= 1;
  const newCardIdx = fleeDrawnCards.length;
  fleeDrawnCards.push(drawRandomFleeOutcome());
  fleeDealingIndex = newCardIdx;
  fleeSwappingIndex = null;

  renderFleeDeckPile();
  renderFleeDrawnCards();
  updateFleePromptStatus();

  clearFleeDealAnimTimer();
  fleeDealAnimTimer = setTimeout(() => {
    if (fleeDealingIndex === newCardIdx) {
      fleeDealingIndex = null;
      renderFleeDrawnCards();
    }
  }, 850);
}

function swapFleeCard(index) {
  if (!isFleeScreenActive() || !canSwapFleeCards()) return;
  if (!fleeDrawnCards[index]) return;

  if (typeof playCharmEquipSound === "function") {
    playCharmEquipSound();
  }

  if (fleeRemainingCount > 0) {
    fleeRemainingCount -= 1;
  }

  fleeDrawnCards[index] = drawRandomFleeOutcome();
  fleeSwapsUsed += 1;
  fleeSwappingIndex = index;
  fleeDealingIndex = null;

  renderFleeDeckPile();
  renderFleeDrawnCards();
  updateFleePromptStatus();

  clearFleeSwapAnimTimer();
  fleeSwapAnimTimer = setTimeout(() => {
    if (fleeSwappingIndex === index) {
      fleeSwappingIndex = null;
      renderFleeDrawnCards();
    }
  }, 950);
}

function finishFleeWithCard(chosenCard) {
  if (typeof playParrySound === "function") {
    playParrySound();
  }

  clearFleeDialogueTimer();
  if (typeof stopDreamDialogueSound === "function") {
    stopDreamDialogueSound();
  }

  fleeStage = "dialogue";
  fleeDialogueLockedUntilMs = performance.now() + 450;

  if (fleeDialogueTextEl) {
    fleeDialogueTextEl.textContent = chosenCard.dialogue;
    fleeDialogueTextEl.style.animation = "none";
    void fleeDialogueTextEl.offsetWidth;
    fleeDialogueTextEl.style.animation = "";
  }

  syncFleeStage();
  if (typeof startDreamDialogueSound === "function") {
    startDreamDialogueSound();
  }

  const durationMs =
    typeof DREAM_DIALOGUE_DURATION_MS === "number"
      ? Math.max(DREAM_DIALOGUE_DURATION_MS, 5000)
      : 6600;

  fleeDialogueTimer = setTimeout(() => {
    if (!isFleeScreenActive() || fleeStage !== "dialogue") return;
    returnToMenuAfterFlee(chosenCard);
  }, durationMs);
}

function returnToMenuAfterFlee(chosenCard) {
  clearFleeDialogueTimer();
  if (typeof stopDreamDialogueSound === "function") {
    stopDreamDialogueSound();
  }

  if (typeof statusLine !== "undefined" && statusLine && chosenCard) {
    statusLine.textContent = chosenCard.summary;
  }

  if (typeof setScreen === "function") {
    setScreen("menu");
  }
}

function skipFleeDialogue() {
  if (!isFleeScreenActive() || fleeStage !== "dialogue") return;
  if (performance.now() < fleeDialogueLockedUntilMs) return;

  const chosenCard =
    fleeChosenIndex !== null && fleeDrawnCards[fleeChosenIndex]
      ? fleeDrawnCards[fleeChosenIndex]
      : FLEE_OUTCOMES[1];

  returnToMenuAfterFlee(chosenCard);
}

function chooseFleeCard(index) {
  if (!isFleeScreenActive() || fleeStage !== "deck") return;
  if (fleeChosenIndex !== null) return;

  const card = fleeDrawnCards[index];
  if (!card) return;

  fleeDealingIndex = null;
  fleeSwappingIndex = null;
  fleeChosenIndex = index;
  renderFleeDeckPile();
  renderFleeDrawnCards();

  if (fleeStatusEl) {
    fleeStatusEl.textContent = `RESULTADO ESCOLHIDO: ${card.title.toUpperCase()}`;
  }

  clearFleeDialogueTimer();
  fleeDialogueTimer = setTimeout(() => {
    if (!isFleeScreenActive() || fleeStage !== "deck" || fleeChosenIndex !== index) return;
    finishFleeWithCard(card);
  }, 1450);
}

function stopFleeLoop() {
  clearFleeDialogueTimer();
  clearFleeDealAnimTimer();
  clearFleeSwapAnimTimer();
  fleeDealingIndex = null;
  fleeSwappingIndex = null;
}

function resetFleeSession() {
  stopFleeLoop();
  if (typeof stopDreamDialogueSound === "function") {
    stopDreamDialogueSound();
  }

  fleeStage = "deck";
  fleeRemainingCount = FLEE_DECK_SIZE;
  fleeDrawnCards = [];
  fleeChosenIndex = null;
  fleeSwapsUsed = 0;
  fleeDealingIndex = null;
  fleeSwappingIndex = null;
  fleeDialogueLockedUntilMs = 0;

  syncFleeStage();
  renderFleeDeckPile();
  renderFleeDrawnCards();
  updateFleePromptStatus();
}

function handleFleeKeydown(event) {
  if (!isFleeScreenActive()) return false;

  if (fleeStage === "dialogue") {
    event.preventDefault();
    skipFleeDialogue();
    return true;
  }

  return false;
}

if (fleeDeckPileEl) {
  fleeDeckPileEl.addEventListener("click", drawCardFromFleeDeck);
}

if (fleeDrawnSlotsEl) {
  fleeDrawnSlotsEl.addEventListener("click", (event) => {
    const swapBtn = event.target.closest("[data-flee-swap-index]");
    if (swapBtn) {
      event.stopPropagation();
      const swapIdx = Number.parseInt(swapBtn.dataset.fleeSwapIndex, 10);
      if (!Number.isNaN(swapIdx)) {
        swapFleeCard(swapIdx);
      }
      return;
    }

    const cardBtn = event.target.closest("[data-flee-card-index]");
    if (!cardBtn) return;
    const idx = Number.parseInt(cardBtn.dataset.fleeCardIndex, 10);
    if (!Number.isNaN(idx)) {
      chooseFleeCard(idx);
    }
  });
}

if (fleeDialogueViewEl) {
  fleeDialogueViewEl.addEventListener("click", skipFleeDialogue);
}

if (btnFleeReturn) {
  btnFleeReturn.addEventListener("click", () => {
    stopFleeLoop();
    if (typeof stopDreamDialogueSound === "function") {
      stopDreamDialogueSound();
    }
    if (typeof setScreen === "function") {
      setScreen("menu");
    }
  });
}

syncFleeStage();
renderFleeDeckPile();
renderFleeDrawnCards();
updateFleePromptStatus();