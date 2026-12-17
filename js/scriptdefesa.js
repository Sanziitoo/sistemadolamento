const DEFEND_TOTAL_LETTERS = 7;
const DEFEND_MAX_MASKS = 7;
const DEFEND_MAX_MISSES_FOR_DICE = 4;
const DEFEND_RING_START_PX = 224;
const DEFEND_RING_TARGET_PX = 112;
const DEFEND_RING_MIN_PX = 56;
const DEFEND_RING_CLOSE_SPEED_PX = 82;
const DEFEND_RING_SPEED_STEP_PX = 18;
const DEFEND_RING_MAX_SPEED_PX = 240;
const DEFEND_HIT_TOLERANCE_PX = 26;
const DEFEND_DIALOGUE =
  "O golpe já anuncia sua chegada... Mas nem todo destino está escrito em pedra; ainda lhe resta a vontade de desviá-lo.";

const btnDefendReturn = document.getElementById("btn-defend-return");
const defendQteView = document.getElementById("defend-qte-view");
const defendMasksEl = document.getElementById("defend-masks");
const defendQteProgressEl = document.getElementById("defend-qte-progress");
const qteArenaEl = defendQteView ? defendQteView.querySelector(".qte-arena") : null;
const qteOuterRingEl = document.getElementById("qte-outer-ring");
const qteLetterEl = document.getElementById("qte-letter");
const defendQteStatusEl = document.getElementById("defend-qte-status");

const defendDialogueView = document.getElementById("defend-dialogue-view");
const defendDialogueTextEl = document.getElementById("defend-dialogue-text");

const defendDiceView = document.getElementById("defend-dice-view");
const defendDieButtons = Array.from(defendDiceView ? defendDiceView.querySelectorAll(".die-btn") : []);
const defendDiceCountInput = document.getElementById("defend-dice-count");
const defendBtnDec = document.getElementById("defend-btn-dec");
const defendBtnInc = document.getElementById("defend-btn-inc");
const defendBtnRoll = document.getElementById("defend-btn-roll");
const defendArcaneOutcomeEl = document.getElementById("defend-arcane-outcome");
const defendDiceTotalEl = document.getElementById("defend-dice-total");
const defendDiceRollsEl = document.getElementById("defend-dice-rolls");

let defendStage = "qte";
let defendSequence = [];
let defendLetterIndex = 0;
let defendStreakHits = 0;
let defendCurrentSpeedPx = DEFEND_RING_CLOSE_SPEED_PX;
let defendMasksRemaining = DEFEND_MAX_MASKS;
let defendMissCount = 0;
let defendOuterSize = DEFEND_RING_START_PX;
let defendRafId = null;
let defendLastFrameTime = null;
let defendDialogueTimer = null;
let defendLastRoll = null;

function computeDefendSpeedPx(streakHits) {
  const scaled = DEFEND_RING_CLOSE_SPEED_PX + streakHits * DEFEND_RING_SPEED_STEP_PX;
  return Math.min(DEFEND_RING_MAX_SPEED_PX, scaled);
}

function renderDefendMasks() {
  if (!defendMasksEl) return;
  defendMasksEl.innerHTML = Array.from({ length: DEFEND_MAX_MASKS }, (_, idx) => {
    const isLost = idx >= defendMasksRemaining;
    return `<img src="assets/mask.png" alt="" class="defend-mask ${isLost ? "is-lost" : ""}" aria-hidden="true" />`;
  }).join("");
}

function generateDefendSequence() {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  for (let i = alphabet.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [alphabet[i], alphabet[j]] = [alphabet[j], alphabet[i]];
  }
  return alphabet.slice(0, DEFEND_TOTAL_LETTERS);
}

function updateOuterRingVisual() {
  if (!qteOuterRingEl) return;
  const clampedSize = Math.max(DEFEND_RING_MIN_PX, defendOuterSize);
  qteOuterRingEl.style.width = `${clampedSize}px`;
  qteOuterRingEl.style.height = `${clampedSize}px`;

  const distanceToTarget = Math.abs(clampedSize - DEFEND_RING_TARGET_PX);
  const maxApproachSpan = Math.max(1, DEFEND_RING_START_PX - DEFEND_RING_TARGET_PX);
  const closeness = Math.max(0, Math.min(1, 1 - distanceToTarget / maxApproachSpan));
  const greenFactor = Math.pow(closeness, 1.35);

  const redChannel = Math.round(255 * (1 - greenFactor) + 56 * greenFactor);
  const greenChannel = Math.round(48 * (1 - greenFactor) + 232 * greenFactor);
  const blueChannel = Math.round(48 * (1 - greenFactor) + 110 * greenFactor);

  const colorStr = `rgb(${redChannel}, ${greenChannel}, ${blueChannel})`;
  const glowStr = `rgba(${redChannel}, ${greenChannel}, ${blueChannel}, 0.42)`;

  qteOuterRingEl.style.borderColor = colorStr;
  qteOuterRingEl.style.boxShadow = `0 0 18px ${glowStr}`;
}

