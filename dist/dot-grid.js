(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const instances = [];

  class DotGrid {
    constructor(host) {
      this.host = host;
      this.fixed = host.dataset.dotGrid === 'viewport';
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'dot-grid-canvas';
      this.canvas.setAttribute('aria-hidden', 'true');
      this.canvas.dataset.state = 'idle';
      if (this.fixed) this.canvas.classList.add('dot-grid-fixed');
      this.ctx = this.canvas.getContext('2d', { alpha: true });
      if (!this.ctx) return;
      host.prepend(this.canvas);
      this.points = [];
      this.visible = false;
      this.frame = 0;
      this.lastFrame = 0;
      this.pointer = { active: false, x: 0, y: 0 };
      host.addEventListener('pointermove', event => {
        if (event.pointerType === 'touch' || document.querySelector('dialog[open]')) { this.leave(); return; }
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = event.clientX - rect.left;
        this.pointer.y = event.clientY - rect.top;
        this.pointer.active = this.pointer.x >= 0 && this.pointer.x <= this.width && this.pointer.y >= 0 && this.pointer.y <= this.height;
        this.schedule();
      }, { passive: true });
      host.addEventListener('pointerleave', () => this.leave(), { passive: true });
      host.addEventListener('pointercancel', () => this.leave(), { passive: true });
      new ResizeObserver(() => this.resize()).observe(this.fixed ? document.documentElement : host);
      new IntersectionObserver(([entry]) => {
        this.visible = entry.isIntersecting && entry.intersectionRatio >= .001;
        if (this.visible) { this.resize(); this.paint(performance.now(), 1, true); this.schedule(); }
        else this.pause();
      }, { threshold: [0, .001] }).observe(this.fixed ? document.documentElement : host);
      this.resize();
      instances.push(this);
    }

    resize() {
      const rect = this.fixed ? this.canvas.getBoundingClientRect() : this.host.getBoundingClientRect();
      const width = Math.round(rect.width), height = Math.round(rect.height);
      const ratio = Math.min(devicePixelRatio || 1, 2);
      if (!width || !height || this.width === width && this.height === height && this.ratio === ratio) return;
      this.width = width; this.height = height; this.ratio = ratio;
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
      this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const style = getComputedStyle(this.host);
      this.color = style.getPropertyValue('--dot-color').trim() || '#5bede0';
      this.baseColor = style.getPropertyValue('--dot-base').trim() || '#87a7b5';
      const spacing = parseFloat(style.getPropertyValue('--dot-spacing')) || 32;
      this.impact = parseFloat(style.getPropertyValue('--dot-impact')) || 145;
      this.radius = parseFloat(style.getPropertyValue('--dot-radius')) || 1.2;
      this.points = [];
      for (let row = 0, y = spacing / 2; y < height; row++, y += spacing) {
        for (let col = 0, x = spacing / 2; x < width; col++, x += spacing) {
          let seed = Math.imul(col + 17, 374761393) ^ Math.imul(row + 31, 668265263);
          const random = () => { seed = Math.imul(seed ^ seed >>> 13, 1274126177); return ((seed ^ seed >>> 16) >>> 0) / 4294967296; };
          const inclination = .2 + random() * 1.15;
          const ascension = random() * Math.PI * 2;
          this.points.push({ x, y, phase: random() * Math.PI * 2, orbit: 12 + random() * 18,
            ci: Math.cos(inclination), si: Math.sin(inclination), ca: Math.cos(ascension), sa: Math.sin(ascension), strength: 0 });
        }
      }
      this.paint(performance.now(), 1, true);
      this.schedule();
    }

    paint(now, dt, staticOnly = false) {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      const active = [];
      const smoothing = 1 - Math.exp(-dt * 11);
      let settling = false;
      ctx.beginPath();
      for (const point of this.points) {
        const distance = this.pointer.active && !staticOnly ? Math.hypot(point.x - this.pointer.x, point.y - this.pointer.y) : this.impact;
        const proximity = Math.max(0, 1 - distance / this.impact);
        const goal = proximity * proximity * (3 - 2 * proximity);
        point.strength = staticOnly ? 0 : reduced.matches ? goal : point.strength + (goal - point.strength) * smoothing;
        if (point.strength < .002) point.strength = 0;
        if (!point.strength) {
          ctx.moveTo(point.x + this.radius, point.y);
          ctx.arc(point.x, point.y, this.radius, 0, Math.PI * 2);
          continue;
        }
        settling = true;
        // One clock, a permanent orbital plane and phase per dot; cursor speed is irrelevant.
        const theta = now * .00115 + point.phase;
        const u = Math.cos(theta) * point.orbit;
        const v = Math.sin(theta) * point.orbit;
        const z = v * point.si;
        const perspective = 430 / (430 - z);
        const dx = (u * point.ca - v * point.ci * point.sa) * perspective;
        const dy = (u * point.sa + v * point.ci * point.ca) * perspective;
        const depth = (z / point.orbit + 1) / 2;
        active.push({
          x: point.x + (reduced.matches ? 0 : dx * point.strength),
          y: point.y + (reduced.matches ? 0 : dy * point.strength),
          radius: this.radius * (1 + point.strength * (1 + depth * .3)),
          alpha: .22 + point.strength * (.42 + depth * .2),
        });
      }
      ctx.fillStyle = this.baseColor;
      ctx.globalAlpha = .22;
      ctx.fill();
      ctx.fillStyle = this.color;
      for (const point of active) {
        ctx.globalAlpha = point.alpha;
        ctx.beginPath(); ctx.arc(point.x, point.y, point.radius, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      return settling;
    }

    schedule() {
      if (this.frame || !this.visible || document.hidden) return;
      this.frame = requestAnimationFrame(now => {
        this.frame = 0;
        const dt = Math.min(.25, (now - (this.lastFrame || now - 16)) / 1000);
        this.lastFrame = now;
        const settling = this.paint(now, dt);
        this.canvas.dataset.state = this.pointer.active ? 'active' : settling ? 'settling' : 'idle';
        if (!reduced.matches && (this.pointer.active || settling)) this.schedule();
        else this.lastFrame = 0;
      });
    }

    leave() {
      this.pointer.active = false;
      this.schedule();
    }

    pause() {
      cancelAnimationFrame(this.frame); this.frame = 0; this.lastFrame = 0;
      this.pointer.active = false;
      this.points.forEach(point => { point.strength = 0; });
      this.canvas.dataset.state = 'paused';
    }
  }

  document.querySelectorAll('[data-dot-grid]').forEach(host => new DotGrid(host));
  window.addEventListener('blur', () => instances.forEach(grid => grid.leave()));
  window.addEventListener('resize', () => instances.forEach(grid => grid.resize()), { passive: true });
  document.addEventListener('visibilitychange', () => instances.forEach(grid => {
    if (document.hidden) grid.pause();
    else if (grid.visible) { grid.paint(performance.now(), 1, true); grid.schedule(); }
  }));
  reduced.addEventListener('change', () => instances.forEach(grid => { grid.paint(performance.now(), 1, true); grid.schedule(); }));
})();
