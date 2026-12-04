const navigation = document.querySelector('.nav-links');
const navLinks = [...navigation.querySelectorAll('.nav-link')];
const currentLink = navigation.querySelector('[aria-current]');
let hoveredLink;
let focusedLink;
let pillTarget;

function placeNavPill(animate = false) {
  const target = hoveredLink ?? focusedLink ?? currentLink;
  if (!target) return;
  // Layout and font updates snap into place; only user interaction moves the pill.
  navigation.toggleAttribute('data-pill-motion', animate && navigation.hasAttribute('data-pill-ready'));
  pillTarget?.removeAttribute('data-pill-target');
  pillTarget = target;
  target.setAttribute('data-pill-target', '');
  const x = Math.max(4, Math.min(target.offsetLeft, navigation.clientWidth - target.offsetWidth - 10));
  navigation.style.setProperty('--pill-x', x + 'px');
  navigation.style.setProperty('--pill-width', target.offsetWidth + 'px');
  navigation.style.setProperty('--pill-height', target.offsetHeight + 'px');
  navigation.setAttribute('data-pill-ready', '');
  if (!animate) navigation.querySelector('.nav-pill').getBoundingClientRect();
}

for (const link of navLinks) {
  link.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch') return;
    hoveredLink = link;
    placeNavPill(true);
  });
  link.addEventListener('pointerleave', () => {
    hoveredLink = undefined;
    placeNavPill(true);
  });
  link.addEventListener('focus', () => {
    focusedLink = link.matches(':focus-visible') ? link : undefined;
    placeNavPill(true);
  });
  link.addEventListener('blur', () => {
    focusedLink = undefined;
    placeNavPill(true);
  });
}
placeNavPill();
const navResize = new ResizeObserver(() => placeNavPill());
navLinks.forEach(link => navResize.observe(link));
navResize.observe(navigation);
document.fonts.ready.then(() => placeNavPill());

for (const card of document.querySelectorAll('.spotlight')) {
  card.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const bounds = card.getBoundingClientRect();
    card.style.setProperty('--light-x', event.clientX - bounds.left + 'px');
    card.style.setProperty('--light-y', event.clientY - bounds.top + 'px');
    card.setAttribute('data-lit', '');
  });
  const clearLight = () => card.removeAttribute('data-lit');
  card.addEventListener('pointerleave', clearLight);
  card.addEventListener('pointercancel', clearLight);
}

const words = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(document.documentElement.lang, { granularity: 'word' })
  : null;

function splitRevealText(element) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.data.trim() && !node.parentElement.closest('[aria-hidden="true"]:not(.lanyard-face)')) textNodes.push(node);
  }

  const segments = textNodes.map(node => ({
    node,
    parts: words ? Array.from(words.segment(node.data), part => part.segment) : node.data.split(/(\s+)/),
  }));
  const sequential = element.dataset.reveal === 'sequence';
  const tokenCount = sequential ? segments.reduce((total, {parts}) => total + parts.filter(part => part.trim()).length, 0) : 0;
  const step = sequential ? Math.min(32, 1800 / Math.max(1, tokenCount - 1)) : 32;
  let index = 0;
  for (const {node, parts} of segments) {
    const fragment = document.createDocumentFragment();
    for (const part of parts) {
      if (!part.trim()) {
        fragment.append(part);
        continue;
      }
      const token = document.createElement('span');
      token.className = 'reveal-token';
      const delay = index++ * step;
      token.style.setProperty('--word-delay', (sequential ? delay : Math.min(delay, 480)) + 'ms');
      token.textContent = part;
      fragment.append(token);
    }
    node.replaceWith(fragment);
  }
}

const revealItems = document.querySelectorAll('[data-reveal]');
if ('IntersectionObserver' in window) {
  document.documentElement.classList.add('reveal-enabled');
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('revealed');
      reveal.unobserve(entry.target);
    }
  }, { threshold: 0.1 });
  for (const item of revealItems) {
    splitRevealText(item);
    window.portfolioContentReady.then(() => reveal.observe(item));
  }


}

