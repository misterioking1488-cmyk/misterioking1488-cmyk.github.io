(() => {
  'use strict';

  const experience = document.querySelector('#experience');
  const scene = document.querySelector('.scene');
  const background = document.querySelector('#clouds');
  const videos = {
    left: document.querySelector('#left-video'),
    right: document.querySelector('#right-video'),
  };
  const hotspots = [...document.querySelectorAll('[data-choice]')];
  const returnButton = document.querySelector('#return-button');
  const tooltip = document.querySelector('#cursor-hint');
  const status = document.querySelector('#status');
  const feedback = document.querySelector('#feedback');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const fadeDuration = () => reducedMotion.matches ? 0 : 220;
  let state = 'idle';
  let selected = null;
  let operation = 0;
  let keyboardChoice = false;

  function setState(next) {
    state = next;
    experience.dataset.state = next;
    hotspots.forEach(button => { button.disabled = next !== 'idle'; });
    returnButton.hidden = next !== 'ended';
    if (next !== 'idle') tooltip.classList.remove('is-visible');
  }

  function message(text = '') {
    feedback.textContent = text;
    feedback.hidden = !text;
    status.textContent = text;
  }

  // The poster remains underneath every video, including during buffering.
  function startBackground() {
    if (reducedMotion.matches || document.hidden) return Promise.resolve();
    return background.play().catch(() => {
      // A blocked autoplay leaves the supplied poster visible; a gesture retries it.
    });
  }

  function waitUntilReady(video) {
    return new Promise((resolve, reject) => {
      const events = ['loadeddata', 'canplay', 'seeked'];
      const timer = setTimeout(() => finish(new Error('Video loading timed out')), 12000);
      function cleanup() {
        clearTimeout(timer);
        events.forEach(name => video.removeEventListener(name, check));
        video.removeEventListener('error', failed);
      }
      function finish(error) { cleanup(); error ? reject(error) : resolve(); }
      function failed() { finish(new Error('Video could not be decoded')); }
      function check() { if (video.readyState >= 2 && !video.seeking) finish(); }
      events.forEach(name => video.addEventListener(name, check));
      video.addEventListener('error', failed, { once: true });
      if (video.error) failed(); else check();
    });
  }

  // Reveal only after an actual decoded frame is available to the compositor.
  // A play() promise alone does not guarantee the new layer has been painted.
  function playFirstFrame(video) {
    return new Promise((resolve, reject) => {
      let frameId;
      let settled = false;
      const timer = setTimeout(() => finish(new Error('Playback timed out')), 12000);
      function finish(error) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (frameId !== undefined) video.cancelVideoFrameCallback(frameId);
        video.removeEventListener('playing', paintedFallback);
        error ? reject(error) : resolve();
      }
      function paintedFallback() {
        requestAnimationFrame(() => requestAnimationFrame(() => finish()));
      }
      if ('requestVideoFrameCallback' in video) {
        frameId = video.requestVideoFrameCallback(() => finish());
      } else {
        video.addEventListener('playing', paintedFallback, { once: true });
      }
      video.play().catch(finish);
    });
  }

  async function openBox(choice, fromKeyboard = false) {
    if (state !== 'idle' || !videos[choice]) return;
    const token = ++operation;
    selected = choice;
    keyboardChoice = fromKeyboard;
    setState('loading');
    message();
    status.textContent = choice === 'left' ? 'Открывается левый бокс.' : 'Открывается правый бокс.';
    const video = videos[choice];
    const loadingNotice = setTimeout(() => {
      if (token === operation && state === 'loading') message('Подготавливаем видео…');
    }, 1800);
    try {
      video.pause();
      video.currentTime = 0;
      await waitUntilReady(video);
      if (token !== operation) return;
      await playFirstFrame(video);
      if (token !== operation) { video.pause(); return; }
      message();
      video.classList.add('is-visible');
      setState('playing');
      if (video.ended) holdLastFrame(choice);
    } catch (error) {
      if (token === operation) recover('Видео не загрузилось. Проверьте соединение и выберите бокс ещё раз.');
    } finally {
      clearTimeout(loadingNotice);
    }
  }

  function holdLastFrame(choice) {
    if (selected !== choice || state !== 'playing') return;
    // Do not seek, clear src, load() or replace with a poster: preserve the decoded final frame.
    videos[choice].pause();
    setState('ended');
    status.textContent = choice === 'right' ? 'Угадал! Можно выбрать другой бокс.' : 'Можно попробовать другой бокс.';
    if (keyboardChoice) returnButton.focus({ preventScroll: true });
  }

  function recover(text) {
    ++operation;
    Object.values(videos).forEach(video => {
      video.classList.remove('is-visible');
      video.pause();
    });
    selected = null;
    setState('idle');
    message(text);
    startBackground();
  }

  async function returnToBoxes() {
    if (state !== 'ended') return;
    const token = ++operation;
    const previousChoice = selected;
    const video = videos[previousChoice];
    setState('returning');
    message();
    // Background was never removed, reset, or hidden; it is already underneath.
    startBackground();
    video.classList.remove('is-visible');
    await new Promise(resolve => setTimeout(resolve, fadeDuration()));
    if (token !== operation) return;
    video.pause();
    video.currentTime = 0;
    selected = null;
    setState('idle');
    status.textContent = 'Выберите левый или правый бокс.';
    if (keyboardChoice) hotspots.find(button => button.dataset.choice === previousChoice).focus({ preventScroll: true });
  }

  function positionTooltip(event) {
    if (state !== 'idle' || event.pointerType === 'touch') return;
    const x = Math.max(12, Math.min(event.clientX + 20, innerWidth - tooltip.offsetWidth - 12));
    const y = Math.max(12, Math.min(event.clientY + 20, innerHeight - tooltip.offsetHeight - 12));
    tooltip.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    tooltip.classList.add('is-visible');
  }

  // Suppress the browser menu on the whole experience, without disabling keyboard navigation.
  experience.addEventListener('contextmenu', event => {
    event.preventDefault();
    const target = event.target.closest('[data-choice]');
    if (target && scene.contains(target)) openBox(target.dataset.choice);
  });
  hotspots.forEach(button => {
    button.addEventListener('pointerenter', positionTooltip);
    button.addEventListener('pointermove', positionTooltip);
    button.addEventListener('pointerleave', () => tooltip.classList.remove('is-visible'));
    button.addEventListener('blur', () => tooltip.classList.remove('is-visible'));
    // Desktop uses right-click. Enter/Space and a touchscreen tap remain accessible alternatives.
    button.addEventListener('click', event => {
      if (event.detail === 0 || event.pointerType === 'touch') openBox(button.dataset.choice, event.detail === 0);
    });
  });
  Object.entries(videos).forEach(([choice, video]) => {
    video.muted = true;
    video.addEventListener('ended', () => holdLastFrame(choice));
    video.addEventListener('error', () => {
      if (selected === choice && state === 'playing') recover('Не удалось воспроизвести видео. Попробуйте выбрать бокс ещё раз.');
    });
  });
  returnButton.addEventListener('click', returnToBoxes);
  experience.addEventListener('pointerdown', () => { if (state === 'idle') startBackground(); }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      background.pause();
      if (state === 'playing') videos[selected].pause();
    } else {
      startBackground();
      if (state === 'playing') videos[selected].play().catch(() => recover('Воспроизведение прервано. Выберите бокс ещё раз.'));
    }
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) background.pause(); else startBackground();
  });
  background.muted = true;
  if (reducedMotion.matches) { background.autoplay = false; background.pause(); }
  else startBackground();
})();
