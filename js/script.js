const STORAGE_KEY = "hollow_knight_lamento_state_v19";
const CHARM_BONUS_VALUE = 2;
const BENCH_AUDIO_SRC = "audio/bench.mp3";
const BENCH_AUDIO_VOLUME = 0.28;
const PARRY_AUDIO_SRC = "audio/parry.mp3";
const PARRY_AUDIO_VOLUME = 0.42;
const DREAM_ORB_AUDIO_SRC = "audio/dreamorb.mp3";
const DREAM_ORB_AUDIO_VOLUME = 0.36;
const CHARMS_AUDIO_SRC = "audio/charms.mp3";
const CHARMS_AUDIO_VOLUME = 0.34;
const SOUL_TOTEM_AUDIO_SRC = "audio/soultotem.mp3";
const SOUL_TOTEM_AUDIO_VOLUME = 0.34;
const STYLE_REVERB_DURATION_SEC = 1.9;
const STYLE_REVERB_DECAY = 2.8;
const STYLE_REVERB_WET_GAIN = 0.42;
const DREAM_DIALOGUE_AUDIO_SRC = "audio/dreamdialogue.mp3";
const DREAM_DIALOGUE_MAX_VOLUME = 0.18;
const DREAM_DIALOGUE_DURATION_MS = 6600;
const DREAM_FADE_IN_MS = 1400;
const DREAM_FADE_OUT_MS = 1200;

const DEFAULT_STATE = {
  selectedDie: 20,
  diceCount: 1,
  selectedCharms: {
    ferrao: [],
    alma: []
  }
};

const STYLE_LABELS = {
  ferrao: "Ferrão",
  alma: "Alma"
};

const CHARMS_BY_STYLE = {
  ferrao: [
    { id: "forca_inquebravel", label: "Força Inquebrável" },
    { id: "ferrao_rapido", label: "Ferrão Rápido" },
    { id: "ferrao_longo", label: "Ferrão Longo" }
  ],
  alma: [
    { id: "pedra_do_xama", label: "Pedra do Xamã" },
    { id: "dobrador_de_magias", label: "Dobrador de Magias" },
    { id: "apanhador_de_almas", label: "Apanhador de Almas" }
  ]
};

const HIT_DIALOGUE = "O golpe encontrou seu destino... que se revele a ruína.";
const MISS_DIALOGUE = "A lâmina partiu em busca de seu destino, mas o destino não a aguardava.";

const benchAudio = new Audio(BENCH_AUDIO_SRC);
benchAudio.preload = "auto";
benchAudio.volume = BENCH_AUDIO_VOLUME;

const parryAudio = new Audio(PARRY_AUDIO_SRC);
parryAudio.preload = "auto";
parryAudio.volume = PARRY_AUDIO_VOLUME;

const styleParryAudio = new Audio(PARRY_AUDIO_SRC);
styleParryAudio.preload = "auto";
styleParryAudio.volume = 1;

const dreamOrbAudio = new Audio(DREAM_ORB_AUDIO_SRC);
dreamOrbAudio.preload = "auto";
dreamOrbAudio.volume = 1;

const charmsAudio = new Audio(CHARMS_AUDIO_SRC);
charmsAudio.preload = "auto";
charmsAudio.volume = CHARMS_AUDIO_VOLUME;

const soulTotemAudio = new Audio(SOUL_TOTEM_AUDIO_SRC);
soulTotemAudio.preload = "auto";
soulTotemAudio.volume = SOUL_TOTEM_AUDIO_VOLUME;

const dreamDialogueAudio = new Audio(DREAM_DIALOGUE_AUDIO_SRC);
dreamDialogueAudio.preload = "auto";
dreamDialogueAudio.loop = true;
dreamDialogueAudio.volume = 0;

let dreamFadeRafId = null;
let dreamDialogueStartedAt = 0;
let styleAudioCtx = null;
let styleReverbNode = null;
let styleWetGainNode = null;
const connectedStyleMediaElements = new WeakSet();

function buildImpulseResponse(ctx, durationSec, decay) {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      const progress = i / length;
      const env = Math.pow(1 - progress, decay);
      const preDelayFactor = i < sampleRate * 0.015 ? 0.2 : 1;
      channelData[i] = (Math.random() * 2 - 1) * env * preDelayFactor;
    }
  }

  return impulse;
}

