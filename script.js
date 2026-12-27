const canvas = document.getElementById("bg-canvas");
const ctx = canvas.getContext("2d");

const gameCard = document.getElementById("game-card");
const wordDisplay = document.getElementById("word-display");
const hintText = document.getElementById("hint-text");
const wrongCountEl = document.getElementById("wrong-count");
const livesRow = document.getElementById("lives-row");
const keyboardDiv = document.getElementById("keyboard");
const revealBtn = document.getElementById("reveal-btn");
const newWordBtn = document.getElementById("new-word-btn");
const soundBtn = document.getElementById("sound-btn");

const gameModal = document.getElementById("game-modal");
const modalEmoji = document.getElementById("modal-emoji");
const modalTitle = document.getElementById("modal-title");
const modalMessage = document.getElementById("modal-message");
const modalStats = document.getElementById("modal-stats");
const playAgainBtn = document.getElementById("play-again-btn");

const statScoreEl = document.getElementById("stat-score");
const statStreakEl = document.getElementById("stat-streak");
const statBestEl = document.getElementById("stat-best");
const statRecordEl = document.getElementById("stat-record");

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const MAX_GUESSES = 6;
const STORE_KEY = "hangman3d-stats";

const savedStats = (() => {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
  } catch {
    return {};
  }
})();

const state = {
  difficulty: "all",
  currentWord: "",
  lastWord: "",
  guessedSet: new Set(),
  wrongCount: 0,
  hintUsed: false,
  roundOver: false,
  soundOn: false,
  audioCtx: null,
  score: savedStats.score || 0,
  streak: savedStats.streak || 0,
  best: savedStats.best || 0,
  wins: savedStats.wins || 0,
  losses: savedStats.losses || 0,
  orbs: [],
  confetti: [],
};

const saveStats = () => {
  try {
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({
        score: state.score,
        streak: state.streak,
        best: state.best,
        wins: state.wins,
        losses: state.losses,
      })
    );
  } catch {
    // Ignore storage errors
  }
};

const updateStatsUI = () => {
  statScoreEl.textContent = String(state.score);
  statStreakEl.textContent = `${state.streak} 🔥`;
  statBestEl.textContent = String(state.best);
  statRecordEl.textContent = `${state.wins}W / ${state.losses}L`;
};

/* --- Web Audio Synth SFX --- */
const playTone = (type) => {
  if (!state.soundOn) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  if (!state.audioCtx) state.audioCtx = new AudioCtx();
  const ac = state.audioCtx;
  if (ac.state === "suspended") ac.resume().catch(() => {});

  const now = ac.currentTime;
  const beep = (freq, start, dur, wave = "sine", vol = 0.14) => {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.001, now + start);
    gain.gain.linearRampToValueAtTime(vol, now + start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  };

  if (type === "correct") {
    beep(523.25, 0, 0.14, "triangle", 0.16);
    beep(659.25, 0.06, 0.18, "triangle", 0.14);
  } else if (type === "wrong") {
    beep(210, 0, 0.16, "sawtooth", 0.08);
    beep(165, 0.1, 0.22, "sawtooth", 0.08);
  } else if (type === "win") {
    beep(523.25, 0, 0.16, "triangle", 0.18);
    beep(659.25, 0.11, 0.16, "triangle", 0.18);
    beep(783.99, 0.22, 0.2, "triangle", 0.18);
    beep(1046.5, 0.34, 0.42, "triangle", 0.18);
  } else if (type === "lose") {
    beep(280, 0, 0.22, "sawtooth", 0.09);
    beep(220, 0.18, 0.26, "sawtooth", 0.09);
    beep(155, 0.38, 0.48, "sawtooth", 0.09);
  }
};

/* --- Background & Confetti Canvas --- */
const resizeCanvas = () => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  state.orbs = Array.from({ length: 22 }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    r: 1.5 + Math.random() * 2.8,
    vx: (Math.random() - 0.5) * 0.35,
    vy: (Math.random() - 0.5) * 0.35,
    color: Math.random() > 0.5 ? "rgba(56,189,248,0.28)" : "rgba(244,114,182,0.24)",
  }));
};

