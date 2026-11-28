const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

function harness({ reduced = false, frameCallback = true } = {}) {
  const timers = new Set();
  const classes = () => {
    const values = new Set();
    return { add: x => values.add(x), remove: x => values.delete(x), contains: x => values.has(x) };
  };
  class Element {
    constructor(choice) {
      this.listeners = new Map(); this.dataset = choice ? { choice } : {};
      this.classList = classes(); this.style = {}; this.hidden = false;
      this.currentTime = 0; this.readyState = 4; this.paused = true;
      this.playCount = 0; this.frames = new Map(); this.frameNumber = 0;
    }
    addEventListener(name, fn, options = {}) {
      const list = this.listeners.get(name) || [];
      list.push({ fn, once: options.once }); this.listeners.set(name, list);
    }
    removeEventListener(name, fn) { this.listeners.set(name, (this.listeners.get(name) || []).filter(x => x.fn !== fn)); }
    emit(name, event = {}) {
      for (const entry of [...(this.listeners.get(name) || [])]) {
        if (entry.once) this.removeEventListener(name, entry.fn);
        entry.fn({ target: this, preventDefault() {}, ...event });
      }
    }
    play() {
      this.playCount++;
      if (this.failPlay) return Promise.reject(new Error('blocked'));
      this.paused = false;
      queueMicrotask(() => { this.emit('playing'); for (const [id, cb] of [...this.frames]) { this.frames.delete(id); cb(); } });
      return Promise.resolve();
    }
    pause() { this.paused = true; }
    requestVideoFrameCallback(cb) { const id = ++this.frameNumber; this.frames.set(id, cb); return id; }
    cancelVideoFrameCallback(id) { this.frames.delete(id); }
    closest(selector) { return this.dataset.choice ? this : null; }
    contains(node) { return !!node.dataset.choice; }
    focus() { this.focused = true; }
  }
  const selectors = ['#experience','.scene','#clouds','#left-video','#right-video','#return-button','#cursor-hint','#status','#feedback'];
  const elements = Object.fromEntries(selectors.map(s => [s, new Element()]));
  const boxes = [new Element('left'), new Element('right')];
  const doc = new Element();
  doc.querySelector = s => elements[s]; doc.querySelectorAll = () => boxes;
  const motion = new Element(); motion.matches = reduced;
  if (!frameCallback) for (const s of ['#left-video','#right-video']) elements[s].requestVideoFrameCallback = undefined;
  // Match the feature check exactly: remove the inherited property for fallback mode.
  if (!frameCallback) delete Element.prototype.requestVideoFrameCallback;
  const context = {
    document: doc, matchMedia: () => motion, innerWidth: 1440, innerHeight: 900,
    requestAnimationFrame: cb => queueMicrotask(cb),
    setTimeout: (cb, ms) => { const id = setTimeout(() => { timers.delete(id); cb(); }, ms); timers.add(id); return id; },
    clearTimeout: id => { clearTimeout(id); timers.delete(id); },
  };
  if (!frameCallback) for (const s of ['#left-video','#right-video']) delete elements[s].requestVideoFrameCallback;
  vm.runInNewContext(readFileSync('js.main.js', 'utf8'), context);
  return {
    elements, boxes, doc,
    rightClick: choice => elements['#experience'].emit('contextmenu', { target: boxes[choice === 'left' ? 0 : 1] }),
    state: () => elements['#experience'].dataset.state,
    cleanup: () => { for (const id of timers) clearTimeout(id); },
  };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

for (const choice of ['left', 'right']) test(`${choice}: select, hold actual final frame, return and replay`, async t => {
  const h = harness(); t.after(h.cleanup);
  const video = h.elements[`#${choice}-video`];
  video.currentTime = 5;
  h.rightClick(choice);
  assert.equal(h.state(), 'loading');
  assert.equal(video.currentTime, 0);
  assert.ok(h.boxes.every(b => b.disabled));
  await settle();
  assert.equal(h.state(), 'playing');
  assert.ok(video.classList.contains('is-visible'));
  const count = video.playCount;
  h.rightClick(choice === 'left' ? 'right' : 'left');
  assert.equal(video.playCount, count);
  video.currentTime = 8.04; video.emit('ended');
  assert.equal(h.state(), 'ended');
  assert.equal(video.currentTime, 8.04);
  assert.equal(video.paused, true);
  assert.equal(h.elements['#return-button'].hidden, false);
  h.elements['#return-button'].emit('click');
  assert.equal(h.state(), 'returning');
  await new Promise(resolve => setTimeout(resolve, 240));
  assert.equal(h.state(), 'idle');
  assert.ok(h.boxes.every(b => !b.disabled));
  assert.equal(video.currentTime, 0);
  h.rightClick(choice); await settle();
  assert.equal(h.state(), 'playing');
});

test('blocked playback restores choice instead of a stuck loading state', async t => {
  const h = harness(); t.after(h.cleanup);
  h.elements['#left-video'].failPlay = true;
  h.rightClick('left'); await settle();
  assert.equal(h.state(), 'idle');
  assert.equal(h.elements['#feedback'].hidden, false);
  assert.equal(h.elements['#left-video'].classList.contains('is-visible'), false);
  h.rightClick('right'); await settle(); assert.equal(h.state(), 'playing');
});

test('keyboard activation, focus return and reduced-motion idle', async t => {
  const h = harness({ reduced: true }); t.after(h.cleanup);
  assert.equal(h.elements['#clouds'].playCount, 0);
  h.boxes[1].emit('click', { detail: 0 }); await settle();
  assert.equal(h.state(), 'playing');
  h.elements['#right-video'].emit('ended');
  assert.equal(h.elements['#return-button'].focused, true);
  h.elements['#return-button'].emit('click');
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(h.boxes[1].focused, true);
  assert.equal(h.state(), 'idle');
});

test('fallback browsers can reveal video without frame-callback API', async t => {
  const h = harness({ frameCallback: false }); t.after(h.cleanup);
  h.rightClick('left'); await settle(); assert.equal(h.state(), 'playing');
});

test('ordinary desktop left click does not open a box; touch does', async t => {
  const h = harness(); t.after(h.cleanup);
  h.boxes[0].emit('click', { detail: 1, pointerType: 'mouse' });
  assert.equal(h.elements['#left-video'].playCount, 0);
  h.boxes[0].emit('click', { detail: 1, pointerType: 'touch' }); await settle();
  assert.equal(h.state(), 'playing');
});