function setupDefendLetterRound() {
  defendCurrentSpeedPx = computeDefendSpeedPx(defendStreakHits);
  defendOuterSize = DEFEND_RING_START_PX;
  updateOuterRingVisual();
  const currentLetter = defendSequence[defendLetterIndex] || "R";
  if (qteLetterEl) {
    qteLetterEl.textContent = currentLetter;
  }
  if (defendQteProgressEl) {
    defendQteProgressEl.textContent = `LETRA ${Math.min(defendLetterIndex + 1, DEFEND_TOTAL_LETTERS)} / ${DEFEND_TOTAL_LETTERS}`;
  }
}

function stopDefendLoop() {
  if (defendRafId !== null) {
    cancelAnimationFrame(defendRafId);
    defendRafId = null;
  }
}

function clearDefendDialogueTimer() {
  if (defendDialogueTimer !== null) {
    clearTimeout(defendDialogueTimer);
    defendDialogueTimer = null;
  }
}

function syncDefendStage() {
  if (defendQteView) {
    defendQteView.classList.toggle("is-hidden", defendStage !== "qte");
  }
  if (defendDialogueView) {
    defendDialogueView.classList.toggle("is-hidden", defendStage !== "dialogue");
  }
  if (defendDiceView) {
    defendDiceView.classList.toggle("is-hidden", defendStage !== "dice");
  }
}

function showDefendDiceStage() {
  stopDefendLoop();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  clearDefendDialogueTimer();
  defendStage = "dice";
  syncDefendStage();
  renderDefendDieSelection();
}

function finishDefendTurn(message) {
  stopDefendLoop();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  clearDefendDialogueTimer();
  statusLine.textContent = message;
  setScreen("menu");
}

function skipDefendDialogue() {
  if (activeScreen !== "defend" || defendStage !== "dialogue") return;
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  clearDefendDialogueTimer();
  showDefendDiceStage();
}

function enterDefendDialogueStage() {
  stopDefendLoop();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  clearDefendDialogueTimer();
  defendStage = "dialogue";
  if (defendDialogueTextEl) {
    defendDialogueTextEl.textContent = DEFEND_DIALOGUE;
    defendDialogueTextEl.style.animation = "none";
    void defendDialogueTextEl.offsetWidth;
    defendDialogueTextEl.style.animation = "";
  }
  syncDefendStage();
  if (typeof startDreamDialogueSound === "function") startDreamDialogueSound();

  defendDialogueTimer = setTimeout(() => {
    if (activeScreen !== "defend" || defendStage !== "dialogue") return;
    if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
    showDefendDiceStage();
  }, DREAM_DIALOGUE_DURATION_MS);
}

function handleDefendMistake(reasonText) {
  if (defendStage !== "qte") return;
  defendMissCount += 1;
  defendMasksRemaining = Math.max(0, defendMasksRemaining - 1);
  renderDefendMasks();

  if (defendQteStatusEl) {
    defendQteStatusEl.textContent = reasonText;
  }

  if (defendMissCount >= DEFEND_MAX_MISSES_FOR_DICE) {
    enterDefendDialogueStage();
    return;
  }

  if (defendMasksRemaining <= 0) {
    finishDefendTurn("DEFESA QUEBRADA — SEM MÁSCARAS");
    return;
  }

  defendOuterSize = DEFEND_RING_START_PX;
  updateOuterRingVisual();
}

function advanceDefendLetterOrComplete() {
  if (typeof playParrySound === "function") playParrySound();
  defendStreakHits += 1;
  defendLetterIndex += 1;

  if (defendLetterIndex >= DEFEND_TOTAL_LETTERS) {
    finishDefendTurn("DEFESA CONCLUÍDA — 7 / 7 LETRAS");
    return;
  }

  setupDefendLetterRound();
  if (defendQteStatusEl) {
    defendQteStatusEl.textContent = `DEFESA ALINHADA — VELOCIDADE ${Math.round(defendCurrentSpeedPx)}PX/S`;
  }
}

function evaluateDefendTimingHit() {
  if (defendStage !== "qte") return;
  const diff = Math.abs(defendOuterSize - DEFEND_RING_TARGET_PX);
  if (diff <= DEFEND_HIT_TOLERANCE_PX) {
    advanceDefendLetterOrComplete();
  } else {
    handleDefendMistake(
      defendOuterSize > DEFEND_RING_TARGET_PX
        ? "CEDO DEMAIS — -1 MÁSCARA"
        : "TARDE DEMAIS — -1 MÁSCARA"
    );
  }
}

