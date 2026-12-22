/**
 * Crisp lightweight 2D canvas confetti & floating flower petals overlay for celebrations.
 */
export class ConfettiCelebration {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.running = false;
    this.rafId = null;
    this.lastTime = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  burst(count = 95, originX = 0.5, originY = 0.38) {
    const colors = ['#ff6b9d', '#ffd93d', '#6bcb77', '#4d96ff', '#ff9f43', '#c084fc', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 150 + Math.random() * 380;
      const isPetal = Math.random() > 0.55;
      this.particles.push({
        x: this.w * originX + (Math.random() - 0.5) * 90,
        y: this.h * originY + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 240,
        size: isPetal ? 7 + Math.random() * 7 : 6 + Math.random() * 6,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 10,
        life: 0,
        maxLife: 2.2 + Math.random() * 1.4,
        isPetal,
      });
    }
    if (!this.running) {
      this.running = true;
      this.lastTime = performance.now();
      this._loop(this.lastTime);
    }
  }

  grandBurst() {
    this.burst(70, 0.25, 0.35);
    this.burst(70, 0.75, 0.35);
    this.burstTimer = window.setTimeout(() => this.burst(80, 0.5, 0.28), 320);
  }

  clear() {
    if (this.burstTimer) {
      clearTimeout(this.burstTimer);
      this.burstTimer = null;
    }
    this.particles = [];
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.ctx.clearRect(0, 0, this.w, this.h);
  }

  _loop(now) {
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    this.ctx.clearRect(0, 0, this.w, this.h);
    const next = [];
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.maxLife) continue;
      p.vy += 420 * dt;
      p.vx *= 1 - 0.9 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const alpha = Math.max(0, 1 - Math.pow(p.life / p.maxLife, 1.8));
      this.ctx.save();
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate(p.rot);
      this.ctx.globalAlpha = alpha;
      this.ctx.fillStyle = p.color;
      if (p.isPetal) {
        this.ctx.beginPath();
        this.ctx.ellipse(0, 0, p.size * 0.8, p.size * 0.48, 0, 0, Math.PI * 2);
        this.ctx.fill();
      } else {
        this.ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.5);
      }
      this.ctx.restore();
      next.push(p);
    }
    this.particles = next;
    if (this.particles.length > 0) {
      this.rafId = requestAnimationFrame((t) => this._loop(t));
    } else {
      this.running = false;
      this.ctx.clearRect(0, 0, this.w, this.h);
    }
  }
}
