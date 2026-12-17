(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});
  const MAX_PARTICLES = 180;

  function createEffectsManager() {
    return {
      particles: [],
      fadeAlpha: 0.75,
      fadeColor: "#041624",
      fadeDuration: 0.45,
      fadeTimer: 0.45
    };
  }

  function startTransition(fx, color, duration) {
    if (!fx) return;
    fx.fadeColor = color || "#041624";
    fx.fadeDuration = duration || 0.42;
    fx.fadeTimer = fx.fadeDuration;
    fx.fadeAlpha = 1.0;
  }

  function emitBurst(fx, x, y, count, options) {
    if (!fx) return;
    const opts = options || {};
    const color = opts.color || "#5eead4";
    const kind = opts.kind || "spark"; // "spark" | "bubble" | "confetti"
    const speedMin = opts.speedMin !== undefined ? opts.speedMin : 35;
    const speedMax = opts.speedMax !== undefined ? opts.speedMax : 135;
    const gravity = opts.gravity !== undefined ? opts.gravity : -20;
    const lifeMin = opts.lifeMin || 0.35;
    const lifeMax = opts.lifeMax || 0.85;
    const radiusMin = opts.radiusMin || 1.8;
    const radiusMax = opts.radiusMax || 4.2;

    for (let i = 0; i < count; i += 1) {
      if (fx.particles.length >= MAX_PARTICLES) {
        fx.particles.shift();
      }
      const angle =
        opts.angleCenter !== undefined
          ? opts.angleCenter + (Math.random() - 0.5) * (opts.angleSpread || Math.PI)
          : Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      fx.particles.push({
        x: x + (Math.random() - 0.5) * (opts.jitter || 6),
        y: y + (Math.random() - 0.5) * (opts.jitter || 6),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: gravity,
        radius: radiusMin + Math.random() * (radiusMax - radiusMin),
        life: 0,
        maxLife: lifeMin + Math.random() * (lifeMax - lifeMin),
        color: Array.isArray(color)
          ? color[i % color.length]
          : color,
        kind: kind,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 9
      });
    }
  }

  function emitCelebration(fx, isFinal) {
    if (!fx) return;
    const palette = isFinal
      ? ["#f6bd60", "#fef08a", "#5eead4", "#ffffff"]
      : ["#5eead4", "#99f6e4", "#d4a656", "#38bdf8"];

    emitBurst(fx, 440, 260, 26, {
      color: palette,
      kind: "confetti",
      speedMin: 80,
      speedMax: 240,
      gravity: 160,
      lifeMin: 0.9,
      lifeMax: 1.6,
      radiusMin: 3,
      radiusMax: 5.5
    });
    emitBurst(fx, 840, 260, 26, {
      color: palette,
      kind: "confetti",
      speedMin: 80,
      speedMax: 240,
      gravity: 160,
      lifeMin: 0.9,
      lifeMax: 1.6,
      radiusMin: 3,
      radiusMax: 5.5
    });
    emitBurst(fx, 640, 420, 20, {
      color: "#ccfbf1",
      kind: "bubble",
      angleCenter: -Math.PI / 2,
      angleSpread: Math.PI * 0.85,
      speedMin: 60,
      speedMax: 160,
      gravity: -65,
      lifeMin: 0.8,
      lifeMax: 1.4,
      radiusMin: 2.5,
      radiusMax: 6
    });
  }

  function updateEffects(fx, dt, freezeParticles) {
    if (!fx) return;

    if (fx.fadeTimer > 0) {
      fx.fadeTimer = Math.max(0, fx.fadeTimer - dt);
      fx.fadeAlpha = fx.fadeDuration > 0 ? fx.fadeTimer / fx.fadeDuration : 0;
    } else {
      fx.fadeAlpha = 0;
    }

    if (freezeParticles) return;

    for (let i = fx.particles.length - 1; i >= 0; i -= 1) {
      const p = fx.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        fx.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.vx *= 1 - Math.min(0.4, dt * 1.4);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.rotSpeed * dt;
    }
  }

  function renderParticles(ctx, fx) {
    if (!fx || fx.particles.length === 0) return;

    ctx.save();
    for (let i = 0; i < fx.particles.length; i += 1) {
      const p = fx.particles[i];
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = alpha;

      if (p.kind === "bubble") {
        ctx.strokeStyle = p.color;
        ctx.fillStyle = "rgba(153, 246, 228, 0.2)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === "confetti") {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.radius, -p.radius * 0.55, p.radius * 2, p.radius * 1.1);
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function renderTransition(ctx, fx, width, height) {
    if (!fx || fx.fadeAlpha <= 0.005) return;

    ctx.save();
    const eased = fx.fadeAlpha * fx.fadeAlpha;
    ctx.globalAlpha = Math.min(1, eased);
    ctx.fillStyle = fx.fadeColor;
    ctx.fillRect(0, 0, width, height);

    // Subtle underwater sonar ring during screen transition
    const ringRadius = (1 - fx.fadeAlpha) * 640 + 60;
    ctx.globalAlpha = eased * 0.35;
    ctx.strokeStyle = "#5eead4";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, ringRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  GM.Effects = {
    create: createEffectsManager,
    startTransition: startTransition,
    emitBurst: emitBurst,
    emitCelebration: emitCelebration,
    update: updateEffects,
    renderParticles: renderParticles,
    renderTransition: renderTransition
  };
})(window);
