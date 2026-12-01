(() => {
  "use strict";

  const STORAGE_KEY = "advent-av-2026-progress-v1";
  const CONFIG_URL = "./config.json";
  const DAY_COUNT = 8;

  const elements = {
    calendarGrid: document.getElementById("calendarGrid"),
    progressValue: document.getElementById("progressValue"),
    progressFill: document.getElementById("progressFill"),
    cardModal: document.getElementById("cardModal"),
    closeCardButton: document.getElementById("closeCardButton"),
    modalDate: document.getElementById("modalDate"),
    modalHint: document.getElementById("modalHint"),
    modalBottomNote: document.getElementById("modalBottomNote"),
    cardFrontDate: document.getElementById("cardFrontDate"),
    cardStage: document.getElementById("cardStage"),
    cardTilt: document.getElementById("cardTilt"),
    cardFlip: document.getElementById("cardFlip"),
    cardContentMount: document.getElementById("cardContentMount"),
    openDebugButton: document.getElementById("openDebugButton"),
    debugModal: document.getElementById("debugModal"),
    closeDebugButton: document.getElementById("closeDebugButton"),
    unlockAllButton: document.getElementById("unlockAllButton"),
    resetProgressButton: document.getElementById("resetProgressButton"),
    debugDayList: document.getElementById("debugDayList"),
    debugFootnote: document.getElementById("debugFootnote"),
    toast: document.getElementById("toast")
  };

  let config = null;
  let days = [];
  let progress = { unlocked: [], revealed: [] };
  let activeDay = null;
  let lastFocusedElement = null;
  let toastTimer = null;

  function readProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { unlocked: [], revealed: [] };
      const parsed = JSON.parse(raw);
      const validDates = new Set(days.map((day) => day.date));
      const unlocked = Array.isArray(parsed.unlocked) ? parsed.unlocked.filter((date) => validDates.has(date)) : [];
      const revealed = Array.isArray(parsed.revealed) ? parsed.revealed.filter((date) => validDates.has(date)) : [];
      return {
        unlocked: [...new Set(unlocked)].filter((date) => !revealed.includes(date)),
        revealed: [...new Set(revealed)]
      };
    } catch (error) {
      console.warn("Impossibile leggere i progressi salvati:", error);
      return { unlocked: [], revealed: [] };
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        unlocked: progress.unlocked,
        revealed: progress.revealed,
        updatedAt: new Date().toISOString()
      }));
      return true;
    } catch (error) {
      console.warn("Impossibile salvare i progressi:", error);
      showToast("Il browser non ha permesso di salvare i progressi.");
      return false;
    }
  }

  function getItalianDateTime() {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: config.timezone || "Europe/Rome",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return {
      date: `${values.year}-${values.month}-${values.day}`,
      hour: Number(values.hour),
      minute: Number(values.minute),
      second: Number(values.second)
    };
  }

  function isPastUnlockTime(day) {
    const now = getItalianDateTime();
    const today = now.date;
    if (today > day.date) return true;
    if (today < day.date) return false;
    return now.hour >= Number(config.unlockHour ?? 7);
  }

  function isRevealed(day) {
    return progress.revealed.includes(day.date);
  }

  function isUnlocked(day) {
    return isRevealed(day) || progress.unlocked.includes(day.date);
  }

  function syncScheduledUnlocks() {
    let changed = false;
    days.forEach((day) => {
      if (day.debugUnlock === true && isPastUnlockTime(day) && !isUnlocked(day)) {
        progress.unlocked.push(day.date);
        changed = true;
      }
    });
    if (changed) {
      progress.unlocked = [...new Set(progress.unlocked)];
      saveProgress();
    }
  }

  function formatDayLong(dateString) {
    const date = new Date(`${dateString}T12:00:00Z`);
    return new Intl.DateTimeFormat("it-IT", {
      weekday: "long",
      day: "numeric",
      month: "long",
      // year: "numeric",
      timeZone: "UTC"
    }).format(date).replace(/\b\w/g, (char) => char.toUpperCase());
  }

  function formatDayShort(dateString) {
    const date = new Date(`${dateString}T12:00:00Z`);
    return new Intl.DateTimeFormat("it-IT", {
      weekday: "short",
      timeZone: "UTC"
    }).format(date).replace(".", "").toUpperCase();
  }

  function formatDoorDate(dateString) {
    const date = new Date(`${dateString}T12:00:00Z`);
    return new Intl.DateTimeFormat("it-IT", {
      day: "2-digit",
      month: "long",
      timeZone: "UTC"
    }).format(date).toUpperCase();
  }

  function getDayLockMessage(day) {
    if (day.debugUnlock !== true) {
      return "Questa casella è disattivata nella configurazione.";
    }
    const date = new Date(`${day.date}T12:00:00Z`);
    const dateText = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", timeZone: "UTC" }).format(date);
    const hour = String(config.unlockHour ?? 7).padStart(2, "0");
    return `Si sbloccherà il ${dateText} alle ${hour}:00, ora italiana.`;
  }

  function createDayDoor(day) {
    const unlocked = isUnlocked(day);
    const revealed = isRevealed(day);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "day-door";
    if (unlocked) button.classList.add("is-unlocked");
    if (revealed) button.classList.add("is-opened");
    button.disabled = !unlocked;
    button.setAttribute("aria-label", `${formatDayLong(day.date)}: ${revealed ? "carta aperta, visualizza" : unlocked ? "carta sbloccata, apri" : "carta bloccata"}`);
    button.title = unlocked ? "Apri o rivedi la carta" : getDayLockMessage(day);

    const sparkle = document.createElement("span");
    sparkle.className = "door-sparkle";
    sparkle.setAttribute("aria-hidden", "true");
    sparkle.textContent = revealed ? "✧" : "✦";

    const number = document.createElement("span");
    number.className = "door-number";
    number.textContent = day.date.slice(-2);

    const weekday = document.createElement("span");
    weekday.className = "door-weekday";
    weekday.textContent = formatDayShort(day.date);

    const status = document.createElement("span");
    status.className = "door-status";
    const symbol = document.createElement("span");
    symbol.className = "door-status-symbol";
    symbol.setAttribute("aria-hidden", "true");
    symbol.textContent = revealed ? "✧" : unlocked ? "♡" : "⌑";
    const label = document.createElement("span");
    label.textContent = revealed ? "Aperta" : unlocked ? "Sbloccata" : "Bloccata";
    status.append(symbol, label);

    button.append(sparkle, number, weekday, status);
    if (unlocked) button.addEventListener("click", () => openCard(day));
    return button;
  }

  function renderCalendar() {
    const fragment = document.createDocumentFragment();
    days.forEach((day) => fragment.appendChild(createDayDoor(day)));
    elements.calendarGrid.replaceChildren(fragment);
    const revealedCount = days.filter(isRevealed).length;
    elements.progressValue.textContent = `${revealedCount}/${DAY_COUNT}`;
    elements.progressFill.style.width = `${(revealedCount / DAY_COUNT) * 100}%`;
  }

  function renderDebugList() {
    if (!config.debug?.enabled) return;
    const fragment = document.createDocumentFragment();
    days.forEach((day) => {
      const row = document.createElement("div");
      row.className = "debug-day-row";
      const name = document.createElement("div");
      name.className = "debug-day-name";
      name.textContent = formatDayLong(day.date);
      const meta = document.createElement("span");
      meta.className = "debug-day-meta";
      meta.textContent = `flag: ${day.debugUnlock === true ? "true" : "false"}`;
      name.appendChild(meta);

      const state = document.createElement("span");
      state.className = "debug-state";
      if (isRevealed(day)) {
        state.textContent = "Aperta";
        state.classList.add("is-done");
      } else if (isUnlocked(day)) {
        state.textContent = "Sbloccata";
      } else {
        state.textContent = "Bloccata";
        state.classList.add("is-locked");
      }
      row.append(name, state);
      fragment.appendChild(row);
    });
    elements.debugDayList.replaceChildren(fragment);

    // Add listener to each row to unlock the day when clicked
    elements.debugDayList.querySelectorAll(".debug-day-row").forEach((row, index) => {
      row.addEventListener("click", () => {
        const day = days[index];
        if (!isUnlocked(day)) {
          unlockDay(day);
        }
      });
    });
  }

  function refreshUI() {
    syncScheduledUnlocks();
    renderCalendar();
    renderDebugList();
    if (activeDay) updateCardStatus(activeDay);
  }

  function setModalVisibility(modal, visible) {
    modal.hidden = !visible;
    modal.setAttribute("aria-hidden", String(!visible));
    document.body.classList.toggle("modal-open", visible || !elements.cardModal.hidden || !elements.debugModal.hidden);
  }

  function openCard(day) {
    if (!isUnlocked(day)) return;
    activeDay = day;
    lastFocusedElement = document.activeElement;
    elements.modalDate.textContent = formatDayLong(day.date);
    elements.cardFrontDate.textContent = formatDoorDate(day.date);

    const template = document.getElementById(`card-template-${day.date}`);
    elements.cardContentMount.replaceChildren();
    if (template instanceof HTMLTemplateElement) {
      elements.cardContentMount.appendChild(template.content.cloneNode(true));
    } else {
      const fallback = document.createElement("p");
      fallback.textContent = "Aggiungi il contenuto personalizzato per questa carta nel file index.html.";
      elements.cardContentMount.appendChild(fallback);
    }

    elements.cardStage.classList.toggle("is-revealed", isRevealed(day));
    elements.cardFlip.setAttribute("aria-label", isRevealed(day) ? "Carta già aperta" : "Tocca per aprire la carta");
    updateCardStatus(day);
    resetTilt();
    setModalVisibility(elements.cardModal, true);
    elements.closeCardButton.focus({ preventScroll: true });
  }

  function updateCardStatus(day) {
    if (!day) return;
    const alreadyRevealed = isRevealed(day);
    elements.modalHint.textContent = alreadyRevealed
      ? "Hai già aperto la sorpresa, qui puoi rivederla."
      : "Tocca la carta per scoprire la tua sorpresa.";
    elements.modalBottomNote.textContent = alreadyRevealed
      ? "Regalo già aperto."
      : "Tocca per scoprire.";
  }

  function revealActiveCard() {
    if (!activeDay || isRevealed(activeDay) || !isUnlocked(activeDay)) return;

    // Il giorno passa da "sbloccato" ad "aperto": da ora è sempre consultabile.
    progress.unlocked = progress.unlocked.filter((date) => date !== activeDay.date);
    progress.revealed.push(activeDay.date);
    progress.revealed = [...new Set(progress.revealed)];
    saveProgress();

    elements.cardStage.classList.add("is-revealed");
    elements.cardFlip.setAttribute("aria-label", "Carta già aperta");
    updateCardStatus(activeDay);
    renderCalendar();
    renderDebugList();
  }

  function closeCard() {
    setModalVisibility(elements.cardModal, false);
    activeDay = null;
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus({ preventScroll: true });
    }
  }

  function openDebug() {
    if (!config.debug?.enabled) return;
    lastFocusedElement = document.activeElement;
    renderDebugList();
    setModalVisibility(elements.debugModal, true);
    elements.closeDebugButton.focus({ preventScroll: true });
  }

  function closeDebug() {
    setModalVisibility(elements.debugModal, false);
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus({ preventScroll: true });
    }
  }

  function unlockAll() {
    const alreadyOpened = new Set(progress.revealed);
    progress.unlocked = days.map((day) => day.date).filter((date) => !alreadyOpened.has(date));
    saveProgress();
    refreshUI();
    showToast("Tutte le carte non ancora aperte sono state sbloccate.");
  }

  function unlockDay(day) {
    if (!day || !days.some((d) => d.date === day.date)) return;
    if (isUnlocked(day)) return;
    progress.unlocked.push(day.date);
    progress.unlocked = [...new Set(progress.unlocked)];
    saveProgress();
    refreshUI();
    showToast(`La carta del ${formatDayLong(day.date)} è stata sbloccata.`);
  }

  function resetProgress() {
    const confirmed = window.confirm("Vuoi davvero azzerare tutte le carte aperte e sbloccate su questo browser?");
    if (!confirmed) return;
    progress = { unlocked: [], revealed: [] };
    saveProgress();
    activeDay = null;
    setModalVisibility(elements.cardModal, false);
    refreshUI();
    elements.debugFootnote.textContent = "Progressi azzerati. Gli sblocchi automatici torneranno disponibili in base alla configurazione e all'orario.";
    showToast("Progressi resettati.");
  }

  function resetTilt() {
    elements.cardTilt.style.setProperty("--tilt-x", "0deg");
    elements.cardTilt.style.setProperty("--tilt-y", "0deg");
    elements.cardTilt.style.setProperty("--glare-x", "50%");
    elements.cardTilt.style.setProperty("--glare-y", "50%");
  }

  function updateTilt(event) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = elements.cardTilt.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const rotateY = (x - 0.5) * 13;
    const rotateX = (0.5 - y) * 13;
    elements.cardTilt.style.setProperty("--tilt-x", `${rotateX.toFixed(2)}deg`);
    elements.cardTilt.style.setProperty("--tilt-y", `${rotateY.toFixed(2)}deg`);
    elements.cardTilt.style.setProperty("--glare-x", `${(x * 100).toFixed(1)}%`);
    elements.cardTilt.style.setProperty("--glare-y", `${(y * 100).toFixed(1)}%`);
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => elements.toast.classList.remove("is-visible"), 2800);
  }

  function showConfigError(error) {
    console.error("Errore di configurazione del calendario:", error);
    document.body.innerHTML = `
      <main class="config-error">
        <h1>Advent A♥V 2026</h1>
        <p>Non riesco a leggere <strong>config.json</strong>. Avvia il sito tramite un piccolo server locale (non aprire direttamente index.html con file://) e verifica che i quattro file siano nella stessa cartella.</p>
        <p>Da quella cartella puoi eseguire <code>python -m http.server 8000</code> e aprire <code>http://localhost:8000</code>.</p>
      </main>`;
  }

  function validateConfig(loaded) {
    if (!loaded || !Array.isArray(loaded.days)) throw new Error("config.json deve contenere un array 'days'.");
    const sortedDays = [...loaded.days].sort((a, b) => a.date.localeCompare(b.date));
    if (sortedDays.length !== DAY_COUNT) throw new Error(`Sono richiesti esattamente ${DAY_COUNT} giorni.`);
    sortedDays.forEach((day) => {
      if (!/^2026-12-(1[89]|2[0-5])$/.test(day.date)) throw new Error(`Data non valida: ${day.date}`);
      if (typeof day.debugUnlock !== "boolean") throw new Error(`La flag debugUnlock di ${day.date} deve essere true o false.`);
    });
    const uniqueDates = new Set(sortedDays.map((day) => day.date));
    if (uniqueDates.size !== DAY_COUNT) throw new Error("Le date in config.json devono essere tutte diverse.");
    if (!loaded.debug || typeof loaded.debug.enabled !== "boolean") throw new Error("Imposta debug.enabled a true o false in config.json.");
    const unlockHour = Number(loaded.unlockHour ?? 7);
    if (!Number.isInteger(unlockHour) || unlockHour < 0 || unlockHour > 23) throw new Error("unlockHour deve essere un numero tra 0 e 23.");
    return { ...loaded, unlockHour, timezone: loaded.timezone || "Europe/Rome" , days: sortedDays };
  }

  function attachEvents() {
    elements.closeCardButton.addEventListener("click", closeCard);
    elements.cardModal.addEventListener("click", (event) => {
      if (event.target === elements.cardModal) closeCard();
    });
    elements.cardFlip.addEventListener("click", revealActiveCard);
    elements.cardFlip.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === " ") && !isRevealed(activeDay || { date: "" })) {
        event.preventDefault();
        revealActiveCard();
      }
    });
    elements.cardTilt.addEventListener("pointerdown", updateTilt);
    elements.cardTilt.addEventListener("pointermove", updateTilt);
    elements.cardTilt.addEventListener("pointerleave", resetTilt);
    elements.cardTilt.addEventListener("pointercancel", resetTilt);

    elements.openDebugButton.addEventListener("click", openDebug);
    elements.closeDebugButton.addEventListener("click", closeDebug);
    elements.debugModal.addEventListener("click", (event) => {
      if (event.target === elements.debugModal) closeDebug();
    });
    elements.unlockAllButton.addEventListener("click", unlockAll);
    elements.resetProgressButton.addEventListener("click", resetProgress);

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!elements.cardModal.hidden) closeCard();
      else if (!elements.debugModal.hidden) closeDebug();
    });
  }

  async function init() {
    const response = await fetch(CONFIG_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`config.json non disponibile (HTTP ${response.status}).`);
    config = validateConfig(await response.json());
    // Check for "debug" url parameter to override config.debug.enabled
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has("debug")) {
      const debugParam = urlParams.get("debug");
      config.debug.enabled = debugParam === "true" || debugParam === "1";
    }
    days = config.days;
    progress = readProgress();

    document.title = config.siteTitle || "Advent A♥V 2026";
    elements.openDebugButton.hidden = !config.debug.enabled;
    attachEvents();
    refreshUI();

    // Controlla l'orario italiano periodicamente: la casella si sblocca senza ricaricare la pagina.
    // window.setInterval(refreshUI, 15000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refreshUI();
    });
  }

  init().catch(showConfigError);
})();
