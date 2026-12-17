(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  const CANNON_WIDTH = 56;
  const CANNON_HEIGHT = 36;

  function createCannonSystem(level) {
    const defs = (level && Array.isArray(level.cannons)) ? level.cannons : [];

    const cannons = defs.map((def, idx) => {
      const startX = def.startX;
      const endX = def.endX;
      const facing = endX >= startX ? 1 : -1;
      const idleDuration = def.idleDuration || 1.5;
      const initialDelay = def.initialDelay !== undefined ? def.initialDelay : 0.4;

      return {
        id: def.id || `can-${idx + 1}`,
        startX: startX,
        endX: endX,
        y: (def.y || 604) - CANNON_HEIGHT,
        deckY: def.y || 604,
        width: CANNON_WIDTH,
        height: CANNON_HEIGHT,
        fromX: startX,
        toX: endX,
        x: startX,
        facing: facing,
        idleDuration: idleDuration,
        warningDuration: def.warningDuration || 1.0,
        moveDuration: def.moveDuration || 1.4,
        state: "idle", // "idle" | "warning" | "moving"
        stateTimer: Math.max(0, idleDuration - initialDelay),
        wheelAngle: 0,
        shakeOffset: 0
      };
    });

    return {
      cannons: cannons,
      elapsed: 0
    };
  }

  function updateCannons(system, dt, audio, effects) {
    if (!system || system.cannons.length === 0) return;
    system.elapsed += dt;

    for (let i = 0; i < system.cannons.length; i += 1) {
      const c = system.cannons[i];
      const prevX = c.x;
      c.stateTimer += dt;
      c.shakeOffset = 0;

      if (c.state === "idle") {
        if (c.stateTimer >= c.idleDuration) {
          c.state = "warning";
          c.stateTimer = 0;
          if (audio) {
            audio.playCannonWarn();
          }
        }
      } else if (c.state === "warning") {
        const warnProgress = Math.min(1, c.stateTimer / c.warningDuration);
        c.shakeOffset = Math.sin(system.elapsed * 42 + i) * (1.2 + warnProgress * 1.8);
        if (c.stateTimer >= c.warningDuration) {
          c.state = "moving";
          c.stateTimer = 0;
          c.shakeOffset = 0;
          if (audio) {
            audio.playCannonMove();
          }
        }
      } else if (c.state === "moving") {
        const t = Math.min(1, c.stateTimer / c.moveDuration);
        const eased = 0.5 - 0.5 * Math.cos(t * Math.PI);
        c.x = c.fromX + (c.toX - c.fromX) * eased;

        if (audio && t > 0.12 && t < 0.88) {
          audio.playCannonMove();
        }
        if (effects && GM.Effects && Math.random() < dt * 18) {
          GM.Effects.emitBurst(effects, c.x + c.width / 2, c.deckY - 4, 1, {
            color: "#94a3b8",
            kind: "bubble",
            angleCenter: -Math.PI / 2,
            angleSpread: 1.2,
            speedMin: 20,
            speedMax: 55,
            gravity: -40,
            lifeMin: 0.28,
            lifeMax: 0.55,
            radiusMin: 1.6,
            radiusMax: 3.2
          });
        }

        if (t >= 1) {
          c.x = c.toX;
          // Swap path endpoints cleanly for return roll
          const oldFrom = c.fromX;
          c.fromX = c.toX;
          c.toX = oldFrom;
          c.facing = c.toX >= c.fromX ? 1 : -1;
          c.state = "idle";
          c.stateTimer = 0;
        }
      }

      const dx = c.x - prevX;
      c.wheelAngle += dx / 8;
    }
  }

  /**
   * Fair, slightly inset hitbox collision check between the player and cannons.
   */
  function checkPlayerCollision(system, player) {
    if (!system || !player || system.cannons.length === 0) return null;

    const playerHitbox = {
      x: player.x + 6,
      y: player.y + 4,
      width: Math.max(8, player.width - 12),
      height: Math.max(8, player.height - 8)
    };

    for (let i = 0; i < system.cannons.length; i += 1) {
      const c = system.cannons[i];
      const cannonHitbox = {
        x: c.x + 9,
        y: c.y + 8,
        width: c.width - 18,
        height: c.height - 10
      };

      if (GM.Collision.rectsOverlap(playerHitbox, cannonHitbox)) {
        return c;
      }
    }
    return null;
  }

  function drawCannonTrack(ctx, cannon, elapsed) {
    const minX = Math.min(cannon.startX, cannon.endX);
    const maxX = Math.max(cannon.startX, cannon.endX) + cannon.width;
    const railY = cannon.deckY - 2;
    const isWarn = cannon.state === "warning";
    const isMove = cannon.state === "moving";

    ctx.save();

    // Iron deck guide rail
    ctx.strokeStyle = isWarn
      ? "rgba(248, 113, 113, 0.72)"
      : isMove
        ? "rgba(251, 146, 60, 0.58)"
        : "rgba(100, 128, 142, 0.42)";
    ctx.lineWidth = isWarn ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(minX, railY);
    ctx.lineTo(maxX, railY);
    ctx.stroke();

    // End-stop iron bumpers
    ctx.fillStyle = "#364652";
    ctx.fillRect(minX - 4, railY - 8, 5, 10);
    ctx.fillRect(maxX - 1, railY - 8, 5, 10);

    // Warning trajectory sweep ahead of the cannon before rolling
    if (isWarn) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 18);
      const fromCx = cannon.x + cannon.width / 2;
      const toCx = cannon.toX + cannon.width / 2;

      ctx.strokeStyle = `rgba(251, 113, 133, ${0.4 + pulse * 0.5})`;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -elapsed * 64 * cannon.facing;
      ctx.beginPath();
      ctx.moveTo(fromCx, cannon.y + cannon.height / 2);
      ctx.lineTo(toCx, cannon.y + cannon.height / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional warning chevron ahead of barrel
      const arrowX = fromCx + cannon.facing * 42;
      const arrowY = cannon.y + 10;
      ctx.fillStyle = `rgba(251, 191, 36, ${0.65 + pulse * 0.35})`;
      ctx.beginPath();
      ctx.moveTo(arrowX + cannon.facing * 9, arrowY);
      ctx.lineTo(arrowX - cannon.facing * 6, arrowY - 7);
      ctx.lineTo(arrowX - cannon.facing * 6, arrowY + 7);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function drawCannonWheel(ctx, cx, cy, radius, angle) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    ctx.fillStyle = "#4d321d";
    ctx.strokeStyle = "#1f130a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Iron spokes & rim
    ctx.strokeStyle = "#6c7a84";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-radius + 2, 0);
    ctx.lineTo(radius - 2, 0);
    ctx.moveTo(0, -radius + 2);
    ctx.lineTo(0, radius - 2);
    ctx.stroke();

    ctx.fillStyle = "#b58b46";
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function renderCannons(ctx, system) {
    if (!system || system.cannons.length === 0) return;

    for (let i = 0; i < system.cannons.length; i += 1) {
      const c = system.cannons[i];
      drawCannonTrack(ctx, c, system.elapsed);

      const cx = c.x + c.width / 2 + c.shakeOffset;
      const bottomY = c.deckY;
      const isWarn = c.state === "warning";
      const isMove = c.state === "moving";

      ctx.save();
      ctx.translate(cx, bottomY);
      ctx.scale(c.facing, 1);

      if (isWarn || isMove) {
        ctx.shadowColor = isWarn ? "#ef4444" : "#f59e0b";
        ctx.shadowBlur = isWarn ? 16 : 8;
      }

      // Stepped wooden naval gun carriage
      GM.Renderer.drawRoundedRect(ctx, -20, -18, 38, 12, 3, {
        fill: "#5b3922",
        stroke: "#24150b",
        lineWidth: 1.6
      });
      GM.Renderer.drawRoundedRect(ctx, -12, -25, 24, 9, 2, {
        fill: "#6e462a",
        stroke: "#24150b",
        lineWidth: 1.4
      });

      // Heavy iron cannon barrel
      const barrelGrad = ctx.createLinearGradient(0, -34, 0, -18);
      barrelGrad.addColorStop(0, "#4f5c66");
      barrelGrad.addColorStop(0.45, "#2b353d");
      barrelGrad.addColorStop(1, "#161d22");

      ctx.fillStyle = barrelGrad;
      ctx.strokeStyle = isWarn ? "#fca5a5" : "#11161a";
      ctx.lineWidth = isWarn ? 2 : 1.6;
      ctx.beginPath();
      ctx.moveTo(-22, -33);
      ctx.lineTo(24, -30);
      ctx.lineTo(24, -19);
      ctx.lineTo(-22, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cascabel knob & muzzle ring
      ctx.fillStyle = "#2b353d";
      ctx.beginPath();
      ctx.arc(-24, -24.5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#9c7a3c";
      ctx.fillRect(21, -31.5, 5, 14);
      ctx.fillRect(-4, -32.5, 4, 15.5);

      ctx.shadowBlur = 0;

      // Rotating carriage wheels
      drawCannonWheel(ctx, -12, -7, 7.5, c.wheelAngle * c.facing);
      drawCannonWheel(ctx, 11, -7, 7.5, c.wheelAngle * c.facing);

      // Warning beacon spark & countdown bar above breech before roll
      if (isWarn) {
        const flash = 0.5 + 0.5 * Math.sin(system.elapsed * 22);
        const warnRatio = Math.max(0, Math.min(1, c.stateTimer / c.warningDuration));
        ctx.fillStyle = `rgba(254, 202, 202, ${0.6 + flash * 0.4})`;
        ctx.beginPath();
        ctx.arc(-10, -40, 4 + flash * 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.scale(c.facing, 1); // Unflip text
        GM.Renderer.drawRoundedRect(ctx, -28, -62, 56, 16, 4, {
          fill: "rgba(120, 22, 26, 0.9)",
          stroke: "#fbbf24",
          lineWidth: 1.2
        });
        GM.Renderer.drawText(ctx, "ROLLING!", 0, -50, {
          font: "800 9.5px system-ui, sans-serif",
          color: "#fef08a",
          align: "center"
        });
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(-25, -45, 50 * warnRatio, 2.5);
      }

      ctx.restore();
    }
  }

  GM.Cannons = {
    create: createCannonSystem,
    update: updateCannons,
    render: renderCannons,
    checkPlayerCollision: checkPlayerCollision
  };
})(window);