const spawnConfetti = () => {
  if (prefersReducedMotion) return;
  const colors = ["#38bdf8", "#a78bfa", "#f472b6", "#34d399", "#fde047"];
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  for (let i = 0; i < 85; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 3 + Math.random() * 8;
    state.confetti.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 3.5,
      size: 5 + Math.random() * 5,
      color: colors[i % colors.length],
      life: 1,
      rot: Math.random() * Math.PI,
    });
  }
};

const renderBg = () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  ctx.clearRect(0, 0, w, h);

  for (const orb of state.orbs) {
    if (!prefersReducedMotion) {
      orb.x += orb.vx;
      orb.y += orb.vy;
      if (orb.x < -10) orb.x = w + 10;
      if (orb.x > w + 10) orb.x = -10;
      if (orb.y < -10) orb.y = h + 10;
      if (orb.y > h + 10) orb.y = -10;
    }
    ctx.fillStyle = orb.color;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
    ctx.fill();
  }

  state.confetti = state.confetti.filter((p) => p.life > 0.02);
  for (const p of state.confetti) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.22;
    p.life -= 0.014;
    p.rot += 0.14;
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
    ctx.restore();
  }

  requestAnimationFrame(renderBg);
};

/* --- Interactive 3D Card Tilt --- */
window.addEventListener("pointermove", (e) => {
  if (prefersReducedMotion) return;
  const rect = gameCard.getBoundingClientRect();
  const cx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const cy = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  gameCard.style.setProperty("--ry", `${((cx - 0.5) * 9).toFixed(2)}deg`);
  gameCard.style.setProperty("--rx", `${((0.5 - cy) * 7).toFixed(2)}deg`);
  gameCard.style.setProperty("--mx", `${(cx * 100).toFixed(1)}%`);
  gameCard.style.setProperty("--my", `${(cy * 100).toFixed(1)}%`);
});

gameCard.addEventListener("pointerleave", () => {
  gameCard.style.setProperty("--rx", "0deg");
  gameCard.style.setProperty("--ry", "0deg");
});

/* --- Word Pool & UI Rendering --- */
const getPool = () => {
  const filtered = wordList.filter(({ word }) => {
    const len = word.length;
    if (state.difficulty === "easy") return len <= 6;
    if (state.difficulty === "medium") return len >= 7 && len <= 8;
    if (state.difficulty === "hard") return len >= 9;
    return true;
  });
  return filtered.length ? filtered : wordList;
};

const renderLives = () => {
  livesRow.replaceChildren(
    ...Array.from({ length: MAX_GUESSES }, (_, i) => {
      const span = document.createElement("span");
      span.className = "heart";
      span.textContent = "❤️";
      if (i >= MAX_GUESSES - state.wrongCount) span.classList.add("is-lost");
      return span;
    })
  );
  wrongCountEl.textContent = `${state.wrongCount} / ${MAX_GUESSES}`;
  document.querySelectorAll(".figure-part").forEach((el) => {
    const partNum = Number(el.dataset.part);
    el.classList.toggle("is-visible", partNum <= state.wrongCount);
  });
};

const renderWord = () => {
  wordDisplay.replaceChildren(
    ...[...state.currentWord].map((ch) => {
      const li = document.createElement("li");
      li.className = "letter";
      if (state.guessedSet.has(ch)) {
        li.textContent = ch;
        li.classList.add("guessed");
      }
      return li;
    })
  );
};

const finishRound = (isVictory) => {
  state.roundOver = true;
  if (isVictory) {
    const bonus = Math.max(10, (MAX_GUESSES - state.wrongCount) * 5 + (state.hintUsed ? 0 : 10));
    state.score += bonus;
    state.streak += 1;
    state.best = Math.max(state.best, state.streak);
    state.wins += 1;
    playTone("win");
    spawnConfetti();
    modalEmoji.textContent = "🏆";
    modalTitle.textContent = "You Won!";
    modalMessage.replaceChildren("You guessed ", Object.assign(document.createElement("b"), { textContent: state.currentWord }), ` (+${bonus} pts)`);
  } else {
    state.streak = 0;
    state.losses += 1;
    playTone("lose");
    modalEmoji.textContent = "💀";
    modalTitle.textContent = "Game Over!";
    modalMessage.replaceChildren("The word was ", Object.assign(document.createElement("b"), { textContent: state.currentWord }));
  }

  saveStats();
  updateStatsUI();
  modalStats.textContent = `Score: ${state.score}  ·  Streak: ${state.streak}  ·  Best: ${state.best}`;
  gameModal.classList.add("show");
};