function ensureStyleReverbGraph() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  if (!styleAudioCtx) {
    styleAudioCtx = new AudioCtx();
    styleReverbNode = styleAudioCtx.createConvolver();
    styleReverbNode.buffer = buildImpulseResponse(
      styleAudioCtx,
      STYLE_REVERB_DURATION_SEC,
      STYLE_REVERB_DECAY
    );

    const reverbToneFilter = styleAudioCtx.createBiquadFilter();
    reverbToneFilter.type = "lowpass";
    reverbToneFilter.frequency.value = 3400;

    styleWetGainNode = styleAudioCtx.createGain();
    styleWetGainNode.gain.value = STYLE_REVERB_WET_GAIN;

    styleReverbNode.connect(reverbToneFilter);
    reverbToneFilter.connect(styleWetGainNode);
    styleWetGainNode.connect(styleAudioCtx.destination);
  }

  if (styleAudioCtx.state === "suspended") {
    styleAudioCtx.resume().catch(() => {});
  }

  return { ctx: styleAudioCtx, convolver: styleReverbNode };
}

function playSoundWithReverb(audioElement, volume) {
  try {
    const graph = ensureStyleReverbGraph();
    if (!graph) {
      playSound(audioElement, volume);
      return;
    }

    if (!connectedStyleMediaElements.has(audioElement)) {
      const sourceNode = graph.ctx.createMediaElementSource(audioElement);
      const dryGain = graph.ctx.createGain();
      dryGain.gain.value = 1;

      sourceNode.connect(dryGain);
      dryGain.connect(graph.ctx.destination);
      sourceNode.connect(graph.convolver);

      connectedStyleMediaElements.add(audioElement);
    }

    audioElement.volume = Math.max(0, Math.min(1, volume));
    audioElement.currentTime = 0;
    const playPromise = audioElement.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  } catch {
    playSound(audioElement, volume);
  }
}

function playSound(audioElement, volume) {
  try {
    audioElement.volume = volume;
    audioElement.currentTime = 0;
    const playPromise = audioElement.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  } catch {
    // Ignora bloqueios pontuais de áudio do navegador
  }
}

function playBenchSound() {
  playSound(benchAudio, BENCH_AUDIO_VOLUME);
}

function playParrySound() {
  playSound(parryAudio, PARRY_AUDIO_VOLUME);
}

function playCharmEquipSound() {
  playSound(charmsAudio, CHARMS_AUDIO_VOLUME);
}

function playCharmUnequipSound() {
  playSound(soulTotemAudio, SOUL_TOTEM_AUDIO_VOLUME);
}

function playStyleSelectionSound(style) {
  if (style === "ferrao") {
    playSoundWithReverb(styleParryAudio, PARRY_AUDIO_VOLUME);
  } else if (style === "alma") {
    playSoundWithReverb(dreamOrbAudio, DREAM_ORB_AUDIO_VOLUME);
  }
}

function stopDreamDialogueSound() {
  if (dreamFadeRafId !== null) {
    cancelAnimationFrame(dreamFadeRafId);
    dreamFadeRafId = null;
  }
  try {
    dreamDialogueAudio.pause();
    dreamDialogueAudio.currentTime = 0;
    dreamDialogueAudio.volume = 0;
  } catch {
    // Ignora erros de mídia
  }
}

function stepDreamDialogueEnvelope(now) {
  const elapsed = now - dreamDialogueStartedAt;
  const fadeOutStart = Math.max(DREAM_FADE_IN_MS, DREAM_DIALOGUE_DURATION_MS - DREAM_FADE_OUT_MS);

  let gain = 1;
  if (elapsed < DREAM_FADE_IN_MS) {
    gain = Math.max(0, Math.min(1, elapsed / DREAM_FADE_IN_MS));
  } else if (elapsed > fadeOutStart) {
    const remaining = Math.max(0, DREAM_DIALOGUE_DURATION_MS - elapsed);
    gain = Math.max(0, Math.min(1, remaining / DREAM_FADE_OUT_MS));
  }

  dreamDialogueAudio.volume = Math.max(0, Math.min(DREAM_DIALOGUE_MAX_VOLUME, DREAM_DIALOGUE_MAX_VOLUME * gain));

  if (elapsed < DREAM_DIALOGUE_DURATION_MS && !dreamDialogueAudio.paused) {
    dreamFadeRafId = requestAnimationFrame(stepDreamDialogueEnvelope);
  } else {
    dreamFadeRafId = null;
  }
}