const lanyard = document.querySelector('.lanyard');
const pass = lanyard.querySelector('.lanyard-pass');
const strap = lanyard.querySelector('canvas');
const ink = strap.getContext('2d');
const still = matchMedia('(prefers-reduced-motion: reduce)');
let width = 0;
let height = 0;
let x = 0;
let y = 0;
let vx = 0;
let vy = 0;
let flip = 0;
let spin = 0;
let frame = 0;
let previousTime = 0;
let drag;
let restingLength = 0;
let idleTime = 0;
let visible = false;

function paintPass() {
  const anchor = width / 2;
  const rest = restingLength;
  const endX = anchor + x;
  const endY = rest + y - x * x / (Math.max(rest, 1) * 2.8);
  pass.style.setProperty('--pass-x', endX + 'px');
  pass.style.setProperty('--pass-y', endY + 'px');
  pass.style.setProperty('--pass-angle', (-x * .18 + vx * .012) + 'deg');
  pass.style.setProperty('--pass-pitch', Math.max(-18, Math.min(18, -vy * .055)) + 'deg');
  pass.style.setProperty('--pass-twist', Math.max(-30, Math.min(30, vx * .095)) + 'deg');
  pass.style.setProperty('--pass-flip', flip + 'deg');

  if (!ink || !height) return;
  ink.clearRect(0, 0, width, height);
  const bend = Math.min(35, Math.max(-35, vx * .065));
  const pull = Math.max(0, 1 - Math.abs(x) / Math.max(rest, 1));
  const x1 = anchor - bend * .22;
  const y1 = rest * .32;
  const x2 = endX - x * .23 - bend * pull;
  const y2 = endY * .67;
  ink.beginPath();
  ink.moveTo(anchor, 0);
  ink.bezierCurveTo(x1, y1, x2, y2, endX, endY);
  const cloth = ink.createLinearGradient(0, 0, 0, Math.max(1, endY));
  cloth.addColorStop(0, '#293640');
  cloth.addColorStop(.35, '#466171');
  cloth.addColorStop(1, '#2a4150');
  const strapWidth = Math.max(16, pass.offsetWidth * .072);
  ink.strokeStyle = '#142129';
  ink.lineWidth = strapWidth + 2;
  ink.stroke();
  ink.strokeStyle = cloth;
  ink.lineWidth = strapWidth;
  ink.stroke();

  ink.font = '700 ' + Math.round(strapWidth * .38) + 'px "Tencent Sans", sans-serif';
  ink.fillStyle = '#c1e0e694';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  for (let t = .14; t < .96; t += Math.max(.18, 88 / Math.max(endY, 1))) {
    const u = 1 - t;
    const dx = 3 * (u * u * (x1 - anchor) + 2 * u * t * (x2 - x1) + t * t * (endX - x2));
    const dy = 3 * (u * u * y1 + 2 * u * t * (y2 - y1) + t * t * (endY - y2));
    ink.save();
    ink.translate(u ** 3 * anchor + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * endX,
      3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * endY);
    ink.rotate(Math.atan2(dy, dx) - Math.PI);
    ink.fillText('CHEN YINGYUAN', 0, 0);
    ink.restore();
  }
}

function movePass(time) {
  frame = 0;
  const dt = Math.min((time - previousTime) / 1000, .025);
  previousTime = time;
  if (!drag) {
    idleTime += dt;
    const amplitude = Math.min(9, width * .018);
    const sway = amplitude * (.8 * Math.sin(idleTime * 1.32) + .2 * Math.sin(idleTime * .81));
    vx += (16 * (sway - x) - 3.7 * vx) * dt;
    vy += (-27 * y - 5 * vy) * dt;
    x += vx * dt;
    y += vy * dt;
  }
  const target = pass.getAttribute('aria-pressed') === 'true' ? 180 : 0;
  spin += (42 * (target - flip) - 10 * spin) * dt;
  flip += spin * dt;
  if (Math.abs(target - flip) + Math.abs(spin) < .35) {
    flip = target;
    spin = 0;
  }
  paintPass();
  frame = requestAnimationFrame(movePass);
}

function startPass() {
  if (still.matches) {
    cancelAnimationFrame(frame);
    frame = 0;
    x = y = vx = vy = spin = 0;
    flip = pass.getAttribute('aria-pressed') === 'true' ? 180 : 0;
    paintPass();
  } else if (!visible || document.hidden) {
    cancelAnimationFrame(frame);
    frame = 0;
  } else if (!frame) {
    previousTime = performance.now();
    frame = requestAnimationFrame(movePass);
  }
}

