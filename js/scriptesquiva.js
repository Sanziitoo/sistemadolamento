const DODGE_DURATION_SEC = 10;
const DODGE_MAX_MASKS = 7;
const DODGE_LOST_MASKS_FOR_DICE = 4;
const DODGE_PLAYER_SPEED_PX = 255;
const DODGE_PLAYER_SIZE_PX = 26;
const DODGE_PROJECTILE_SPEED_MIN = 260;
const DODGE_PROJECTILE_SPEED_MAX = 420;
const DODGE_SPAWN_INTERVAL_MIN_MS = 240;
const DODGE_SPAWN_INTERVAL_MAX_MS = 460;
const DODGE_INVULN_DURATION_MS = 850;
const DODGE_RAIN_DIALOGUE =
  "A chuva que cai carrega o pranto daqueles que se foram. Não permita que suas lágrimas alcancem seus passos; dance entre as gotas e siga adiante.";
const DODGE_DIALOGUE_FALLBACK_MS = 6600;

const btnDodgeReturn = document.getElementById("btn-dodge-return");
const dodgeArenaViewEl =
  document.getElementById("dodge-arena-view") || document.querySelector("#dodge-screen .dodge-view");
const dodgeMasksEl = document.getElementById("dodge-masks");
const dodgeTimerEl = document.getElementById("dodge-timer");
const dodgeArenaEl = document.getElementById("dodge-arena");
const dodgePlayerEl = document.getElementById("dodge-player");
const dodgeProjectilesEl = document.getElementById("dodge-projectiles");
const dodgeStatusEl = document.getElementById("dodge-status");

const dodgeDialogueViewEl = document.getElementById("dodge-dialogue-view");
const dodgeDialogueTextEl = document.getElementById("dodge-dialogue-text");

const dodgeDiceViewEl = document.getElementById("dodge-dice-view");
const dodgeDiceTitleEl = document.getElementById("dodge-dice-title");
const dodgeDieLabelEl = dodgeDiceViewEl
  ? dodgeDiceViewEl.querySelector(".arcane-group:first-child .arcane-label")
  : null;
const dodgeDieButtons = Array.from(dodgeDiceViewEl ? dodgeDiceViewEl.querySelectorAll(".die-btn") : []);
const dodgeQuantityGroupEl = dodgeDiceViewEl
  ? dodgeDiceViewEl.querySelector(".arcane-group:nth-child(2)")
  : null;
const dodgeDiceActionsEl = dodgeDiceViewEl ? dodgeDiceViewEl.querySelector(".dice-actions") : null;
const dodgeDiceCountInput = document.getElementById("dodge-dice-count");
const dodgeBtnDec = document.getElementById("dodge-btn-dec");
const dodgeBtnInc = document.getElementById("dodge-btn-inc");
const dodgeBtnRoll = document.getElementById("dodge-btn-roll");
const dodgeArcaneOutcomeEl = document.getElementById("dodge-arcane-outcome");
const dodgeDiceTotalEl = document.getElementById("dodge-dice-total");
const dodgeDiceRollsEl = document.getElementById("dodge-dice-rolls");

const dodgeCinematicSequence = [
  dodgeDiceTitleEl,
  dodgeDieLabelEl,
  ...dodgeDieButtons,
  dodgeQuantityGroupEl,
  dodgeDiceActionsEl
].filter(Boolean);

dodgeCinematicSequence.forEach((el) => el.classList.add("cine-item"));

const dodgePressedKeys = new Set();
let dodgeStage = "arena";
let dodgeMasksRemaining = DODGE_MAX_MASKS;
let dodgeRemainingSec = DODGE_DURATION_SEC;
let dodgePlayerX = 0;
let dodgePlayerY = 0;
let dodgeArenaWidth = 460;
let dodgeArenaHeight = 330;
let dodgeProjectiles = [];
let dodgeSpawnTimerMs = 0;
let dodgeNextSpawnDelayMs = 250;
let dodgeInvulnUntilMs = 0;
let dodgeRafId = null;
let dodgeLastFrameTime = null;
let dodgeActiveRun = false;
let dodgeDialogueTimer = null;
let dodgeRevealTimers = [];
let dodgeLastRoll = null;