function startDreamDialogueSound() {
  stopDreamDialogueSound();
  try {
    dreamDialogueAudio.volume = 0;
    dreamDialogueAudio.currentTime = 0;
    dreamDialogueStartedAt = performance.now();
    const playPromise = dreamDialogueAudio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
    dreamFadeRafId = requestAnimationFrame(stepDreamDialogueEnvelope);
  } catch {
    // Ignora bloqueios pontuais de áudio do navegador
  }
}

function sanitizeCharmsList(list, allowedIds) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((id) => allowedIds.includes(id)))];
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_STATE,
        selectedCharms: { ferrao: [], alma: [] }
      };
    }
    const parsed = JSON.parse(raw);
    const ferraoIds = CHARMS_BY_STYLE.ferrao.map((c) => c.id);
    const almaIds = CHARMS_BY_STYLE.alma.map((c) => c.id);
    return {
      selectedDie: [4, 6, 8, 10, 12, 20].includes(parsed.selectedDie) ? parsed.selectedDie : 20,
      diceCount: clampCount(parsed.diceCount),
      selectedCharms: {
        ferrao: sanitizeCharmsList(parsed.selectedCharms?.ferrao, ferraoIds),
        alma: sanitizeCharmsList(parsed.selectedCharms?.alma, almaIds)
      }
    };
  } catch {
    return {
      ...DEFAULT_STATE,
      selectedCharms: { ferrao: [], alma: [] }
    };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function clampCount(value) {
  const num = Number.parseInt(value, 10);
  if (Number.isNaN(num) || num < 1) return 1;
  if (num > 30) return 30;
  return num;
}

const state = loadState();

const sporeCanvas = document.getElementById("ambient-spores");
const sporeCtx = sporeCanvas ? sporeCanvas.getContext("2d") : null;
let spores = [];
let sporeWidth = 0;
let sporeHeight = 0;

function createSpore(randomY = true) {
  return {
    x: Math.random() * sporeWidth,
    y: randomY ? Math.random() * sporeHeight : sporeHeight + Math.random() * 30,
    radius: 0.7 + Math.random() * 1.6,
    vy: -(10 + Math.random() * 18),
    vxBase: -6 + Math.random() * 12,
    swayAmp: 6 + Math.random() * 12,
    swaySpeed: 0.6 + Math.random() * 1.1,
    phase: Math.random() * Math.PI * 2,
    alphaMax: 0.16 + Math.random() * 0.42,
    twinkleSpeed: 0.8 + Math.random() * 1.6
  };
}

function resizeSpores() {
  if (!sporeCanvas || !sporeCtx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  sporeWidth = window.innerWidth;
  sporeHeight = window.innerHeight;
  sporeCanvas.width = Math.floor(sporeWidth * dpr);
  sporeCanvas.height = Math.floor(sporeHeight * dpr);
  sporeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const targetCount = Math.min(95, Math.max(38, Math.floor((sporeWidth * sporeHeight) / 22000)));
  spores = Array.from({ length: targetCount }, () => createSpore(true));
}

if (sporeCanvas && sporeCtx) {
  resizeSpores();
  window.addEventListener("resize", resizeSpores);

  let lastSporeTime = performance.now();
  const renderSpores = (now) => {
    const dt = Math.min((now - lastSporeTime) / 1000, 0.05);
    lastSporeTime = now;
    const elapsed = now / 1000;

    sporeCtx.clearRect(0, 0, sporeWidth, sporeHeight);

    for (let i = 0; i < spores.length; i += 1) {
      const s = spores[i];
      s.y += s.vy * dt;
      s.x += (s.vxBase + Math.cos(elapsed * s.swaySpeed + s.phase) * s.swayAmp) * dt;

      if (s.y < -12) {
        spores[i] = createSpore(false);
        continue;
      }
      if (s.x < -16) s.x = sporeWidth + 14;
      if (s.x > sporeWidth + 16) s.x = -14;

      const pulse = 0.55 + 0.45 * Math.sin(elapsed * s.twinkleSpeed + s.phase);
      const alpha = s.alphaMax * pulse;

      sporeCtx.beginPath();
      sporeCtx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      sporeCtx.fillStyle = `rgba(244, 242, 236, ${alpha.toFixed(3)})`;
      sporeCtx.fill();
    }

    requestAnimationFrame(renderSpores);
  };

  requestAnimationFrame(renderSpores);
}

const menuScreen = document.getElementById("menu-screen");
const attackScreen = document.getElementById("attack-screen");
const defendScreen = document.getElementById("defend-screen");
const dodgeScreen = document.getElementById("dodge-screen");
const healScreen = document.getElementById("heal-screen");
const fleeScreen = document.getElementById("flee-screen");
const statusLine = document.getElementById("status-line");
const btnReturn = document.getElementById("btn-return");

const lockpickView = document.getElementById("lockpick-view");
const loreDialogueView = document.getElementById("lore-dialogue-view");
const loreDialogueText = document.getElementById("lore-dialogue-text");
const styleSelectView = document.getElementById("style-select-view");
const diceView = document.getElementById("dice-view");
const lockZone = document.getElementById("lock-zone");
const lockNeedle = document.getElementById("lock-needle");
const lockStep = document.getElementById("lock-step");
const lockStateText = document.getElementById("lock-state");
const btnHit = document.getElementById("btn-hit");
const pips = Array.from(document.querySelectorAll(".pip"));

const styleButtons = Array.from(document.querySelectorAll(".style-btn"));
const btnConfirmStyle = document.getElementById("btn-confirm-style");
const lockedStyleBadge = document.getElementById("locked-style-badge");

const dieLabelEl = document.querySelector("#dice-view .arcane-group:first-child .arcane-label");
const dieButtons = Array.from(document.querySelectorAll("#dice-view .die-btn"));
const quantityGroupEl = document.querySelector("#dice-view .arcane-group:nth-child(2)");
const diceActionsEl = document.querySelector("#dice-view .dice-actions");
const diceCountInput = document.getElementById("dice-count");
const btnDec = document.getElementById("btn-dec");
const btnInc = document.getElementById("btn-inc");
const btnRoll = document.getElementById("btn-roll");
const arcaneOutcomeEl = document.getElementById("arcane-outcome");
const diceTotalEl = document.getElementById("dice-total");
const diceRollsEl = document.getElementById("dice-rolls");

const charmsListEl = document.getElementById("charms-list");
const charmsNoteEl = document.getElementById("charms-note");

const cinematicDiceSequence = [
  lockedStyleBadge,
  dieLabelEl,
  ...dieButtons,
  quantityGroupEl,
  diceActionsEl
].filter(Boolean);

cinematicDiceSequence.forEach((el) => el.classList.add("cine-item"));

let hasHit = false;
let attackStage = "lockpick";
let dialogueOutcome = null;
let chosenStyle = null;
let lastRoll = null;
let needlePos = 0;
let needleDir = 1;
let needleSpeed = 168;
let zoneStart = 38;
let zoneWidth = 11;
let rafId = null;
let lastFrameTime = null;
let activeScreen = "menu";
let transitionTimer = null;
let dialogueTimer = null;
let revealTimers = [];

function getActiveCharmBonus() {
  if (!chosenStyle) return 0;
  const count = (state.selectedCharms[chosenStyle] || []).length;
  return count * CHARM_BONUS_VALUE;
}

function clearStageTimers() {
  if (transitionTimer !== null) {
    clearTimeout(transitionTimer);
    transitionTimer = null;
  }
  if (dialogueTimer !== null) {
    clearTimeout(dialogueTimer);
    dialogueTimer = null;
  }
  revealTimers.forEach((id) => clearTimeout(id));
  revealTimers = [];
}

function hideCinematicDiceItems() {
  cinematicDiceSequence.forEach((el) => el.classList.remove("is-revealed"));
}

function playCinematicDiceReveal() {
  hideCinematicDiceItems();

  if (lockedStyleBadge) {
    const badgeTimer = setTimeout(() => {
      if (activeScreen === "attack" && attackStage === "dice") {
        lockedStyleBadge.classList.add("is-revealed");
      }
    }, 100);
    revealTimers.push(badgeTimer);
  }

  const stepInterval = 240;
  const lastDieIndex = dieButtons.length;

  dieButtons.forEach((btn, idx) => {
    const delay = 220 + idx * stepInterval;
    const timer = setTimeout(() => {
      if (activeScreen === "attack" && attackStage === "dice") {
        if (idx === 0 && dieLabelEl) {
          dieLabelEl.classList.add("is-revealed");
        }
        btn.classList.add("is-revealed");
      }
    }, delay);
    revealTimers.push(timer);
  });

  const restDelay = 220 + lastDieIndex * stepInterval + 380;
  [quantityGroupEl, diceActionsEl].filter(Boolean).forEach((group, idx) => {
    const timer = setTimeout(() => {
      if (activeScreen === "attack" && attackStage === "dice") {
        group.classList.add("is-revealed");
      }
    }, restDelay + idx * 240);
    revealTimers.push(timer);
  });
}

function renderStyleSelectionView() {
  styleButtons.forEach((btn) => {
    btn.classList.toggle("is-selected", btn.dataset.style === chosenStyle);
  });
  btnConfirmStyle.disabled = !chosenStyle;
}

function renderCharmsExplanation(activeCount) {
  if (activeCount <= 0) {
    charmsNoteEl.classList.add("is-hidden");
    charmsNoteEl.innerHTML = "";
    return;
  }

  const totalBonus = activeCount * CHARM_BONUS_VALUE;
  charmsNoteEl.classList.remove("is-hidden");
  charmsNoteEl.innerHTML =
    `Cada charm vale <strong>+${CHARM_BONUS_VALUE}</strong> no resultado final ` +
    `(${activeCount} ${activeCount === 1 ? "selecionado" : "selecionados"}: <strong>+${totalBonus}</strong>).`;
}

function renderCharmsForLockedStyle() {
  if (!chosenStyle || !CHARMS_BY_STYLE[chosenStyle]) {
    lockedStyleBadge.textContent = "FORMA: —";
    charmsListEl.innerHTML = "";
    renderCharmsExplanation(0);
    return;
  }

  lockedStyleBadge.textContent = `FORMA: ${STYLE_LABELS[chosenStyle].toUpperCase()}`;

  const activeCharmIds = state.selectedCharms[chosenStyle] || [];
  const options = CHARMS_BY_STYLE[chosenStyle];

  charmsListEl.innerHTML = options
    .map((charm) => {
      const isActive = activeCharmIds.includes(charm.id);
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
    })
    .join("");

  renderCharmsExplanation(activeCharmIds.length);
}

function toggleCharm(charmId) {
  if (!chosenStyle || !CHARMS_BY_STYLE[chosenStyle]) return;

  const currentList = state.selectedCharms[chosenStyle] || [];
  const exists = currentList.includes(charmId);
  if (exists) {
    playCharmUnequipSound();
  } else {
    playCharmEquipSound();
  }
  state.selectedCharms[chosenStyle] = exists
    ? currentList.filter((id) => id !== charmId)
    : [...currentList, charmId];

  saveState();
  renderCharmsForLockedStyle();

  if (lastRoll) {
    const bonus = getActiveCharmBonus();
    renderRollResult({
      ...lastRoll,
      bonus,
      total: lastRoll.diceSum + bonus
    });
  }
}

function configureSpeed() {
  needleSpeed = 154 + Math.random() * 28;
}

function resetAttackSession() {
  stopDreamDialogueSound();
  clearStageTimers();
  hideCinematicDiceItems();
  lockpickView.classList.remove("is-exiting");
  hasHit = false;
  dialogueOutcome = null;
  chosenStyle = null;
  lastRoll = null;
  attackStage = "lockpick";
  needlePos = 0;
  needleDir = 1;
  configureSpeed();
  lockNeedle.style.left = "0%";
  lockStateText.textContent = "ALINHE E ATINJA";
  arcaneOutcomeEl.classList.add("is-hidden");
  diceTotalEl.textContent = "—";
  diceRollsEl.innerHTML = "";
  updatePips();
  configureZone();
  renderStyleSelectionView();
  renderCharmsForLockedStyle();
  syncAttackStage();
}

function setScreen(target) {
  activeScreen = target;
  menuScreen.classList.toggle("is-active", target === "menu");
  attackScreen.classList.toggle("is-active", target === "attack");
  if (defendScreen) {
    defendScreen.classList.toggle("is-active", target === "defend");
  }
  if (dodgeScreen) {
    dodgeScreen.classList.toggle("is-active", target === "dodge");
  }
  if (healScreen) {
    healScreen.classList.toggle("is-active", target === "heal");
  }
  if (fleeScreen) {
    fleeScreen.classList.toggle("is-active", target === "flee");
  }

  if (target === "attack") {
    if (typeof stopDefendLoop === "function") stopDefendLoop();
    if (typeof stopDodgeLoop === "function") stopDodgeLoop();
    if (typeof stopHealLoop === "function") stopHealLoop();
    if (typeof stopFleeLoop === "function") stopFleeLoop();
    resetAttackSession();
    startNeedleLoop();
  } else if (target === "defend") {
    stopNeedleLoop();
    if (typeof stopDodgeLoop === "function") stopDodgeLoop();
    if (typeof stopHealLoop === "function") stopHealLoop();
    if (typeof stopFleeLoop === "function") stopFleeLoop();
    resetAttackSession();
    if (typeof resetDefendSession === "function") resetDefendSession();
    if (typeof startDefendLoop === "function") startDefendLoop();
  } else if (target === "dodge") {
    stopNeedleLoop();
    if (typeof stopDefendLoop === "function") stopDefendLoop();
    if (typeof stopHealLoop === "function") stopHealLoop();
    if (typeof stopFleeLoop === "function") stopFleeLoop();
    resetAttackSession();
    if (typeof resetDefendSession === "function") resetDefendSession();
    if (typeof resetDodgeSession === "function") resetDodgeSession();
    if (typeof startDodgeLoop === "function") startDodgeLoop();
  } else if (target === "heal") {
    stopNeedleLoop();
    if (typeof stopDefendLoop === "function") stopDefendLoop();
    if (typeof stopDodgeLoop === "function") stopDodgeLoop();
    if (typeof stopFleeLoop === "function") stopFleeLoop();
    resetAttackSession();
    if (typeof resetDefendSession === "function") resetDefendSession();
    if (typeof resetHealSession === "function") resetHealSession();
  } else if (target === "flee") {
    stopNeedleLoop();
    if (typeof stopDefendLoop === "function") stopDefendLoop();
    if (typeof stopDodgeLoop === "function") stopDodgeLoop();
    if (typeof stopHealLoop === "function") stopHealLoop();
    resetAttackSession();
    if (typeof resetDefendSession === "function") resetDefendSession();
    if (typeof resetFleeSession === "function") resetFleeSession();
  } else {
    stopNeedleLoop();
    if (typeof stopDefendLoop === "function") stopDefendLoop();
    if (typeof stopDodgeLoop === "function") stopDodgeLoop();
    if (typeof stopHealLoop === "function") stopHealLoop();
    if (typeof stopFleeLoop === "function") stopFleeLoop();
    resetAttackSession();
    if (typeof resetDefendSession === "function") resetDefendSession();
  }
}

function configureZone() {
  zoneWidth = 11;
  const minStart = 8;
  const maxStart = 92 - zoneWidth;
  zoneStart = minStart + Math.random() * (maxStart - minStart);
  lockZone.style.left = `${zoneStart}%`;
  lockZone.style.width = `${zoneWidth}%`;
}

function updatePips() {
  const count = hasHit ? 1 : 0;
  pips.forEach((pip) => {
    pip.classList.toggle("is-filled", hasHit);
  });
  lockStep.textContent = `ACERTO ${count} / 1`;
}

function showStyleSelectStage() {
  stopDreamDialogueSound();
  clearStageTimers();
  dialogueOutcome = null;
  chosenStyle = null;
  attackStage = "style_select";
  renderStyleSelectionView();
  syncAttackStage();
}

function showDiceStage() {
  if (!chosenStyle) return;
  stopDreamDialogueSound();
  clearStageTimers();
  attackStage = "dice";
  renderCharmsForLockedStyle();
  syncAttackStage();
  playCinematicDiceReveal();
}

function finishTurnAfterMiss() {
  stopDreamDialogueSound();
  clearStageTimers();
  statusLine.textContent = "TURNO ENCERRADO — A LÂMINA FALHOU";
  setScreen("menu");
}

function skipLoreDialogue() {
  if (activeScreen !== "attack" || attackStage !== "dialogue") return;
  stopDreamDialogueSound();
  if (dialogueOutcome === "hit") {
    showStyleSelectStage();
  } else if (dialogueOutcome === "miss") {
    finishTurnAfterMiss();
  }
}

function enterOutcomeDialogue(outcome) {
  stopNeedleLoop();
  stopDreamDialogueSound();
  clearStageTimers();
  hideCinematicDiceItems();
  dialogueOutcome = outcome;
  attackStage = "exiting";
  lockpickView.classList.add("is-exiting");

  transitionTimer = setTimeout(() => {
    if (activeScreen !== "attack" || attackStage !== "exiting") return;

    lockpickView.classList.remove("is-exiting");
    loreDialogueText.textContent = outcome === "hit" ? HIT_DIALOGUE : MISS_DIALOGUE;
    attackStage = "dialogue";
    syncAttackStage();
    startDreamDialogueSound();

    loreDialogueText.style.animation = "none";
    void loreDialogueText.offsetWidth;
    loreDialogueText.style.animation = "";

    dialogueTimer = setTimeout(() => {
      if (activeScreen !== "attack" || attackStage !== "dialogue") return;
      stopDreamDialogueSound();
      if (dialogueOutcome === "hit") {
        showStyleSelectStage();
      } else {
        finishTurnAfterMiss();
      }
    }, DREAM_DIALOGUE_DURATION_MS);
  }, 950);
}

function syncAttackStage() {
  updatePips();
  lockpickView.classList.toggle("is-hidden", attackStage !== "lockpick" && attackStage !== "exiting");
  loreDialogueView.classList.toggle("is-hidden", attackStage !== "dialogue");
  styleSelectView.classList.toggle("is-hidden", attackStage !== "style_select");
  diceView.classList.toggle("is-hidden", attackStage !== "dice");
}

function startNeedleLoop() {
  stopNeedleLoop();
  lastFrameTime = performance.now();
  const step = (now) => {
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;
    needlePos += needleDir * needleSpeed * dt;
    if (needlePos >= 100) {
      needlePos = 100;
      needleDir = -1;
    } else if (needlePos <= 0) {
      needlePos = 0;
      needleDir = 1;
    }
    lockNeedle.style.left = `${needlePos}%`;
    rafId = requestAnimationFrame(step);
  };
  rafId = requestAnimationFrame(step);
}

function stopNeedleLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function registerStrike() {
  if (attackStage !== "lockpick") return;

  const hitSuccess = needlePos >= zoneStart && needlePos <= zoneStart + zoneWidth;

  if (hitSuccess) {
    playParrySound();
    hasHit = true;
    updatePips();
    lockStateText.textContent = "GOLPE ALINHADO";
    enterOutcomeDialogue("hit");
  } else {
    hasHit = false;
    updatePips();
    lockStateText.textContent = "FALHOU";
    enterOutcomeDialogue("miss");
  }
}

function renderDieSelection() {
  dieButtons.forEach((btn) => {
    const sides = Number.parseInt(btn.dataset.sides, 10);
    btn.classList.toggle("is-selected", sides === state.selectedDie);
  });
  diceCountInput.value = state.diceCount;
  if (typeof renderDefendDieSelection === "function") {
    renderDefendDieSelection();
  }
}

function renderRollResult(roll) {
  if (!roll) {
    arcaneOutcomeEl.classList.add("is-hidden");
    diceTotalEl.textContent = "—";
    diceRollsEl.innerHTML = "";
    return;
  }
  arcaneOutcomeEl.classList.remove("is-hidden");
  diceTotalEl.textContent = String(roll.total);

  const chips = roll.results.map((val) => `<span class="roll-chip">${val}</span>`);
  if (roll.bonus > 0) {
    chips.push(`<span class="roll-bonus-chip">+${roll.bonus} CHARMS</span>`);
  }
  diceRollsEl.innerHTML = chips.join("");
}

function rollSelectedDice() {
  const sides = state.selectedDie;
  const count = clampCount(diceCountInput.value);
  state.diceCount = count;

  const results = [];
  let diceSum = 0;
  for (let i = 0; i < count; i += 1) {
    const value = Math.floor(Math.random() * sides) + 1;
    results.push(value);
    diceSum += value;
  }

  const bonus = getActiveCharmBonus();
  const total = diceSum + bonus;

  lastRoll = { sides, count, results, diceSum, bonus, total };
  saveState();
  renderRollResult(lastRoll);
}

document.querySelectorAll(".action-layout .action-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    playBenchSound();
    const action = btn.dataset.action;
    if (action === "atacar") {
      statusLine.textContent = "";
      setScreen("attack");
      return;
    }
    if (action === "defender") {
      statusLine.textContent = "";
      setScreen("defend");
      return;
    }
    if (action === "esquivar") {
      statusLine.textContent = "";
      setScreen("dodge");
      return;
    }
    if (action === "curar") {
      statusLine.textContent = "";
      setScreen("heal");
      return;
    }
    if (action === "fugir") {
      statusLine.textContent = "";
      setScreen("flee");
      return;
    }
  });
});

