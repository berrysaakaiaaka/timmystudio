/**
 * invitation-core.js - Engine Interaksi & Penampil Undangan Publik Terpadu (Tahap A)
 * Timmy Studio - All-in-One Wedding Planner & Digital Invitation Platform (timmystudio.web.id)
 */

/** Hanya izinkan URL media yang aman (http/https, path relatif satu-origin, atau data:image).
 *  Mencegah javascript:/skema lain & karakter pemutus atribut pada URL buatan pengguna. */
function _invSafeUrl(u) {
  const v = String(u == null ? '' : u).trim();
  if (!v || /[\u0000-\u001f\u007f<>"'`\\]/.test(v)) return '';
  if (/^https?:\/\//i.test(v)) return v;
  if (/^\/(?!\/)/.test(v)) return v;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(v)) return v;
  return '';
}

// ============================================================================
// 1. MESIN PARTIKEL JATUH BERGERAK HALUS (PARTICLE ENGINE)
// ============================================================================
class ParticleEngine {
  constructor(canvasId = 'particle-canvas') {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.particles = [];
    this.animId = null;
    this.effect = 'none';
    this.physics = 'breeze_right'; // 'breeze_right' | 'flutter_wide' | 'float_up' | 'soft_swirl'
    this.layer = 'behind'; // 'behind' | 'front'
    this.opacity = 0.7; // Slider Opacity (0.1 - 1.0)
    this.width = 0;
    this.height = 0;
    this.isRunning = false;

    if (this.canvas) {
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }
  }

  resize() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  setOpacity(val) {
    this.opacity = Math.max(0.05, Math.min(1.0, parseFloat(val) || 0.7));
  }

  setPhysics(physicsMode) {
    this.physics = physicsMode || 'breeze_right';
    if (this.isRunning) {
      this.initParticles();
    }
  }

  setLayer(layer) {
    this.layer = layer || 'behind';
    if (!this.canvas) return;
    if (this.layer === 'front') {
      this.canvas.classList.remove('particle-behind');
      this.canvas.classList.add('particle-front');
    } else {
      this.canvas.classList.remove('particle-front');
      this.canvas.classList.add('particle-behind');
    }
  }

  setEffect(effectName) {
    this.effect = effectName || 'none';
    this.particles = [];
    if (this.effect === 'none') {
      this.stop();
      if (this.ctx && this.canvas) {
        this.ctx.clearRect(0, 0, this.width, this.height);
      }
    } else {
      this.resize();
      this.initParticles();
      this.start();
    }
  }

  initParticles() {
    this.particles = [];
    const count = this.effect === 'gold_dust' ? 36 : (this.effect === 'snow' ? 38 : 26);
    for (let i = 0; i < count; i++) {
      this.particles.push(this.createParticle(true));
    }
  }

  createParticle(randomY = false) {
    let x, y;
    if (this.physics === 'float_up') {
      y = randomY ? Math.random() * this.height : (this.height + 15 + Math.random() * 25);
      x = Math.random() * (this.width || 400);
    } else if (this.physics === 'breeze_right') {
      if (randomY) {
        y = Math.random() * this.height;
        x = -30 + Math.random() * ((this.width || 400) + 40);
      } else {
        // Sebagian muncul dari atas, sebagian dari sisi kiri untuk tiupan sepoi alami
        if (Math.random() < 0.65) {
          y = -25 - Math.random() * 20;
          x = -30 + Math.random() * ((this.width || 400) + 20);
        } else {
          x = -20 - Math.random() * 20;
          y = Math.random() * (this.height * 0.7);
        }
      }
    } else {
      // flutter_wide & soft_swirl
      y = randomY ? Math.random() * this.height : (-20 - Math.random() * 25);
      x = -20 + Math.random() * ((this.width || 400) + 40);
    }

    const depthScale = 0.7 + Math.random() * 0.6; // Variasi ukuran depth-of-field 3D

    if (this.effect === 'petals') {
      const colors = [
        'rgba(244, 182, 205, 0.78)',
        'rgba(235, 130, 160, 0.72)',
        'rgba(255, 225, 235, 0.88)',
        'rgba(217, 119, 155, 0.68)'
      ];
      return {
        type: 'petal',
        x, y,
        size: (7 + Math.random() * 8) * depthScale,
        speedY: (0.75 + Math.random() * 1.0) * depthScale,
        speedX: this.physics === 'breeze_right' ? (0.6 + Math.random() * 1.0) : (-0.3 + Math.random() * 0.6),
        angle: Math.random() * Math.PI * 2,
        angularSpeed: 0.015 + Math.random() * 0.025,
        swayFreq: 0.02 + Math.random() * 0.02,
        swayAmp: (1.5 + Math.random() * 1.8) * depthScale,
        pulse: Math.random() * 100,
        depthScale,
        color: colors[Math.floor(Math.random() * colors.length)]
      };
    }

    if (this.effect === 'leaves') {
      const colors = [
        'rgba(107, 142, 120, 0.78)',
        'rgba(142, 168, 157, 0.72)',
        'rgba(180, 131, 66, 0.68)',
        'rgba(198, 107, 78, 0.68)'
      ];
      return {
        type: 'leaf',
        x, y,
        size: (8 + Math.random() * 8) * depthScale,
        speedY: (0.85 + Math.random() * 1.1) * depthScale,
        speedX: this.physics === 'breeze_right' ? (0.7 + Math.random() * 1.1) : (-0.3 + Math.random() * 0.6),
        angle: Math.random() * Math.PI * 2,
        angularSpeed: 0.018 + Math.random() * 0.025,
        swayFreq: 0.02 + Math.random() * 0.02,
        swayAmp: (1.6 + Math.random() * 2.0) * depthScale,
        pulse: Math.random() * 100,
        depthScale,
        color: colors[Math.floor(Math.random() * colors.length)]
      };
    }

    if (this.effect === 'gold_dust') {
      const colors = [
        '#FDE047',
        '#EAB308',
        '#F59E0B',
        '#D4AF37'
      ];
      return {
        type: 'sparkle',
        x, y,
        size: (2.2 + Math.random() * 3.5) * depthScale,
        speedY: (this.physics === 'float_up' ? -0.55 - Math.random() * 0.8 : (0.4 + Math.random() * 0.65)) * depthScale,
        speedX: this.physics === 'breeze_right' ? (0.4 + Math.random() * 0.8) : (-0.3 + Math.random() * 0.6),
        angle: Math.random() * Math.PI * 2,
        angularSpeed: 0.02 + Math.random() * 0.03,
        swayFreq: 0.015 + Math.random() * 0.02,
        swayAmp: (0.8 + Math.random() * 1.4) * depthScale,
        baseAlpha: 0.35 + Math.random() * 0.45,
        pulse: Math.random() * Math.PI * 2,
        pulseSpeed: 0.04 + Math.random() * 0.05,
        depthScale,
        color: colors[Math.floor(Math.random() * colors.length)]
      };
    }

    if (this.effect === 'snow') {
      return {
        type: 'snow',
        x, y,
        size: (2.0 + Math.random() * 3.2) * depthScale,
        speedY: (this.physics === 'float_up' ? -0.5 - Math.random() * 0.6 : (0.55 + Math.random() * 0.9)) * depthScale,
        speedX: this.physics === 'breeze_right' ? (0.4 + Math.random() * 0.7) : (-0.3 + Math.random() * 0.6),
        angle: 0,
        swayFreq: 0.02 + Math.random() * 0.02,
        swayAmp: (0.9 + Math.random() * 1.4) * depthScale,
        pulse: Math.random() * 100,
        opacity: 0.45 + Math.random() * 0.45,
        depthScale
      };
    }

    return { x, y, size: 2, speedY: 1, speedX: 0, pulse: 0 };
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    const loop = () => {
      this.update();
      this.draw();
      if (this.isRunning) {
        this.animId = requestAnimationFrame(loop);
      }
    };
    this.animId = requestAnimationFrame(loop);
  }

  stop() {
    this.isRunning = false;
    if (this.animId) {
      cancelAnimationFrame(this.animId);
      this.animId = null;
    }
  }

  update() {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.pulse += p.pulseSpeed || 0.03;
      p.angle += p.angularSpeed || 0;

      // Update posisi sesuai pilihan Fisika Animasi
      if (this.physics === 'float_up') {
        p.y -= Math.abs(p.speedY);
        p.x += (p.speedX || 0) + Math.sin(p.pulse) * (p.swayAmp || 1);
        if (p.y < -30) {
          this.particles[i] = this.createParticle(false);
        }
      } else if (this.physics === 'breeze_right') {
        p.y += p.speedY;
        p.x += p.speedX + (Math.sin(p.pulse) * (p.swayAmp * 0.5) + 0.75);
        if (p.y > this.height + 30 || p.x > this.width + 40) {
          this.particles[i] = this.createParticle(false);
        }
      } else if (this.physics === 'flutter_wide') {
        p.y += p.speedY;
        p.x += (p.speedX || 0) + Math.sin(p.pulse) * (p.swayAmp * 1.8);
        p.angle = Math.sin(p.pulse * 0.85) * 0.75;
        if (p.y > this.height + 30) {
          this.particles[i] = this.createParticle(false);
        }
      } else if (this.physics === 'soft_swirl') {
        p.y += p.speedY;
        p.x += Math.sin(p.pulse) * (p.swayAmp * 1.3) + Math.cos(p.pulse * 0.5) * (p.swayAmp * 0.5);
        if (p.y > this.height + 30) {
          this.particles[i] = this.createParticle(false);
        }
      } else {
        // Default standard
        p.y += p.speedY;
        p.x += p.speedX + Math.sin(p.pulse) * (p.swayAmp || 1);
        if (p.y > this.height + 25 || p.x < -30 || p.x > this.width + 30) {
          this.particles[i] = this.createParticle(false);
        }
      }
    }
  }

  draw() {
    if (!this.ctx) return;
    this.ctx.clearRect(0, 0, this.width, this.height);
    const globalMultiplier = (typeof this.opacity === 'number') ? this.opacity : 0.7;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];

      if (p.type === 'petal') {
        this.ctx.save();
        this.ctx.translate(p.x, p.y);
        this.ctx.rotate(p.angle);
        this.ctx.scale(Math.cos(p.angle * 1.3), 1);
        this.ctx.globalAlpha = 0.85 * globalMultiplier;
        this.ctx.beginPath();
        this.ctx.moveTo(0, -p.size);
        this.ctx.bezierCurveTo(p.size * 0.85, -p.size * 0.5, p.size * 0.85, p.size * 0.85, 0, p.size);
        this.ctx.bezierCurveTo(-p.size * 0.85, p.size * 0.85, -p.size * 0.85, -p.size * 0.5, 0, -p.size);
        this.ctx.fillStyle = p.color;
        this.ctx.fill();
        this.ctx.restore();
      } else if (p.type === 'leaf') {
        this.ctx.save();
        this.ctx.translate(p.x, p.y);
        this.ctx.rotate(p.angle);
        this.ctx.scale(Math.cos(p.angle * 1.1), 1);
        this.ctx.globalAlpha = 0.85 * globalMultiplier;
        this.ctx.beginPath();
        this.ctx.moveTo(0, -p.size * 1.3);
        this.ctx.quadraticCurveTo(p.size * 0.75, 0, 0, p.size * 1.3);
        this.ctx.quadraticCurveTo(-p.size * 0.75, 0, 0, -p.size * 1.3);
        this.ctx.fillStyle = p.color;
        this.ctx.fill();
        this.ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        this.ctx.lineWidth = 0.8;
        this.ctx.beginPath();
        this.ctx.moveTo(0, -p.size * 1.1);
        this.ctx.lineTo(0, p.size * 1.1);
        this.ctx.stroke();
        this.ctx.restore();
      } else if (p.type === 'sparkle') {
        this.ctx.save();
        this.ctx.translate(p.x, p.y);
        this.ctx.rotate(p.angle);
        const alpha = Math.max(0.05, Math.min(1, p.baseAlpha + Math.sin(p.pulse) * 0.35)) * globalMultiplier;
        this.ctx.globalAlpha = alpha;
        // Radial glow
        const grad = this.ctx.createRadialGradient(0, 0, 0, 0, 0, p.size * 2);
        grad.addColorStop(0, p.color);
        grad.addColorStop(0.5, 'rgba(212, 175, 55, 0.4)');
        grad.addColorStop(1, 'rgba(212, 175, 55, 0)');
        this.ctx.fillStyle = grad;
        this.ctx.beginPath();
        this.ctx.arc(0, 0, p.size * 2, 0, Math.PI * 2);
        this.ctx.fill();
        // 4-point star core
        this.ctx.fillStyle = '#FFFFFF';
        this.ctx.beginPath();
        this.ctx.moveTo(0, -p.size);
        this.ctx.quadraticCurveTo(0, 0, p.size, 0);
        this.ctx.quadraticCurveTo(0, 0, 0, p.size);
        this.ctx.quadraticCurveTo(0, 0, -p.size, 0);
        this.ctx.quadraticCurveTo(0, 0, 0, -p.size);
        this.ctx.fill();
        this.ctx.restore();
      } else if (p.type === 'snow') {
        this.ctx.save();
        this.ctx.translate(p.x, p.y);
        this.ctx.globalAlpha = p.opacity * globalMultiplier;
        const grad = this.ctx.createRadialGradient(0, 0, 0, 0, 0, p.size);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.5)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        this.ctx.fillStyle = grad;
        this.ctx.beginPath();
        this.ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.restore();
      }
    }
  }
}