function getDodgeLostMasksCount() {
  return Math.max(0, DODGE_MAX_MASKS - dodgeMasksRemaining);
}

function clearDodgeRevealTimers() {
  dodgeRevealTimers.forEach((id) => clearTimeout(id));
  dodgeRevealTimers = [];
}

function hideDodgeCinematicItems() {
  clearDodgeRevealTimers();
  dodgeCinematicSequence.forEach((el) => el.classList.remove("is-revealed"));
}

function playDodgeCinematicDiceReveal() {
  hideDodgeCinematicItems();

  if (dodgeDiceTitleEl) {
    const titleTimer = setTimeout(() => {
      if (
        typeof activeScreen !== "undefined" &&
        activeScreen === "dodge" &&
        dodgeStage === "dice"
      ) {
        dodgeDiceTitleEl.classList.add("is-revealed");
      }
    }, 100);
    dodgeRevealTimers.push(titleTimer);
  }

  const stepInterval = 220;
  const lastDieIndex = dodgeDieButtons.length;

  dodgeDieButtons.forEach((btn, idx) => {
    const delay = 220 + idx * stepInterval;
    const timer = setTimeout(() => {
      if (
        typeof activeScreen !== "undefined" &&
        activeScreen === "dodge" &&
        dodgeStage === "dice"
      ) {
        if (idx === 0 && dodgeDieLabelEl) {
          dodgeDieLabelEl.classList.add("is-revealed");
        }
        btn.classList.add("is-revealed");
      }
    }, delay);
    dodgeRevealTimers.push(timer);
  });

  const restDelay = 220 + lastDieIndex * stepInterval + 360;
  [dodgeQuantityGroupEl, dodgeDiceActionsEl].filter(Boolean).forEach((group, idx) => {
    const timer = setTimeout(() => {
      if (
        typeof activeScreen !== "undefined" &&
        activeScreen === "dodge" &&
        dodgeStage === "dice"
      ) {
        group.classList.add("is-revealed");
      }
    }, restDelay + idx * 220);
    dodgeRevealTimers.push(timer);
  });
}

function clearDodgeDialogueTimer() {
  if (dodgeDialogueTimer !== null) {
    clearTimeout(dodgeDialogueTimer);
    dodgeDialogueTimer = null;
  }
}

function syncDodgeArenaSize() {
  if (!dodgeArenaEl) return;
  const rect = dodgeArenaEl.getBoundingClientRect();
  dodgeArenaWidth = rect.width > 40 ? rect.width : 460;
  dodgeArenaHeight = rect.height > 40 ? rect.height : 330;
}

function setViewVisibility(el, visible, displayMode = "flex") {
  if (!el) return;
  el.classList.toggle("is-hidden", !visible);
  el.style.display = visible ? displayMode : "none";
}

function syncDodgeStage() {
  setViewVisibility(dodgeArenaViewEl, dodgeStage === "arena", "flex");
  setViewVisibility(dodgeDialogueViewEl, dodgeStage === "dialogue", "flex");
  setViewVisibility(dodgeDiceViewEl, dodgeStage === "dice", "flex");
}

function renderDodgeMasks() {
  if (!dodgeMasksEl) return;
  dodgeMasksEl.innerHTML = Array.from({ length: DODGE_MAX_MASKS }, (_, idx) => {
    const isLost = idx >= dodgeMasksRemaining;
    return `<img src="assets/mask.png" alt="" class="defend-mask ${isLost ? "is-lost" : ""}" aria-hidden="true" />`;
  }).join("");
}

function updateDodgeTimerLabel() {
  if (!dodgeTimerEl) return;
  const shown = Math.max(0, dodgeRemainingSec).toFixed(1);
  dodgeTimerEl.textContent = `RESISTIR: ${shown}S`;
}

function updateDodgePlayerVisual(now = performance.now()) {
  if (!dodgePlayerEl) return;
  dodgePlayerEl.style.left = `${dodgePlayerX}px`;
  dodgePlayerEl.style.top = `${dodgePlayerY}px`;
  dodgePlayerEl.classList.toggle("is-invulnerable", now < dodgeInvulnUntilMs);
}