function startDefendLoop() {
  stopDefendLoop();
  defendLastFrameTime = performance.now();

  const step = (now) => {
    const dt = Math.min((now - defendLastFrameTime) / 1000, 0.05);
    defendLastFrameTime = now;

    if (activeScreen !== "defend" || defendStage !== "qte") {
      defendRafId = null;
      return;
    }

    defendOuterSize -= defendCurrentSpeedPx * dt;
    updateOuterRingVisual();

    if (defendOuterSize < DEFEND_RING_TARGET_PX - DEFEND_HIT_TOLERANCE_PX) {
      handleDefendMistake("O GOLPE ALCANÇOU — -1 MÁSCARA");
    }

    if (activeScreen === "defend" && defendStage === "qte") {
      defendRafId = requestAnimationFrame(step);
    } else {
      defendRafId = null;
    }
  };

  defendRafId = requestAnimationFrame(step);
}

function resetDefendSession() {
  stopDefendLoop();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  clearDefendDialogueTimer();
  defendStage = "qte";
  defendSequence = generateDefendSequence();
  defendLetterIndex = 0;
  defendStreakHits = 0;
  defendCurrentSpeedPx = computeDefendSpeedPx(0);
  defendMasksRemaining = DEFEND_MAX_MASKS;
  defendMissCount = 0;
  defendLastRoll = null;

  if (defendQteStatusEl) {
    defendQteStatusEl.textContent = "PRESSIONE A LETRA NO MOMENTO EXATO";
  }
  if (defendArcaneOutcomeEl) {
    defendArcaneOutcomeEl.classList.add("is-hidden");
  }
  if (defendDiceTotalEl) {
    defendDiceTotalEl.textContent = "—";
  }
  if (defendDiceRollsEl) {
    defendDiceRollsEl.innerHTML = "";
  }

  renderDefendMasks();
  setupDefendLetterRound();
  renderDefendDieSelection();
  syncDefendStage();
}

function renderDefendDieSelection() {
  defendDieButtons.forEach((btn) => {
    const sides = Number.parseInt(btn.dataset.sides, 10);
    btn.classList.toggle("is-selected", sides === state.selectedDie);
  });
  if (defendDiceCountInput) {
    defendDiceCountInput.value = state.diceCount;
  }
}

function renderDefendRollResult(roll) {
  if (!defendArcaneOutcomeEl || !defendDiceTotalEl || !defendDiceRollsEl) return;
  if (!roll) {
    defendArcaneOutcomeEl.classList.add("is-hidden");
    defendDiceTotalEl.textContent = "—";
    defendDiceRollsEl.innerHTML = "";
    return;
  }
  defendArcaneOutcomeEl.classList.remove("is-hidden");
  defendDiceTotalEl.textContent = String(roll.total);
  defendDiceRollsEl.innerHTML = roll.results
    .map((val) => `<span class="roll-chip">${val}</span>`)
    .join("");
}

function rollDefendDice() {
  const sides = state.selectedDie;
  const count = clampCount(defendDiceCountInput ? defendDiceCountInput.value : state.diceCount);
  state.diceCount = count;

  const results = [];
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const value = Math.floor(Math.random() * sides) + 1;
    results.push(value);
    total += value;
  }

  defendLastRoll = { sides, count, results, total };
  saveState();
  renderDefendRollResult(defendLastRoll);
}

if (btnDefendReturn) {
  btnDefendReturn.addEventListener("click", () => {
    setScreen("menu");
  });
}

if (qteArenaEl) {
  qteArenaEl.addEventListener("click", () => {
    if (activeScreen === "defend" && defendStage === "qte") {
      evaluateDefendTimingHit();
    }
  });
}

if (defendDialogueView) {
  defendDialogueView.addEventListener("click", () => {
    skipDefendDialogue();
  });
}

defendDieButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.selectedDie = Number.parseInt(btn.dataset.sides, 10);
    saveState();
    renderDieSelection();
  });
});

if (defendBtnDec) {
  defendBtnDec.addEventListener("click", () => {
    state.diceCount = clampCount(state.diceCount - 1);
    saveState();
    renderDieSelection();
  });
}

if (defendBtnInc) {
  defendBtnInc.addEventListener("click", () => {
    state.diceCount = clampCount(state.diceCount + 1);
    saveState();
    renderDieSelection();
  });
}

if (defendDiceCountInput) {
  defendDiceCountInput.addEventListener("change", () => {
    state.diceCount = clampCount(defendDiceCountInput.value);
    saveState();
    renderDieSelection();
  });
}

if (defendBtnRoll) {
  defendBtnRoll.addEventListener("click", rollDefendDice);
}

function handleDefendKeydown(event) {
  if (defendStage === "dialogue") {
    event.preventDefault();
    skipDefendDialogue();
    return true;
  }
  if (defendStage === "qte") {
    if (event.metaKey || event.ctrlKey || event.altKey) return true;
    const pressedKey = (event.key || "").toUpperCase();
    if (/^[A-Z]$/.test(pressedKey)) {
      event.preventDefault();
      const expectedLetter = defendSequence[defendLetterIndex] || "";
      if (pressedKey === expectedLetter) {
        evaluateDefendTimingHit();
      } else {
        handleDefendMistake(`TECLA ${pressedKey} INCORRETA — -1 MÁSCARA`);
      }
    }
    return true;
  }
  return false;
}