new ResizeObserver(() => {
  width = lanyard.clientWidth;
  height = lanyard.clientHeight;
  restingLength = Math.max(0, Math.min(height * .35, height - pass.offsetHeight - 26));
  const ratio = Math.min(devicePixelRatio || 1, 2);
  strap.width = Math.round(width * ratio);
  strap.height = Math.round(height * ratio);
  ink?.setTransform(ratio, 0, 0, ratio, 0, 0);
  paintPass();
}).observe(lanyard);
document.fonts?.ready.then(paintPass);
still.addEventListener('change', startPass);
document.addEventListener('visibilitychange', startPass);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  startPass();
}).observe(lanyard);

pass.addEventListener('pointerdown', event => {
  if (still.matches || !event.isPrimary || event.button !== 0) return;
  pass.setPointerCapture(event.pointerId);
  drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x, y, moved: false, last: event.timeStamp };
  vx = vy = 0;
  startPass();
});
pass.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (!drag.moved && Math.hypot(dx, dy) < 5) return;
  drag.moved = true;
  pass.setAttribute('data-dragging', '');
  const limitX = Math.max(0, (width - pass.offsetWidth) / 2 - 22);
  const limitY = Math.max(0, height - restingLength - pass.offsetHeight - 18);
  const nextX = Math.max(-limitX, Math.min(limitX, drag.x + dx));
  const nextY = Math.max(-height * .23, Math.min(limitY, drag.y + dy));
  const dt = Math.max(.012, (event.timeStamp - drag.last) / 1000);
  vx = Math.max(-440, Math.min(440, (nextX - x) / dt));
  vy = Math.max(-330, Math.min(330, (nextY - y) / dt));
  x = nextX;
  y = nextY;
  drag.last = event.timeStamp;
});
function releasePass(event) {
  if (drag?.id !== event.pointerId) return;
  if (event.type !== 'pointerup' || event.timeStamp - drag.last > 90) vx = vy = 0;
  pass.removeAttribute('data-dragging');
  if (drag.moved) pass.dataset.justDragged = '';
  drag = undefined;
  setTimeout(() => delete pass.dataset.justDragged, 0);
  startPass();
}
pass.addEventListener('pointerup', releasePass);
pass.addEventListener('pointercancel', releasePass);
pass.addEventListener('lostpointercapture', releasePass);
pass.addEventListener('click', () => {
  if ('justDragged' in pass.dataset) return;
  pass.setAttribute('aria-pressed', pass.getAttribute('aria-pressed') === 'false' ? 'true' : 'false');
  startPass();
});

