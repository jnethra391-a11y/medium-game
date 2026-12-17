(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  const DEFAULT_ENV = {
    waterTop: "#0a3347",
    waterMid: "#0b465c",
    waterDeep: "#041a29",
    rayColor: "rgba(116, 232, 224, 0.13)",
    causticAlpha: 0.14,
    fogAlpha: 0.08,
    particleColor: "rgba(165, 243, 252, 0.65)",
    biolumColor: "#5eead4",
    currentSpeed: 1.0
  };

  /**
   * Static platform and hull geometry inside the 1280x720 canvas.
   * Exposed so gameplay collision phases can query exact bounding boxes.
   */
  const PLATFORMS = Object.freeze([
    { id: "main-deck", x: 96, y: 604, width: 1088, height: 116, kind: "deck" },
    { id: "port-mid-deck", x: 150, y: 468, width: 224, height: 22, kind: "wooden" },
    { id: "starboard-mid-deck", x: 906, y: 468, width: 224, height: 22, kind: "wooden" },
    { id: "center-rigging-bridge", x: 500, y: 382, width: 280, height: 22, kind: "suspended" },
    { id: "port-upper-beam", x: 245, y: 266, width: 174, height: 18, kind: "beam" },
    { id: "starboard-upper-beam", x: 861, y: 266, width: 174, height: 18, kind: "beam" }
  ]);

  const WALL_BOUNDS = Object.freeze([
    { id: "port-hull-wall", x: 0, y: 88, width: 96, height: 632 },
    { id: "starboard-hull-wall", x: 1184, y: 112, width: 96, height: 608 }
  ]);

  const SOLID_OBJECTS = Object.freeze([
    { id: "port-barrels", x: 260, y: 552, width: 74, height: 52, kind: "barrel" },
    { id: "starboard-barrels-crates", x: 1020, y: 554, width: 84, height: 50, kind: "crate" }
  ]);

  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function createEnvironment(width, height) {
    const rand = seededRandom(1707);

    const bubbleOrigins = [148, 290, 445, 640, 835, 990, 1130];
    const bubbles = [];
    for (let i = 0; i < 48; i += 1) {
      const originX = bubbleOrigins[i % bubbleOrigins.length] + (rand() - 0.5) * 34;
      bubbles.push({
        baseX: originX,
        x: originX,
        y: 80 + rand() * (height - 130),
        radius: 2.2 + rand() * 5.8,
        speed: 24 + rand() * 44,
        wobbleAmp: 4 + rand() * 10,
        wobbleFreq: 1.2 + rand() * 1.8,
        phase: rand() * Math.PI * 2,
        alpha: 0.25 + rand() * 0.45
      });
    }

    const particles = [];
    for (let i = 0; i < 72; i += 1) {
      particles.push({
        x: 20 + rand() * (width - 40),
        y: 20 + rand() * (height - 40),
        radius: 1 + rand() * 2.4,
        vx: (rand() - 0.35) * 14,
        vy: -5 - rand() * 11,
        phase: rand() * Math.PI * 2,
        alpha: 0.2 + rand() * 0.55
      });
    }

    const kelpClusters = [
      { x: 114, baseY: 604, blades: 4, maxH: 108, phase: 0.4 },
      { x: 392, baseY: 604, blades: 3, maxH: 74, phase: 1.7 },
      { x: 886, baseY: 604, blades: 3, maxH: 78, phase: 2.5 },
      { x: 1162, baseY: 604, blades: 4, maxH: 114, phase: 0.9 }
    ];

    return {
      width: width,
      height: height,
      elapsed: 0,
      bubbles: bubbles,
      particles: particles,
      kelpClusters: kelpClusters,
      staticCache: null,
      cachedKey: ""
    };
  }

  function resolveEnvConfig(level) {
    if (!level || !level.environment) {
      return DEFAULT_ENV;
    }
    return Object.assign({}, DEFAULT_ENV, level.environment);
  }

  function updateEnvironment(env, dt, level) {
    const cfg = resolveEnvConfig(level);
    const speedScale = cfg.currentSpeed || 1.0;
    env.elapsed += dt;

    for (let i = 0; i < env.bubbles.length; i += 1) {
      const b = env.bubbles[i];
      b.y -= b.speed * speedScale * dt;
      b.x =
        b.baseX +
        Math.sin(env.elapsed * b.wobbleFreq + b.phase) * b.wobbleAmp;

      if (b.y < 18) {
        b.y = env.height - 96 - (i % 5) * 8;
      }
    }

    for (let i = 0; i < env.particles.length; i += 1) {
      const p = env.particles[i];
      p.x += (p.vx * speedScale + Math.sin(env.elapsed * 0.7 + p.phase) * 6) * dt;
      p.y += p.vy * (0.7 + 0.3 * speedScale) * dt;

      if (p.x < 10) p.x = env.width - 12;
      if (p.x > env.width - 10) p.x = 12;
      if (p.y < 10) p.y = env.height - 14;
      if (p.y > env.height - 10) p.y = 14;
    }
  }

  function drawStaticWaterAndSilhouettes(ctx, env, cfg) {
    const w = env.width;
    const h = env.height;

    const waterGrad = ctx.createLinearGradient(0, 0, 0, h);
    waterGrad.addColorStop(0, cfg.waterTop);
    waterGrad.addColorStop(0.45, cfg.waterMid);
    waterGrad.addColorStop(1, cfg.waterDeep);
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, 0, w, h);

    // Distant sunken sea floor & silhouette ship ribs in background
    ctx.save();
    ctx.fillStyle = "rgba(3, 18, 28, 0.55)";
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, 520);
    ctx.quadraticCurveTo(180, 480, 360, 535);
    ctx.quadraticCurveTo(640, 505, 920, 540);
    ctx.quadraticCurveTo(1110, 490, w, 525);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Distant background mast silhouettes
    ctx.strokeStyle = "rgba(6, 28, 42, 0.45)";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(430, 550);
    ctx.lineTo(448, 95);
    ctx.moveTo(855, 550);
    ctx.lineTo(836, 120);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(355, 195);
    ctx.lineTo(525, 210);
    ctx.moveTo(765, 220);
    ctx.lineTo(920, 205);
    ctx.stroke();
    ctx.restore();
  }

  function drawAnimatedLighting(ctx, env, cfg) {
    const w = env.width;
    const h = env.height;

    // Volumetric underwater blue-green sunbeams
    ctx.save();
    const rays = [
      { x: 180, topW: 70, botW: 210, offset: 0.0 },
      { x: 430, topW: 95, botW: 265, offset: 1.3 },
      { x: 720, topW: 85, botW: 245, offset: 2.4 },
      { x: 990, topW: 75, botW: 215, offset: 3.6 }
    ];
    for (let i = 0; i < rays.length; i += 1) {
      const r = rays[i];
      const sway = Math.sin(env.elapsed * 0.55 + r.offset) * 26;
      const pulse = 0.78 + 0.22 * Math.sin(env.elapsed * 0.9 + r.offset);
      const grad = ctx.createLinearGradient(r.x, 0, r.x + 110, h * 0.85);
      grad.addColorStop(0, cfg.rayColor);
      grad.addColorStop(1, "rgba(10, 50, 70, 0)");

      ctx.globalAlpha = pulse;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(r.x - r.topW * 0.5 + sway * 0.3, 0);
      ctx.lineTo(r.x + r.topW * 0.5 + sway * 0.3, 0);
      ctx.lineTo(r.x + r.botW * 0.5 + 130 + sway, h * 0.88);
      ctx.lineTo(r.x - r.botW * 0.5 + 70 + sway, h * 0.88);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Subtle caustic water shimmer near top
    ctx.save();
    ctx.strokeStyle = `rgba(145, 245, 236, ${cfg.causticAlpha})`;
    ctx.lineWidth = 2;
    for (let band = 0; band < 3; band += 1) {
      const baseY = 34 + band * 26;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 28) {
        const y =
          baseY +
          Math.sin(x * 0.02 + env.elapsed * 1.4 + band * 1.6) * 5 +
          Math.cos(x * 0.011 - env.elapsed * 0.9) * 3;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWoodenPlankBlock(ctx, x, y, width, height, options) {
    const opts = options || {};
    const baseColor = opts.baseColor || "#462f20";
    const darkColor = opts.darkColor || "#2d1d13";
    const highlight = opts.highlight || "#63432d";

    ctx.save();
    // Base timber
    const grad = ctx.createLinearGradient(x, y, x, y + height);
    grad.addColorStop(0, highlight);
    grad.addColorStop(0.25, baseColor);
    grad.addColorStop(1, darkColor);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, width, height);

    // Plank seams
    ctx.strokeStyle = "rgba(15, 9, 5, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, width, height);

    const plankSpan = 48;
    for (let px = x + plankSpan; px < x + width - 6; px += plankSpan) {
      ctx.beginPath();
      ctx.moveTo(px, y + 2);
      ctx.lineTo(px, y + height - 2);
      ctx.stroke();

      // Iron nail heads
      ctx.fillStyle = "rgba(24, 34, 42, 0.85)";
      ctx.beginPath();
      ctx.arc(px - 6, y + 6, 1.8, 0, Math.PI * 2);
      ctx.arc(px - 6, y + height - 6, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle underwater algae sheen along top edge
    ctx.fillStyle = "rgba(56, 150, 134, 0.22)";
    ctx.fillRect(x + 2, y, width - 4, Math.min(5, height * 0.25));
    ctx.restore();
  }

  function drawDamagedShipWalls(ctx, env, cfg) {
    // Upper broken deck beams / tattered rigging canopy framing top edges
    ctx.save();
    ctx.fillStyle = "#261810";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(360, 0);
    ctx.lineTo(310, 44);
    ctx.lineTo(250, 32);
    ctx.lineTo(195, 68);
    ctx.lineTo(118, 52);
    ctx.lineTo(96, 118);
    ctx.lineTo(0, 118);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(env.width, 0);
    ctx.lineTo(910, 0);
    ctx.lineTo(962, 46);
    ctx.lineTo(1032, 28);
    ctx.lineTo(1088, 72);
    ctx.lineTo(1164, 58);
    ctx.lineTo(1184, 126);
    ctx.lineTo(env.width, 126);
    ctx.closePath();
    ctx.fill();

    // Left damaged hull wall (port quarterdeck)
    const leftGrad = ctx.createLinearGradient(0, 88, 100, 88);
    leftGrad.addColorStop(0, "#1f130c");
    leftGrad.addColorStop(0.75, "#3a2518");
    leftGrad.addColorStop(1, "#4d3221");
    ctx.fillStyle = leftGrad;
    ctx.beginPath();
    ctx.moveTo(0, 96);
    ctx.lineTo(96, 86);
    ctx.lineTo(106, 148);
    ctx.lineTo(84, 178);
    ctx.lineTo(96, 224);
    ctx.lineTo(96, 610);
    ctx.lineTo(0, 610);
    ctx.closePath();
    ctx.fill();

    // Right damaged hull wall (starboard bow)
    const rightGrad = ctx.createLinearGradient(1180, 112, 1280, 112);
    rightGrad.addColorStop(0, "#4d3221");
    rightGrad.addColorStop(0.25, "#3a2518");
    rightGrad.addColorStop(1, "#1f130c");
    ctx.fillStyle = rightGrad;
    ctx.beginPath();
    ctx.moveTo(1280, 110);
    ctx.lineTo(1184, 116);
    ctx.lineTo(1172, 166);
    ctx.lineTo(1196, 206);
    ctx.lineTo(1184, 248);
    ctx.lineTo(1184, 610);
    ctx.lineTo(1280, 610);
    ctx.closePath();
    ctx.fill();

    // Horizontal plank seams & curved hull ribs on both walls
    ctx.strokeStyle = "rgba(14, 8, 4, 0.65)";
    ctx.lineWidth = 2;
    for (let y = 140; y < 600; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(96, y);
      ctx.moveTo(1184, y);
      ctx.lineTo(1280, y);
      ctx.stroke();
    }

    // Splintered breach & glowing portholes
    const portholes = [
      { x: 48, y: 270, r: 22 },
      { x: 48, y: 405, r: 22 },
      { x: 1232, y: 285, r: 22 },
      { x: 1232, y: 415, r: 22 }
    ];
    for (let i = 0; i < portholes.length; i += 1) {
      const ph = portholes[i];
      ctx.fillStyle = "#1d2b36";
      ctx.beginPath();
      ctx.arc(ph.x, ph.y, ph.r + 6, 0, Math.PI * 2);
      ctx.fill();

      const glow = ctx.createRadialGradient(ph.x, ph.y, 2, ph.x, ph.y, ph.r);
      glow.addColorStop(0, cfg.biolumColor);
      glow.addColorStop(1, "#0b3d4f");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(ph.x, ph.y, ph.r, 0, Math.PI * 2);
      ctx.fill();

      // Brass rim & rivets
      ctx.strokeStyle = "#8a6d3b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ph.x, ph.y, ph.r + 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Center broken ship hull arch/ribs behind playfield
    ctx.strokeStyle = "rgba(38, 24, 15, 0.72)";
    ctx.lineWidth = 14;
    for (let rx = 280; rx <= 1000; rx += 180) {
      ctx.beginPath();
      ctx.moveTo(rx, 604);
      ctx.quadraticCurveTo(rx + (rx < 640 ? -24 : 24), 340, rx, 92);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawTatteredSail(ctx, env) {
    ctx.save();
    const sailSway = Math.sin(env.elapsed * 1.1) * 10;
    ctx.fillStyle = "rgba(180, 198, 196, 0.22)";
    ctx.beginPath();
    ctx.moveTo(520, 0);
    ctx.lineTo(760, 0);
    ctx.quadraticCurveTo(735 + sailSway, 72, 705 + sailSway, 114);
    ctx.lineTo(665 + sailSway * 0.8, 86);
    ctx.lineTo(622 + sailSway, 126);
    ctx.lineTo(575 + sailSway * 0.7, 88);
    ctx.quadraticCurveTo(540 + sailSway * 0.4, 108, 520, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawMainDeck(ctx, env) {
    const deckY = 604;
    const deckH = env.height - deckY;

    // Deck top bevel / planking
    drawWoodenPlankBlock(ctx, 0, deckY, env.width, deckH, {
      baseColor: "#422b1d",
      darkColor: "#1d110a",
      highlight: "#5e3e29"
    });

    // Deck perspective plank seams
    ctx.save();
    ctx.strokeStyle = "rgba(18, 10, 5, 0.55)";
    ctx.lineWidth = 2;
    for (let x = 96; x <= env.width - 96; x += 68) {
      ctx.beginPath();
      ctx.moveTo(x, deckY);
      ctx.lineTo(x + (x - env.width / 2) * 0.14, env.height);
      ctx.stroke();
    }

    // Broken railing posts along deck back edge
    ctx.fillStyle = "#362216";
    for (let px = 140; px <= 1140; px += 125) {
      if (px > 540 && px < 740) continue; // Center gap
      const postH = 28 + ((px * 7) % 10);
      ctx.fillRect(px - 6, deckY - postH, 12, postH);
      ctx.strokeStyle = "#1c1008";
      ctx.strokeRect(px - 6, deckY - postH, 12, postH);
    }
    ctx.restore();
  }

  function drawPlatformsAndSupports(ctx) {
    // Support timber brackets under port & starboard mid-decks
    ctx.save();
    ctx.strokeStyle = "#2b1b11";
    ctx.lineWidth = 10;
    ctx.beginPath();
    // Port support posts
    ctx.moveTo(176, 490);
    ctx.lineTo(176, 604);
    ctx.moveTo(346, 490);
    ctx.lineTo(346, 604);
    ctx.moveTo(176, 535);
    ctx.lineTo(222, 490);
    // Starboard support posts
    ctx.moveTo(934, 490);
    ctx.lineTo(934, 604);
    ctx.moveTo(1104, 490);
    ctx.lineTo(1104, 604);
    ctx.moveTo(1104, 535);
    ctx.lineTo(1058, 490);
    ctx.stroke();
    ctx.restore();

    // Draw elevated wooden platforms
    for (let i = 1; i < PLATFORMS.length; i += 1) {
      const plat = PLATFORMS[i];
      drawWoodenPlankBlock(ctx, plat.x, plat.y, plat.width, plat.height, {
        baseColor: "#4f3422",
        darkColor: "#2c1c12",
        highlight: "#724c33"
      });
    }
  }

  function drawChain(ctx, x1, y1, x2, y2, linkSize) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(2, Math.floor(dist / linkSize));

    ctx.save();
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const lx = x1 + dx * t;
      const ly = y1 + dy * t;
      ctx.strokeStyle = i % 2 === 0 ? "#5a6872" : "#3a454d";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(
        lx,
        ly,
        i % 2 === 0 ? linkSize * 0.42 : linkSize * 0.28,
        linkSize * 0.56,
        Math.atan2(dy, dx) + Math.PI / 2,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRopesAndChains(ctx, env) {
    const sway = Math.sin(env.elapsed * 1.15) * 6;

    // Suspension chains holding the center rigging bridge
    drawChain(ctx, 518, 0, 518 + sway * 0.4, 382, 12);
    drawChain(ctx, 762, 0, 762 + sway * 0.4, 382, 12);

    // Decorative anchor chain near starboard hull
    drawChain(ctx, 1148, 126, 1126 + sway * 0.3, 560, 13);

    // Draped underwater rigging ropes
    ctx.save();
    ctx.strokeStyle = "#8c7250";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";

    const ropes = [
      { x1: 96, y1: 118, cx: 210, cy: 195 + sway, x2: 325, y2: 266 },
      { x1: 410, y1: 266, cx: 465, cy: 332 + sway, x2: 505, y2: 382 },
      { x1: 775, y1: 382, cx: 825, cy: 330 - sway, x2: 870, y2: 266 },
      { x1: 955, y1: 266, cx: 1075, cy: 195 + sway, x2: 1184, y2: 126 },
      { x1: 96, y1: 350, cx: 132, cy: 412 + sway * 0.5, x2: 168, y2: 468 },
      { x1: 1112, y1: 468, cx: 1148, cy: 405 - sway * 0.5, x2: 1184, y2: 345 }
    ];

    for (let i = 0; i < ropes.length; i += 1) {
      const r = ropes[i];
      ctx.beginPath();
      ctx.moveTo(r.x1, r.y1);
      ctx.quadraticCurveTo(r.cx, r.cy, r.x2, r.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBarrel(ctx, x, y, w, h, angle) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    if (angle) ctx.rotate(angle);

    const hw = w / 2;
    const hh = h / 2;

    // Bulged wooden barrel body
    ctx.fillStyle = "#593822";
    ctx.beginPath();
    ctx.moveTo(-hw + 3, -hh);
    ctx.quadraticCurveTo(0, -hh - 3, hw - 3, -hh);
    ctx.quadraticCurveTo(hw + 5, 0, hw - 3, hh);
    ctx.quadraticCurveTo(0, hh + 3, -hw + 3, hh);
    ctx.quadraticCurveTo(-hw - 5, 0, -hw + 3, -hh);
    ctx.closePath();
    ctx.fill();

    // Vertical stave lines
    ctx.strokeStyle = "rgba(25, 14, 7, 0.6)";
    ctx.lineWidth = 1.5;
    for (let sx = -hw + 9; sx <= hw - 9; sx += 9) {
      ctx.beginPath();
      ctx.moveTo(sx, -hh + 1);
      ctx.quadraticCurveTo(sx * 1.15, 0, sx, hh - 1);
      ctx.stroke();
    }

    // Iron hoops
    ctx.strokeStyle = "#323d45";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-hw + 1, -hh + 9);
    ctx.lineTo(hw - 1, -hh + 9);
    ctx.moveTo(-hw + 1, hh - 9);
    ctx.lineTo(hw - 1, hh - 9);
    ctx.stroke();

    ctx.restore();
  }

  function drawCrate(ctx, x, y, size) {
    ctx.save();
    drawWoodenPlankBlock(ctx, x, y, size, size, {
      baseColor: "#543722",
      darkColor: "#332013",
      highlight: "#6f492e"
    });
    ctx.strokeStyle = "#2b1a0f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 4);
    ctx.lineTo(x + size - 4, y + size - 4);
    ctx.stroke();
    ctx.restore();
  }

  function drawShipWheel(ctx, cx, cy, radius) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.18);

    // Outer wooden ring
    ctx.strokeStyle = "#5c3b24";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Spokes & handles (leave one missing spoke for weathered shipwreck look)
    ctx.strokeStyle = "#472c1a";
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i += 1) {
      if (i === 5) continue;
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (radius + 9), Math.sin(a) * (radius + 9));
      ctx.stroke();
    }

    // Brass center hub
    ctx.fillStyle = "#9c7b40";
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSunkenAnchor(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.28);
    ctx.strokeStyle = "#485661";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";

    // Shank & stock
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(0, 28);
    ctx.moveTo(-14, -22);
    ctx.lineTo(14, -22);
    ctx.stroke();

    // Curved flukes
    ctx.beginPath();
    ctx.arc(0, 12, 22, 0.25 * Math.PI, 0.75 * Math.PI);
    ctx.stroke();

    // Top ring
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, -40, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawLantern(ctx, x, y, glowColor, elapsed, phase) {
    const flicker = 0.75 + 0.25 * Math.sin(elapsed * 2.6 + phase);
    ctx.save();

    // Ambient underwater glow
    const grad = ctx.createRadialGradient(x, y + 10, 4, x, y + 10, 56);
    grad.addColorStop(0, glowColor);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.globalAlpha = 0.38 * flicker;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y + 10, 56, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    // Lantern housing
    ctx.fillStyle = "#243038";
    ctx.fillRect(x - 8, y, 16, 4);
    ctx.fillStyle = glowColor;
    ctx.globalAlpha = 0.85 * flicker;
    ctx.fillRect(x - 6, y + 4, 12, 14);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#1c252c";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 6, y + 4, 12, 14);
    ctx.restore();
  }

  function drawKelpAndCoral(ctx, env, cfg) {
    ctx.save();
    for (let c = 0; c < env.kelpClusters.length; c += 1) {
      const cluster = env.kelpClusters[c];
      for (let b = 0; b < cluster.blades; b += 1) {
        const bx = cluster.x + (b - cluster.blades / 2) * 9;
        const h = cluster.maxH * (0.65 + (b % 3) * 0.16);
        const sway = Math.sin(env.elapsed * 1.4 + cluster.phase + b * 0.7) * 14;

        ctx.strokeStyle = b % 2 === 0 ? "#16695c" : "#1e8270";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(bx, cluster.baseY);
        ctx.bezierCurveTo(
          bx + sway * 0.4,
          cluster.baseY - h * 0.35,
          bx - sway * 0.5,
          cluster.baseY - h * 0.7,
          bx + sway,
          cluster.baseY - h
        );
        ctx.stroke();
      }
    }

    // Small coral accents near hull edges
    const corals = [
      { x: 135, y: 604, color: "#cc6b5a", r: 10 },
      { x: 150, y: 604, color: "#d9896c", r: 7 },
      { x: 1138, y: 604, color: "#4fb3a5", r: 9 },
      { x: 938, y: 468, color: cfg.biolumColor, r: 6 }
    ];
    for (let i = 0; i < corals.length; i += 1) {
      const cr = corals[i];
      ctx.fillStyle = cr.color;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, cr.r, Math.PI, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStaticDecorations(ctx, cfg) {
    // Ship's wheel mounted on port deck post
    drawShipWheel(ctx, 205, 558, 34);

    // Barrels & supply crates on main deck and platforms
    drawBarrel(ctx, 260, 552, 36, 52, 0);
    drawBarrel(ctx, 300, 560, 34, 46, 0.22);
    drawCrate(ctx, 204, 424, 44);
    drawBarrel(ctx, 1020, 554, 36, 50, 0);
    drawCrate(ctx, 1062, 562, 42);
    drawBarrel(ctx, 976, 422, 32, 46, -0.06);

    // Sunken anchor near starboard hull
    drawSunkenAnchor(ctx, 1126, 564);

    // Small coral accents near hull edges
    const corals = [
      { x: 135, y: 604, color: "#cc6b5a", r: 10 },
      { x: 150, y: 604, color: "#d9896c", r: 7 },
      { x: 1138, y: 604, color: "#4fb3a5", r: 9 },
      { x: 938, y: 468, color: cfg.biolumColor, r: 6 }
    ];
    ctx.save();
    for (let i = 0; i < corals.length; i += 1) {
      const cr = corals[i];
      ctx.fillStyle = cr.color;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, cr.r, Math.PI, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAnimatedFloraAndLanterns(ctx, env, cfg) {
    // Bioluminescent ship lanterns
    drawLantern(ctx, 168, 492, cfg.biolumColor, env.elapsed, 0.2);
    drawLantern(ctx, 1112, 492, cfg.biolumColor, env.elapsed, 1.9);
    drawLantern(ctx, 640, 404, cfg.biolumColor, env.elapsed, 3.1);

    // Swaying kelp blades
    ctx.save();
    for (let c = 0; c < env.kelpClusters.length; c += 1) {
      const cluster = env.kelpClusters[c];
      for (let b = 0; b < cluster.blades; b += 1) {
        const bx = cluster.x + (b - cluster.blades / 2) * 9;
        const h = cluster.maxH * (0.65 + (b % 3) * 0.16);
        const sway = Math.sin(env.elapsed * 1.4 + cluster.phase + b * 0.7) * 14;

        ctx.strokeStyle = b % 2 === 0 ? "#16695c" : "#1e8270";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(bx, cluster.baseY);
        ctx.bezierCurveTo(
          bx + sway * 0.4,
          cluster.baseY - h * 0.35,
          bx - sway * 0.5,
          cluster.baseY - h * 0.7,
          bx + sway,
          cluster.baseY - h
        );
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawBubblesAndParticles(ctx, env, cfg) {
    ctx.save();

    // Floating marine particles
    ctx.fillStyle = cfg.particleColor;
    for (let i = 0; i < env.particles.length; i += 1) {
      const p = env.particles[i];
      ctx.globalAlpha = p.alpha * (0.7 + 0.3 * Math.sin(env.elapsed * 2 + p.phase));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rising bubbles
    for (let i = 0; i < env.bubbles.length; i += 1) {
      const b = env.bubbles[i];
      ctx.globalAlpha = b.alpha;
      ctx.strokeStyle = "rgba(198, 250, 255, 0.9)";
      ctx.lineWidth = 1.25;
      ctx.fillStyle = "rgba(120, 232, 240, 0.14)";
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Specular highlight dot
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
      ctx.beginPath();
      ctx.arc(
        b.x - b.radius * 0.35,
        b.y - b.radius * 0.35,
        Math.max(0.8, b.radius * 0.22),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Subtle atmospheric underwater haze overlay
    if (cfg.fogAlpha > 0) {
      ctx.globalAlpha = cfg.fogAlpha;
      ctx.fillStyle = cfg.waterMid;
      ctx.fillRect(0, 0, env.width, env.height);
    }

    ctx.restore();
  }

  function drawTwinDeckZones(ctx, cfg) {
    ctx.save();

    // Subtle divider beam separating Upper Deck & Lower Deck areas
    ctx.strokeStyle = "rgba(155, 114, 207, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(110, 422);
    ctx.lineTo(1170, 422);
    ctx.stroke();
    ctx.setLineDash([]);

    // Upper Deck plaque
    GM.Renderer.drawRoundedRect(ctx, 116, 294, 168, 22, 5, {
      fill: "rgba(12, 24, 42, 0.8)",
      stroke: cfg.biolumColor,
      lineWidth: 1.1
    });
    GM.Renderer.drawText(ctx, "UPPER DECK • METRONOME 1", 200, 309, {
      font: "700 9.5px system-ui, sans-serif",
      color: "#d8f3f8",
      align: "center"
    });

    // Lower Deck plaque
    GM.Renderer.drawRoundedRect(ctx, 116, 514, 168, 22, 5, {
      fill: "rgba(12, 24, 42, 0.8)",
      stroke: cfg.biolumColor,
      lineWidth: 1.1
    });
    GM.Renderer.drawText(ctx, "LOWER DECK • METRONOME 2", 200, 529, {
      font: "700 9.5px system-ui, sans-serif",
      color: "#d8f3f8",
      align: "center"
    });

    ctx.restore();
  }

  function ensureStaticCache(env, level, cfg) {
    const key = `${level ? level.id : 0}:${env.width}x${env.height}:${Boolean(level && level.twinDecks)}`;
    if (env.staticCache && env.cachedKey === key) {
      return env.staticCache;
    }

    if (typeof document !== "undefined" && typeof document.createElement === "function") {
      if (!env.staticCache) {
        env.staticCache = document.createElement("canvas");
      }
      env.staticCache.width = env.width;
      env.staticCache.height = env.height;
      const cacheCtx = env.staticCache.getContext("2d");
      if (cacheCtx) {
        drawStaticWaterAndSilhouettes(cacheCtx, env, cfg);
        drawDamagedShipWalls(cacheCtx, env, cfg);
        drawMainDeck(cacheCtx, env);
        drawPlatformsAndSupports(cacheCtx);
        drawStaticDecorations(cacheCtx, cfg);
        if (level && level.twinDecks) {
          drawTwinDeckZones(cacheCtx, cfg);
        }
        env.cachedKey = key;
        return env.staticCache;
      }
    }
    return null;
  }

  function renderEnvironment(ctx, env, level) {
    const cfg = resolveEnvConfig(level);
    const cached = ensureStaticCache(env, level, cfg);
    if (cached) {
      ctx.drawImage(cached, 0, 0, env.width, env.height);
    } else {
      drawStaticWaterAndSilhouettes(ctx, env, cfg);
      drawDamagedShipWalls(ctx, env, cfg);
      drawMainDeck(ctx, env);
      drawPlatformsAndSupports(ctx);
      drawStaticDecorations(ctx, cfg);
      if (level && level.twinDecks) {
        drawTwinDeckZones(ctx, cfg);
      }
    }

    drawAnimatedLighting(ctx, env, cfg);
    drawTatteredSail(ctx, env);
    drawRopesAndChains(ctx, env);
    drawAnimatedFloraAndLanterns(ctx, env, cfg);
    drawBubblesAndParticles(ctx, env, cfg);
  }

  GM.Environment = {
    create: createEnvironment,
    update: updateEnvironment,
    render: renderEnvironment,
    getPlatforms: () => PLATFORMS,
    getWallBounds: () => WALL_BOUNDS,
    getSolidObjects: () => SOLID_OBJECTS
  };
})(window);