// ============================================================================
// 2. KATALOG ORNAMEN SVG BERGERAK UNTUK 8 TEMA PRESET (ORNAMENT THEMES)
// ============================================================================
const ORNAMENT_THEMES = {
  'minimalist-sage': {
    // 1. Eucalyptus & Olive branches with small white flowers
    cornerTL: `<svg class="w-full h-full" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-left">
        <path d="M0 0 C25 15, 50 35, 80 75" stroke="#5A7D66" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M18 12 C12 6, 26 2, 32 8 C36 14, 28 18, 18 12 Z" fill="#6B8E78" opacity="0.9"/>
        <path d="M36 26 C30 18, 44 14, 50 20 C54 26, 46 32, 36 26 Z" fill="#6B8E78" opacity="0.9"/>
        <path d="M56 46 C48 38, 62 34, 68 40 C72 46, 64 52, 56 46 Z" fill="#6B8E78" opacity="0.9"/>
        <g class="sway-right">
          <path d="M10 20 C4 18, 8 32, 16 28 C22 24, 16 18, 10 20 Z" fill="#8EA89D" opacity="0.85"/>
          <path d="M26 36 C18 32, 24 48, 32 44 C38 40, 32 34, 26 36 Z" fill="#8EA89D" opacity="0.85"/>
          <path d="M44 58 C36 52, 42 68, 52 62 C58 56, 50 50, 44 58 Z" fill="#8EA89D" opacity="0.85"/>
        </g>
        <circle cx="30" cy="14" r="2.8" fill="#FFFFFF"/>
        <circle cx="30" cy="14" r="1.2" fill="#E2B170"/>
        <circle cx="48" cy="32" r="2.8" fill="#FFFFFF"/>
        <circle cx="48" cy="32" r="1.2" fill="#E2B170"/>
        <circle cx="66" cy="52" r="2.5" fill="#FFFFFF"/>
        <circle cx="66" cy="52" r="1" fill="#E2B170"/>
      </g>
    </svg>`,
    cornerTR: `<svg class="w-full h-full transform scale-x-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-right">
        <path d="M0 0 C25 15, 50 35, 80 75" stroke="#5A7D66" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M18 12 C12 6, 26 2, 32 8 C36 14, 28 18, 18 12 Z" fill="#6B8E78" opacity="0.9"/>
        <path d="M36 26 C30 18, 44 14, 50 20 C54 26, 46 32, 36 26 Z" fill="#6B8E78" opacity="0.9"/>
        <path d="M56 46 C48 38, 62 34, 68 40 C72 46, 64 52, 56 46 Z" fill="#6B8E78" opacity="0.9"/>
        <g class="sway-left">
          <path d="M10 20 C4 18, 8 32, 16 28 C22 24, 16 18, 10 20 Z" fill="#8EA89D" opacity="0.85"/>
          <path d="M26 36 C18 32, 24 48, 32 44 C38 40, 32 34, 26 36 Z" fill="#8EA89D" opacity="0.85"/>
        </g>
        <circle cx="30" cy="14" r="2.8" fill="#FFFFFF"/>
        <circle cx="30" cy="14" r="1.2" fill="#E2B170"/>
        <circle cx="48" cy="32" r="2.8" fill="#FFFFFF"/>
        <circle cx="48" cy="32" r="1.2" fill="#E2B170"/>
      </g>
    </svg>`,
    cornerBL: `<svg class="w-full h-full transform scale-y-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-left">
        <path d="M0 0 C25 15, 50 35, 80 75" stroke="#5A7D66" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M18 12 C12 6, 26 2, 32 8 C36 14, 28 18, 18 12 Z" fill="#6B8E78" opacity="0.9"/>
        <path d="M36 26 C30 18, 44 14, 50 20 C54 26, 46 32, 36 26 Z" fill="#6B8E78" opacity="0.9"/>
        <circle cx="30" cy="14" r="2.8" fill="#FFFFFF"/>
        <circle cx="30" cy="14" r="1.2" fill="#E2B170"/>
      </g>
    </svg>`,
    cornerBR: `<svg class="w-full h-full transform scale-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-right">
        <path d="M0 0 C25 15, 50 35, 80 75" stroke="#5A7D66" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M18 12 C12 6, 26 2, 32 8 C36 14, 28 18, 18 12 Z" fill="#6B8E78" opacity="0.9"/>
        <path d="M36 26 C30 18, 44 14, 50 20 C54 26, 46 32, 36 26 Z" fill="#6B8E78" opacity="0.9"/>
        <circle cx="30" cy="14" r="2.8" fill="#FFFFFF"/>
        <circle cx="30" cy="14" r="1.2" fill="#E2B170"/>
      </g>
    </svg>`,
    headerMotif: `<svg class="w-16 h-7" viewBox="0 0 120 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M60 5 C50 20, 35 28, 10 20 C30 35, 52 32, 60 38 C68 32, 90 35, 110 20 C85 28, 70 20, 60 5 Z" fill="#6B8E78" opacity="0.8"/>
      <circle cx="60" cy="22" r="3" fill="#D4AF37"/>
    </svg>`
  },

  'cozy-terracotta': {
    // 2. Dried pampas, boho palm & terracotta roses
    cornerTL: `<svg class="w-full h-full" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-left">
        <!-- Boho Palm Fan lines -->
        <path d="M0 0 C20 30, 45 45, 80 50" stroke="#C66B4E" stroke-width="1.5"/>
        <path d="M0 0 C30 20, 50 35, 75 70" stroke="#C66B4E" stroke-width="1.5"/>
        <path d="M0 0 C15 35, 30 55, 55 80" stroke="#D98A6C" stroke-width="1.5"/>
        <!-- Dried pampas plumes -->
        <g class="sway-right">
          <path d="M30 20 Q45 28 65 24 Q50 34 30 20 Z" fill="#E2B170" opacity="0.75"/>
          <path d="M45 40 Q65 48 85 40 Q68 55 45 40 Z" fill="#D98A6C" opacity="0.8"/>
        </g>
        <!-- Terracotta Rosebud -->
        <circle cx="35" cy="35" r="9" fill="#C66B4E" opacity="0.9"/>
        <circle cx="33" cy="33" r="5" fill="#8C432A"/>
        <circle cx="35" cy="34" r="2.5" fill="#E2B170"/>
      </g>
    </svg>`,
    cornerTR: `<svg class="w-full h-full transform scale-x-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-right">
        <path d="M0 0 C20 30, 45 45, 80 50" stroke="#C66B4E" stroke-width="1.5"/>
        <path d="M0 0 C30 20, 50 35, 75 70" stroke="#C66B4E" stroke-width="1.5"/>
        <g class="sway-left">
          <path d="M30 20 Q45 28 65 24 Q50 34 30 20 Z" fill="#E2B170" opacity="0.75"/>
          <path d="M45 40 Q65 48 85 40 Q68 55 45 40 Z" fill="#D98A6C" opacity="0.8"/>
        </g>
        <circle cx="35" cy="35" r="9" fill="#C66B4E" opacity="0.9"/>
        <circle cx="33" cy="33" r="5" fill="#8C432A"/>
      </g>
    </svg>`,
    cornerBL: `<svg class="w-full h-full transform scale-y-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-left">
        <path d="M0 0 C20 30, 45 45, 80 50" stroke="#C66B4E" stroke-width="1.5"/>
        <circle cx="35" cy="35" r="8" fill="#C66B4E" opacity="0.9"/>
      </g>
    </svg>`,
    cornerBR: `<svg class="w-full h-full transform scale-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-right">
        <path d="M0 0 C20 30, 45 45, 80 50" stroke="#C66B4E" stroke-width="1.5"/>
        <circle cx="35" cy="35" r="8" fill="#C66B4E" opacity="0.9"/>
      </g>
    </svg>`,
    headerMotif: `<svg class="w-16 h-8" viewBox="0 0 120 60" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M15 60 A45 45 0 0 1 105 60" stroke="#C66B4E" stroke-width="2"/>
      <path d="M30 60 A30 30 0 0 1 90 60" stroke="#E2B170" stroke-width="1.5"/>
      <circle cx="60" cy="22" r="4" fill="#C66B4E"/>
    </svg>`
  },

  'javanese-royal': {
    // 3. Golden Keraton Carvings, Jasmine (Melati), & Twin Gunungan Wayang
    cornerTL: `<svg class="w-full h-full" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-left">
        <!-- Ukiran Keraton Emas -->
        <path d="M0 0 C30 5, 55 25, 75 55 C65 58, 55 50, 48 40 C40 30, 25 20, 0 20 Z" fill="#D4AF37" opacity="0.85"/>
        <path d="M5 5 Q35 15 50 35 Q30 30 5 5 Z" fill="#F3E5AB" opacity="0.9"/>
        <!-- Rangkaian Melati -->
        <g class="sway-right">
          <circle cx="48" cy="40" r="3" fill="#FFFFFF"/>
          <circle cx="48" cy="40" r="1.2" fill="#D4AF37"/>
          <circle cx="62" cy="54" r="3" fill="#FFFFFF"/>
          <circle cx="62" cy="54" r="1.2" fill="#D4AF37"/>
          <circle cx="76" cy="70" r="2.8" fill="#FFFFFF"/>
          <circle cx="76" cy="70" r="1" fill="#D4AF37"/>
        </g>
      </g>
    </svg>`,
    cornerTR: `<svg class="w-full h-full transform scale-x-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-right">
        <path d="M0 0 C30 5, 55 25, 75 55 C65 58, 55 50, 48 40 C40 30, 25 20, 0 20 Z" fill="#D4AF37" opacity="0.85"/>
        <path d="M5 5 Q35 15 50 35 Q30 30 5 5 Z" fill="#F3E5AB" opacity="0.9"/>
        <g class="sway-left">
          <circle cx="48" cy="40" r="3" fill="#FFFFFF"/>
          <circle cx="48" cy="40" r="1.2" fill="#D4AF37"/>
          <circle cx="62" cy="54" r="3" fill="#FFFFFF"/>
          <circle cx="62" cy="54" r="1.2" fill="#D4AF37"/>
        </g>
      </g>
    </svg>`,
    cornerBL: `<svg class="w-full h-full transform scale-y-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-left">
        <path d="M0 0 C30 5, 55 25, 75 55 C65 58, 55 50, 48 40 C40 30, 25 20, 0 20 Z" fill="#D4AF37" opacity="0.85"/>
        <circle cx="48" cy="40" r="3" fill="#FFFFFF"/>
      </g>
    </svg>`,
    cornerBR: `<svg class="w-full h-full transform scale-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-right">
        <path d="M0 0 C30 5, 55 25, 75 55 C65 58, 55 50, 48 40 C40 30, 25 20, 0 20 Z" fill="#D4AF37" opacity="0.85"/>
        <circle cx="48" cy="40" r="3" fill="#FFFFFF"/>
      </g>
    </svg>`,
    headerMotif: `<svg class="w-20 h-10" viewBox="0 0 140 60" fill="none" xmlns="http://www.w3.org/2000/svg">
      <!-- Ornamen Mahkota Keraton / Batikan -->
      <path d="M70 5 L85 28 L115 32 L92 45 L98 60 L70 48 L42 60 L48 45 L25 32 L55 28 Z" fill="#D4AF37" opacity="0.85"/>
      <circle cx="70" cy="30" r="4" fill="#FFFFFF"/>
    </svg>`,
    // Gunungan Wayang Kembar untuk Sampul Depan
    gununganLeft: `<svg class="w-44 h-80 drop-shadow-2xl" viewBox="0 0 180 340" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="goldGradL" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FDE047"/>
          <stop offset="45%" stop-color="#D4AF37"/>
          <stop offset="100%" stop-color="#996515"/>
        </linearGradient>
      </defs>
      <!-- Siluet Gunungan Wayang Kiri -->
      <path d="M175 10 C165 40, 140 80, 110 110 C80 140, 40 170, 20 210 C5 240, 5 280, 10 320 L175 320 Z" fill="url(#goldGradL)" opacity="0.95"/>
      <path d="M165 25 C155 55, 130 92, 105 120 C78 148, 45 178, 28 215 C16 242, 16 275, 20 310 L165 310 Z" stroke="#1C1613" stroke-width="2" fill="none" opacity="0.6"/>
      <!-- Detail Pohon Hayat & Ukiran -->
      <path d="M175 160 C150 160, 130 180, 120 210 C130 230, 160 235, 175 235" stroke="#FFFFFF" stroke-width="1.5" opacity="0.5"/>
      <path d="M175 250 C145 250, 120 265, 110 295 C130 305, 160 305, 175 305" stroke="#FFFFFF" stroke-width="1.5" opacity="0.5"/>
    </svg>`,
    gununganRight: `<svg class="w-44 h-80 drop-shadow-2xl transform scale-x-[-1]" viewBox="0 0 180 340" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="goldGradR" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FDE047"/>
          <stop offset="45%" stop-color="#D4AF37"/>
          <stop offset="100%" stop-color="#996515"/>
        </linearGradient>
      </defs>
      <path d="M175 10 C165 40, 140 80, 110 110 C80 140, 40 170, 20 210 C5 240, 5 280, 10 320 L175 320 Z" fill="url(#goldGradR)" opacity="0.95"/>
      <path d="M165 25 C155 55, 130 92, 105 120 C78 148, 45 178, 28 215 C16 242, 16 275, 20 310 L165 310 Z" stroke="#1C1613" stroke-width="2" fill="none" opacity="0.6"/>
      <path d="M175 160 C150 160, 130 180, 120 210 C130 230, 160 235, 175 235" stroke="#FFFFFF" stroke-width="1.5" opacity="0.5"/>
      <path d="M175 250 C145 250, 120 265, 110 295 C130 305, 160 305, 175 305" stroke="#FFFFFF" stroke-width="1.5" opacity="0.5"/>
    </svg>`
  },

  'romantic-blush': {
    // 4. Blooming Peony & Pink Roses
    cornerTL: `<svg class="w-full h-full" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-left">
        <!-- Daun mawar -->
        <path d="M10 25 C2 15, 20 5, 28 15 C34 22, 22 30, 10 25 Z" fill="#5E7D63" opacity="0.85"/>
        <path d="M25 45 C15 38, 30 25, 40 32 C45 40, 35 48, 25 45 Z" fill="#5E7D63" opacity="0.85"/>
        <!-- Kelopak Peony Berlapis -->
        <circle cx="36" cy="32" r="14" fill="#F4B6CD" opacity="0.85"/>
        <g class="sway-right">
          <circle cx="38" cy="30" r="10" fill="#D9779B" opacity="0.85"/>
          <circle cx="39" cy="28" r="6" fill="#AA4D70"/>
          <circle cx="40" cy="28" r="2.5" fill="#FFE4E6"/>
        </g>
        <!-- Kuncup bunga samping -->
        <circle cx="60" cy="48" r="7" fill="#F4B6CD" opacity="0.9"/>
        <circle cx="62" cy="47" r="4" fill="#D9779B"/>
      </g>
    </svg>`,
    cornerTR: `<svg class="w-full h-full transform scale-x-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-right">
        <path d="M10 25 C2 15, 20 5, 28 15 C34 22, 22 30, 10 25 Z" fill="#5E7D63" opacity="0.85"/>
        <circle cx="36" cy="32" r="14" fill="#F4B6CD" opacity="0.85"/>
        <g class="sway-left">
          <circle cx="38" cy="30" r="10" fill="#D9779B" opacity="0.85"/>
          <circle cx="39" cy="28" r="6" fill="#AA4D70"/>
        </g>
        <circle cx="60" cy="48" r="7" fill="#F4B6CD" opacity="0.9"/>
      </g>
    </svg>`,
    cornerBL: `<svg class="w-full h-full transform scale-y-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-left">
        <circle cx="36" cy="32" r="12" fill="#F4B6CD" opacity="0.85"/>
        <circle cx="38" cy="30" r="8" fill="#D9779B"/>
      </g>
    </svg>`,
    cornerBR: `<svg class="w-full h-full transform scale-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-right">
        <circle cx="36" cy="32" r="12" fill="#F4B6CD" opacity="0.85"/>
        <circle cx="38" cy="30" r="8" fill="#D9779B"/>
      </g>
    </svg>`,
    headerMotif: `<svg class="w-16 h-7" viewBox="0 0 120 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M60 20 C45 5, 20 20, 35 35 C50 30, 55 25, 60 20 Z" fill="#F4B6CD" opacity="0.9"/>
      <path d="M60 20 C75 5, 100 20, 85 35 C70 30, 65 25, 60 20 Z" fill="#F4B6CD" opacity="0.9"/>
      <circle cx="60" cy="20" r="5" fill="#D9779B"/>
    </svg>`
  },

  'luxury-midnight': {
    // 5. Art Deco Golden Frame & Crystal Leaves
    cornerTL: `<svg class="w-full h-full" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-left">
        <path d="M0 0 L40 0 L0 40 Z" fill="#CA8A04" opacity="0.4"/>
        <path d="M5 5 L60 5 L5 60 Z" stroke="#EAB308" stroke-width="1.5" fill="none"/>
        <path d="M12 12 L45 12 L12 45 Z" stroke="#FDE047" stroke-width="1.2" fill="none"/>
        <!-- Daun Kristal Emas -->
        <g class="sway-right">
          <polygon points="45,20 60,10 65,25 50,30" fill="#FDE047" opacity="0.85"/>
          <polygon points="20,45 10,60 25,65 30,50" fill="#FDE047" opacity="0.85"/>
          <circle cx="50" cy="50" r="3" fill="#FFFFFF"/>
        </g>
      </g>
    </svg>`,
    cornerTR: `<svg class="w-full h-full transform scale-x-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-right">
        <path d="M0 0 L40 0 L0 40 Z" fill="#CA8A04" opacity="0.4"/>
        <path d="M5 5 L60 5 L5 60 Z" stroke="#EAB308" stroke-width="1.5" fill="none"/>
        <polygon points="45,20 60,10 65,25 50,30" fill="#FDE047" opacity="0.85"/>
      </g>
    </svg>`,
    cornerBL: `<svg class="w-full h-full transform scale-y-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-left">
        <path d="M5 5 L50 5 L5 50 Z" stroke="#EAB308" stroke-width="1.5" fill="none"/>
      </g>
    </svg>`,
    cornerBR: `<svg class="w-full h-full transform scale-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-right">
        <path d="M5 5 L50 5 L5 50 Z" stroke="#EAB308" stroke-width="1.5" fill="none"/>
      </g>
    </svg>`,
    headerMotif: `<svg class="w-16 h-7" viewBox="0 0 120 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <polygon points="60,5 75,20 60,35 45,20" stroke="#EAB308" stroke-width="1.8" fill="none"/>
      <circle cx="60" cy="20" r="3" fill="#FDE047"/>
      <line x1="10" y1="20" x2="40" y2="20" stroke="#CA8A04" stroke-width="1"/>
      <line x1="80" y1="20" x2="110" y2="20" stroke="#CA8A04" stroke-width="1"/>
    </svg>`
  },

  'modern-monochrome': {
    // 6. Architectural minimal curves & Calla Lily
    cornerTL: `<svg class="w-full h-full" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-left">
        <path d="M0 45 C45 45, 45 0, 45 0" stroke="#18181B" stroke-width="2"/>
        <path d="M0 65 C65 65, 65 0, 65 0" stroke="#71717A" stroke-width="1.2"/>
        <!-- Calla Lily petal contour -->
        <g class="sway-right">
          <path d="M25 25 C15 35, 30 50, 45 40 C40 30, 30 20, 25 25 Z" fill="#27272A" opacity="0.85"/>
          <circle cx="36" cy="34" r="2.5" fill="#D4AF37"/>
        </g>
      </g>
    </svg>`,
    cornerTR: `<svg class="w-full h-full transform scale-x-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-right">
        <path d="M0 45 C45 45, 45 0, 45 0" stroke="#18181B" stroke-width="2"/>
        <path d="M0 65 C65 65, 65 0, 65 0" stroke="#71717A" stroke-width="1.2"/>
      </g>
    </svg>`,
    cornerBL: `<svg class="w-full h-full transform scale-y-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M0 45 C45 45, 45 0, 45 0" stroke="#18181B" stroke-width="1.5"/>
    </svg>`,
    cornerBR: `<svg class="w-full h-full transform scale-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M0 45 C45 45, 45 0, 45 0" stroke="#18181B" stroke-width="1.5"/>
    </svg>`,
    headerMotif: `<svg class="w-16 h-4" viewBox="0 0 120 20" fill="none" xmlns="http://www.w3.org/2000/svg">
      <line x1="10" y1="10" x2="50" y2="10" stroke="#18181B" stroke-width="1.5"/>
      <circle cx="60" cy="10" r="3" fill="#18181B"/>
      <line x1="70" y1="10" x2="110" y2="10" stroke="#18181B" stroke-width="1.5"/>
    </svg>`
  },

  'rustic-woodland': {
    // 7. Pine needles, woodland ferns & wildflowers
    cornerTL: `<svg class="w-full h-full" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-left">
        <!-- Ranting pinus -->
        <path d="M0 0 C25 20, 50 35, 80 60" stroke="#8B5E3C" stroke-width="2" stroke-linecap="round"/>
        <!-- Jarum pinus -->
        <path d="M20 15 L32 8 M20 15 L30 18 M20 15 L22 28" stroke="#4A6B53" stroke-width="1.5"/>
        <path d="M40 30 L52 22 M40 30 L50 34 M40 30 L42 42" stroke="#4A6B53" stroke-width="1.5"/>
        <!-- Pakis hutan -->
        <g class="sway-right">
          <path d="M15 35 C5 45, 25 55, 35 45 C40 38, 25 30, 15 35 Z" fill="#2D4A3E" opacity="0.85"/>
          <!-- Bunga liar kuning -->
          <circle cx="48" cy="46" r="3.2" fill="#FEF08A"/>
          <circle cx="48" cy="46" r="1.3" fill="#8B5E3C"/>
        </g>
      </g>
    </svg>`,
    cornerTR: `<svg class="w-full h-full transform scale-x-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-right">
        <path d="M0 0 C25 20, 50 35, 80 60" stroke="#8B5E3C" stroke-width="2" stroke-linecap="round"/>
        <path d="M20 15 L32 8 M20 15 L30 18" stroke="#4A6B53" stroke-width="1.5"/>
      </g>
    </svg>`,
    cornerBL: `<svg class="w-full h-full transform scale-y-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-left">
        <path d="M0 0 C25 20, 50 35, 80 60" stroke="#8B5E3C" stroke-width="1.8"/>
      </g>
    </svg>`,
    cornerBR: `<svg class="w-full h-full transform scale-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-right">
        <path d="M0 0 C25 20, 50 35, 80 60" stroke="#8B5E3C" stroke-width="1.8"/>
      </g>
    </svg>`,
    headerMotif: `<svg class="w-16 h-7" viewBox="0 0 120 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M30 20 Q60 5 90 20" stroke="#8B5E3C" stroke-width="2" stroke-linecap="round"/>
      <circle cx="60" cy="12" r="3.5" fill="#FEF08A"/>
      <circle cx="60" cy="12" r="1.5" fill="#8B5E3C"/>
    </svg>`
  },

  'whimsical-fairy': {
    // 8. Cascading purple wisteria & twinkling fairy stars
    cornerTL: `<svg class="w-full h-full" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-left">
        <!-- Tangkai wisteria menjuntai -->
        <path d="M10 0 Q30 25 25 60 Q20 80 15 95" stroke="#7C3AED" stroke-width="1.5"/>
        <path d="M30 0 Q50 35 45 75" stroke="#7C3AED" stroke-width="1.3"/>
        <!-- Rangkaian bulir bunga ungu wisteria -->
        <g class="sway-right">
          <circle cx="26" cy="30" r="4.5" fill="#C4B5FD" opacity="0.9"/>
          <circle cx="24" cy="42" r="4" fill="#A78BFA" opacity="0.9"/>
          <circle cx="21" cy="54" r="3.5" fill="#8B5CF6"/>
          <circle cx="18" cy="66" r="3" fill="#7C3AED"/>
          <circle cx="45" cy="40" r="4" fill="#C4B5FD" opacity="0.9"/>
          <circle cx="43" cy="52" r="3.5" fill="#A78BFA"/>
        </g>
        <!-- Bintang peri berkilau -->
        <polygon points="50,15 53,22 60,25 53,28 50,35 47,28 40,25 47,22" fill="#FFFFFF"/>
        <polygon points="70,40 72,45 77,47 72,49 70,54 68,49 63,47 68,45" fill="#FFFFFF"/>
      </g>
    </svg>`,
    cornerTR: `<svg class="w-full h-full transform scale-x-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-top-right">
        <path d="M10 0 Q30 25 25 60" stroke="#7C3AED" stroke-width="1.5"/>
        <circle cx="26" cy="30" r="4.5" fill="#C4B5FD"/>
        <circle cx="24" cy="42" r="4" fill="#A78BFA"/>
        <polygon points="50,15 53,22 60,25 53,28 50,35 47,28 40,25 47,22" fill="#FFFFFF"/>
      </g>
    </svg>`,
    cornerBL: `<svg class="w-full h-full transform scale-y-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-left">
        <circle cx="26" cy="30" r="4" fill="#C4B5FD"/>
        <polygon points="40,25 43,30 48,32 43,34 40,39 37,34 32,32 37,30" fill="#FFFFFF"/>
      </g>
    </svg>`,
    cornerBR: `<svg class="w-full h-full transform scale-[-1]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="sway-right">
        <circle cx="26" cy="30" r="4" fill="#C4B5FD"/>
        <polygon points="40,25 43,30 48,32 43,34 40,39 37,34 32,32 37,30" fill="#FFFFFF"/>
      </g>
    </svg>`,
    headerMotif: `<svg class="w-16 h-7" viewBox="0 0 120 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <polygon points="60,8 63,18 73,20 63,22 60,32 57,22 47,20 57,18" fill="#FFFFFF"/>
      <circle cx="35" cy="20" r="3" fill="#C4B5FD"/>
      <circle cx="85" cy="20" r="3" fill="#C4B5FD"/>
    </svg>`
  }
};

