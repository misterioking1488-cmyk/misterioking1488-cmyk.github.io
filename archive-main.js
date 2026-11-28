"use strict";

const frames = [...document.querySelectorAll(".frame[data-frame]")];
const counter = document.querySelector("#counterCurrent");
const counterLabel = document.querySelector(".frame-counter");
const progress = document.querySelector("#progressFill");
const previousButton = document.querySelector("#previousFrame");
const nextButton = document.querySelector("#nextFrame");
const stormVideo = document.querySelector("#stormVideo");
const waveVideo = document.querySelector("#waveVideo");
const burstVideo = document.querySelector("#burstVideo");
const bromineVideo = document.querySelector("#bromineVideo");
const bromineStill = document.querySelector("#bromineStill");
const reactionVideo = document.querySelector("#reactionVideo");
const bugattiDark = document.querySelector("#bugattiDark");
const bugattiLight = document.querySelector("#bugattiLight");
const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let activeIndex = -1;
let wheelLocked = false;
let wheelStartedAt = 0;
let wheelLastAt = 0;
let wheelUnlockTimer = 0;
let scrollTimer = 0;
let programmaticScroll = false;
let programmaticTimer = 0;
let blastStarted = false;
let blastFinished = false;
let stormPhase = "";

function pauseAll() {
  document.querySelectorAll("video").forEach((video) => video.pause());
}

function play(video, { restart = true, loop = false } = {}) {
  if (!video || prefersReducedMotion.matches) return;
  video.loop = loop;
  video.playbackRate = 1;
  if (restart) {
    try { video.currentTime = 0; } catch { /* Metadata will reset it on the next play. */ }
  }
  video.play().catch(() => {});
}

function resetSceneState(index) {
  if (index === 4) {
    stormPhase = "";
    frames[index].classList.remove("phase-mid", "phase-end");
  }
  if (index === 6) {
    blastStarted = false;
    blastFinished = false;
    frames[index].classList.remove("is-exploding", "is-held", "flash-on");
    document.querySelector("#spaceCue").textContent = "ПРОБЕЛ · ЗАПУСТИТЬ МОМЕНТ";
    document.querySelector("#burstCaption").textContent = "Б-БДЫЩ!!";
    waveVideo.playbackRate = 1;
    burstVideo.currentTime = 0;
  }
  if (index === 8) {
    frames[index].classList.remove("is-ended");
    bromineStill.style.opacity = "0";
  }
}

function startScene(index) {
  pauseAll();
  resetSceneState(index);
  const frame = frames[index];

  if (index === 0) play(frame.querySelector("video"), { restart: false, loop: true });
  if (index === 1) play(frame.querySelector("video"), { loop: true });
  if (index === 4) play(stormVideo, { loop: true });
  if (index === 5) {
    play(bugattiDark, { loop: true });
    play(bugattiLight, { loop: true });
  }
  if (index === 6 && !blastStarted && !blastFinished) play(waveVideo, { loop: true });
  if (index === 8) play(bromineVideo);
  if (index === 9) play(reactionVideo);
}

function updateProgress() {
  const percent = ((activeIndex + 1) / frames.length) * 100;
  progress.style.width = `${percent}%`;
  counter.textContent = String(activeIndex + 1).padStart(2, "0");
  counterLabel.setAttribute("aria-label", `Кадр ${String(activeIndex + 1).padStart(2, "0")} из ${String(frames.length).padStart(2, "0")}`);
  document.body.classList.toggle("on-chem", frames[activeIndex].dataset.family === "chemistry");
  document.querySelector(".masthead").classList.toggle("is-chem", frames[activeIndex].dataset.family === "chemistry");
}

function setActive(index, { scroll = false } = {}) {
  const next = Math.max(0, Math.min(frames.length - 1, index));
  if (next === activeIndex && !scroll) return;

  activeIndex = next;
  frames.forEach((frame, frameIndex) => {
    frame.classList.toggle("is-active", frameIndex === next);
    frame.setAttribute("aria-current", frameIndex === next ? "true" : "false");
  });
  startScene(next);
  updateProgress();

  if (scroll) {
    programmaticScroll = true;
    clearTimeout(programmaticTimer);
    frames[next].scrollIntoView({ behavior: prefersReducedMotion.matches ? "auto" : "smooth", block: "start" });
    programmaticTimer = setTimeout(() => { programmaticScroll = false; }, prefersReducedMotion.matches ? 0 : 950);
  }
}

function goBy(direction) {
  if (activeIndex === 6 && direction < 0 && blastStarted && !blastFinished) return;
  setActive(activeIndex + direction, { scroll: true });
}

function unlockWheelSoon() {
  clearTimeout(wheelUnlockTimer);
  const delay = Math.max(0, Math.max(wheelStartedAt + 650, wheelLastAt + 230) - Date.now());
  wheelUnlockTimer = setTimeout(() => {
    if (Date.now() - wheelLastAt < 230 || Date.now() - wheelStartedAt < 650) {
      unlockWheelSoon();
      return;
    }
    wheelLocked = false;
  }, delay);
}