function clearDodgeProjectiles() {
  dodgeProjectiles = [];
  if (dodgeProjectilesEl) {
    dodgeProjectilesEl.innerHTML = "";
  }
}

function spawnSingleProjectile(offsetX = 0, speedBoost = 0, aimSpreadRad = 0) {
  if (!dodgeProjectilesEl) return;

  const progress = 1 - dodgeRemainingSec / DODGE_DURATION_SEC;
  const rampSpeed = progress * 85;
  const width = 16;
  const height = 28;
  const margin = 12;
  const maxSpawnX = Math.max(margin + width, dodgeArenaWidth - margin - width);
  const baseX = margin + Math.random() * (maxSpawnX - margin);
  const x = Math.max(margin, Math.min(maxSpawnX, baseX + offsetX));
  const y = -height - 8;

  const projCenterX = x + width / 2;
  const projCenterY = y + height / 2;
  const playerCenterX = dodgePlayerX + DODGE_PLAYER_SIZE_PX / 2;
  const playerCenterY = dodgePlayerY + DODGE_PLAYER_SIZE_PX / 2;

  const baseAngle = Math.atan2(playerCenterY - projCenterY, playerCenterX - projCenterX);
  const angle = baseAngle + aimSpreadRad;

  const speed =
    DODGE_PROJECTILE_SPEED_MIN +
    Math.random() * (DODGE_PROJECTILE_SPEED_MAX - DODGE_PROJECTILE_SPEED_MIN) +
    rampSpeed +
    speedBoost;

  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  const angleDeg = (angle * 180) / Math.PI - 90;

  const el = document.createElement("div");
  el.className = "dodge-projectile";
  el.style.width = `${width}px`;
  el.style.height = `${height}px`;
  el.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${angleDeg.toFixed(2)}deg)`;
  dodgeProjectilesEl.appendChild(el);

  dodgeProjectiles.push({
    x,
    y,
    vx,
    vy,
    angleDeg,
    width,
    height,
    el
  });
}

function spawnDodgeProjectile() {
  spawnSingleProjectile(0, 0, 0);

  const progress = 1 - dodgeRemainingSec / DODGE_DURATION_SEC;
  const extraChance = progress > 0.35 ? 0.55 : 0.3;
  if (Math.random() < extraChance) {
    const jitter = (Math.random() < 0.5 ? -1 : 1) * (36 + Math.random() * 44);
    const spread = (Math.random() - 0.5) * 0.22;
    spawnSingleProjectile(jitter, 25, spread);
  }
}

function stopDodgeLoop() {
  dodgeActiveRun = false;
  if (dodgeRafId !== null) {
    cancelAnimationFrame(dodgeRafId);
    dodgeRafId = null;
  }
}

function renderDodgeDieSelection() {
  if (typeof state === "undefined") return;
  dodgeDieButtons.forEach((btn) => {
    const sides = Number.parseInt(btn.dataset.sides, 10);
    btn.classList.toggle("is-selected", sides === state.selectedDie);
  });
  if (dodgeDiceCountInput) {
    dodgeDiceCountInput.value = state.diceCount;
  }
}

function renderDodgeRollResult(roll) {
  if (!dodgeArcaneOutcomeEl || !dodgeDiceTotalEl || !dodgeDiceRollsEl) return;
  if (!roll) {
    dodgeArcaneOutcomeEl.classList.add("is-hidden");
    dodgeDiceTotalEl.textContent = "—";
    dodgeDiceRollsEl.innerHTML = "";
    return;
  }
  dodgeArcaneOutcomeEl.classList.remove("is-hidden");
  dodgeDiceTotalEl.textContent = String(roll.total);
  dodgeDiceRollsEl.innerHTML = roll.results
    .map((val) => `<span class="roll-chip">${val}</span>`)
    .join("");
}

function rollDodgeDice() {
  if (typeof state === "undefined" || typeof clampCount !== "function") return;
  const sides = state.selectedDie;
  const count = clampCount(dodgeDiceCountInput ? dodgeDiceCountInput.value : state.diceCount);
  state.diceCount = count;

  const results = [];
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const value = Math.floor(Math.random() * sides) + 1;
    results.push(value);
    total += value;
  }

  dodgeLastRoll = { sides, count, results, total };
  if (typeof saveState === "function") saveState();
  renderDodgeRollResult(dodgeLastRoll);
  if (typeof renderDieSelection === "function") renderDieSelection();
}

function enterDodgeDiceStage() {
  stopDodgeLoop();
  clearDodgeDialogueTimer();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  dodgePressedKeys.clear();
  clearDodgeProjectiles();
  dodgeStage = "dice";
  dodgeLastRoll = null;
  renderDodgeRollResult(null);
  renderDodgeDieSelection();
  syncDodgeStage();
  playDodgeCinematicDiceReveal();
}

function skipDodgeDialogue() {
  if (typeof activeScreen === "undefined" || activeScreen !== "dodge" || dodgeStage !== "dialogue") {
    return;
  }
  clearDodgeDialogueTimer();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  enterDodgeDiceStage();
}

function enterDodgeDialogueStage() {
  stopDodgeLoop();
  clearDodgeDialogueTimer();
  hideDodgeCinematicItems();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  dodgePressedKeys.clear();
  clearDodgeProjectiles();
  dodgeStage = "dialogue";

  if (dodgeDialogueTextEl) {
    dodgeDialogueTextEl.textContent = DODGE_RAIN_DIALOGUE;
    dodgeDialogueTextEl.style.animation = "none";
    void dodgeDialogueTextEl.offsetWidth;
    dodgeDialogueTextEl.style.animation = "";
  }

  syncDodgeStage();
  if (typeof startDreamDialogueSound === "function") startDreamDialogueSound();

  const durationMs =
    typeof DREAM_DIALOGUE_DURATION_MS === "number"
      ? DREAM_DIALOGUE_DURATION_MS
      : DODGE_DIALOGUE_FALLBACK_MS;

  dodgeDialogueTimer = setTimeout(() => {
    if (typeof activeScreen === "undefined" || activeScreen !== "dodge" || dodgeStage !== "dialogue") {
      return;
    }
    if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
    enterDodgeDiceStage();
  }, durationMs);
}

function finishDodgeTurn(message, successSound = false) {
  stopDodgeLoop();
  clearDodgeDialogueTimer();
  hideDodgeCinematicItems();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  dodgePressedKeys.clear();
  if (successSound && typeof playParrySound === "function") {
    playParrySound();
  }
  if (typeof statusLine !== "undefined" && statusLine) {
    statusLine.textContent = message;
  }
  if (typeof setScreen === "function") {
    setScreen("menu");
  }
}

function handleDodgePlayerHit(now) {
  if (now < dodgeInvulnUntilMs || !dodgeActiveRun || dodgeStage !== "arena") return;

  dodgeInvulnUntilMs = now + DODGE_INVULN_DURATION_MS;
  dodgeMasksRemaining = Math.max(0, dodgeMasksRemaining - 1);
  renderDodgeMasks();

  const lostMasks = getDodgeLostMasksCount();

  if (lostMasks >= DODGE_LOST_MASKS_FOR_DICE) {
    enterDodgeDialogueStage();
    return;
  }

  if (dodgeStatusEl) {
    dodgeStatusEl.textContent = `ATINJIDO (${lostMasks}/${DODGE_LOST_MASKS_FOR_DICE} MÁSCARAS) — -1 MÁSCARA`;
  }
}

function hasOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function stepDodgeFrame(now) {
  if (
    !dodgeActiveRun ||
    dodgeStage !== "arena" ||
    typeof activeScreen === "undefined" ||
    activeScreen !== "dodge"
  ) {
    dodgeRafId = null;
    return;
  }

  const dt = Math.min((now - dodgeLastFrameTime) / 1000, 0.05);
  dodgeLastFrameTime = now;

  dodgeRemainingSec = Math.max(0, dodgeRemainingSec - dt);
  updateDodgeTimerLabel();

  if (dodgeRemainingSec <= 0) {
    finishDodgeTurn("ESQUIVA CONCLUÍDA — ATAQUES DESVIADOS", true);
    return;
  }

  let moveX = 0;
  let moveY = 0;
  if (dodgePressedKeys.has("ArrowLeft") || dodgePressedKeys.has("KeyA")) moveX -= 1;
  if (dodgePressedKeys.has("ArrowRight") || dodgePressedKeys.has("KeyD")) moveX += 1;
  if (dodgePressedKeys.has("ArrowUp") || dodgePressedKeys.has("KeyW")) moveY -= 1;
  if (dodgePressedKeys.has("ArrowDown") || dodgePressedKeys.has("KeyS")) moveY += 1;

  if (moveX !== 0 && moveY !== 0) {
    const invSqrt2 = 0.70710678;
    moveX *= invSqrt2;
    moveY *= invSqrt2;
  }

  const pad = 6;
  const minX = pad;
  const maxX = Math.max(minX, dodgeArenaWidth - DODGE_PLAYER_SIZE_PX - pad);
  const minY = pad;
  const maxY = Math.max(minY, dodgeArenaHeight - DODGE_PLAYER_SIZE_PX - pad);

  dodgePlayerX = Math.max(minX, Math.min(maxX, dodgePlayerX + moveX * DODGE_PLAYER_SPEED_PX * dt));
  dodgePlayerY = Math.max(minY, Math.min(maxY, dodgePlayerY + moveY * DODGE_PLAYER_SPEED_PX * dt));
  updateDodgePlayerVisual(now);

  dodgeSpawnTimerMs += dt * 1000;
  if (dodgeSpawnTimerMs >= dodgeNextSpawnDelayMs) {
    dodgeSpawnTimerMs = 0;
    spawnDodgeProjectile();
    const progress = 1 - dodgeRemainingSec / DODGE_DURATION_SEC;
    const minDelay = Math.max(155, DODGE_SPAWN_INTERVAL_MIN_MS - progress * 75);
    const maxDelay = Math.max(270, DODGE_SPAWN_INTERVAL_MAX_MS - progress * 160);
    dodgeNextSpawnDelayMs = minDelay + Math.random() * (maxDelay - minDelay);
  }

  const hitboxShrink = 5;
  const px = dodgePlayerX + hitboxShrink;
  const py = dodgePlayerY + hitboxShrink;
  const pw = Math.max(8, DODGE_PLAYER_SIZE_PX - hitboxShrink * 2);
  const ph = Math.max(8, DODGE_PLAYER_SIZE_PX - hitboxShrink * 2);

  for (let i = dodgeProjectiles.length - 1; i >= 0; i -= 1) {
    const proj = dodgeProjectiles[i];
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) rotate(${proj.angleDeg.toFixed(2)}deg)`;

    if (
      now >= dodgeInvulnUntilMs &&
      hasOverlap(px, py, pw, ph, proj.x + 2, proj.y + 2, proj.width - 4, proj.height - 4)
    ) {
      handleDodgePlayerHit(now);
      if (!dodgeActiveRun || dodgeStage !== "arena") return;
    }

    if (
      proj.y > dodgeArenaHeight + 36 ||
      proj.y < -60 ||
      proj.x < -60 ||
      proj.x > dodgeArenaWidth + 60
    ) {
      proj.el.remove();
      dodgeProjectiles.splice(i, 1);
    }
  }

  dodgeRafId = requestAnimationFrame(stepDodgeFrame);
}

