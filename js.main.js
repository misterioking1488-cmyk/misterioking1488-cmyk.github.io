"use strict";

const experience = document.getElementById("experience");
const stage = document.getElementById("stage");
const editorial = document.getElementById("editorial");
const stageLabel = document.getElementById("stageLabel");
const stageOrdinal = document.getElementById("stageOrdinal");
const titleLineOne = document.getElementById("titleLineOne");
const titleLineTwo = document.getElementById("titleLineTwo");
const titleSymbol = document.getElementById("titleSymbol");
const stageDescription = document.getElementById("stageDescription");
const counterCurrent = document.getElementById("counterCurrent");
const stageCounter = document.getElementById("stageCounter");
const progressTrack = document.getElementById("progressTrack");
const progressFill = document.getElementById("progressFill");
const bromineVideo = document.getElementById("bromineVideo");
const reactionVideo = document.getElementById("reactionVideo");
const bromineCell = document.getElementById("bromineCell");
const sulfurCell = document.getElementById("sulfurCell");
const scrollSteps = document.querySelector(".scroll-steps");
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const chapters = [
  {
    label: "ARCHIVE OBJECT",
    first: "EMPTY",
    second: "VESSEL",
    symbol: "",
    description: "A clear glass vessel.\nA quiet beginning."
  },
  {
    label: "LIQUID STUDY",
    first: "LIQUID",
    second: "BROMINE",
    symbol: "(Br)",
    description: "Dark red-brown bromine collects at the base."
  },
  {
    label: "REACTION STUDY",
    first: "SULFUR",
    second: "REACTION",
    symbol: "(Br + S)",
    description: "Sulfur meets bromine. A sudden burst closes the sequence."
  }
];

let activeChapter = -1;
let copyVersion = 0;
let wheelLocked = false;
let wheelStartedAt = 0;
let wheelLastAt = 0;
let wheelUnlockTimer = 0;
let programmaticScroll = false;
let programmaticScrollTimer = 0;
let manualScrollTimer = 0;

function activateVideo(index) {
  const activeVideo = index === 1 ? bromineVideo : index === 2 ? reactionVideo : null;
  [bromineVideo, reactionVideo].forEach((video) => {
    if (video !== activeVideo) video.pause();
  });

  stage.style.setProperty("--still-opacity", "0");
  if (!activeVideo || prefersReducedMotion.matches) return;

  activeVideo.pause();
  activeVideo.currentTime = 0;
  void activeVideo.play().catch(() => {
    stage.classList.add(index === 1 ? "bromine-error" : "reaction-error");
  });
}

function showChapter(index) {
  const chapter = chapters[index];
  if (!chapter || index === activeChapter) return;

  activeChapter = index;
  stage.dataset.stage = String(index);
  activateVideo(index);
  editorial.classList.add("is-changing");
  const version = ++copyVersion;

  window.setTimeout(() => {
    if (version !== copyVersion) return;
    stageLabel.textContent = chapter.label;
    stageOrdinal.textContent = String(index + 1).padStart(2, "0");
    titleLineOne.textContent = chapter.first;
    titleLineTwo.textContent = chapter.second;
    titleSymbol.textContent = chapter.symbol;
    titleSymbol.hidden = chapter.symbol.length === 0;
    stageDescription.textContent = chapter.description;
    counterCurrent.textContent = String(index + 1).padStart(2, "0");
    stageCounter.setAttribute("aria-label", "Stage " + String(index + 1).padStart(2, "0") + " of 03");
    editorial.classList.remove("is-changing");
  }, 115);

  bromineCell.classList.toggle("is-active", index >= 1);
  bromineCell.setAttribute("aria-pressed", String(index >= 1));
  sulfurCell.classList.toggle("is-active", index >= 2);
  sulfurCell.setAttribute("aria-pressed", String(index >= 2));
  updateProgress();
}

function updateProgress() {
  const activeVideo = activeChapter === 1 ? bromineVideo : activeChapter === 2 ? reactionVideo : null;
  const filmProgress = activeVideo && Number.isFinite(activeVideo.duration) && activeVideo.duration > 0
    ? activeVideo.currentTime / activeVideo.duration
    : 0;
  const progress = Math.min(100, Math.round(((activeChapter + filmProgress) / 3) * 100));

  if (activeChapter === 1 && activeVideo && activeVideo.duration) {
    const fade = Math.min(1, Math.max(0, (filmProgress - 0.88) / 0.12));
    stage.style.setProperty("--still-opacity", String(fade));
  }
  progressFill.style.width = progress + "%";
  progressTrack.setAttribute("aria-valuenow", String(progress));
}

function getStepHeight() {
  return scrollSteps.firstElementChild.getBoundingClientRect().height || window.innerHeight;
}

function goToChapter(index) {
  const next = Math.max(0, Math.min(chapters.length - 1, index));
  if (next === activeChapter) return;

  showChapter(next);
  const pageTop = window.scrollY + experience.getBoundingClientRect().top;
  programmaticScroll = true;
  window.clearTimeout(programmaticScrollTimer);
  window.scrollTo({
    top: pageTop + getStepHeight() * next,
    behavior: prefersReducedMotion.matches ? "auto" : "smooth"
  });
  programmaticScrollTimer = window.setTimeout(() => {
    programmaticScroll = false;
  }, 900);
}

function scheduleWheelUnlock() {
  window.clearTimeout(wheelUnlockTimer);
  const wait = Math.max(0, Math.max(wheelStartedAt + 650, wheelLastAt + 260) - Date.now());
  wheelUnlockTimer = window.setTimeout(() => {
    if (Date.now() - wheelLastAt < 260 || Date.now() - wheelStartedAt < 650) {
      scheduleWheelUnlock();
      return;
    }
    wheelLocked = false;
  }, wait);
}

window.addEventListener("wheel", (event) => {
  event.preventDefault();
  const direction = Math.sign(event.deltaY);
  if (!direction || Math.abs(event.deltaY) < 8) return;

  const now = Date.now();
  wheelLastAt = now;
  if (!wheelLocked) {
    wheelLocked = true;
    wheelStartedAt = now;
    goToChapter(activeChapter + direction);
  }
  scheduleWheelUnlock();
}, { passive: false });

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target.closest("a, button, input, textarea, select")) return;

  const down = event.code === "ArrowDown" || event.code === "PageDown" || event.code === "Space";
  const up = event.code === "ArrowUp" || event.code === "PageUp";
  if (!down && !up) return;
  event.preventDefault();
  goToChapter(activeChapter + (down ? 1 : -1));
});

window.addEventListener("scroll", () => {
  if (programmaticScroll) return;
  window.clearTimeout(manualScrollTimer);
  manualScrollTimer = window.setTimeout(() => {
    const nearest = Math.max(0, Math.min(2, Math.round(window.scrollY / getStepHeight())));
    showChapter(nearest);
  }, 140);
}, { passive: true });

document.querySelectorAll("[data-jump]").forEach((button) => {
  button.addEventListener("click", () => goToChapter(Number(button.dataset.jump)));
});

bromineVideo.addEventListener("timeupdate", updateProgress);
reactionVideo.addEventListener("timeupdate", updateProgress);
bromineVideo.addEventListener("ended", () => {
  bromineVideo.pause();
  stage.style.setProperty("--still-opacity", "1");
  updateProgress();
});
reactionVideo.addEventListener("ended", () => {
  reactionVideo.pause();
  updateProgress();
});
bromineVideo.addEventListener("error", () => stage.classList.add("bromine-error"));
reactionVideo.addEventListener("error", () => stage.classList.add("reaction-error"));

showChapter(0);