// ============================================================================
// 2B. 10 PRESET SECTION DIVIDERS (PEMBATAS SEKSI SVG ELEGAN)
// ============================================================================
const SECTION_DIVIDERS = {
  'floral_branch': `<svg class="w-48 sm:w-56 h-6 mx-auto" viewBox="0 0 200 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 12 H90 M110 12 H190" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.6"/>
    <circle cx="100" cy="12" r="3.5" fill="currentColor"/>
    <path d="M93 12 C90 8, 84 8, 84 12 C84 16, 90 16, 93 12 Z" fill="currentColor" opacity="0.8"/>
    <path d="M107 12 C110 8, 116 8, 116 12 C116 16, 110 16, 107 12 Z" fill="currentColor" opacity="0.8"/>
    <circle cx="75" cy="12" r="1.5" fill="currentColor" opacity="0.7"/>
    <circle cx="125" cy="12" r="1.5" fill="currentColor" opacity="0.7"/>
  </svg>`,

  'royal_javanese': `<svg class="w-48 sm:w-56 h-7 mx-auto" viewBox="0 0 220 28" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M15 14 H85 M135 14 H205" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.5"/>
    <g transform="translate(110, 14)">
      <path d="M0 -10 C6 -5, 10 -2, 12 0 C10 2, 6 5, 0 10 C-6 5, -10 2, -12 0 C-10 -2, -6 -5, 0 -10 Z" fill="currentColor"/>
      <circle cx="0" cy="0" r="2.5" fill="#FFFFFF"/>
      <circle cx="-18" cy="0" r="2" fill="currentColor"/>
      <circle cx="18" cy="0" r="2" fill="currentColor"/>
    </g>
  </svg>`,

  'diamond_line': `<svg class="w-48 sm:w-56 h-6 mx-auto" viewBox="0 0 200 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 12 H82 M118 12 H190" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.6"/>
    <rect x="96" y="8" width="8" height="8" transform="rotate(45 100 12)" fill="currentColor"/>
    <rect x="86" y="9.5" width="5" height="5" transform="rotate(45 88.5 12)" fill="currentColor" opacity="0.7"/>
    <rect x="109" y="9.5" width="5" height="5" transform="rotate(45 111.5 12)" fill="currentColor" opacity="0.7"/>
  </svg>`,

  'botanical_garland': `<svg class="w-52 sm:w-60 h-7 mx-auto" viewBox="0 0 220 26" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M20 13 Q60 5, 100 13 T180 13 M180 13 H200 M20 13 H5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.5"/>
    <path d="M50 10 C46 5, 54 4, 57 8 C55 11, 48 11, 50 10 Z" fill="currentColor" opacity="0.75"/>
    <path d="M80 14 C76 19, 84 20, 87 16 C85 13, 78 13, 80 14 Z" fill="currentColor" opacity="0.75"/>
    <path d="M110 9 C106 4, 114 3, 117 7 C115 10, 108 10, 110 9 Z" fill="currentColor" opacity="0.75"/>
    <path d="M140 14 C136 19, 144 20, 147 16 C145 13, 138 13, 140 14 Z" fill="currentColor" opacity="0.75"/>
    <circle cx="110" cy="13" r="3" fill="currentColor"/>
  </svg>`,

  'crown_filigree': `<svg class="w-48 sm:w-56 h-8 mx-auto" viewBox="0 0 200 30" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 20 H80 M120 20 H190" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.5"/>
    <path d="M88 20 C92 12, 96 6, 100 6 C104 6, 108 12, 112 20 Z" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <circle cx="100" cy="5" r="2" fill="currentColor"/>
    <circle cx="92" cy="11" r="1.5" fill="currentColor"/>
    <circle cx="108" cy="11" r="1.5" fill="currentColor"/>
    <circle cx="100" cy="16" r="2.5" fill="currentColor"/>
  </svg>`,

  'boho_wave': `<svg class="w-48 sm:w-56 h-6 mx-auto" viewBox="0 0 200 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 12 C30 6, 50 18, 70 12 C90 6, 110 18, 130 12 C150 6, 170 18, 190 12" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity="0.6"/>
    <circle cx="100" cy="12" r="3" fill="currentColor"/>
    <circle cx="70" cy="12" r="1.8" fill="currentColor"/>
    <circle cx="130" cy="12" r="1.8" fill="currentColor"/>
  </svg>`,

  'heart_infinity': `<svg class="w-48 sm:w-56 h-7 mx-auto" viewBox="0 0 200 26" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 13 H80 M120 13 H190" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.5"/>
    <path d="M100 19 C100 19, 92 14, 92 10 C92 7.5, 94 6, 96.5 6 C98.5 6, 99.5 7.2, 100 8 C100.5 7.2, 101.5 6, 103.5 6 C106 6, 108 7.5, 108 10 C108 14, 100 19, 100 19 Z" fill="currentColor"/>
  </svg>`,

  'art_deco': `<svg class="w-48 sm:w-56 h-7 mx-auto" viewBox="0 0 200 26" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 13 H75 M125 13 H190" stroke="currentColor" stroke-width="1.2" opacity="0.5"/>
    <path d="M82 13 L100 4 L118 13 L100 22 Z" stroke="currentColor" stroke-width="1.4" fill="none"/>
    <path d="M89 13 L100 8 L111 13 L100 18 Z" stroke="currentColor" stroke-width="1" fill="none" opacity="0.7"/>
    <circle cx="100" cy="13" r="2" fill="currentColor"/>
  </svg>`,

  'celestial_stars': `<svg class="w-48 sm:w-56 h-7 mx-auto" viewBox="0 0 200 26" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 13 H80 M120 13 H190" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 3" opacity="0.5"/>
    <path d="M100 5 L102 11 L108 13 L102 15 L100 21 L98 15 L92 13 L98 11 Z" fill="currentColor"/>
    <circle cx="85" cy="13" r="1.5" fill="currentColor" opacity="0.75"/>
    <circle cx="115" cy="13" r="1.5" fill="currentColor" opacity="0.75"/>
  </svg>`,

  'none': ''
};

// Helper hex to rgb tuple & rgba
function hexToRgbTuple(hex) {
  if (!hex) return '252, 251, 249';
  if (hex.startsWith('rgb')) {
    const m = hex.match(/\d+/g);
    if (m && m.length >= 3) return `${m[0]}, ${m[1]}, ${m[2]}`;
  }
  let clean = String(hex).replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  if (clean.length === 6) {
    const num = parseInt(clean, 16);
    if (!isNaN(num)) {
      return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
    }
  }
  return '255, 255, 255';
}