const guessLetter = (letter) => {
  if (state.roundOver || state.guessedSet.has(letter)) return;
  const btn = keyboardDiv.querySelector(`button[data-letter="${letter}"]`);
  if (!btn) return;

  state.guessedSet.add(letter);
  btn.disabled = true;

  if (state.currentWord.includes(letter)) {
    btn.classList.add("is-correct");
    playTone("correct");
    renderWord();
    const allFound = [...state.currentWord].every((ch) => state.guessedSet.has(ch));
    if (allFound) finishRound(true);
  } else {
    btn.classList.add("is-wrong");
    state.wrongCount += 1;
    playTone("wrong");
    renderLives();
    gameCard.classList.remove("shake");
    void gameCard.offsetWidth;
    gameCard.classList.add("shake");
    if (state.wrongCount >= MAX_GUESSES) finishRound(false);
  }
};

const startNewRound = () => {
  const pool = getPool();
  let pick = pool[Math.floor(Math.random() * pool.length)];
  if (pool.length > 1) {
    let tries = 0;
    while (pick.word.toLowerCase() === state.lastWord && tries < 8) {
      pick = pool[Math.floor(Math.random() * pool.length)];
      tries += 1;
    }
  }

  state.currentWord = pick.word.toLowerCase();
  state.lastWord = state.currentWord;
  state.guessedSet = new Set();
  state.wrongCount = 0;
  state.hintUsed = false;
  state.roundOver = false;

  hintText.textContent = pick.hint;
  revealBtn.disabled = false;
  gameModal.classList.remove("show");

  keyboardDiv.querySelectorAll("button").forEach((btn) => {
    btn.disabled = false;
    btn.classList.remove("is-correct", "is-wrong");
  });

  renderLives();
  renderWord();
};

/* --- Build Keyboard --- */
for (let i = 97; i <= 122; i++) {
  const ch = String.fromCharCode(i);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.dataset.letter = ch;
  btn.textContent = ch;
  btn.addEventListener("click", () => guessLetter(ch));
  keyboardDiv.appendChild(btn);
}

/* --- Controls --- */
window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (state.roundOver && e.key === "Enter") {
    startNewRound();
    return;
  }
  const key = e.key.toLowerCase();
  if (/^[a-z]$/.test(key)) guessLetter(key);
});

revealBtn.addEventListener("click", () => {
  if (state.roundOver || state.hintUsed) return;
  const remaining = [...new Set([...state.currentWord].filter((ch) => !state.guessedSet.has(ch)))];
  if (!remaining.length) return;
  state.hintUsed = true;
  revealBtn.disabled = true;
  guessLetter(remaining[Math.floor(Math.random() * remaining.length)]);
});

newWordBtn.addEventListener("click", startNewRound);
playAgainBtn.addEventListener("click", startNewRound);

document.querySelectorAll(".diff-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.difficulty = btn.dataset.diff;
    document.querySelectorAll(".diff-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
    startNewRound();
  });
});

soundBtn.addEventListener("click", () => {
  state.soundOn = !state.soundOn;
  soundBtn.classList.toggle("is-active", state.soundOn);
  soundBtn.setAttribute("aria-pressed", String(state.soundOn));
  soundBtn.textContent = state.soundOn ? "🔊 Sound" : "🔇 Sound";
  if (state.soundOn) playTone("correct");
});

/* --- Boot --- */
window.addEventListener("resize", resizeCanvas);
resizeCanvas();
requestAnimationFrame(renderBg);
updateStatsUI();
startNewRound();
