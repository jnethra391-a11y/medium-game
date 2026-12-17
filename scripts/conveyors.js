(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  const ACTIVATIONS_PER_REVERSAL = 3;

  function createConveyorSystem(level) {
    const defs = (level && Array.isArray(level.conveyors)) ? level.conveyors : [];

    const conveyors = defs.map((def, idx) => ({
      id: def.id || `conv-${idx + 1}`,
      x: def.x,
      y: def.y,
      width: def.width,
      height: def.height || 14,
      direction: def.direction >= 0 ? 1 : -1,
      speed: def.speed || 80,
      beltOffset: 0,
      rollerAngle: 0,
      flipAnim: 0
    }));

    const firstConv = conveyors[0];
    const leverX = firstConv ? Math.max(118, firstConv.x - 38) : 344;
    const leverY = 554;

    return {
      enabled: conveyors.length > 0,
      conveyors: conveyors,
      activationCount: 0,
      totalActivations: 0,
      reversalCount: 0,
      warningActive: false,
      reversalAnim: 0,
      leverSide: 1,
      leverAngle: 0.42,
      leverHovered: false,
      leverRect: { x: leverX - 18, y: leverY - 6, width: 36, height: 56 },
      elapsed: 0
    };
  }

  /**
   * Triggers one mechanism activation.
   * Warnings activate on the 2nd activation; all adjacent conveyors reverse
   * on the 3rd activation and reset the activation counter back to 0.
   */
  function activateMechanism(system, audio, effects) {
    if (!system || !system.enabled) return false;

    system.activationCount += 1;
    system.totalActivations += 1;
    system.leverSide *= -1;

    if (system.activationCount >= ACTIVATIONS_PER_REVERSAL) {
      // Reverse all adjacent conveyor directions and reset counter cleanly
      for (let i = 0; i < system.conveyors.length; i += 1) {
        const conv = system.conveyors[i];
        conv.direction *= -1;
        conv.flipAnim = 1.0;
        if (effects && GM.Effects) {
          GM.Effects.emitBurst(effects, conv.x + conv.width / 2, conv.y + 4, 8, {
            color: ["#5eead4", "#fbbf24"],
            kind: "spark",
            speedMin: 40,
            speedMax: 120,
            gravity: -30,
            lifeMin: 0.35,
            lifeMax: 0.7
          });
        }
      }
      system.activationCount = 0;
      system.warningActive = false;
      system.reversalCount += 1;
      system.reversalAnim = 1.0;

      if (audio) {
        audio.playConveyorReverse();
      }
      return true;
    }

    system.warningActive = system.activationCount === ACTIVATIONS_PER_REVERSAL - 1;
    if (audio) {
      audio.playMechanismActivate(system.warningActive);
    }
    return false;
  }

  function updateConveyors(system, input, dt, audio, resources, effects) {
    if (!system || !system.enabled) return { activated: false, reversed: false };

    system.elapsed += dt;

    // Smooth lever throw animation
    const targetAngle = system.leverSide * 0.42;
    system.leverAngle += (targetAngle - system.leverAngle) * Math.min(1, dt * 14);

    if (system.reversalAnim > 0) {
      system.reversalAnim = Math.max(0, system.reversalAnim - dt * 1.45);
    }

    // Keyboard activation (Space or F) & clickable deck winch lever (gated by resources)
    const pointer = input.getPointer();
    system.leverHovered =
      pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, system.leverRect);

    let activated = false;
    let reversed = false;
    if (
      input.wasKeyPressed("Space") ||
      input.wasKeyPressed("KeyF") ||
      (system.leverHovered && pointer.justPressed)
    ) {
      if (!resources || GM.Resources.tryConsume(resources, undefined, audio)) {
        reversed = activateMechanism(system, audio, effects);
        activated = true;
      }
    }

    for (let i = 0; i < system.conveyors.length; i += 1) {
      const conv = system.conveyors[i];
      if (conv.flipAnim > 0) {
        conv.flipAnim = Math.max(0, conv.flipAnim - dt * 2.4);
      }

      const spinBoost = conv.flipAnim > 0 ? 1 + conv.flipAnim * 2.5 : 1;
      conv.beltOffset =
        (conv.beltOffset + conv.direction * conv.speed * spinBoost * dt) % 28;
      conv.rollerAngle +=
        ((conv.direction * conv.speed * spinBoost) / Math.max(6, conv.height * 0.5)) * dt;
    }

    return { activated: activated, reversed: reversed };
  }

  /**
   * Computes horizontal conveyor push velocity (px/s) if player is standing
   * on top of an active conveyor platform.
   */
  function getSurfaceVelocityForPlayer(system, player) {
    if (!system || !system.enabled || !player || !player.grounded) {
      return 0;
    }

    const footY = player.y + player.height;
    const playerBox = {
      x: player.x + 6,
      y: footY - 4,
      width: Math.max(8, player.width - 12),
      height: 10
    };

    for (let i = 0; i < system.conveyors.length; i += 1) {
      const conv = system.conveyors[i];
      if (GM.Collision.rectsOverlap(playerBox, conv)) {
        return conv.direction * conv.speed;
      }
    }
    return 0;
  }

  function drawRoller(ctx, cx, cy, radius, angle, rimColor) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = "#2b3842";
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#8a6d3b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-radius + 1, 0);
    ctx.lineTo(radius - 1, 0);
    ctx.moveTo(0, -radius + 1);
    ctx.lineTo(0, radius - 1);
    ctx.stroke();
    ctx.restore();
  }

  function drawDirectionArrow(ctx, cx, cy, dir, scaleX, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(dir * scaleX, 1);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-5, -4);
    ctx.lineTo(2, 0);
    ctx.lineTo(-5, 4);
    ctx.stroke();
    ctx.restore();
  }

  function drawWinchLever(ctx, system, accent) {
    const rect = system.leverRect;
    const baseX = rect.x + rect.width / 2;
    const baseY = rect.y + rect.height - 6;
    const warnPulse = system.warningActive
      ? 0.55 + 0.45 * Math.sin(system.elapsed * 10)
      : 0;

    ctx.save();

    // Base housing bolted to the ship deck
    GM.Renderer.drawRoundedRect(ctx, baseX - 13, baseY - 12, 26, 16, 4, {
      fill: "#273540",
      stroke: system.warningActive
        ? `rgba(251, 191, 36, ${0.6 + warnPulse * 0.4})`
        : system.leverHovered
          ? "#5eead4"
          : accent,
      lineWidth: system.leverHovered ? 2.2 : 1.5
    });

    // Pivoting lever arm
    ctx.save();
    ctx.translate(baseX, baseY - 10);
    ctx.rotate(system.leverAngle);
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -32);
    ctx.stroke();

    // Lever knob
    ctx.fillStyle = system.warningActive ? "#fbbf24" : "#d4a656";
    ctx.strokeStyle = "#1f1508";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -34, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Compact prompt & activation pips above lever
    GM.Renderer.drawText(ctx, "WINCH [F]", baseX, rect.y - 8, {
      font: "700 10px system-ui, sans-serif",
      color: system.warningActive ? "#fbbf24" : "#bfe8ed",
      align: "center"
    });

    ctx.restore();
  }

  function renderConveyors(ctx, system, activeLevel) {
    if (!system || !system.enabled) return;

    const accent =
      (activeLevel && activeLevel.palette && activeLevel.palette.accent) || "#d4a656";
    const warnPulse = system.warningActive
      ? 0.5 + 0.5 * Math.sin(system.elapsed * 11)
      : 0;

    drawWinchLever(ctx, system, accent);

    for (let i = 0; i < system.conveyors.length; i += 1) {
      const conv = system.conveyors[i];
      const isReversing = conv.flipAnim > 0.02;
      const flipScaleX = isReversing
        ? Math.cos(conv.flipAnim * Math.PI)
        : 1;

      const borderColor = isReversing
        ? "#f8fafc"
        : system.warningActive
          ? `rgba(251, 146, 60, ${0.65 + warnPulse * 0.35})`
          : conv.direction > 0
            ? "#38bdf8"
            : "#2dd4bf";

      ctx.save();
      if (isReversing || system.warningActive) {
        ctx.shadowColor = isReversing ? "#99f6e4" : "#f59e0b";
        ctx.shadowBlur = isReversing ? 18 : 10 * warnPulse;
      }

      // Conveyor frame bed
      GM.Renderer.drawRoundedRect(ctx, conv.x, conv.y, conv.width, conv.height, 6, {
        fill: isReversing ? "#1b4d5c" : "#102836",
        stroke: borderColor,
        lineWidth: isReversing ? 2.4 : 1.8
      });
      ctx.shadowBlur = 0;

      // Clip interior for scrolling belt slats and direction arrows
      ctx.save();
      ctx.beginPath();
      ctx.rect(conv.x + 8, conv.y + 1, conv.width - 16, conv.height - 2);
      ctx.clip();

      const spacing = 28;
      let startOff = conv.beltOffset;
      if (startOff < 0) startOff += spacing;

      for (let ax = conv.x - spacing + startOff; ax <= conv.x + conv.width + spacing; ax += spacing) {
        drawDirectionArrow(
          ctx,
          ax,
          conv.y + conv.height / 2,
          conv.direction,
          flipScaleX,
          isReversing
            ? "#ffffff"
            : system.warningActive
              ? "#fbbf24"
              : conv.direction > 0
                ? "#7dd3fc"
                : "#5eead4"
        );
      }
      ctx.restore();

      // Spinning end rollers
      const r = Math.max(5, conv.height * 0.44);
      drawRoller(ctx, conv.x + r + 1, conv.y + conv.height / 2, r, conv.rollerAngle, borderColor);
      drawRoller(
        ctx,
        conv.x + conv.width - r - 1,
        conv.y + conv.height / 2,
        r,
        conv.rollerAngle,
        borderColor
      );

      // Reversal flash shockwave ring on the belt center
      if (isReversing) {
        const ringAlpha = conv.flipAnim * 0.7;
        const ringRadius = (1 - conv.flipAnim) * 42 + 8;
        ctx.globalAlpha = ringAlpha;
        ctx.strokeStyle = "#99f6e4";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(conv.x + conv.width / 2, conv.y + conv.height / 2, ringRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    // Conveyor Activation Counter & Reversal Warning Banner (below deck belts)
    const hudW = 540;
    const hudX = (1280 - hudW) / 2;
    const hudY = 624;

    if (system.warningActive) {
      GM.Renderer.drawRoundedRect(ctx, hudX, hudY, hudW, 30, 6, {
        fill: `rgba(88, 34, 12, ${0.84 + warnPulse * 0.12})`,
        stroke: "#fbbf24",
        lineWidth: 2
      });
      GM.Renderer.drawText(
        ctx,
        `WARNING (2/3): Next activation reverses adjacent conveyors & shifts current!`,
        1280 / 2,
        hudY + 19,
        {
          font: "800 11.5px system-ui, sans-serif",
          color: "#fef08a",
          align: "center"
        }
      );
    } else if (system.reversalAnim > 0.05) {
      GM.Renderer.drawRoundedRect(ctx, hudX, hudY, hudW, 30, 6, {
        fill: "rgba(12, 66, 74, 0.92)",
        stroke: "#5eead4",
        lineWidth: 2
      });
      GM.Renderer.drawText(
        ctx,
        `3RD ACTIVATION! Adjacent Belts Reversed & Counter Reset (0/${ACTIVATIONS_PER_REVERSAL})`,
        1280 / 2,
        hudY + 19,
        {
          font: "800 11.5px system-ui, sans-serif",
          color: "#ccfbf1",
          align: "center"
        }
      );
    } else {
      GM.Renderer.drawRoundedRect(ctx, hudX, hudY, hudW, 28, 6, {
        fill: "rgba(4, 18, 28, 0.78)",
        stroke: "rgba(116, 232, 224, 0.25)",
        lineWidth: 1.1
      });
      GM.Renderer.drawText(
        ctx,
        `Reversal Cycle: ${system.activationCount}/${ACTIVATIONS_PER_REVERSAL}  •  Every 3rd activation (Weight or F/Space) reverses belts`,
        1280 / 2 - 28,
        hudY + 18,
        {
          font: "600 11px system-ui, sans-serif",
          color: "#cfeff2",
          align: "center"
        }
      );
      // 3 activation pip LEDs
      for (let p = 0; p < ACTIVATIONS_PER_REVERSAL; p += 1) {
        const filled = p < system.activationCount;
        ctx.fillStyle = filled ? accent : "rgba(152, 196, 204, 0.26)";
        ctx.beginPath();
        ctx.arc(hudX + hudW - 46 + p * 15, hudY + 14, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  GM.Conveyors = {
    ACTIVATIONS_PER_REVERSAL: ACTIVATIONS_PER_REVERSAL,
    create: createConveyorSystem,
    activate: activateMechanism,
    update: updateConveyors,
    render: renderConveyors,
    getSurfaceVelocityForPlayer: getSurfaceVelocityForPlayer,
    getConveyors: (system) => (system ? system.conveyors : [])
  };
})(window);