window.addEventListener("wheel", (event) => {
  if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) < 8) return;
  event.preventDefault();
  wheelLastAt = Date.now();
  if (!wheelLocked) {
    wheelLocked = true;
    wheelStartedAt = wheelLastAt;
    goBy(Math.sign(event.deltaY));
  }
  unlockWheelSoon();
}, { passive: false });

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target.closest("a, button, input, textarea, select")) return;

  if (event.code === "Space" && activeIndex === 6) {
    event.preventDefault();
    startBurst();
    return;
  }

  if (["ArrowDown", "PageDown", "Space"].includes(event.code)) {
    event.preventDefault();
    goBy(1);
  } else if (["ArrowUp", "PageUp"].includes(event.code)) {
    event.preventDefault();
    goBy(-1);
  }
});

previousButton.addEventListener("click", () => goBy(-1));
nextButton.addEventListener("click", () => goBy(1));
document.querySelectorAll(".chapters a, .brand, .chem__badge").forEach((link) => {
  link.addEventListener("click", (event) => {
    const destination = document.querySelector(link.getAttribute("href"));
    const index = frames.indexOf(destination);
    if (index < 0) return;
    event.preventDefault();
    setActive(index, { scroll: true });
  });
});

window.addEventListener("scroll", () => {
  if (programmaticScroll) return;
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    const nearest = frames.reduce((best, frame, index) => {
      const distance = Math.abs(frame.getBoundingClientRect().top);
      return distance < best.distance ? { index, distance } : best;
    }, { index: activeIndex, distance: Infinity });
    if (nearest.index !== activeIndex) setActive(nearest.index);
  }, 130);
}, { passive: true });

let touchStartY = 0;
window.addEventListener("touchstart", (event) => { touchStartY = event.changedTouches[0].clientY; }, { passive: true });
window.addEventListener("touchend", (event) => {
  const delta = touchStartY - event.changedTouches[0].clientY;
  if (Math.abs(delta) < 55) return;
  goBy(Math.sign(delta));
}, { passive: true });

document.querySelector("#frame-06").addEventListener("pointermove", (event) => {
  if (event.pointerType === "touch") return;
  const frame = event.currentTarget;
  const bounds = frame.getBoundingClientRect();
  const x = Math.round(event.clientX - bounds.left);
  const y = Math.round(event.clientY - bounds.top);
  frame.style.setProperty("--flash-x", `${x}px`);
  frame.style.setProperty("--flash-y", `${y}px`);
  bugattiLight.style.clipPath = `circle(300px at ${x}px ${y}px)`;
});
document.querySelector("#frame-06").addEventListener("pointerleave", () => {
  bugattiLight.style.clipPath = "circle(0px at 50% 50%)";
});
document.querySelector("#frame-06").addEventListener("click", (event) => {
  if (event.pointerType === "touch") {
    const frame = event.currentTarget;
    const bounds = frame.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    bugattiLight.style.clipPath = `circle(300px at ${x}px ${y}px)`;
  }
});

function startBurst() {
  if (activeIndex !== 6 || blastStarted || blastFinished) return;
  blastStarted = true;
  if (prefersReducedMotion.matches) {
    blastFinished = true;
    frames[6].classList.add("is-held");
    document.querySelector("#spaceCue").textContent = "КАДР ЗАФИКСИРОВАН";
    return;
  }
  frames[6].classList.add("is-fast-forward");
  document.querySelector("#spaceCue").textContent = "ВСПЫШКА";
  waveVideo.loop = false;
  waveVideo.playbackRate = 4;
  waveVideo.play().catch(() => {});
}

waveVideo.addEventListener("ended", () => {
  if (!blastStarted || blastFinished || activeIndex !== 6) return;
  frames[6].classList.remove("is-fast-forward");
  frames[6].classList.add("is-exploding", "flash-on", "show-burst-caption");
  setTimeout(() => frames[6].classList.remove("show-burst-caption"), 1400);
  burstVideo.currentTime = 0;
  burstVideo.playbackRate = 1;
  burstVideo.play().catch(() => {});
});
waveVideo.addEventListener("timeupdate", () => {
  if (blastStarted && !blastFinished && waveVideo.duration - waveVideo.currentTime < 0.36) {
    frames[6].classList.add("flash-on");
  }
});
burstVideo.addEventListener("ended", () => {
  if (activeIndex !== 6) return;
  blastFinished = true;
  burstVideo.pause();
  frames[6].classList.remove("is-exploding");
  frames[6].classList.add("is-held");
  document.querySelector("#spaceCue").textContent = "КАДР ЗАФИКСИРОВАН";
});

stormVideo.addEventListener("timeupdate", () => {
  if (!stormVideo.duration) return;
  const ratio = stormVideo.currentTime / stormVideo.duration;
  const nextPhase = ratio > 0.72 ? "end" : ratio > 0.38 ? "mid" : "";
  if (nextPhase === stormPhase) return;
  stormPhase = nextPhase;
  frames[4].classList.toggle("phase-mid", nextPhase === "mid");
  frames[4].classList.toggle("phase-end", nextPhase === "end");
});
stormVideo.addEventListener("ended", () => frames[4].classList.add("phase-end"));
bromineVideo.addEventListener("ended", () => frames[8].classList.add("is-ended"));
reactionVideo.addEventListener("ended", () => reactionVideo.pause());

setActive(0);