btnReturn.addEventListener("click", () => {
  setScreen("menu");
});

btnHit.addEventListener("click", registerStrike);

loreDialogueView.addEventListener("click", () => {
  skipLoreDialogue();
});

styleButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (attackStage !== "style_select") return;
    chosenStyle = btn.dataset.style;
    playStyleSelectionSound(chosenStyle);
    renderStyleSelectionView();
  });
});

btnConfirmStyle.addEventListener("click", () => {
  if (attackStage !== "style_select" || !chosenStyle) return;
  showDiceStage();
});

document.addEventListener("keydown", (event) => {
  if (activeScreen === "defend") {
    if (typeof handleDefendKeydown === "function") {
      handleDefendKeydown(event);
    }
    return;
  }

  if (activeScreen === "dodge") {
    if (typeof handleDodgeKeydown === "function") {
      handleDodgeKeydown(event);
    }
    return;
  }

  if (activeScreen === "heal") {
    if (typeof handleHealKeydown === "function") {
      handleHealKeydown(event);
    }
    return;
  }

  if (activeScreen === "flee") {
    if (typeof handleFleeKeydown === "function") {
      handleFleeKeydown(event);
    }
    return;
  }

  if (activeScreen !== "attack") return;
  if (attackStage === "dialogue") {
    event.preventDefault();
    skipLoreDialogue();
    return;
  }
  if (event.code === "Space" && attackStage === "lockpick") {
    event.preventDefault();
    registerStrike();
  } else if (event.code === "Enter" && attackStage === "style_select" && chosenStyle) {
    event.preventDefault();
    showDiceStage();
  }
});

charmsListEl.addEventListener("click", (event) => {
  const optionBtn = event.target.closest(".charm-option");
  if (!optionBtn) return;
  toggleCharm(optionBtn.dataset.charmId);
});

dieButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.selectedDie = Number.parseInt(btn.dataset.sides, 10);
    saveState();
    renderDieSelection();
  });
});

btnDec.addEventListener("click", () => {
  state.diceCount = clampCount(state.diceCount - 1);
  saveState();
  renderDieSelection();
});

btnInc.addEventListener("click", () => {
  state.diceCount = clampCount(state.diceCount + 1);
  saveState();
  renderDieSelection();
});

diceCountInput.addEventListener("change", () => {
  state.diceCount = clampCount(diceCountInput.value);
  saveState();
  renderDieSelection();
});

btnRoll.addEventListener("click", rollSelectedDice);

renderDieSelection();