function resetDodgeSession() {
  stopDodgeLoop();
  clearDodgeDialogueTimer();
  hideDodgeCinematicItems();
  if (typeof stopDreamDialogueSound === "function") stopDreamDialogueSound();
  dodgePressedKeys.clear();
  clearDodgeProjectiles();
  dodgeStage = "arena";
  dodgeLastRoll = null;

  dodgeMasksRemaining = DODGE_MAX_MASKS;
  dodgeRemainingSec = DODGE_DURATION_SEC;
  dodgeSpawnTimerMs = 0;
  dodgeNextSpawnDelayMs = 250;
  dodgeInvulnUntilMs = 0;

  if (dodgeStatusEl) {
    dodgeStatusEl.textContent = "WASD OU SETAS PARA MOVER A MÁSCARA";
  }

  renderDodgeMasks();
  updateDodgeTimerLabel();
  renderDodgeRollResult(null);
  renderDodgeDieSelection();
  syncDodgeStage();
  syncDodgeArenaSize();

  dodgePlayerX = Math.max(8, (dodgeArenaWidth - DODGE_PLAYER_SIZE_PX) / 2);
  dodgePlayerY = Math.max(8, dodgeArenaHeight - DODGE_PLAYER_SIZE_PX - 26);
  updateDodgePlayerVisual(performance.now());
}