function hexToRgba(hex, alpha = 1) {
  if (!hex) return `rgba(44, 53, 46, ${alpha})`;
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) {
    const m = hex.match(/\d+/g);
    if (m && m.length >= 3) {
      return `rgba(${m[0]}, ${m[1]}, ${m[2]}, ${alpha})`;
    }
    return hex;
  }
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  if (clean.length === 6) {
    const num = parseInt(clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return hex;
}

// ============================================================================
// 3. INVITATION ENGINE UTAMA (KELAS LENGKAP)
// ============================================================================
class InvitationEngine {
  constructor() {
    this.wedding = null;
    this.template = null;
    this.slug = null;
    this.guestName = 'Tamu Kehormatan';
    this.isCoverOpened = false;
    this.isPlayingAudio = false;
    this.userPausedAudio = false;
    this.loveStoryScrollBound = false;
    this.audioElement = null;
    this.countdownInterval = null;
    this.particleEngine = null;
    this.scrollObserver = null;
    this.scrollSpyObserver = null;
  }

  /**
   * Inisialisasi engine saat halaman dimuat
   */
  async init() {
    try {
      // Kunci scroll root saat cover masih tertutup tanpa membuat double scroll container
      document.documentElement.classList.add('cover-locked');
      document.body.classList.add('cover-locked');

      this.extractParams();
      this.initAudioController();
      this.initLightbox();
      this.initParticleEngine();
      this.initLivePreviewListener();

      const success = await this.loadWeddingData();
      if (!success) return;

      this.applyThemeColors();
      this.applyTemplateStyles();
      this.applyPhotoFrameShape();
      this.applyCoverPhotoAndFrame();
      this.renderThemeOrnaments();
      this.initParticleEffect();
      this.updateCoverParticleVisibility();

      this.renderCoverSection();
      this.renderCoupleSection();
      this.renderQuotesSection();
      this.renderCountdownSection();
      this.renderEventsSection();
      this.renderDresscodeSection();
      this.renderLoveStorySection();
      this.renderGallerySection();
      this.renderEnvelopesSection();
      this.renderRsvpSection();
      this.loadWishes();
      this.applySectionVisibility();

      this.applyCardAnimations();
      this.initScrollAnimations();
      this.initScrollSpy();
      this.initLoveStoryScrollProgress();
      this.initAutoplayMusicOnCover();

      // Inisialisasi Lucide Icons
      if (window.lucide) {
        window.lucide.createIcons();
      }

    } catch (err) {
      console.error('Initialization error in InvitationEngine:', err);
      this.showErrorNotice('Terjadi kesalahan saat memuat undangan: ' + err.message);
    }
  }

  /**
   * Ekstrak slug dan nama tamu dari URL
   */
  extractParams() {
    const urlParams = new URLSearchParams(window.location.search);
    
    // 1. Dapatkan slug (dari ?slug= ATAU dari path /u/:slug)
    let slug = urlParams.get('slug');
    if (!slug) {
      const pathParts = window.location.pathname.split('/').filter(Boolean);
      const uIndex = pathParts.indexOf('u');
      if (uIndex !== -1 && pathParts[uIndex + 1]) {
        slug = pathParts[uIndex + 1];
      } else if (pathParts.length > 0) {
        const last = pathParts[pathParts.length - 1];
        if (last !== 'u.html' && last !== 'u') {
          slug = last;
        }
      }
    }
    this.slug = slug ? slug.trim() : null;

    // 2. Dapatkan nama tamu dari parameter ?to= atau ?dear=
    const toParam = urlParams.get('to') || urlParams.get('dear');
    if (toParam) {
      try {
        this.guestName = decodeURIComponent(toParam.replace(/\+/g, ' ')).trim();
      } catch (e) {
        this.guestName = toParam.trim();
      }
    }
  }

  /**
   * Inisialisasi canvas partikel
   */
  initParticleEngine() {
    try {
      this.particleEngine = new ParticleEngine('particle-canvas');
    } catch (e) {
      console.warn('Particle engine init notice:', e);
    }
  }

  initParticleEffect() {
    if (!this.particleEngine) return;
    const tplSlug = this.template?.slug || 'minimalist-sage';
    const custom = this.wedding?.custom_theme_json || {};
    const effect = custom.particle_effect || this.getDefaultParticleEffect(tplSlug);
    const physics = custom.particle_physics || 'breeze_right';
    const layer = custom.particle_layer || 'behind';

    this.particleEngine.setLayer(layer);
    this.particleEngine.setPhysics(physics);
    this.particleEngine.setEffect(effect);
  }

  getDefaultParticleEffect(tplSlug) {
    const defaults = {
      'minimalist-sage': 'leaves',
      'cozy-terracotta': 'leaves',
      'javanese-royal': 'gold_dust',
      'romantic-blush': 'petals',
      'luxury-midnight': 'gold_dust',
      'modern-monochrome': 'gold_dust',
      'rustic-woodland': 'leaves',
      'whimsical-fairy': 'gold_dust'
    };
    return defaults[tplSlug] || 'leaves';
  }

  /**
   * Terapkan Bentuk Bingkai Foto Mempelai (9 Pilihan Bentuk Besar)
   */
  applyPhotoFrameShape(overrideShape) {
    const tplSlug = this.template?.slug || 'minimalist-sage';
    const tplConfig = this.template?.config_json || {};
    const custom = this.wedding?.custom_theme_json || {};
    const rawShape = overrideShape || custom.frame_shape || 'auto';
    const shape = (rawShape === 'auto') ? (tplConfig.frame_shape || this.getDefaultFrameShape(tplSlug)) : rawShape;

    const allShapes = [
      'frame-shape-arch', 'frame-shape-oval', 'frame-shape-circle',
      'frame-shape-octagon', 'frame-shape-rounded_rect', 'frame-shape-teardrop',
      'frame-shape-window_pane', 'frame-shape-polaroid', 'frame-shape-hexagon'
    ];

    const groomFrame = document.getElementById('groom-photo-frame');
    const brideFrame = document.getElementById('bride-photo-frame');
    const groomOuter = document.getElementById('groom-frame-outer');
    const brideOuter = document.getElementById('bride-frame-outer');

    [groomFrame, brideFrame].forEach(frame => {
      if (!frame) return;
      frame.classList.remove(...allShapes);
      frame.classList.add(`frame-shape-${shape}`);
    });

    // Tambah / Hapus ring dekoratif berputar untuk frame bentuk circle
    [groomOuter, brideOuter].forEach(outer => {
      if (!outer) return;
      const existingRing = outer.querySelector('.frame-decorative-ring');
      if (shape === 'circle') {
        if (!existingRing) {
          const ring = document.createElement('div');
          ring.className = 'frame-decorative-ring absolute -inset-3 rounded-full border border-dashed border-amber-400/70 pointer-events-none animate-spin-slow';
          outer.appendChild(ring);
        }
      } else {
        if (existingRing) existingRing.remove();
      }
    });
  }

  getDefaultFrameShape(tplSlug) {
    const defaults = {
      'minimalist-sage': 'arch',
      'cozy-terracotta': 'arch',
      'javanese-royal': 'octagon',
      'romantic-blush': 'oval',
      'luxury-midnight': 'octagon',
      'modern-monochrome': 'arch',
      'rustic-woodland': 'oval',
      'whimsical-fairy': 'circle'
    };
    return defaults[tplSlug] || 'arch';
  }

  /**
   * Terapkan Sampul Depan (3 Variasi Cover: classic | collage_scroll | envelope),
   * Background Cover (theme_default | lava_lamp | photo + Dim Level), dan Bingkai Foto Pengantin
   */
  applyCoverPhotoAndFrame() {
    const coverScreen = document.getElementById('cover-screen') || document.getElementById('invitation-cover');
    const coverLavaBg = document.getElementById('cover-lava-bg');
    const themeBgWrap = document.getElementById('cover-theme-bg-wrap');
    const themeBgVideo = document.getElementById('cover-theme-bg-video');
    const themeBgImg = document.getElementById('cover-theme-bg-img');
    const themeBgOverlay = document.getElementById('cover-theme-bg-overlay');
    const bgPhotoWrap = document.getElementById('cover-bg-photo-wrap');
    const bgPhotoImg = document.getElementById('cover-bg-photo-img');
    const container = document.getElementById('cover-photo-container');
    const frame = document.getElementById('cover-photo-frame');
    const img = document.getElementById('cover-photo-img');
    const ornamentEl = document.getElementById('cover-frame-ornament-el');

    const layoutClassic = document.getElementById('cover-layout-classic');
    const layoutCollage = document.getElementById('cover-layout-collage');
    const layoutEnvelope = document.getElementById('cover-layout-envelope');

    const tplConfig = this.template?.config_json || {};
    const custom = this.wedding?.custom_theme_json || {};
    const coverPhoto = this.wedding?.cover_photo || custom.cover_photo || tplConfig.default_cover_photo || null;
    const frameShape = custom.cover_frame_shape || tplConfig.cover_frame_shape || 'grand_arch';
    const frameOrnament = custom.cover_frame_ornament || tplConfig.cover_frame_ornament || 'floral_wreath';
    const customFramePng = custom.custom_cover_frame_png || tplConfig.ornaments?.custom_cover_frame_png;

    const coverStyle = custom.cover_style || tplConfig.cover_style || 'classic';
    const legacyPhotoAsBg = custom.cover_photo_as_bg !== undefined ? Boolean(custom.cover_photo_as_bg) : Boolean(tplConfig.cover_photo_as_bg);
    const coverBgMode = custom.cover_bg_mode || tplConfig.cover_bg_mode || (legacyPhotoAsBg ? 'photo' : 'lava_lamp');

    const rawShowFrame = custom.cover_show_frame !== undefined ? custom.cover_show_frame : tplConfig.cover_show_frame;
    const coverShowFrame = (rawShowFrame !== undefined ? rawShowFrame : (frameShape !== 'none')) && frameShape !== 'none';
    const coverPhotoAsBg = (coverBgMode === 'photo');
    const rawDim = custom.cover_bg_dim !== undefined ? custom.cover_bg_dim : (tplConfig.cover_bg_dim !== undefined ? tplConfig.cover_bg_dim : 45);
    const dimLevel = Math.max(0, Math.min(85, Number(rawDim) || 0));
    const bgOverlayEl = document.getElementById('cover-bg-photo-overlay');

    // 0. Switch Layout Variant (Classic vs Single Blur-Scroll vs Envelope)
    if (coverScreen) {
      coverScreen.classList.remove('is-classic-mode', 'is-collage-mode', 'is-envelope-mode');
      coverScreen.classList.add(`is-${coverStyle === 'collage_scroll' ? 'collage' : (coverStyle === 'envelope' ? 'envelope' : 'classic')}-mode`);
    }
    if (layoutClassic) layoutClassic.classList.toggle('hidden', coverStyle !== 'classic');
    if (layoutCollage) layoutCollage.classList.toggle('hidden', coverStyle !== 'collage_scroll');
    if (layoutEnvelope) layoutEnvelope.classList.toggle('hidden', coverStyle !== 'envelope');

    // 1. Background Cover: theme_default | lava_lamp | photo
    const usePhotoBg = Boolean(coverPhoto && coverPhotoAsBg && coverStyle !== 'collage_scroll');

    // Cek apakah background default tema (Admin) memakai video/gambar custom cover atau mewarisi background tema
    const themeCoverVideo = tplConfig.cover_default_bg_video_url || (tplConfig.bg_type === 'video' ? tplConfig.bg_video_url : null);
    const themeCoverImage = tplConfig.cover_default_bg_image_url || (tplConfig.bg_type === 'image' ? tplConfig.bg_image_url : null);
    const hasThemeBgMedia = Boolean(themeCoverVideo || themeCoverImage);
    const useThemeDefaultBg = Boolean(coverBgMode === 'theme_default' && coverStyle !== 'collage_scroll' && hasThemeBgMedia);

    if (themeBgWrap) {
      if (useThemeDefaultBg) {
        themeBgWrap.classList.remove('hidden');
        const bgBlur = Number(tplConfig.bg_blur ?? 0);
        if (themeCoverVideo && themeBgVideo) {
          if (themeBgVideo.src !== themeCoverVideo) {
            themeBgVideo.src = themeCoverVideo;
            themeBgVideo.load();
          }
          themeBgVideo.style.filter = bgBlur > 0 ? `blur(${bgBlur}px)` : 'none';
          themeBgVideo.classList.remove('hidden');
          themeBgVideo.play?.().catch(() => {});
          if (themeBgImg) themeBgImg.classList.add('hidden');
        } else if (themeCoverImage && themeBgImg) {
          if (themeBgVideo) { themeBgVideo.pause?.(); themeBgVideo.src = ''; themeBgVideo.classList.add('hidden'); }
          themeBgImg.style.backgroundImage = `url('${themeCoverImage}')`;
          themeBgImg.style.filter = bgBlur > 0 ? `blur(${bgBlur}px)` : 'none';
          themeBgImg.classList.remove('hidden');
        }
        if (themeBgOverlay) {
          themeBgOverlay.style.background = `rgba(0, 0, 0, ${(Math.max(0, Math.min(85, dimLevel)) / 100).toFixed(2)})`;
        }
      } else {
        themeBgWrap.classList.add('hidden');
        if (themeBgVideo) { themeBgVideo.pause?.(); themeBgVideo.src = ''; themeBgVideo.classList.add('hidden'); }
        if (themeBgImg) { themeBgImg.style.backgroundImage = ''; themeBgImg.classList.add('hidden'); }
      }
    }

    if (coverLavaBg) {
      const showLava = (coverStyle !== 'collage_scroll') && !usePhotoBg && !useThemeDefaultBg;
      coverLavaBg.classList.toggle('hidden', !showLava);
    }

    if (bgPhotoWrap && bgPhotoImg && coverScreen) {
      if (usePhotoBg) {
        bgPhotoImg.src = coverPhoto;
        bgPhotoWrap.classList.remove('hidden');
        coverScreen.classList.add('cover-has-bg-photo');

        if (bgOverlayEl) {
          if (dimLevel <= 0) {
            bgOverlayEl.style.background = 'rgba(0, 0, 0, 0)';
          } else {
            const baseAlpha = (dimLevel / 100).toFixed(2);
            const edgeAlpha = Math.min(0.92, (dimLevel + 15) / 100).toFixed(2);
            bgOverlayEl.style.background = `linear-gradient(to bottom, rgba(0,0,0,${edgeAlpha}), rgba(0,0,0,${baseAlpha}), rgba(0,0,0,${edgeAlpha}))`;
          }
        }

        bgPhotoImg.onerror = () => {
          bgPhotoWrap.classList.add('hidden');
          coverScreen.classList.remove('cover-has-bg-photo');
          if (coverLavaBg && coverStyle !== 'collage_scroll') coverLavaBg.classList.remove('hidden');
        };
      } else {
        bgPhotoImg.src = '';
        bgPhotoWrap.classList.add('hidden');
        coverScreen.classList.remove('cover-has-bg-photo');
      }
    }

    // 1B. Render 1 Foto Transisi Blur -> Solid (Jika coverStyle === 'collage_scroll')
    if (coverStyle === 'collage_scroll') {
      this.renderCoverCollageLayout();
    }

    // 1C. Sinkronkan visibilitas partikel di layar Cover
    this.updateCoverParticleVisibility();

    // 2. Foto Sampul di Dalam Bingkai Cover (Khusus Cover Classic - Ukuran Adaptif Fleksibel)
    if (!container || !frame || !img) return;
    if (coverStyle === 'classic' && coverPhoto && coverShowFrame) {
      container.classList.remove('hidden');
      img.src = coverPhoto;
      img.onerror = () => {
        container.classList.add('hidden');
      };

      // Bersihkan class cover-frame sebelumnya
      frame.className = frame.className
        .split(' ')
        .filter(c => !c.startsWith('cover-frame-'))
        .join(' ');
      frame.classList.add(`cover-frame-${frameShape}`);
      frame.style.width = '';
      frame.style.height = '';

      // Render Ornamen Hiasan Bingkai Sampul Luar (tanpa menutupi wajah pengantin)
      if (ornamentEl) {
        if (customFramePng) {
          ornamentEl.innerHTML = `<img src="${customFramePng}" alt="Bingkai Kustom" class="w-full h-full object-contain filter drop-shadow">`;
        } else if (frameOrnament === 'floral_wreath') {
          ornamentEl.innerHTML = `
            <svg class="w-full h-full text-[var(--accent-color,#d4af37)] filter drop-shadow-md pointer-events-none" viewBox="0 0 200 240" fill="none" stroke="currentColor">
              <ellipse cx="100" cy="120" rx="94" ry="114" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.75" />
              <circle cx="100" cy="8" r="4" fill="currentColor" />
              <circle cx="100" cy="232" r="4" fill="currentColor" />
              <circle cx="8" cy="120" r="4" fill="currentColor" />
              <circle cx="192" cy="120" r="4" fill="currentColor" />
              <path d="M88 6 C96 2, 104 2, 112 6" stroke="currentColor" stroke-width="2" />
              <path d="M88 234 C96 238, 104 238, 112 234" stroke="currentColor" stroke-width="2" />
            </svg>
          `;
        } else if (frameOrnament === 'twin_gold_lines') {
          ornamentEl.innerHTML = `
            <div class="w-full h-full border border-[var(--accent-color,#d4af37)]/50 rounded-[10px] pointer-events-none relative scale-105">
              <span class="absolute -top-1 -left-1 w-2.5 h-2.5 rotate-45 bg-[var(--accent-color,#d4af37)] shadow-xs"></span>
              <span class="absolute -top-1 -right-1 w-2.5 h-2.5 rotate-45 bg-[var(--accent-color,#d4af37)] shadow-xs"></span>
              <span class="absolute -bottom-1 -left-1 w-2.5 h-2.5 rotate-45 bg-[var(--accent-color,#d4af37)] shadow-xs"></span>
              <span class="absolute -bottom-1 -right-1 w-2.5 h-2.5 rotate-45 bg-[var(--accent-color,#d4af37)] shadow-xs"></span>
            </div>
          `;
        } else if (frameOrnament === 'javanese_carving') {
          ornamentEl.innerHTML = `
            <div class="w-full h-full flex flex-col justify-between items-center pointer-events-none py-1">
              <svg class="w-20 h-6 text-[var(--accent-color,#d4af37)] filter drop-shadow" viewBox="0 0 100 30" fill="currentColor">
                <path d="M50 0 L58 14 L75 14 L62 23 L67 38 L50 28 L33 38 L38 23 L25 14 L42 14 Z" transform="scale(0.7) translate(22, -6)"/>
              </svg>
              <svg class="w-20 h-6 text-[var(--accent-color,#d4af37)] filter drop-shadow rotate-180" viewBox="0 0 100 30" fill="currentColor">
                <path d="M50 0 L58 14 L75 14 L62 23 L67 38 L50 28 L33 38 L38 23 L25 14 L42 14 Z" transform="scale(0.7) translate(22, -6)"/>
              </svg>
            </div>
          `;
        } else {
          // minimal_clean
          ornamentEl.innerHTML = `
            <div class="w-full h-full border border-white/20 rounded-[10px] pointer-events-none shadow-sm"></div>
          `;
        }
      }
    } else {
      container.classList.add('hidden');
    }
  }

  /**
   * Sinkronkan Lapisan & Visibilitas Kanvas Partikel Saat Berada di Cover vs Isi Undangan
   */
  updateCoverParticleVisibility() {
    const canvas = document.getElementById('particle-canvas');
    if (!canvas) return;
    const tplConfig = this.template?.config_json || {};
    const custom = this.wedding?.custom_theme_json || {};
    const showOnCover = custom.cover_particles_enabled !== undefined
      ? Boolean(custom.cover_particles_enabled)
      : (tplConfig.cover_particles_enabled !== undefined ? Boolean(tplConfig.cover_particles_enabled) : true);

    if (!this.isCoverOpened) {
      if (showOnCover) {
        canvas.style.zIndex = '65';
        canvas.style.opacity = '1';
      } else {
        canvas.style.zIndex = '';
        canvas.style.opacity = '0';
      }
    } else {
      canvas.style.zIndex = '';
      canvas.style.opacity = '1';
    }
  }

  /**
   * Render 1 Foto Sampul Tunggal dengan Transisi Blur ke Warna Solid untuk Cover Scroll ke Bawah
   */
  renderCoverCollageLayout() {
    const singleImg = document.getElementById('cover-blur-single-img');
    const solidFade = document.getElementById('cover-collage-solid-fade');

    const tplConfig = this.template?.config_json || {};
    const custom = this.wedding?.custom_theme_json || {};
    const galleryPhotos = Array.isArray(this.wedding?.gallery_json) ? this.wedding.gallery_json.filter(Boolean) : [];
    const singlePhoto =
      this.wedding?.cover_photo ||
      custom.cover_photo ||
      tplConfig.default_cover_photo ||
      tplConfig.cover_default_bg_image_url ||
      galleryPhotos[0] ||
      'https://images.unsplash.com/photo-1519741497674-611481863552?w=900&auto=format&fit=crop&q=80';

    if (singleImg) {
      singleImg.src = singlePhoto;
    }

    if (solidFade) {
      solidFade.style.background = `linear-gradient(to bottom, rgba(var(--bg-main-rgb, 252, 251, 249), 0) 0%, rgba(var(--bg-main-rgb, 252, 251, 249), 0.45) 38%, rgba(var(--bg-main-rgb, 252, 251, 249), 0.92) 72%, rgba(var(--bg-main-rgb, 252, 251, 249), 1) 100%)`;
    }
  }

  /**
   * Render Ornamen Sudut & Pembatas Bergerak (Swaying Corner Florals & Section Dividers)
   */
  renderThemeOrnaments() {
    const tplSlug = this.template?.slug || 'minimalist-sage';
    const tplConfig = this.template?.config_json || {};
    const tplOrnaments = tplConfig.ornaments || {};
    const custom = this.wedding?.custom_theme_json || {};
    const userOrn = custom.ornaments || {};

    // Tentukan apakah user mengaktifkan kustomisasi sudut PNG secara eksplisit ('master' / 'detail') atau ikut tema ('auto')
    const userMode = userOrn.mode;
    const isUserCustomCorner = userMode === 'master' || userMode === 'detail';
    const ornaments = {
      ...tplOrnaments,
      ...(userOrn.preset && userOrn.preset !== 'auto' ? { preset: userOrn.preset } : {}),
      ...(userOrn.corner_size ? { corner_size: userOrn.corner_size } : {}),
      ...(userOrn.sway_speed ? { sway_speed: userOrn.sway_speed } : {})
    };
    if (isUserCustomCorner) {
      ornaments.mode = userMode;
      if (userMode === 'master') {
        ornaments.corner_master_png = userOrn.corner_master_png || custom.custom_ornament_url || tplOrnaments.corner_master_png || null;
      } else if (userMode === 'detail') {
        ornaments.corner_tl_png = userOrn.corner_tl_png || null;
        ornaments.corner_tr_png = userOrn.corner_tr_png || null;
        ornaments.corner_bl_png = userOrn.corner_bl_png || null;
        ornaments.corner_br_png = userOrn.corner_br_png || null;
      }
    }

    const cornerMode = ornaments.mode || (ornaments.corner_master_png ? 'master' : (ornaments.corner_tl_png ? 'detail' : 'preset'));
    const cornerPreset = ornaments.preset || 'auto';
    const targetThemeSlug = (cornerPreset && cornerPreset !== 'auto') ? cornerPreset : tplSlug;
    const theme = ORNAMENT_THEMES[targetThemeSlug] || ORNAMENT_THEMES[tplSlug] || ORNAMENT_THEMES['minimalist-sage'];

    const cornerMaster = ornaments.corner_master_png || custom.custom_ornament_url || tplOrnaments.corner_master_png;
    const cornerSize = ornaments.corner_size || tplOrnaments.corner_size || 112;
    const swaySpeed = ornaments.sway_speed || tplOrnaments.sway_speed || 'normal';
    const coverHeaderPng = custom.hide_cover_logo ? null : (custom.cover_logo_url || userOrn.cover_header_png || tplOrnaments.cover_header_png || null);
    const cardWatermark = userOrn.card_watermark_png || tplOrnaments.card_watermark_png;

    // Update CSS Variables untuk ukuran sudut, kecepatan ayunan angin & watermark kartu
    const app = document.getElementById('invitation-app-container');
    if (app) {
      app.style.setProperty('--corner-size', `${cornerSize}px`);
      const swayDur = swaySpeed === 'fast' ? '3.2s' : (swaySpeed === 'slow' ? '8.5s' : '5.5s');
      app.style.setProperty('--sway-duration', swayDur);
      if (cardWatermark) {
        app.style.setProperty('--card-watermark-url', `url('${cardWatermark}')`);
      } else {
        app.style.setProperty('--card-watermark-url', 'none');
      }
    }

    // Cover Header Logo / Ornament (Ilustrasi / Logo Monogram dengan pilihan bentuk bawaan)
    const logoShape = custom.cover_logo_shape || tplConfig.cover_logo_shape || 'original';
    ['cover-header-ornament', 'cover-collage-header-ornament', 'cover-envelope-header-ornament'].forEach(elId => {
      const hdrEl = document.getElementById(elId);
      if (!hdrEl) return;
      if (coverHeaderPng) {
        hdrEl.innerHTML = `
          <div class="cover-logo-wrap cover-logo-shape-${logoShape} mx-auto float-breathing">
            <img src="${coverHeaderPng}" alt="Logo Sampul" class="filter drop-shadow">
          </div>
        `;
        hdrEl.classList.remove('hidden');
      } else {
        hdrEl.innerHTML = '';
        hdrEl.classList.add('hidden');
      }
    });

    // Gunungan Kembar / Royal Curtains
    const curtainL = document.getElementById('cover-curtain-left');
    const curtainR = document.getElementById('cover-curtain-right');
    if (curtainL && curtainR) {
      if (tplSlug === 'javanese-royal' && theme.gununganLeft) {
        curtainL.innerHTML = theme.gununganLeft;
        curtainR.innerHTML = theme.gununganRight;
        curtainL.classList.remove('hidden');
        curtainR.classList.remove('hidden');
      } else {
        curtainL.innerHTML = '';
        curtainR.innerHTML = '';
        curtainL.classList.add('hidden');
        curtainR.classList.add('hidden');
      }
    }

    // 1. Ornamen di Sampul Depan (Cover Screen)
    const coverSlots = {
      tl: document.getElementById('cover-ornament-tl'),
      tr: document.getElementById('cover-ornament-tr'),
      bl: document.getElementById('cover-ornament-bl'),
      br: document.getElementById('cover-ornament-br')
    };

    // 2. Ornamen 4 Sudut Viewport Smartphone (Fixed Viewport)
    const viewportSlots = {
      tl: document.getElementById('viewport-ornament-tl'),
      tr: document.getElementById('viewport-ornament-tr'),
      bl: document.getElementById('viewport-ornament-bl'),
      br: document.getElementById('viewport-ornament-br')
    };

    const renderCornersTo = (slots) => {
      if (cornerMode === 'preset') {
        if (cornerPreset === 'none') {
          if (slots.tl) slots.tl.innerHTML = '';
          if (slots.tr) slots.tr.innerHTML = '';
          if (slots.bl) slots.bl.innerHTML = '';
          if (slots.br) slots.br.innerHTML = '';
          return;
        }
        // SVG Preset Tema dengan Asymmetric Sway
        if (slots.tl) slots.tl.innerHTML = `<div class="w-full h-full sway-asym-tl">${theme.cornerTL}</div>`;
        if (slots.tr) slots.tr.innerHTML = `<div class="w-full h-full sway-asym-tr">${theme.cornerTR}</div>`;
        if (slots.bl) slots.bl.innerHTML = `<div class="w-full h-full sway-asym-bl">${theme.cornerBL}</div>`;
        if (slots.br) slots.br.innerHTML = `<div class="w-full h-full sway-asym-br">${theme.cornerBR}</div>`;
      } else if (cornerMode === 'master' && cornerMaster) {
        // Mode Praktis (1 PNG Master untuk 4 Sudut dengan Mirroring Otomatis & Asymmetric Sway)
        if (slots.tl) slots.tl.innerHTML = `<img src="${cornerMaster}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-tl">`;
        if (slots.tr) slots.tr.innerHTML = `<img src="${cornerMaster}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-tr" style="transform: scaleX(-1);">`;
        if (slots.bl) slots.bl.innerHTML = `<img src="${cornerMaster}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-bl" style="transform: scaleY(-1);">`;
        if (slots.br) slots.br.innerHTML = `<img src="${cornerMaster}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-br" style="transform: scale(-1, -1);">`;
      } else if (cornerMode === 'detail' && (ornaments.corner_tl_png || ornaments.corner_tr_png || ornaments.corner_bl_png || ornaments.corner_br_png)) {
        // Mode Detail (4 Sudut Terpisah)
        if (slots.tl) slots.tl.innerHTML = ornaments.corner_tl_png ? `<img src="${ornaments.corner_tl_png}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-tl">` : '';
        if (slots.tr) slots.tr.innerHTML = ornaments.corner_tr_png ? `<img src="${ornaments.corner_tr_png}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-tr">` : '';
        if (slots.bl) slots.bl.innerHTML = ornaments.corner_bl_png ? `<img src="${ornaments.corner_bl_png}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-bl">` : '';
        if (slots.br) slots.br.innerHTML = ornaments.corner_br_png ? `<img src="${ornaments.corner_br_png}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-br">` : '';
      } else if (cornerMaster) {
        // Fallback jika mode tidak diset tapi ada cornerMaster
        if (slots.tl) slots.tl.innerHTML = `<img src="${cornerMaster}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-tl">`;
        if (slots.tr) slots.tr.innerHTML = `<img src="${cornerMaster}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-tr" style="transform: scaleX(-1);">`;
        if (slots.bl) slots.bl.innerHTML = `<img src="${cornerMaster}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-bl" style="transform: scaleY(-1);">`;
        if (slots.br) slots.br.innerHTML = `<img src="${cornerMaster}" alt="Ornamen" class="w-full h-full object-contain filter drop-shadow sway-asym-br" style="transform: scale(-1, -1);">`;
      } else {
        // Fallback SVG Preset Tema
        if (slots.tl) slots.tl.innerHTML = `<div class="w-full h-full sway-asym-tl">${theme.cornerTL}</div>`;
        if (slots.tr) slots.tr.innerHTML = `<div class="w-full h-full sway-asym-tr">${theme.cornerTR}</div>`;
        if (slots.bl) slots.bl.innerHTML = `<div class="w-full h-full sway-asym-bl">${theme.cornerBL}</div>`;
        if (slots.br) slots.br.innerHTML = `<div class="w-full h-full sway-asym-br">${theme.cornerBR}</div>`;
      }
    };

    renderCornersTo(coverSlots);
    renderCornersTo(viewportSlots);

    // Render pembatas seksi
    this.renderSectionDividers();
  }

  /**
   * Render 10 Preset Pembatas Seksi (Section Dividers) atau Custom Upload PNG
   */
  renderSectionDividers() {
    const custom = this.wedding?.custom_theme_json || {};
    const tplConfig = this.template?.config_json || {};
    const ornaments = { ...(tplConfig.ornaments || {}), ...(custom.ornaments || {}) };

    const dividerPreset = custom.divider_preset || tplConfig.divider_preset || 'floral_branch';
    const customDividerPng = custom.section_divider_png || ornaments.section_divider_png;

    let content = '';
    if (customDividerPng) {
      content = `<img src="${customDividerPng}" alt="Pembatas Seksi" class="max-h-7 sm:max-h-8 object-contain mx-auto filter drop-shadow my-1">`;
    } else if (dividerPreset !== 'none' && SECTION_DIVIDERS[dividerPreset]) {
      content = SECTION_DIVIDERS[dividerPreset];
    }

    const dividerSlots = document.querySelectorAll('.section-divider-slot');
    dividerSlots.forEach(slot => {
      slot.innerHTML = content;
    });

    const quoteHeader = document.getElementById('quote-header-ornament');
    if (quoteHeader) {
      const theme = ORNAMENT_THEMES[this.template?.slug || 'minimalist-sage'] || ORNAMENT_THEMES['minimalist-sage'];
      if (customDividerPng) {
        quoteHeader.innerHTML = `<img src="${customDividerPng}" alt="Motif" class="max-h-8 sm:max-h-9 object-contain mx-auto filter drop-shadow float-breathing my-1">`;
      } else if (dividerPreset !== 'none' && SECTION_DIVIDERS[dividerPreset]) {
        quoteHeader.innerHTML = SECTION_DIVIDERS[dividerPreset];
      } else {
        quoteHeader.innerHTML = theme.headerMotif || '';
      }
    }
  }

  /**
   * Terapkan Gaya & Arah Animasi Card Saat Di-Scroll (7 Pilihan Animasi)
   */
  applyCardAnimations(overrideAnim) {
    const custom = this.wedding?.custom_theme_json || {};
    const animStyle = overrideAnim || custom.card_animation || 'fade-up';

    const cards = document.querySelectorAll('#invitation-content .wedding-card, #card-event-akad, #card-event-resepsi');
    cards.forEach((card, idx) => {
      if (animStyle === 'alternate-lr') {
        // Khusus kartu mempelai pria di kiri & wanita di kanan agar harmonis
        if (card.closest('#section-couple')) {
          const isGroom = card.querySelector('#groom-frame-outer') || card.querySelector('#groom-name');
          card.setAttribute('data-animate', isGroom ? 'alt-left' : 'alt-right');
        } else {
          const altType = idx % 2 === 0 ? 'alt-left' : 'alt-right';
          card.setAttribute('data-animate', altType);
        }
      } else {
        card.setAttribute('data-animate', animStyle);
      }

      // Jika cover sudah dibuka (misal saat live preview di studio), trigger ulang preview animasi pada kartu yang tampak
      if (this.isCoverOpened) {
        const rect = card.getBoundingClientRect();
        const isInViewport = rect.top < window.innerHeight && rect.bottom > 0;
        if (isInViewport) {
          card.classList.remove('is-revealed');
          void card.offsetWidth; // Force reflow
          card.classList.add('is-revealed');
        } else {
          card.classList.remove('is-revealed');
        }
      }
    });

    if (this.scrollObserver) {
      this.initScrollAnimations();
    }
  }

  /**
   * Animasi Interaktif Scroll-Reveal (IntersectionObserver - Mulai Saat Mendekati Tengah Layar)
   */
  initScrollAnimations() {
    const animatedElements = document.querySelectorAll('[data-animate]');
    if (!animatedElements.length) return;

    if (this.scrollObserver) {
      this.scrollObserver.disconnect();
    }

    this.scrollObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting && this.isCoverOpened) {
          entry.target.classList.add('is-revealed');
        }
      });
    }, {
      threshold: 0.05,
      rootMargin: '0px 0px -28% 0px'
    });

    animatedElements.forEach(el => this.scrollObserver.observe(el));
  }

  /**
   * Floating Bottom Navigation Dock & ScrollSpy
   */
  initScrollSpy() {
    const sectionIds = ['section-couple', 'section-events', 'section-gallery', 'section-envelopes', 'section-rsvp'];
    const sections = sectionIds.map(id => document.getElementById(id)).filter(Boolean);

    if (this.scrollSpyObserver) {
      this.scrollSpyObserver.disconnect();
    }

    this.scrollSpyObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const activeId = entry.target.id;
          document.querySelectorAll('#bottom-dock .dock-btn').forEach(btn => {
            if (btn.getAttribute('data-nav') === activeId) {
              btn.classList.add('active');
            } else {
              btn.classList.remove('active');
            }
          });
        }
      });
    }, {
      threshold: 0.35
    });

    sections.forEach(sec => this.scrollSpyObserver.observe(sec));
  }

  scrollToSection(sectionId) {
    const el = document.getElementById(sectionId);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /**
   * Live Preview Listener via postMessage (Studio Integration Ala Canva & Katsudoto)
   */
  initLivePreviewListener() {
    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (!msg) return;

      // Quick Actions dari Toolbar Studio
      if (msg.action === 'OPEN_INVITATION') {
        this.openInvitation();
        return;
      }
      if (msg.action === 'RESET_COVER') {
        this.resetCover();
        return;
      }
      if (msg.type === 'RESET_AND_UPDATE_PREVIEW' || msg.action === 'RESET_AND_UPDATE_PREVIEW') {
        this.resetCover();
        if (msg.payload) {
          this.handleLivePreviewUpdate(msg.payload);
        }
        return;
      }

      // Live Updates data kustomisasi
      if (msg.type === 'LIVE_PREVIEW_UPDATE' || msg.type === 'MB_PREVIEW_UPDATE' || msg.type === 'PREVIEW_DATA') {
        const payload = msg.payload || msg.data || msg;
        this.handleLivePreviewUpdate(payload);
      }
    });

    // Beri sinyal ke parent window / opener bahwa iframe siap
    const target = window.opener || (window.parent !== window ? window.parent : null);
    if (target) {
      try {
        target.postMessage({ type: 'MB_PREVIEW_READY' }, '*');
      } catch (e) {}
    }
  }

  resetCover() {
    this.isCoverOpened = false;
    const cover = document.getElementById('cover-screen') || document.getElementById('invitation-cover');
    const curtainLeft = document.getElementById('cover-curtain-left');
    const curtainRight = document.getElementById('cover-curtain-right');
    const dock = document.getElementById('bottom-dock');

    // Kunci kembali scroll saat cover ditutup
    document.documentElement.style.overflowX = '';
    document.documentElement.style.overflowY = '';
    document.documentElement.style.height = '';
    document.body.style.overflowX = '';
    document.body.style.overflowY = '';
    document.body.style.height = '';
    document.documentElement.classList.add('cover-locked');
    document.body.classList.add('cover-locked');

    const appContainer = document.getElementById('invitation-app-container');
    if (appContainer) {
      appContainer.style.overflowX = 'clip';
      appContainer.style.overflowY = 'visible';
    }

    if (cover) {
      cover.classList.remove('is-envelope-opened');
      cover.style.backgroundColor = '';
      const lavaBg = document.getElementById('cover-lava-bg');
      const themeBg = document.getElementById('cover-theme-bg-wrap');
      const photoBg = document.getElementById('cover-bg-photo-wrap');
      if (lavaBg) lavaBg.style.opacity = '1';
      if (themeBg) themeBg.style.opacity = '1';
      if (photoBg) photoBg.style.opacity = '1';
      cover.style.removeProperty('display');
      cover.style.removeProperty('pointer-events');
      cover.style.display = 'flex';
      cover.style.pointerEvents = 'auto';
      setTimeout(() => {
        cover.style.transform = 'translateY(0)';
        cover.style.opacity = '1';
      }, 30);
    }
    this.updateCoverParticleVisibility();

    if (curtainLeft) {
      curtainLeft.style.transform = 'translateX(0) scale(1)';
      curtainLeft.style.opacity = '0.95';
    }
    if (curtainRight) {
      curtainRight.style.transform = 'translateX(0) scale(1)';
      curtainRight.style.opacity = '0.95';
    }

    if (dock) {
      dock.classList.add('opacity-0', 'translate-y-10', 'pointer-events-none');
      dock.classList.remove('opacity-100', 'translate-y-0', 'pointer-events-auto');
    }

    // Reset scroll reveal animation state
    document.querySelectorAll('[data-animate]').forEach(el => {
      el.classList.remove('is-revealed');
    });

    // Pause audio if playing
    if (this.audioElement) {
      try {
        this.audioElement.pause();
        this.isPlayingAudio = false;
        this.updateAudioButtonState();
      } catch (e) {}
    }

    const app = document.getElementById('invitation-app-container');
    if (app) app.scrollTop = 0;
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }

  applySectionVisibility() {
    const custom = this.wedding?.custom_theme_json || {};
    const sec = custom.sections || {};

    // 1. Kutipan
    const quoteEl = document.getElementById('section-quote');
    if (quoteEl) {
      if (sec.show_quote === false) quoteEl.classList.add('hidden');
      else quoteEl.classList.remove('hidden');
    }

    // 2. Countdown
    const countEl = document.getElementById('section-countdown');
    if (countEl) {
      if (sec.show_countdown === false) countEl.classList.add('hidden');
      else countEl.classList.remove('hidden');
    }

    // 3. Resepsi
    const resepsiEl = document.getElementById('card-event-resepsi');
    if (resepsiEl) {
      if (sec.show_resepsi === false) resepsiEl.classList.add('hidden');
      else resepsiEl.classList.remove('hidden');
    }

    // 3B. Dresscode
    const dresscodeEl = document.getElementById('section-dresscode');
    const dresscodeDivider = document.getElementById('divider-after-dresscode');
    if (dresscodeEl) {
      const tplCfg = this.template?.config_json || {};
      const dc = custom.dresscode || tplCfg.dresscode || {};
      const hasNote = Boolean(dc.note && dc.note.trim() !== '');
      const hasColors = Array.isArray(dc.colors) && dc.colors.length > 0;
      const isVisible = sec.show_dresscode !== false && (hasNote || hasColors);
      if (!isVisible) {
        dresscodeEl.classList.add('hidden');
        if (dresscodeDivider) dresscodeDivider.classList.add('hidden');
      } else {
        dresscodeEl.classList.remove('hidden');
        if (dresscodeDivider) dresscodeDivider.classList.remove('hidden');
      }
    }

    // 4. Kisah Cinta
    const storyEl = document.getElementById('section-love-story');
    if (storyEl) {
      const hasStory = Array.isArray(this.wedding?.love_story_json) && this.wedding.love_story_json.length > 0;
      if (sec.show_story === false || !hasStory) storyEl.classList.add('hidden');
      else storyEl.classList.remove('hidden');
    }

    // 5. Galeri
    const galleryEl = document.getElementById('section-gallery');
    if (galleryEl) {
      const hasPhotos = Array.isArray(this.wedding?.gallery_json) && this.wedding.gallery_json.length > 0;
      if (sec.show_gallery === false || !hasPhotos) galleryEl.classList.add('hidden');
      else galleryEl.classList.remove('hidden');
    }

    // 6. Amplop
    const envelopeEl = document.getElementById('section-envelopes');
    if (envelopeEl) {
      const hasEnv = Array.isArray(this.wedding?.envelopes_json) && this.wedding.envelopes_json.length > 0;
      const hasAddr = Boolean(custom.gift_address && custom.gift_address.trim() !== '');
      if (sec.show_gift === false || (!hasEnv && !hasAddr)) envelopeEl.classList.add('hidden');
      else envelopeEl.classList.remove('hidden');
    }

    // 7. Musik
    const audioBtn = document.getElementById('audio-control');
    if (audioBtn) {
      if (sec.show_music === false) {
        audioBtn.classList.add('hidden');
        if (this.audioElement) this.audioElement.pause();
      } else {
        audioBtn.classList.remove('hidden');
      }
    }
  }

  handleLivePreviewUpdate(data) {
    if (!data) return;

    // Merge template properties (Admin Master Studio & User Theme)
    if (data.template) {
      this.template = { ...(this.template || {}), ...data.template };
    }
    if (data.config_json) {
      this.template = {
        ...(this.template || {}),
        config_json: { ...((this.template && this.template.config_json) || {}), ...data.config_json }
      };
    }
    if (data.default_colors_json) {
      this.template = {
        ...(this.template || {}),
        default_colors_json: { ...((this.template && this.template.default_colors_json) || {}), ...data.default_colors_json }
      };
    }

    // Merge wedding properties
    if (data.wedding) {
      this.wedding = { ...this.wedding, ...data.wedding };
    } else {
      this.wedding = { ...this.wedding, ...data };
    }

    // Pastikan Admin Live Preview langsung memperbarui foto sampel & placeholder tanpa perlu buka tab baru
    if (this.wedding?.id === 'admin-preview-sim' || (new URLSearchParams(window.location.search)).get('admin_template_preview') === 'true') {
      const liveCfg = this.template?.config_json || data.config_json || {};
      const pd = liveCfg.placeholder_data || {};
      if (liveCfg.default_cover_photo !== undefined && !data.wedding?.cover_photo) {
        this.wedding.cover_photo = liveCfg.default_cover_photo || 'https://images.unsplash.com/photo-1519741497674-611481863552?w=800&auto=format&fit=crop&q=80';
      }
      if (pd.sample_guest_name) {
        this.guestName = pd.sample_guest_name;
      }
    }

    const tplSlug = data.presetSlug || data.template_slug || this.wedding?.template_slug || this.template?.slug || 'minimalist-sage';
    this.template = { ...(this.template || {}), slug: tplSlug };

    this.applyTemplateStyles();
    this.applyThemeColors();
    this.renderThemeOrnaments();

    const tplConfig = this.template?.config_json || {};
    const customTheme = data.custom_theme_json || this.wedding?.custom_theme_json || {};

    const frameShape = customTheme.frame_shape || this.wedding?.custom_theme_json?.frame_shape || tplConfig.frame_shape;
    this.applyPhotoFrameShape(frameShape);

    this.applyCoverPhotoAndFrame();

    const particleEffect = customTheme.particle_effect || this.wedding?.custom_theme_json?.particle_effect || tplConfig.particle_effect || this.getDefaultParticleEffect(tplSlug);
    const particlePhysics = customTheme.particle_physics || tplConfig.particle_physics || 'breeze_right';
    const particleLayer = customTheme.particle_layer || tplConfig.particle_layer || 'behind';
    const particleOpacity = customTheme.particle_opacity ?? tplConfig.particle_opacity ?? 0.7;

    if (this.particleEngine) {
      this.particleEngine.setLayer(particleLayer);
      this.particleEngine.setPhysics(particlePhysics);
      this.particleEngine.setOpacity(particleOpacity);
      this.particleEngine.setEffect(particleEffect);
    }

    const newAudio = (this.wedding?.audio_url && this.wedding.audio_url !== 'default') 
      ? this.wedding.audio_url 
      : (tplConfig.default_audio_url || '/assets/audio/track-1.mp3');
    if (this.audioElement && (!this.audioElement.src || !this.audioElement.src.endsWith(newAudio))) {
      this.audioElement.src = newAudio;
    }

    this.renderCoverSection();
    this.renderCoupleSection();
    this.renderQuotesSection();
    this.renderCountdownSection();
    this.renderEventsSection();
    this.renderDresscodeSection();
    this.renderLoveStorySection();
    this.renderGallerySection();
    this.renderEnvelopesSection();
    this.applySectionVisibility();

    this.applyCardAnimations(customTheme.card_animation || tplConfig.card_animation);
    this.updateLoveStoryScrollProgress();

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  /**
   * Load data wedding dan template dari Supabase
   */
  async loadWeddingData() {
    const client = window.supabaseClient;
    if (!client) {
      this.showErrorNotice('Supabase client tidak siap. Silakan refresh halaman.');
      return false;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const isAdminTemplatePreview = urlParams.get('admin_template_preview') === 'true';

    // 0. Simulasi Data Undangan Lengkap Khusus Master Template Builder Studio Admin & Katalog Landing Page
    if (isAdminTemplatePreview) {
      const tplId = urlParams.get('tpl_id');
      const tplSlug = urlParams.get('tpl_slug');
      if (tplId || tplSlug) {
        try {
          let query = client.from('templates').select('*');
          if (tplId) query = query.eq('id', tplId);
          else query = query.eq('slug', tplSlug);
          const { data: tpl } = await query.maybeSingle();
          if (tpl) this.template = tpl;
        } catch (e) {
          console.warn('Gagal memuat template awal admin preview:', e);
        }
      }

      const tplCfg = this.template?.config_json || {};
      const pd = tplCfg.placeholder_data || {};
      const urlToParam = urlParams.get('to') || urlParams.get('dear');
      this.wedding = {
        id: 'admin-preview-sim',
        slug: 'admin-preview',
        groom_fullname: pd.groom_fullname || 'Raden Yoga Pratama, S.Kom.',
        bride_fullname: pd.bride_fullname || 'dr. Anindita Kirana Dewi',
        groom_nickname: pd.groom_nickname || 'Yoga',
        bride_nickname: pd.bride_nickname || 'Anin',
        groom_parents: pd.groom_parents || 'Putra pertama dari Bpk. Bambang Sutrisno & Ibu Sri Rahayu',
        bride_parents: pd.bride_parents || 'Putri bungsu dari Bpk. H. Ahmad Fauzi & Ibu Hj. Siti Maryam',
        groom_ig: pd.groom_ig || 'yogapratama',
        bride_ig: pd.bride_ig || 'aninditakirana',
        groom_photo: pd.groom_photo || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=600&auto=format&fit=crop&q=80',
        bride_photo: pd.bride_photo || 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=600&auto=format&fit=crop&q=80',
        cover_photo: tplCfg.default_cover_photo || 'https://images.unsplash.com/photo-1519741497674-611481863552?w=800&auto=format&fit=crop&q=80',
        akad_date: pd.akad_date || '2027-10-24',
        akad_time: pd.akad_time || '08:00 - 10:00 WIB',
        akad_venue: pd.akad_venue || 'Masjid Agung Al-Azhar',
        akad_address: pd.akad_address || 'Jl. Sisingamangaraja No. 1, Kebayoran Baru, Jakarta Selatan',
        akad_maps_url: pd.akad_maps_url || 'https://maps.google.com',
        resepsi_date: pd.resepsi_date || '2027-10-24',
        resepsi_time: pd.resepsi_time || '11:00 - 14:00 WIB',
        resepsi_venue: pd.resepsi_venue || 'Grand Ballroom Hotel Mulia',
        resepsi_address: pd.resepsi_address || 'Jl. Asia Afrika Senayan, Jakarta Pusat',
        resepsi_maps_url: pd.resepsi_maps_url || 'https://maps.google.com',
        quote_text: pd.quote_text || 'Dan di antara tanda-tanda kebesaran-Nya ialah Dia menciptakan pasangan-pasangan untukmu dari jenismu sendiri, agar kamu cenderung dan merasa tenteram kepadanya.',
        quote_source: pd.quote_source || 'QS. Ar-Rum: 21',
        gallery_json: Array.isArray(pd.gallery_json) && pd.gallery_json.length ? pd.gallery_json : [
          'https://images.unsplash.com/photo-1519741497674-611481863552?w=600&auto=format&fit=crop&q=80',
          'https://images.unsplash.com/photo-1583939003579-730e3918a45a?w=600&auto=format&fit=crop&q=80',
          'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?w=600&auto=format&fit=crop&q=80',
          'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?w=600&auto=format&fit=crop&q=80'
        ],
        love_story_json: Array.isArray(pd.love_story_json) && pd.love_story_json.length ? pd.love_story_json : [
          { year: '2021', title: 'Pertama Bertemu', story: 'Berawal dari pertemuan tidak sengaja di sebuah seminar nasional di Bandung.', photo_url: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?w=700&auto=format&fit=crop&q=80' },
          { year: '2024', title: 'Lamaran Khidmat', story: 'Dengan restu kedua orang tua, kami mengikat janji untuk melangkah bersama ke pelaminan.' }
        ],
        envelopes_json: Array.isArray(pd.envelopes_json) && pd.envelopes_json.length ? pd.envelopes_json : [
          { bank: 'BCA', number: '8730192831', holder: 'Raden Yoga Pratama' },
          { bank: 'Mandiri', number: '1370019283912', holder: 'Anindita Kirana Dewi' }
        ],
        custom_theme_json: pd.gift_address ? { gift_address: pd.gift_address } : {},
        is_published: true
      };
      if (!urlToParam) {
        this.guestName = pd.sample_guest_name || 'Bapak Joko Susanto & Partner';
      }
      return true;
    }

    if (!this.slug) {
      this.showNotFoundNotice('Slug tautan undangan tidak ditemukan pada URL.');
      return false;
    }

    // Query wedding berdasarkan slug
    const { data: wedding, error } = await client
      .from('weddings')
      .select('*')
      .eq('slug', this.slug)
      .maybeSingle();

    if (error) {
      console.error('Error fetching wedding by slug:', error);
      this.showErrorNotice('Gagal mengakses database undangan.');
      return false;
    }

    if (!wedding) {
      this.showNotFoundNotice(`Undangan dengan alamat "/u/${this.slug}" tidak ditemukan.`);
      return false;
    }

    this.wedding = wedding;

    // Cek status publikasi
    const isPreview = urlParams.get('preview') === 'true';

    if (wedding.is_published === false && !isPreview) {
      this.showUnpublishedNotice();
      return false;
    }

    // Ambil data user pemilik acara (untuk wedding_date fallback jika belum diatur di wedding)
    if (wedding.user_id) {
      try {
        const { data: userRow } = await client
          .from('users')
          .select('wedding_date, name')
          .eq('id', wedding.user_id)
          .maybeSingle();
        if (userRow) {
          this.weddingUser = userRow;
        }
      } catch (e) {
        console.warn('Could not fetch wedding owner user data:', e);
      }
    }

    // Ambil data template
    if (wedding.template_id) {
      const { data: tpl } = await client
        .from('templates')
        .select('*')
        .eq('id', wedding.template_id)
        .maybeSingle();
      this.template = tpl;
    }

    return true;
  }

  /**
   * Terapkan palet warna dinamis ke CSS Variables & Background
   */
  applyThemeColors() {
    const custom = this.wedding?.custom_theme_json || {};
    const tplColors = this.template?.default_colors_json || {};
    const tplConfig = this.template?.config_json || {};

    // Warna 100% dikunci mengikuti palet template Admin
    const bg = tplColors.bg || custom.bg || '#FCFBF9';
    const card = tplColors.card || custom.card || '#FFFFFF';
    const rawCardOpacity = custom.card_opacity !== undefined ? custom.card_opacity : (tplConfig.card_opacity !== undefined ? tplConfig.card_opacity : 95);
    const cardOpacityPct = Math.max(10, Math.min(100, Number(rawCardOpacity) || 95));
    const cardRgba = hexToRgba(card, +(cardOpacityPct / 100).toFixed(2));
    const textMain = tplColors.text || custom.text || '#2C352E';
    const textSecondary = tplColors.text_secondary || custom.text_secondary || hexToRgba(textMain, 0.85);
    const textTertiary = tplColors.text_tertiary || custom.text_tertiary || hexToRgba(textMain, 0.65);
    const accent = tplColors.accent || custom.accent || '#D4AF37';
    const secondary = tplColors.secondary || custom.secondary || '#E2B170';

    const root = document.documentElement;
    root.style.setProperty('--bg-main', bg);
    root.style.setProperty('--bg-main-rgb', hexToRgbTuple(bg));
    root.style.setProperty('--bg-card', cardRgba);
    root.style.setProperty('--text-main', textMain);
    root.style.setProperty('--text-secondary', textSecondary);
    root.style.setProperty('--text-tertiary', textTertiary);
    root.style.setProperty('--accent-color', accent);
    root.style.setProperty('--accent-secondary', secondary);

    // Kustomisasi Typography (Google Fonts & Windows Fonts Selection)
    const typography = custom.typography || tplConfig.typography || {};
    const fontHeading = typography.font_heading || tplConfig.typography?.font_heading || "'Cormorant Garamond', Georgia, serif";
    const fontBody = typography.font_body || tplConfig.typography?.font_body || "'Plus Jakarta Sans', system-ui, sans-serif";
    root.style.setProperty('--font-heading', fontHeading);
    root.style.setProperty('--font-body', fontBody);

    // Ubah background app container
    const app = document.getElementById('invitation-app-container');
    if (app) {
      app.style.backgroundColor = bg;
      app.style.color = textMain;
    }

    // Tampilkan Background berdasarkan bg_mode: 'default' | 'lava' | 'custom'
    const bgMode = custom.bg_mode || (custom.bg_video_url || custom.bg_image_url || custom.bg_gif_url ? 'custom' : 'default');
    const bgBlur = Number(custom.bg_blur ?? tplConfig.bg_blur ?? 0);
    const bgImgEl = document.getElementById('custom-bg-image');
    const videoBgEl = document.getElementById('video-bg-player');
    const gifImgEl = document.getElementById('gif-bg-image');
    const lavaEl = document.getElementById('lava-lamp-container');

    let activeType = 'lava'; // 'lava' | 'image' | 'video' | 'gif'
    let activeUrl = null;

    if (bgMode === 'custom') {
      if ((custom.bg_type === 'video' || custom.bg_type === 'gif') && (custom.bg_video_url || custom.bg_gif_url)) {
        activeType = custom.bg_video_url ? 'video' : 'gif';
        activeUrl = custom.bg_video_url || custom.bg_gif_url;
      } else if (custom.bg_image_url) {
        activeType = 'image';
        activeUrl = custom.bg_image_url;
      } else if (custom.bg_mode === 'lava') {
        activeType = 'lava';
      }
    } else if (bgMode === 'lava') {
      activeType = 'lava';
    } else {
      // 'default' bawaan template master
      const tplBgType = tplConfig.bg_type || (tplConfig.bg_video_url ? 'video' : (tplConfig.bg_gif_url ? 'gif' : (tplConfig.bg_image_url ? 'image' : 'lava')));
      if ((tplBgType === 'video' || tplBgType === 'gif') && (tplConfig.bg_video_url || tplConfig.bg_gif_url)) {
        activeType = tplConfig.bg_video_url ? 'video' : 'gif';
        activeUrl = tplConfig.bg_video_url || tplConfig.bg_gif_url;
      } else if (tplBgType === 'image' && tplConfig.bg_image_url) {
        activeType = 'image';
        activeUrl = tplConfig.bg_image_url;
      } else {
        activeType = 'lava';
      }
    }

    // 1. Render Video Background (MP4 / WebM)
    if (videoBgEl) {
      if (activeType === 'video' && activeUrl) {
        if (videoBgEl.src !== activeUrl) {
          videoBgEl.src = activeUrl;
          videoBgEl.load();
        }
        videoBgEl.style.filter = bgBlur > 0 ? `blur(${bgBlur}px)` : 'none';
        videoBgEl.style.transform = bgBlur > 0 ? 'scale(1.08)' : 'none';
        videoBgEl.classList.remove('hidden');
        try {
          const playPromise = videoBgEl.play();
          if (playPromise !== undefined) {
            playPromise.catch(() => {});
          }
        } catch (e) {}
      } else {
        videoBgEl.pause();
        videoBgEl.src = '';
        videoBgEl.classList.add('hidden');
        videoBgEl.style.filter = 'none';
        videoBgEl.style.transform = 'none';
      }
    }

    // 2. Render GIF Background (Legacy Fallback)
    if (gifImgEl) {
      if (activeType === 'gif' && activeUrl) {
        gifImgEl.src = activeUrl;
        gifImgEl.style.filter = bgBlur > 0 ? `blur(${bgBlur}px)` : 'none';
        gifImgEl.style.transform = bgBlur > 0 ? 'scale(1.08)' : 'none';
        gifImgEl.classList.remove('hidden');
      } else {
        gifImgEl.src = '';
        gifImgEl.classList.add('hidden');
        gifImgEl.style.filter = 'none';
        gifImgEl.style.transform = 'none';
      }
    }

    // 3. Render Image Background
    if (bgImgEl) {
      if (activeType === 'image' && activeUrl) {
        bgImgEl.style.backgroundImage = `url('${activeUrl}')`;
        bgImgEl.style.filter = bgBlur > 0 ? `blur(${bgBlur}px)` : 'none';
        bgImgEl.style.transform = bgBlur > 0 ? 'scale(1.08)' : 'none';
        bgImgEl.classList.remove('hidden');
      } else {
        bgImgEl.classList.add('hidden');
        bgImgEl.style.filter = 'none';
        bgImgEl.style.transform = 'none';
      }
    }

    // 4. Render Lava Lamp Blobs
    if (lavaEl) {
      if (activeType === 'lava') lavaEl.classList.remove('hidden');
      else lavaEl.classList.add('hidden');
    }
  }

  /**
   * Terapkan ornamen visual dan class berdasarkan template.slug (8 Preset Tema)
   */
  applyTemplateStyles() {
    const tplSlug = this.template?.slug || 'minimalist-sage';
    const container = document.getElementById('invitation-app-container');
    if (!container) return;

    // Bersihkan class theme sebelumnya
    container.className = container.className
      .split(' ')
      .filter(c => !c.startsWith('theme-') && !c.startsWith('style-'))
      .join(' ');

    // Tambahkan class theme aktif
    container.classList.add(`theme-${tplSlug}`);
  }

  /**
   * 1. Layar Sampul Depan (Cover Screen - 3 Gaya: Classic, Collage Scroll, Envelope)
   */
  renderCoverSection() {
    const groom = this.wedding.groom_nickname || 'Pria';
    const bride = this.wedding.bride_nickname || 'Wanita';
    const couple = `${groom} & ${bride}`;
    const cDate = this.wedding.akad_date || this.wedding.resepsi_date || this.weddingUser?.wedding_date;
    const formattedDate = cDate ? formatDateIndo(cDate) : 'Menuju Hari Bahagia';

    document.title = `Undangan Pernikahan ${couple} — Timmy Studio | Wedding Planner & Undangan Digital`;

    // Sync teks ke Classic, Collage Scroll, & Envelope
    ['cover-couple-name', 'cover-collage-couple-name', 'cover-envelope-couple-name'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = couple;
    });
    ['cover-guest-name', 'cover-collage-guest-name', 'cover-envelope-guest-name'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = this.guestName;
    });
    ['cover-wedding-date', 'cover-collage-date', 'cover-envelope-date'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = formattedDate;
    });

    // Tombol Buka Undangan (Classic, Collage click fallback, & Envelope Wax Seal)
    const openBtn = document.getElementById('btn-open-invitation');
    if (openBtn) openBtn.onclick = () => this.openInvitation();

    const collageBtn = document.getElementById('btn-collage-scroll-open');
    if (collageBtn) collageBtn.onclick = () => this.openInvitation();

    const envelopeBtn = document.getElementById('btn-envelope-open');
    if (envelopeBtn) envelopeBtn.onclick = () => this.openInvitation();

    // Gesture Scroll ke Bawah / Swipe Up untuk Cover Mode Collage Scroll
    this.initCollageScrollGesture();
  }

  initCollageScrollGesture() {
    if (this.collageGestureBound) return;
    const cover = document.getElementById('cover-screen') || document.getElementById('invitation-cover');
    if (!cover) return;
    this.collageGestureBound = true;

    let touchStartY = 0;
    let touchActive = false;

    cover.addEventListener('wheel', (e) => {
      if (this.isCoverOpened) return;
      const custom = this.wedding?.custom_theme_json || {};
      const tplConfig = this.template?.config_json || {};
      const coverStyle = custom.cover_style || tplConfig.cover_style || 'classic';
      if (coverStyle === 'collage_scroll' && e.deltaY > 12) {
        e.preventDefault();
        this.openInvitation();
      }
    }, { passive: false });

    cover.addEventListener('touchstart', (e) => {
      if (this.isCoverOpened || !e.touches?.length) return;
      touchStartY = e.touches[0].clientY;
      touchActive = true;
    }, { passive: true });

    cover.addEventListener('touchmove', (e) => {
      if (this.isCoverOpened || !touchActive || !e.touches?.length) return;
      const custom = this.wedding?.custom_theme_json || {};
      const tplConfig = this.template?.config_json || {};
      const coverStyle = custom.cover_style || tplConfig.cover_style || 'classic';
      if (coverStyle !== 'collage_scroll') return;

      const deltaY = touchStartY - e.touches[0].clientY;
      if (deltaY > 26) {
        touchActive = false;
        this.openInvitation();
      }
    }, { passive: true });
  }

  /**
   * 2. Buka Sampul, Tirai Membuka & Putar Musik
   */
  openInvitation() {
    if (this.isCoverOpened) return;
    this.isCoverOpened = true;
    const cover = document.getElementById('cover-screen') || document.getElementById('invitation-cover');
    const curtainLeft = document.getElementById('cover-curtain-left');
    const curtainRight = document.getElementById('cover-curtain-right');
    const dock = document.getElementById('bottom-dock');

    const custom = this.wedding?.custom_theme_json || {};
    const tplConfig = this.template?.config_json || {};
    const coverStyle = custom.cover_style || tplConfig.cover_style || 'classic';

    // 1. Scroll window ke posisi 0 paling atas seketika
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;

    // 2. Buka lock scroll root secara tunggal dan seamless (zero nested scroll container)
    document.documentElement.classList.remove('cover-locked');
    document.body.classList.remove('cover-locked', 'overflow-hidden', 'h-screen');
    document.documentElement.style.overflowX = 'clip';
    document.documentElement.style.overflowY = 'visible';
    document.documentElement.style.height = 'auto';
    document.body.style.overflowX = 'clip';
    document.body.style.overflowY = 'visible';
    document.body.style.height = 'auto';

    const appContainer = document.getElementById('invitation-app-container');
    if (appContainer) {
      appContainer.classList.remove('overflow-hidden', 'h-screen');
      appContainer.style.overflowX = 'clip';
      appContainer.style.overflowY = 'visible';
      appContainer.style.height = 'auto';
    }
    const content = document.getElementById('invitation-content');
    if (content) {
      content.classList.remove('overflow-hidden', 'h-screen');
      content.style.overflowX = 'clip';
      content.style.overflowY = 'visible';
      content.style.height = 'auto';
    }

    // 3. Efek Membuka Tirai Gunungan Wayang Kembar ke Kiri & Kanan
    if (curtainLeft) {
      curtainLeft.style.transform = 'translateX(-125%) scale(0.95)';
      curtainLeft.style.opacity = '0';
    }
    if (curtainRight) {
      curtainRight.style.transform = 'translateX(125%) scale(0.95)';
      curtainRight.style.opacity = '0';
    }

    // 4. Transisi Membuka Sampul Sesuai Gaya Cover (Amplop tergeser atas+bawah vs Classic/Blur-Scroll slide ke atas)
    if (cover) {
      cover.style.pointerEvents = 'none';
      if (coverStyle === 'envelope') {
        cover.classList.add('is-envelope-opened');
        cover.style.backgroundColor = 'transparent';
        const lavaBg = document.getElementById('cover-lava-bg');
        const themeBg = document.getElementById('cover-theme-bg-wrap');
        const photoBg = document.getElementById('cover-bg-photo-wrap');
        if (lavaBg) { lavaBg.style.transition = 'opacity 0.9s ease'; lavaBg.style.opacity = '0'; }
        if (themeBg) { themeBg.style.transition = 'opacity 0.9s ease'; themeBg.style.opacity = '0'; }
        if (photoBg) { photoBg.style.transition = 'opacity 0.9s ease'; photoBg.style.opacity = '0'; }
      } else {
        cover.style.transform = 'translate3d(0, -100%, 0)';
        cover.style.opacity = '0';
      }

      setTimeout(() => {
        if (this.isCoverOpened) {
          cover.style.setProperty('display', 'none', 'important');
          cover.style.setProperty('pointer-events', 'none', 'important');
        }
      }, 1300);
    }
    this.updateCoverParticleVisibility();

    // Tampilkan Floating Bottom Dock Navigasi
    if (dock) {
      dock.classList.remove('opacity-0', 'translate-y-10', 'pointer-events-none');
      dock.classList.add('opacity-100', 'translate-y-0', 'pointer-events-auto');
    }

    // Aktifkan scroll observer dan hitung progress bar awal
    this.initScrollAnimations();
    this.updateLoveStoryScrollProgress();

    // Pemicu reveal animasi seksi quote pertama secara halus saat sampul terangkat
    setTimeout(() => {
      document.querySelectorAll('#section-quote [data-animate]').forEach(el => {
        el.classList.add('is-revealed');
      });
    }, 450);

    // Putar musik latar jika belum diputar dan tidak dimute manual
    const sec = this.wedding?.custom_theme_json?.sections || {};
    if (sec.show_music !== false && !this.userPausedAudio && !this.isPlayingAudio) {
      this.playAudio();
    }
  }

  /**
   * Putar Musik Otomatis Sejak Tamu Masih di Layar Sampul (Cover)
   */
  initAutoplayMusicOnCover() {
    const sec = this.wedding?.custom_theme_json?.sections || {};
    if (sec.show_music === false) return;

    // Coba langsung memutar audio (berhasil pada browser/tab yang mengizinkan autoplay)
    this.playAudio();

    const cleanup = () => {
      document.removeEventListener('touchend', unlockAudio);
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('pointerup', unlockAudio);
      document.removeEventListener('keydown', unlockAudio);
    };

    // Jika diblokir kebijakan autoplay, langsung aktifkan pada sentuhan/ketukan pertama di cover
    const unlockAudio = async (e) => {
      if (e && e.target && e.target.closest && e.target.closest('#audio-control')) {
        return;
      }
      if (this.userPausedAudio || this.isPlayingAudio) {
        cleanup();
        return;
      }
      const curSec = this.wedding?.custom_theme_json?.sections || {};
      if (curSec.show_music === false) {
        cleanup();
        return;
      }
      const started = await this.playAudio();
      if (started) {
        cleanup();
      }
    };

    document.addEventListener('touchend', unlockAudio, { passive: true });
    document.addEventListener('click', unlockAudio, { passive: true });
    document.addEventListener('pointerup', unlockAudio, { passive: true });
    document.addEventListener('keydown', unlockAudio, { passive: true });
  }

  /**
   * Audio Controller
   */
  initAudioController() {
    this.audioElement = document.getElementById('bg-audio');
    const audioBtn = document.getElementById('audio-control');

    if (audioBtn) {
      audioBtn.onclick = () => this.toggleAudio();
    }

    if (this.audioElement) {
      this.audioElement.addEventListener('ended', () => {
        this.isPlayingAudio = false;
        this.updateAudioButtonState();
      });
      this.audioElement.addEventListener('pause', () => {
        if (!this.audioElement.seeking) {
          this.isPlayingAudio = false;
          this.updateAudioButtonState();
        }
      });
      this.audioElement.addEventListener('error', (e) => {
        console.warn('Audio failed to load, falling back to local /assets/audio/track-1.mp3', e);
        if (this.audioElement.src && !this.audioElement.src.includes('/assets/audio/track-1.mp3')) {
          this.audioElement.src = '/assets/audio/track-1.mp3';
          this.audioElement.load();
          const p = this.audioElement.play();
          if (p !== undefined) {
            p.then(() => {
              this.isPlayingAudio = true;
              this.updateAudioButtonState();
            }).catch(() => {});
          }
        }
      });
    }
  }

  async playAudio() {
    if (!this.audioElement) return false;
    
    const tplConfig = this.template?.config_json || {};
    let sourceUrl = (this.wedding?.audio_url && this.wedding.audio_url !== 'default') 
      ? this.wedding.audio_url 
      : (tplConfig.default_audio_url || '/assets/audio/track-1.mp3');

    if (sourceUrl.startsWith('assets/')) {
      sourceUrl = '/' + sourceUrl;
    }

    if (!this.audioElement.src || !this.audioElement.src.endsWith(sourceUrl)) {
      this.audioElement.src = sourceUrl;
      this.audioElement.load();
    }

    try {
      const playPromise = this.audioElement.play();
      if (playPromise !== undefined) {
        await playPromise;
      }
      this.isPlayingAudio = true;
      this.updateAudioButtonState();
      return true;
    } catch (e) {
      console.warn('Autoplay audio menunggu sentuhan user:', e);
      this.isPlayingAudio = false;
      this.updateAudioButtonState();
      return false;
    }
  }

  toggleAudio() {
    if (!this.audioElement) return;

    if (this.isPlayingAudio) {
      this.audioElement.pause();
      this.isPlayingAudio = false;
      this.userPausedAudio = true;
    } else {
      this.userPausedAudio = false;
      if (!this.audioElement.src || this.audioElement.src === 'about:blank') {
        const tplConfig = this.template?.config_json || {};
        let sourceUrl = (this.wedding?.audio_url && this.wedding.audio_url !== 'default') 
          ? this.wedding.audio_url 
          : (tplConfig.default_audio_url || '/assets/audio/track-1.mp3');
        if (sourceUrl.startsWith('assets/')) sourceUrl = '/' + sourceUrl;
        this.audioElement.src = sourceUrl;
        this.audioElement.load();
      }
      const p = this.audioElement.play();
      if (p !== undefined) {
        p.then(() => {
          this.isPlayingAudio = true;
          this.updateAudioButtonState();
        }).catch(e => console.warn('Play audio failed:', e));
      }
    }
    this.updateAudioButtonState();
  }

  updateAudioButtonState() {
    const btn = document.getElementById('audio-control');
    if (!btn) return;

    const AUDIO_SPIN_SVG = `<svg class="w-5 h-5 animate-spin text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="3"></circle></svg>`;
    const AUDIO_STOP_SVG = `<svg class="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;

    if (this.isPlayingAudio) {
      btn.innerHTML = AUDIO_SPIN_SVG;
      btn.setAttribute('title', 'Hentikan Musik');
    } else {
      btn.innerHTML = AUDIO_STOP_SVG;
      btn.setAttribute('title', 'Putar Musik');
    }
  }

  /**
   * 3. Kutipan Suci / Ayat Pernikahan
   */
  renderQuotesSection() {
    const textEl = document.getElementById('quote-text');
    const sourceEl = document.getElementById('quote-source');

    const quote = this.wedding.quote_text || 'Dan di antara tanda-tanda kekuasaan-Nya ialah Dia menciptakan untukmu pasangan hidup dari jenismu sendiri, supaya kamu merasa tenteram di sampingnya.';
    const source = this.wedding.quote_source || '(QS. Ar-Rum: 21)';

    if (textEl) textEl.textContent = `"${quote}"`;
    if (sourceEl) sourceEl.textContent = source;
  }

  /**
   * 4. Profil Mempelai Pria & Wanita (Beserta Pembuka Bride & Groom)
   */
  renderCoupleSection() {
    const w = this.wedding;
    const tplConfig = this.template?.config_json || {};
    const custom = w.custom_theme_json || {};
    const groom = w.groom_nickname || 'Yogi';
    const bride = w.bride_nickname || 'Rina';

    const coupleTitle = document.getElementById('main-couple-name');
    if (coupleTitle) coupleTitle.textContent = `${groom} & ${bride}`;

    // Pembuka Identitas Mempelai ("Bride & Groom" + Kalimat Pengantar)
    const introTitleEl = document.getElementById('couple-intro-title');
    const introTextEl = document.getElementById('couple-intro-text');
    if (introTitleEl) {
      introTitleEl.textContent = custom.couple_intro_title || tplConfig.couple_intro_title || 'Bride & Groom';
    }
    if (introTextEl) {
      introTextEl.textContent = custom.couple_intro_text || tplConfig.couple_intro_text || 'Dengan memohon rahmat dan ridho Allah SWT, perkenankanlah kami mengundang Bapak/Ibu/Saudara/i untuk menghadiri pernikahan putra-putri kami:';
    }

    // Mempelai Pria (CPP)
    const groomName = document.getElementById('groom-name');
    const groomParents = document.getElementById('groom-parents');
    const groomImg = document.getElementById('groom-photo-img');
    const groomAvatar = document.getElementById('groom-avatar');
    const groomIgLink = document.getElementById('groom-ig-link');
    const groomIgText = document.getElementById('groom-ig-text');

    if (groomName) groomName.textContent = w.groom_fullname || groom;
    if (groomParents) groomParents.textContent = w.groom_parents || 'Putra dari Keluarga Besar';

    if (w.groom_photo && groomImg && groomAvatar) {
      groomImg.src = w.groom_photo;
      groomImg.classList.remove('hidden');
      groomAvatar.classList.add('hidden');
      groomImg.onerror = () => {
        groomImg.classList.add('hidden');
        if (groomAvatar) groomAvatar.classList.remove('hidden');
      };
    } else {
      if (groomImg) {
        groomImg.src = '';
        groomImg.classList.add('hidden');
      }
      if (groomAvatar) {
        groomAvatar.textContent = groom.charAt(0) || 'P';
        groomAvatar.classList.remove('hidden');
      }
    }

    if (w.groom_ig && groomIgLink && groomIgText) {
      const cleanIg = w.groom_ig.replace(/^@/, '');
      groomIgLink.href = `https://instagram.com/${cleanIg}`;
      groomIgText.textContent = `@${cleanIg}`;
      groomIgLink.classList.remove('hidden');
    }

    // Mempelai Wanita (CPW)
    const brideName = document.getElementById('bride-name');
    const brideParents = document.getElementById('bride-parents');
    const brideImg = document.getElementById('bride-photo-img');
    const brideAvatar = document.getElementById('bride-avatar');
    const brideIgLink = document.getElementById('bride-ig-link');
    const brideIgText = document.getElementById('bride-ig-text');

    if (brideName) brideName.textContent = w.bride_fullname || bride;
    if (brideParents) brideParents.textContent = w.bride_parents || 'Putri dari Keluarga Besar';

    if (w.bride_photo && brideImg && brideAvatar) {
      brideImg.src = w.bride_photo;
      brideImg.classList.remove('hidden');
      brideAvatar.classList.add('hidden');
      brideImg.onerror = () => {
        brideImg.classList.add('hidden');
        if (brideAvatar) brideAvatar.classList.remove('hidden');
      };
    } else {
      if (brideImg) {
        brideImg.src = '';
        brideImg.classList.add('hidden');
      }
      if (brideAvatar) {
        brideAvatar.textContent = bride.charAt(0) || 'W';
        brideAvatar.classList.remove('hidden');
      }
    }

    if (w.bride_ig && brideIgLink && brideIgText) {
      const cleanIg = w.bride_ig.replace(/^@/, '');
      brideIgLink.href = `https://instagram.com/${cleanIg}`;
      brideIgText.textContent = `@${cleanIg}`;
      brideIgLink.classList.remove('hidden');
    }
  }

  /**
   * 5. Hitung Mundur Detik demi Detik & Simpan ke Kalender
   */
  renderCountdownSection() {
    const rawDate = this.wedding.akad_date || this.wedding.resepsi_date || this.weddingUser?.wedding_date || '2027-12-31';

    const daysEl = document.getElementById('countdown-days');
    const hoursEl = document.getElementById('countdown-hours');
    const minsEl = document.getElementById('countdown-minutes');
    const secsEl = document.getElementById('countdown-seconds');

    if (this.countdownInterval) clearInterval(this.countdownInterval);

    const dateStr = String(rawDate).split('T')[0].trim();
    const parts = dateStr.split('-');
    let year = 2027, month = 12, day = 31;
    if (parts.length === 3) {
      year = parseInt(parts[0], 10) || 2027;
      month = parseInt(parts[1], 10) || 12;
      day = parseInt(parts[2], 10) || 31;
    }

    let hh = 8, mm = 0, ss = 0;
    if (this.wedding.akad_time) {
      const tMatch = String(this.wedding.akad_time).match(/(\d{1,2})[:.](\d{1,2})/);
      if (tMatch) {
        hh = parseInt(tMatch[1], 10);
        mm = parseInt(tMatch[2], 10);
      }
    }

    const targetDateObj = new Date(year, month - 1, day, hh, mm, ss);
    const targetTimestamp = targetDateObj.getTime();

    const updateCountdown = () => {
      const now = new Date().getTime();
      const diff = targetTimestamp - now;

      if (isNaN(targetTimestamp) || diff <= 0) {
        if (daysEl) daysEl.textContent = '00';
        if (hoursEl) hoursEl.textContent = '00';
        if (minsEl) minsEl.textContent = '00';
        if (secsEl) secsEl.textContent = '00';
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      if (daysEl) daysEl.textContent = String(days).padStart(2, '0');
      if (hoursEl) hoursEl.textContent = String(hours).padStart(2, '0');
      if (minsEl) minsEl.textContent = String(minutes).padStart(2, '0');
      if (secsEl) secsEl.textContent = String(seconds).padStart(2, '0');
    };

    updateCountdown();
    this.countdownInterval = setInterval(updateCountdown, 1000);

    const calBtn = document.getElementById('btn-add-to-calendar');
    if (calBtn) {
      calBtn.href = this.generateGoogleCalendarUrl();
    }
  }

  generateGoogleCalendarUrl() {
    const w = this.wedding;
    const groom = w.groom_nickname || 'Pria';
    const bride = w.bride_nickname || 'Wanita';
    const title = encodeURIComponent(`The Wedding of ${groom} & ${bride}`);
    const details = encodeURIComponent(`Pernikahan bahagia ${w.groom_fullname || groom} & ${w.bride_fullname || bride}.\n\nInfo lengkap & konfirmasi kehadiran: ${window.location.href}`);
    const location = encodeURIComponent(`${w.akad_venue || w.resepsi_venue || 'Lokasi Acara'}, ${w.akad_address || w.resepsi_address || ''}`);

    const rawDate = w.akad_date || w.resepsi_date || this.weddingUser?.wedding_date || '2027-12-31';
    const dateStr = String(rawDate).split('T')[0].replace(/-/g, '');
    const start = `${dateStr}T080000`;
    const end = `${dateStr}T140000`;

    return `https://www.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}&location=${location}&dates=${start}/${end}`;
  }

  /**
   * 6. Detail Acara Akad & Resepsi
   */
  renderEventsSection() {
    const w = this.wedding;

    // Akad
    const akadDateEl = document.getElementById('akad-date');
    const akadTimeEl = document.getElementById('akad-time');
    const akadVenueEl = document.getElementById('akad-venue');
    const akadAddressEl = document.getElementById('akad-address');
    const akadMapsBtn = document.getElementById('akad-maps-btn');

    if (akadDateEl) akadDateEl.textContent = formatDateIndo(w.akad_date);
    if (akadTimeEl && w.akad_time) akadTimeEl.textContent = w.akad_time;
    if (akadVenueEl && w.akad_venue) akadVenueEl.textContent = w.akad_venue;
    if (akadAddressEl && w.akad_address) akadAddressEl.textContent = w.akad_address;

    if (w.akad_maps_url && akadMapsBtn) {
      akadMapsBtn.href = w.akad_maps_url;
      akadMapsBtn.classList.remove('hidden');
    }

    // Resepsi
    const resepsiDateEl = document.getElementById('resepsi-date');
    const resepsiTimeEl = document.getElementById('resepsi-time');
    const resepsiVenueEl = document.getElementById('resepsi-venue');
    const resepsiAddressEl = document.getElementById('resepsi-address');
    const resepsiMapsBtn = document.getElementById('resepsi-maps-btn');

    if (resepsiDateEl) resepsiDateEl.textContent = formatDateIndo(w.resepsi_date || w.akad_date);
    if (resepsiTimeEl && w.resepsi_time) resepsiTimeEl.textContent = w.resepsi_time;
    if (resepsiVenueEl && w.resepsi_venue) resepsiVenueEl.textContent = w.resepsi_venue;
    if (resepsiAddressEl && w.resepsi_address) resepsiAddressEl.textContent = w.resepsi_address;

    if (w.resepsi_maps_url && resepsiMapsBtn) {
      resepsiMapsBtn.href = w.resepsi_maps_url;
      resepsiMapsBtn.classList.remove('hidden');
    }
  }

  /**
   * 6B. Dresscode (Panduan Busana & Palet Warna)
   */
  renderDresscodeSection() {
    const custom = this.wedding?.custom_theme_json || {};
    const tplConfig = this.template?.config_json || {};
    const sec = custom.sections || {};
    const dc = custom.dresscode || tplConfig.dresscode || {};

    const section = document.getElementById('section-dresscode');
    const divider = document.getElementById('divider-after-dresscode');
    const titleEl = document.getElementById('dresscode-title');
    const noteEl = document.getElementById('dresscode-note');
    const colorsEl = document.getElementById('dresscode-colors-list');

    if (!section) return;

    const noteText = (dc.note || '').trim();
    const colors = Array.isArray(dc.colors) ? dc.colors.filter(Boolean).slice(0, 5) : [];

    if (sec.show_dresscode === false || (!noteText && colors.length === 0)) {
      section.classList.add('hidden');
      if (divider) divider.classList.add('hidden');
      return;
    }

    section.classList.remove('hidden');
    if (divider) divider.classList.remove('hidden');

    if (titleEl) titleEl.textContent = dc.title || 'Dresscode';
    if (noteEl) {
      noteEl.textContent = noteText;
      if (noteText) noteEl.classList.remove('hidden');
      else noteEl.classList.add('hidden');
    }

    if (colorsEl) {
      if (colors.length > 0) {
        colorsEl.innerHTML = colors.map(col => {
          const hex = typeof col === 'string' ? col : (col?.hex || '#B48342');
          return `
            <div class="flex flex-col items-center gap-1">
              <div class="w-10 h-10 rounded-full shadow-md border-2 border-white ring-1 ring-stone-300/70 transition-transform duration-300 hover:scale-110" style="background-color: ${escapeHtml(hex)};" title="${escapeHtml(hex)}"></div>
            </div>
          `;
        }).join('');
        colorsEl.classList.remove('hidden');
      } else {
        colorsEl.innerHTML = '';
        colorsEl.classList.add('hidden');
      }
    }
  }

  /**
   * 7. Kisah Cinta (Dengan Foto Opsional & Vertical Progress Bar) & Galeri Prewedding
   */
  renderLoveStorySection() {
    const stories = this.wedding.love_story_json;
    const section = document.getElementById('section-love-story');
    const container = document.getElementById('love-story-container');

    if (!section || !container) return;

    if (!Array.isArray(stories) || stories.length === 0) {
      section.classList.add('hidden');
      return;
    }

    section.classList.remove('hidden');
    container.innerHTML = stories.map(s => `
      <div class="relative">
        <!-- Titik Node Timeline Kiri -->
        <span class="story-timeline-dot absolute -left-[22px] sm:-left-[24px] top-5 w-3.5 h-3.5 rounded-full border-2 border-white bg-stone-300 shadow-sm transition-all duration-300 z-10"></span>
        <div class="wedding-card theme-card backdrop-blur-md p-4 rounded-[10px] border border-stone-200/80 shadow-2xs space-y-2 relative" style="background-color: var(--bg-card); color: var(--text-main);" data-animate="fade-up">
          ${s.photo_url ? `
            <div class="rounded-xl overflow-hidden aspect-[16/10] bg-stone-100 cursor-pointer border border-stone-200/50" data-url="${escapeHtml(_invSafeUrl(s.photo_url))}" onclick="window.invitationEngine.openLightbox(this.dataset.url)">
              <img src="${escapeHtml(_invSafeUrl(s.photo_url))}" alt="${escapeHtml(s.title || 'Momen')}" class="w-full h-full object-cover hover:scale-105 transition-transform duration-500">
            </div>
          ` : ''}
          <div>
            <span class="text-[10px] font-bold font-mono text-[var(--accent-color,#b48342)] uppercase tracking-wider block">${escapeHtml(s.year || '')}</span>
            <h4 class="font-serif text-base font-bold text-[var(--text-main)] mt-0.5">${escapeHtml(s.title || '')}</h4>
            <p class="text-xs text-[var(--text-secondary)] leading-relaxed mt-1">${escapeHtml(s.story || '')}</p>
          </div>
        </div>
      </div>
    `).join('');

    this.updateLoveStoryScrollProgress();
  }

  initLoveStoryScrollProgress() {
    if (this.loveStoryScrollBound) return;
    this.loveStoryScrollBound = true;

    let ticking = false;
    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          this.updateLoveStoryScrollProgress();
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }

  updateLoveStoryScrollProgress() {
    const wrap = document.getElementById('love-story-timeline-wrap');
    const bar = document.getElementById('love-story-progress-bar');
    if (!wrap || !bar) return;

    const rect = wrap.getBoundingClientRect();
    if (rect.height <= 0) return;

    const triggerY = window.innerHeight * 0.58;
    const rawPct = ((triggerY - rect.top) / rect.height) * 100;
    const pct = Math.max(0, Math.min(100, rawPct));
    bar.style.height = `${pct}%`;

    const dots = wrap.querySelectorAll('.story-timeline-dot');
    dots.forEach(dot => {
      const dotRect = dot.getBoundingClientRect();
      if (dotRect.top <= triggerY) {
        dot.style.backgroundColor = 'var(--accent-color, #b48342)';
        dot.style.transform = 'scale(1.25)';
      } else {
        dot.style.backgroundColor = '#d6d3d1';
        dot.style.transform = 'scale(1)';
      }
    });
  }

  renderGallerySection() {
    const photos = this.wedding.gallery_json;
    const section = document.getElementById('section-gallery');
    const container = document.getElementById('gallery-container');

    if (!section || !container) return;

    if (!Array.isArray(photos) || photos.length === 0) {
      section.classList.add('hidden');
      return;
    }

    section.classList.remove('hidden');
    container.innerHTML = photos.map((url, idx) => `
      <div 
        data-url="${escapeHtml(_invSafeUrl(url))}" onclick="window.invitationEngine.openLightbox(this.dataset.url)" 
        class="rounded-[10px] overflow-hidden aspect-square border border-stone-200/80 shadow-2xs group relative bg-stone-100 cursor-pointer"
      >
        <img src="${escapeHtml(_invSafeUrl(url))}" alt="Foto Prewedding ${idx + 1}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
        <div class="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <i data-lucide="maximize-2" class="w-5 h-5 text-white drop-shadow"></i>
        </div>
      </div>
    `).join('');
  }

  initLightbox() {
    const modal = document.getElementById('lightbox-modal');
    if (!modal) return;

    modal.addEventListener('click', (e) => {
      if (e.target.id === 'lightbox-modal' || e.target.closest('#lightbox-close')) {
        this.closeLightbox();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeLightbox();
    });
  }

  openLightbox(url) {
    const modal = document.getElementById('lightbox-modal');
    const img = document.getElementById('lightbox-img');
    if (!modal || !img) return;

    img.src = _invSafeUrl(url);
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
  }

  closeLightbox() {
    const modal = document.getElementById('lightbox-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }

  /**
   * 8. Amplop Digital (Cashless Gift)
   */
  renderEnvelopesSection() {
    const envelopes = this.wedding.envelopes_json;
    const custom = this.wedding.custom_theme_json || {};
    const section = document.getElementById('section-envelopes');
    const container = document.getElementById('envelopes-cards-container');

    if (!section || !container) return;

    const hasEnvelopes = Array.isArray(envelopes) && envelopes.length > 0;
    const hasAddress = Boolean(custom.gift_address && custom.gift_address.trim() !== '');

    if (!hasEnvelopes && !hasAddress) {
      section.classList.add('hidden');
      return;
    }

    section.classList.remove('hidden');

    if (hasEnvelopes) {
      container.innerHTML = envelopes.map(env => `
        <div class="wedding-card theme-card backdrop-blur-md p-4 rounded-[10px] border border-stone-200/80 shadow-2xs flex items-center justify-between gap-3 relative overflow-hidden text-left" style="background-color: var(--bg-card); color: var(--text-main);" data-animate="fade-up">
          <div class="flex-1 min-w-0 text-left space-y-1 relative z-10">
            <span class="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded text-white text-left" style="background-color: var(--accent-color, #b48342);">
              ${escapeHtml(env.bank || 'Bank')}
            </span>
            <div class="font-mono font-bold text-sm sm:text-base text-[var(--text-main)] text-left select-all tracking-wider">${escapeHtml(env.number || '')}</div>
            <div class="text-[11px] text-[var(--text-secondary)] text-left truncate">a.n ${escapeHtml(env.holder || '')}</div>
          </div>
          <button 
            type="button" 
            data-num="${escapeHtml(env.number || '')}" onclick="window.invitationEngine.copyAccountNumber(this.dataset.num, this)" 
            class="px-3.5 py-2 rounded-xl border border-[var(--accent-color,#b48342)]/40 hover:opacity-90 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 relative z-10 shadow-xs"
            style="background-color: var(--bg-main); color: var(--text-main);"
          >
            <i data-lucide="copy" class="w-3.5 h-3.5"></i>
            <span>Salin</span>
          </button>
        </div>
      `).join('');
    } else {
      container.innerHTML = '';
    }

    // Alamat Kado Fisik
    const physContainer = document.getElementById('physical-gift-container');
    const physText = document.getElementById('physical-gift-text');
    if (hasAddress && physContainer && physText) {
      physText.textContent = custom.gift_address;
      physContainer.classList.remove('hidden');
    }
  }

  copyAccountNumber(num, btn) {
    copyToClipboard(num).then(() => {
      showToast('Nomor rekening disalin ke clipboard!', 'success');
      const originalHtml = btn.innerHTML;
      btn.innerHTML = `<i data-lucide="check" class="w-3.5 h-3.5 text-emerald-600"></i><span>Berhasil Disalin!</span>`;
      if (window.lucide) window.lucide.createIcons();
      setTimeout(() => {
        btn.innerHTML = originalHtml;
        if (window.lucide) window.lucide.createIcons();
      }, 2500);
    }).catch(() => {
      prompt('Salin nomor rekening manual:', num);
    });
  }

  /**
   * Smart RSVP & Real-Time Wishes Wall
   */
  renderRsvpSection() {
    const nameInput = document.getElementById('guest_name_input');
    if (nameInput && this.guestName && this.guestName !== 'Tamu Kehormatan') {
      nameInput.value = this.guestName;
    }

    const form = document.getElementById('rsvp-form');
    if (form) {
      form.onsubmit = (e) => this.handleRsvpSubmit(e);
    }
  }

  async handleRsvpSubmit(e) {
    e.preventDefault();

    const guestName = document.getElementById('guest_name_input')?.value.trim();
    const status = document.querySelector('input[name="rsvp_status"]:checked')?.value || 'hadir';
    const pax = status === 'hadir' 
      ? (parseInt(document.getElementById('confirmed_pax_input')?.value, 10) || 2) 
      : 0;
    const wish = document.getElementById('wish_message_input')?.value.trim() || null;
    const submitBtn = document.getElementById('btn-rsvp-submit');

    if (!guestName) {
      showToast('Mohon masukkan nama Anda', 'warning');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Mengirim...</span>`;
    if (window.lucide) window.lucide.createIcons();

    if (this.wedding?.id === 'admin-preview-sim') {
      setTimeout(() => {
        showToast('Simulasi RSVP & ucapan terkirim!', 'success');
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<i data-lucide="check-check" class="w-4 h-4 text-emerald-400"></i><span>Terkirim</span>`;
        if (wish) {
          this.prependWishToWall({
            name: guestName,
            rsvp_status: status,
            confirmed_pax: pax,
            wish_message: wish,
            rsvp_submitted_at: new Date().toISOString()
          });
        }
      }, 500);
      return;
    }

    try {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase client tidak siap');

      const now = new Date().toISOString();

      // 1. SMART MATCHING: Cek apakah tamu sudah ada di database tabel guests
      const { data: existingGuest } = await client
        .from('guests')
        .select('id, name')
        .eq('wedding_id', this.wedding.id)
        .ilike('name', guestName)
        .maybeSingle();

      if (existingGuest?.id) {
        const { error: updateError } = await client
          .from('guests')
          .update({
            rsvp_status: status,
            confirmed_pax: Number(pax),
            wish_message: wish,
            rsvp_submitted_at: now
          })
          .eq('id', existingGuest.id)
          .eq('wedding_id', this.wedding.id);

        if (updateError) checkRlsError(updateError);
      } else {
        const { error: insertError } = await client
          .from('guests')
          .insert([{
            user_id: this.wedding.user_id,
            wedding_id: this.wedding.id,
            name: guestName,
            group_category: 'Teman Pria',
            invitation_type: 'digital',
            estimated_pax: 2,
            confirmed_pax: Number(pax),
            rsvp_status: status,
            wish_message: wish,
            is_link_sent: true,
            rsvp_submitted_at: now
          }]);

        if (insertError) checkRlsError(insertError);
      }

      showToast(`Terima kasih ${guestName}, konfirmasi (${status === 'hadir' ? 'Hadir' : 'Berhalangan'}) dan doa restu berhasil dikirim!`, 'success', 4000);
      submitBtn.innerHTML = `<i data-lucide="check-check" class="w-4 h-4 text-emerald-400"></i><span>Terkirim</span>`;
      if (window.lucide) window.lucide.createIcons();

      // REAL-TIME WISHES WALL: Tambahkan seketika ke urutan teratas tanpa reload halaman
      if (wish) {
        this.prependWishToWall({
          name: guestName,
          rsvp_status: status,
          confirmed_pax: pax,
          wish_message: wish,
          rsvp_submitted_at: now
        });
      }

    } catch (err) {
      console.error('RSVP submission error:', err);
      showToast('Terima kasih, konfirmasi kehadiran Anda telah tercatat!', 'info');
    }
  }

  async loadWishes() {
    const container = document.getElementById('wishes-list');
    const countLabel = document.getElementById('wishes-count-label');
    if (!container) return;

    if (this.wedding?.id === 'admin-preview-sim') {
      const dummyWishes = [
        { name: 'Dimas & Nadia', wish_message: 'Barakallahu lakuma wa baraka alaikuma! Selamat menempuh hidup baru sahabatku Yoga & Anin, semoga langgeng bahagia selamanya.', rsvp_status: 'hadir', confirmed_pax: 2, rsvp_submitted_at: new Date().toISOString() },
        { name: 'Keluarga Bpk. H. Supriyanto', wish_message: 'Selamat berbahagia untuk kedua mempelai. Semoga menjadi keluarga sakinah, mawaddah, warahmah serta dianugerahi keturunan yang shaleh dan shalehah.', rsvp_status: 'hadir', confirmed_pax: 2, rsvp_submitted_at: new Date(Date.now() - 3600000).toISOString() },
        { name: 'Rizky Kurniawan', wish_message: 'Happy wedding brother! Lancar sampai hari H ya.', rsvp_status: 'ragu', confirmed_pax: 1, rsvp_submitted_at: new Date(Date.now() - 7200000).toISOString() }
      ];
      if (countLabel) countLabel.textContent = `3 doa restu dari para tamu (Mode Simulasi)`;
      container.innerHTML = dummyWishes.map(w => this.renderWishCardHtml(w)).join('');
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    try {
      const client = window.supabaseClient;
      if (!client || !this.wedding?.id) return;

      const { data: wishes, error } = await client
        .from('guests')
        .select('id, name, wish_message, rsvp_status, confirmed_pax, rsvp_submitted_at, created_at')
        .eq('wedding_id', this.wedding.id)
        .not('wish_message', 'is', null)
        .order('rsvp_submitted_at', { ascending: false })
        .limit(30);

      if (error || !wishes || !wishes.length) {
        if (countLabel) countLabel.textContent = 'Jadilah yang pertama memberikan doa restu!';
        container.innerHTML = `
          <div class="wedding-card theme-card p-6 rounded-[10px] border border-stone-200/80 text-center text-xs text-[var(--text-secondary)]" style="background-color: var(--bg-card); color: var(--text-secondary);">
            Belum ada ucapan doa. Tuliskan ucapan dan doa restu terbaik Anda di formulir atas.
          </div>
        `;
        return;
      }

      if (countLabel) countLabel.textContent = `${wishes.length} doa restu dari para tamu`;

      container.innerHTML = wishes.map(w => this.renderWishCardHtml(w)).join('');
      if (window.lucide) window.lucide.createIcons();

    } catch (err) {
      console.warn('Load wishes err:', err);
    }
  }

  prependWishToWall(item) {
    const container = document.getElementById('wishes-list');
    if (!container) return;

    const emptyBox = container.querySelector('.text-stone-400');
    if (emptyBox) container.innerHTML = '';

    const newCard = document.createElement('div');
    newCard.innerHTML = this.renderWishCardHtml(item);
    container.prepend(newCard.firstElementChild);

    if (window.lucide) window.lucide.createIcons();
  }

  renderWishCardHtml(w) {
    const initials = (w.name || 'Tamu').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase() || '✨';
    const hadirBadge = w.rsvp_status === 'hadir'
      ? `<span class="text-[9px] px-2.5 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-700 border border-emerald-500/30">Hadir</span>`
      : (w.rsvp_status === 'ragu'
          ? `<span class="text-[9px] px-2.5 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-700 border border-amber-500/30">Ragu-ragu</span>`
          : `<span class="text-[9px] px-2.5 py-0.5 rounded-full font-bold bg-stone-500/20 text-[var(--text-secondary)] border border-stone-400/30">Berhalangan</span>`);

    return `
      <div class="wedding-card theme-card backdrop-blur-md p-4 rounded-[10px] border border-stone-200/90 shadow-2xs space-y-2 animate-in fade-in duration-300" style="background-color: var(--bg-card); color: var(--text-main);">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <div class="w-7 h-7 rounded-full text-white font-bold text-[10px] flex items-center justify-center font-serif" style="background-color: var(--accent-color, #b48342);">
              ${initials}
            </div>
            <span class="font-bold text-xs text-[var(--text-main)]">${escapeHtml(w.name)}</span>
          </div>
          ${hadirBadge}
        </div>
        <p class="text-xs text-[var(--text-secondary)] italic leading-relaxed pl-1">
          "${escapeHtml(w.wish_message)}"
        </p>
      </div>
    `;
  }

  /**
   * Layar Pemberitahuan (Error, Not Found, Unpublished)
   */
  showNotFoundNotice(msg) {
    this.renderNoticeScreen(
      'alert-circle',
      'Undangan Tidak Ditemukan',
      msg || 'Alamat tautan undangan yang Anda buka tidak terdaftar di sistem Timmy Studio (timmystudio.web.id).',
      'Kembali ke Beranda',
      '/'
    );
  }

  showUnpublishedNotice() {
    const groom = this.wedding?.groom_nickname || 'Mempelai';
    const bride = this.wedding?.bride_nickname || 'Mempelai';
    this.renderNoticeScreen(
      'clock',
      'Undangan Sedang Dalam Mode Draft',
      `Undangan pernikahan ${groom} & ${bride} belum dipublikasikan oleh kedua mempelai. Silakan hubungi pengantin untuk informasi lebih lanjut.`,
      'Buka Dashboard Pengantin',
      '/login.html'
    );
  }

  showErrorNotice(msg) {
    this.renderNoticeScreen(
      'shield-alert',
      'Terjadi Gangguan Akses',
      msg,
      'Muat Ulang Halaman',
      window.location.href
    );
  }

  renderNoticeScreen(icon, title, message, btnText, btnUrl) {
    const app = document.getElementById('invitation-app-container');
    if (!app) return;

    app.innerHTML = `
      <div class="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div class="w-16 h-16 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mb-2">
          <i data-lucide="${icon}" class="w-8 h-8"></i>
        </div>
        <h2 class="font-serif text-2xl font-bold text-slate-900">${title}</h2>
        <p class="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">${message}</p>
        <a 
          href="${btnUrl}" 
          class="mt-4 px-6 py-2.5 rounded-full bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors shadow-sm"
        >
          ${btnText}
        </a>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
  }
}

// Inisialisasi global
window.InvitationEngine = InvitationEngine;
window.invitationEngine = new InvitationEngine();