// Wait for actual homepage resources before exposing the interactive page.
async function revealWebsite() {
  const loader = document.querySelector('.site-loader');
  if (!window.portfolioPlayLoader) {
    loader?.remove();
    window.resolvePortfolioContent();
    return;
  }
  const percent = loader.querySelector('.loader-percent span');
  const interfaceElements = [document.querySelector('.site-header'), document.querySelector('main')];
  interfaceElements.forEach(element => { element.inert = true; });
  document.body.setAttribute('aria-busy', 'true');
  let completed = 0;
  const minimumDuration = 3000;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const exitDuration = reducedMotion ? 0 : 650;
  const progressDuration = minimumDuration - exitDuration;
  const startedAt = await new Promise(resolve => requestAnimationFrame(resolve));
  const minimumPlayback = new Promise(resolve => setTimeout(resolve, progressDuration));
  let progressFrame;

  function updateProgress(time) {
    const playbackProgress = Math.min((time - startedAt) / progressDuration, 1);
    const resourceProgress = completed / 5;
    percent.textContent = Math.min(99, Math.floor(Math.min(playbackProgress, resourceProgress) * 100));
    progressFrame = requestAnimationFrame(updateProgress);
  }
  progressFrame = requestAnimationFrame(updateProgress);

  const documentReady = document.readyState === 'loading'
    ? new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }))
    : Promise.resolve();
  const fontsReady = document.fonts
    ? Promise.all([
        document.fonts.load('400 16px "Tencent Sans"', '陈英元设计作品集'),
        document.fonts.load('700 24px "Tencent Sans"', '陈英元设计作品集'),
      ])
    : Promise.resolve();
  const imagesReady = Promise.all([...document.querySelectorAll('#intro img')].map(img => img.decode()));

  // Resources still load in parallel; present their completion in reading order.
  const steps = [
    ['fonts', fontsReady],
    ['page', documentReady],
    ['images', imagesReady],
    ['scene', window.portfolioSceneReady],
    ['interface', Promise.resolve()],
  ];
  const outcomes = steps.map(([name, task]) => {
    const row = loader.querySelector('[data-load-step="' + name + '"]');
    row.dataset.state = 'loading';
    row.querySelector('span').textContent = '加载中';
    return Promise.resolve(task).then(
      result => ({ name, result }),
      error => ({ name, error, failed: true }),
    );
  });

  async function presentReadiness() {
    const interval = 350;
    let lastReadyAt = startedAt;
    for (let index = 0; index < outcomes.length; index++) {
      const outcome = await outcomes[index];
      const earliest = Math.max(startedAt + (index + 1) * interval, lastReadyAt + interval);
      await new Promise(resolve => setTimeout(resolve, Math.max(0, earliest - performance.now())));
      const row = loader.querySelector('[data-load-step="' + outcome.name + '"]');
      const label = row.querySelector('span');
      if (outcome.failed) {
        console.warn('Homepage resource fallback:', outcome.name, outcome.error);
        label.textContent = '使用备用资源';
        row.dataset.state = 'fallback';
      } else {
        label.textContent = outcome.result === false ? '备用画面就绪' : '就绪';
        row.dataset.state = outcome.result === false ? 'fallback' : 'ready';
      }
      lastReadyAt = performance.now();
      completed++;
      await label.animate([
        { opacity: 0, transform: 'translateY(7px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: reducedMotion ? 0 : 260, easing: 'cubic-bezier(.2,.7,.2,1)' }).finished;
    }
  }

  await Promise.all([presentReadiness(), minimumPlayback]);
  cancelAnimationFrame(progressFrame);
  percent.textContent = '100';
  // Paint the completed state before the overlay begins moving away.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  loader.setAttribute('aria-live', 'off');
  const exit = loader.animate([
    { transform: 'translateY(0)', opacity: 1 },
    { transform: 'translateY(-100%)', opacity: 0 },
  ], { duration: exitDuration, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' });
  await exit.finished;
  document.documentElement.classList.remove('site-loading');
  interfaceElements.forEach(element => { element.inert = false; });
  document.body.removeAttribute('aria-busy');
  loader.remove();
  window.resolvePortfolioContent();
}
revealWebsite();

// Turn wheel intent into a single smooth screen transition instead of repeated snap-backs.
function setupHomeWheelPaging() {
  const root = document.documentElement;
  const screens = [...document.querySelectorAll('main > .screen')];
  const pointer = matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let motion;
  let intent = 0;
  let lastInput = 0;
  let lastWheelAt = 0;
  let gestureUsed = false;
  let gestureDirection = 0;
  const gestureGap = 220;
  const threshold = 12;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function ranges() {
    return screens.map(screen => {
      const rect = screen.getBoundingClientRect();
      const start = rect.top + scrollY;
      return { start, end: start + Math.max(0, rect.height - innerHeight) };
    });
  }
  function cancel() {
    if (motion) cancelAnimationFrame(motion.frame);
    motion = null;
    intent = 0;
    lastWheelAt = 0;
    gestureUsed = false;
    gestureDirection = 0;
    root.classList.remove('wheel-paging');
  }
  function goTo(target, kind, direction, returnTarget = scrollY) {
    if (motion) cancelAnimationFrame(motion.frame);
    const limit = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    target = clamp(target, 0, limit);
    const start = scrollY;
    if (Math.abs(target - start) < .5) { cancel(); return; }
    root.classList.add('wheel-paging');
    if (kind === 'page') { gestureUsed = true; gestureDirection = direction; }
    const animation = { target, returnTarget, kind, direction, frame: 0 };
    motion = animation;
    const duration = reduced.matches ? 0 : kind === 'page' ? 620 : 190;
    const started = performance.now();
    function draw(now) {
      if (motion !== animation) return;
      const progress = duration ? Math.min(1, (now - started) / duration) : 1;
      const eased = 1 - Math.pow(1 - progress, 3);
      window.scrollTo({ top: start + (target - start) * eased, behavior: 'instant' });
      if (progress < 1) animation.frame = requestAnimationFrame(draw);
      else {
        window.scrollTo({ top: target, behavior: 'instant' });
        motion = null;
        intent = 0;
        root.classList.remove('wheel-paging');
      }
    }
    animation.frame = requestAnimationFrame(draw);
  }
  function innerScroller(target, direction) {
    for (let element = target; element && element !== document.body; element = element.parentElement) {
      if (!/(auto|scroll)/.test(getComputedStyle(element).overflowY) || element.scrollHeight <= element.clientHeight + 1) continue;
      if (direction > 0 ? element.scrollTop + element.clientHeight < element.scrollHeight - 1 : element.scrollTop > 1) return true;
    }
    return false;
  }
  function collect(delta, now) {
    if (now - lastInput > 160 || Math.sign(intent) !== Math.sign(delta)) intent = 0;
    intent += delta;
    lastInput = now;
    return Math.abs(intent) >= threshold;
  }
  window.addEventListener('wheel', event => {
    if (!pointer.matches || root.classList.contains('site-loading') || event.ctrlKey || event.metaKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const target = event.target instanceof Element ? event.target : event.target.parentElement;
    if (target?.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('dialog[open]')) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? innerHeight : 1);
    if (!delta || innerScroller(target, Math.sign(delta))) return;
    event.preventDefault();
    const direction = Math.sign(delta);
    const now = event.timeStamp || performance.now();
    // Momentum can continue well beyond the page animation. Consume one whole
    // wheel gesture, and require a quiet gap before another same-direction turn.
    if (now - lastWheelAt > gestureGap && motion?.kind !== 'page') {
      gestureUsed = false;
      intent = 0;
    }
    lastWheelAt = now;
    if (motion?.kind === 'page') {
      if (direction !== motion.direction && collect(delta, now)) {
        goTo(motion.returnTarget, 'page', direction, motion.target);
        intent = 0;
      } else if (direction === motion.direction) intent = 0;
      return;
    }
    if (gestureUsed) {
      if (direction === gestureDirection) { intent = 0; return; }
      // A deliberate reversal remains responsive; tiny inertia jitter cannot unlock it.
      if (!collect(delta, now)) return;
      gestureUsed = false;
    }
    const sections = ranges();
    const position = scrollY;
    const current = sections.findIndex(section => position >= section.start - 2 && position <= section.end + 2);
    if (current >= 0) {
      const section = sections[current];
      const pending = motion?.kind === 'within' ? motion.target : position;
      // Short windows may need to read the rest of a screen before changing screens.
      if (section.end - section.start > 2 && (direction > 0 ? pending < section.end - 1 : pending > section.start + 1)) {
        goTo(clamp(pending + delta, section.start, section.end), 'within', direction);
        intent = 0;
        return;
      }
      if (motion?.kind === 'within') return;
      if (!collect(delta, now)) return;
      const next = sections[current + direction];
      if (next) goTo(direction > 0 ? next.start : next.end, 'page', direction, direction > 0 ? section.end : section.start);
    } else {
      // Also recover cleanly if a scrollbar or anchor left the view between screens.
      if (!collect(delta, now)) return;
      const next = direction > 0 ? sections.find(section => section.start > position) : [...sections].reverse().find(section => section.end < position);
      const previous = direction > 0 ? [...sections].reverse().find(section => section.end < position) : sections.find(section => section.start > position);
      if (next) goTo(direction > 0 ? next.start : next.end, 'page', direction, previous ? direction > 0 ? previous.end : previous.start : position);
    }
    intent = 0;
  }, { passive: false });

  // Let native links, keyboard navigation, touch and scrollbar dragging take over immediately.
  document.addEventListener('pointerdown', cancel, { passive: true });
  document.addEventListener('touchstart', cancel, { passive: true });
  document.addEventListener('click', event => { if (event.target.closest?.('a[href^="#"]')) cancel(); });
  document.addEventListener('keydown', event => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) cancel(); });
  window.addEventListener('resize', cancel, { passive: true });
  window.addEventListener('pagehide', cancel);
}
setupHomeWheelPaging();