function startDodgeLoop() {
  if (dodgeStage !== "arena") return;
  stopDodgeLoop();
  syncDodgeArenaSize();
  dodgePlayerX = Math.max(8, Math.min(dodgeArenaWidth - DODGE_PLAYER_SIZE_PX - 8, dodgePlayerX));
  dodgePlayerY = Math.max(8, Math.min(dodgeArenaHeight - DODGE_PLAYER_SIZE_PX - 8, dodgePlayerY));
  updateDodgePlayerVisual(performance.now());
  dodgeActiveRun = true;
  dodgeLastFrameTime = performance.now();
  dodgeRafId = requestAnimationFrame(stepDodgeFrame);
}

function handleDodgeKeydown(event) {
  if (typeof activeScreen === "undefined" || activeScreen !== "dodge") return false;

  if (dodgeStage === "dialogue") {
    event.preventDefault();
    skipDodgeDialogue();
    return true;
  }

  if (dodgeStage !== "arena") return false;

  const movementCodes = [
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD"
  ];
  if (movementCodes.includes(event.code)) {
    event.preventDefault();
    dodgePressedKeys.add(event.code);
    return true;
  }
  return false;
}

if (dodgeDialogueViewEl) {
  dodgeDialogueViewEl.addEventListener("click", () => {
    skipDodgeDialogue();
  });
}

dodgeDieButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (typeof state === "undefined") return;
    state.selectedDie = Number.parseInt(btn.dataset.sides, 10);
    if (typeof saveState === "function") saveState();
    if (typeof renderDieSelection === "function") renderDieSelection();
    renderDodgeDieSelection();
  });
});

if (dodgeBtnDec) {
  dodgeBtnDec.addEventListener("click", () => {
    if (typeof state === "undefined" || typeof clampCount !== "function") return;
    state.diceCount = clampCount(state.diceCount - 1);
    if (typeof saveState === "function") saveState();
    if (typeof renderDieSelection === "function") renderDieSelection();
    renderDodgeDieSelection();
  });
}

if (dodgeBtnInc) {
  dodgeBtnInc.addEventListener("click", () => {
    if (typeof state === "undefined" || typeof clampCount !== "function") return;
    state.diceCount = clampCount(state.diceCount + 1);
    if (typeof saveState === "function") saveState();
    if (typeof renderDieSelection === "function") renderDieSelection();
    renderDodgeDieSelection();
  });
}

if (dodgeDiceCountInput) {
  dodgeDiceCountInput.addEventListener("change", () => {
    if (typeof state === "undefined" || typeof clampCount !== "function") return;
    state.diceCount = clampCount(dodgeDiceCountInput.value);
    if (typeof saveState === "function") saveState();
    if (typeof renderDieSelection === "function") renderDieSelection();
    renderDodgeDieSelection();
  });
}

if (dodgeBtnRoll) {
  dodgeBtnRoll.addEventListener("click", rollDodgeDice);
}

window.addEventListener("keyup", (event) => {
  dodgePressedKeys.delete(event.code);
});

window.addEventListener("blur", () => {
  dodgePressedKeys.clear();
});

window.addEventListener("resize", () => {
  if (typeof activeScreen !== "undefined" && activeScreen === "dodge" && dodgeStage === "arena") {
    syncDodgeArenaSize();
  }
});

if (btnDodgeReturn) {
  btnDodgeReturn.addEventListener("click", () => {
    if (typeof setScreen === "function") {
      setScreen("menu");
    }
  });
}