(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  function createHazardSystem(level) {
    const floodCfg = (level && level.flood) || null;
    const cargoDefs = (level && Array.isArray(level.cargoObstacles))
      ? level.cargoObstacles
      : [];

    const cargo = cargoDefs.map((def, idx) => {
      const startPhase = def.phaseOffset || 0;
      const t = 0.5 - 0.5 * Math.cos(startPhase);
      return {
        id: def.id || `cargo-${idx + 1}`,
        label: def.label || "Drifting Cargo",
        kind: def.kind || "crate",
        startX: def.startX,
        startY: def.startY,
        endX: def.endX,
        endY: def.endY,
        width: def.width || 38,
        height: def.height || 38,
        periodSeconds: def.periodSeconds || 3.4,
        phase: startPhase,
        x: def.startX + (def.endX - def.startX) * t,
        y: def.startY + (def.endY - def.startY) * t,
        tilt: 0
      };
    });

    return {
      elapsed: 0,
      flood: floodCfg
        ? {
            baseY: floodCfg.startY || 670,
            currentY: floodCfg.startY || 670,
            minY: floodCfg.minY || 508,
            riseSpeed: floodCfg.riseSpeed || 5.2,
            oscillationAmp: floodCfg.oscillationAmp || 7,
            oscillationFreq: floodCfg.oscillationFreq || 1.4,
            damageInterval: floodCfg.damageInterval || 2.3,
            submergeTimer: 0,
            playerSubmerged: false
          }
        : null,
      cargo: cargo
    };
  }

  function updateHazards(system, player, dt, audio) {
    if (!system) return { floodDamage: false, hitCargo: null };
    system.elapsed += dt;

    let floodDamage = false;

    // 1. Rising flood water update
    if (system.flood) {
      const fl = system.flood;
      if (fl.baseY > fl.minY) {
        fl.baseY = Math.max(fl.minY, fl.baseY - fl.riseSpeed * dt);
      }
      const swell =
        Math.sin(system.elapsed * fl.oscillationFreq) * fl.oscillationAmp;
      fl.currentY = fl.baseY + swell;

      if (player) {
        // Player counts as submerged when flood covers more than half their torso
        const torsoMidY = player.y + player.height * 0.45;
        fl.playerSubmerged = torsoMidY >= fl.currentY;
        if (fl.playerSubmerged) {
          fl.submergeTimer += dt;
          if (fl.submergeTimer >= fl.damageInterval) {
            fl.submergeTimer = 0;
            floodDamage = true;
          }
        } else {
          fl.submergeTimer = Math.max(0, fl.submergeTimer - dt * 1.6);
        }
      }
    }

    // 2. Moving cargo obstacles update
    let hitCargo = null;
    for (let i = 0; i < system.cargo.length; i += 1) {
      const item = system.cargo[i];
      const omega = (Math.PI * 2) / Math.max(1.2, item.periodSeconds);
      item.phase += omega * dt;
      const t = 0.5 - 0.5 * Math.cos(item.phase);
      const prevX = item.x;
      item.x = item.startX + (item.endX - item.startX) * t;
      item.y =
        item.startY +
        (item.endY - item.startY) * t +
        Math.sin(system.elapsed * 2.2 + i) * 3.5;
      const vx = dt > 0 ? (item.x - prevX) / dt : 0;
      item.tilt = Math.max(-0.18, Math.min(0.18, vx * 0.0012));

      if (player && !hitCargo) {
        const playerBox = {
          x: player.x + 7,
          y: player.y + 6,
          width: Math.max(8, player.width - 14),
          height: Math.max(8, player.height - 10)
        };
        const cargoBox = {
          x: item.x + 5,
          y: item.y + 5,
          width: Math.max(8, item.width - 10),
          height: Math.max(8, item.height - 10)
        };
        if (GM.Collision.rectsOverlap(playerBox, cargoBox)) {
          hitCargo = item;
        }
      }
    }

    if (floodDamage && audio) {
      audio.playCannonWarn();
    }

    return {
      floodDamage: floodDamage,
      hitCargo: hitCargo
    };
  }

  function renderMovingCargo(ctx, system) {
    if (!system || system.cargo.length === 0) return;

    for (let i = 0; i < system.cargo.length; i += 1) {
      const item = system.cargo[i];
      const cx = item.x + item.width / 2;
      const cy = item.y + item.height / 2;
      const startCx = item.startX + item.width / 2;
      const startCy = item.startY + item.height / 2;
      const endCx = item.endX + item.width / 2;
      const endCy = item.endY + item.height / 2;

      ctx.save();

      // Guide cable line
      ctx.strokeStyle = "rgba(251, 146, 60, 0.25)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(startCx, startCy);
      ctx.lineTo(endCx, endCy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Suspension chain from ceiling beam down to swaying cargo
      ctx.strokeStyle = "rgba(90, 104, 114, 0.65)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx, 92);
      ctx.lineTo(cx, item.y);
      ctx.stroke();

      ctx.translate(cx, cy);
      ctx.rotate(item.tilt);

      const hw = item.width / 2;
      const hh = item.height / 2;

      ctx.shadowColor = "#fb923c";
      ctx.shadowBlur = 8;

      if (item.kind === "barrel") {
        ctx.fillStyle = "#5c3922";
        ctx.strokeStyle = "#fb923c";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-hw + 3, -hh);
        ctx.quadraticCurveTo(0, -hh - 3, hw - 3, -hh);
        ctx.quadraticCurveTo(hw + 4, 0, hw - 3, hh);
        ctx.quadraticCurveTo(0, hh + 3, -hw + 3, hh);
        ctx.quadraticCurveTo(-hw - 4, 0, -hw + 3, -hh);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#2b3842";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-hw + 1, -hh + 8);
        ctx.lineTo(hw - 1, -hh + 8);
        ctx.moveTo(-hw + 1, hh - 8);
        ctx.lineTo(hw - 1, hh - 8);
        ctx.stroke();
      } else {
        GM.Renderer.drawRoundedRect(ctx, -hw, -hh, item.width, item.height, 4, {
          fill: "#5b3a22",
          stroke: "#fb923c",
          lineWidth: 1.8
        });
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#2b1a0e";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-hw + 4, -hh + 4);
        ctx.lineTo(hw - 4, hh - 4);
        ctx.moveTo(hw - 4, -hh + 4);
        ctx.lineTo(-hw + 4, hh - 4);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  function renderRisingFlood(ctx, system, player) {
    if (!system || !system.flood) return;

    const fl = system.flood;
    const width = 1280;
    const height = 720;
    const y0 = fl.currentY;

    ctx.save();

    // Translucent rising bilge water body
    const grad = ctx.createLinearGradient(0, y0, 0, height);
    grad.addColorStop(0, "rgba(22, 138, 152, 0.44)");
    grad.addColorStop(0.35, "rgba(11, 86, 108, 0.56)");
    grad.addColorStop(1, "rgba(4, 34, 48, 0.72)");
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 24) {
      const waveY =
        y0 +
        Math.sin(x * 0.024 + system.elapsed * 3.1) * 4 +
        Math.cos(x * 0.013 - system.elapsed * 2.0) * 2.5;
      ctx.lineTo(x, waveY);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Glowing foam crest along waterline
    ctx.strokeStyle = fl.playerSubmerged ? "#fb7185" : "rgba(125, 223, 242, 0.85)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 24) {
      const waveY =
        y0 +
        Math.sin(x * 0.024 + system.elapsed * 3.1) * 4 +
        Math.cos(x * 0.013 - system.elapsed * 2.0) * 2.5;
      if (x === 0) ctx.moveTo(x, waveY);
      else ctx.lineTo(x, waveY);
    }
    ctx.stroke();

    // Water level badge near starboard hull
    const depthPct = Math.round(
      Math.max(0, Math.min(1, (668 - fl.baseY) / Math.max(1, 668 - fl.minY))) * 100
    );
    GM.Renderer.drawRoundedRect(ctx, 982, Math.max(410, y0 - 28), 184, 22, 5, {
      fill: fl.playerSubmerged ? "rgba(110, 22, 34, 0.9)" : "rgba(6, 30, 44, 0.86)",
      stroke: fl.playerSubmerged ? "#fb7185" : "#7bdff2",
      lineWidth: 1.3
    });
    GM.Renderer.drawText(
      ctx,
      fl.playerSubmerged ? "CLIMB HIGH GROUND!" : `BILGE FLOOD: ${depthPct}%`,
      1074,
      Math.max(410, y0 - 28) + 15,
      {
        font: "800 10.5px system-ui, sans-serif",
        color: fl.playerSubmerged ? "#fecdd3" : "#cffafe",
        align: "center"
      }
    );

    // Submerged pressure warning bar above player when standing in deep flood
    if (fl.playerSubmerged && player) {
      const ratio = Math.max(0, Math.min(1, fl.submergeTimer / fl.damageInterval));
      const bx = player.x + player.width / 2 - 28;
      const by = player.y - 20;
      GM.Renderer.drawRoundedRect(ctx, bx, by, 56, 10, 3, {
        fill: "rgba(30, 10, 14, 0.9)",
        stroke: "#fb7185",
        lineWidth: 1.1
      });
      GM.Renderer.drawRoundedRect(ctx, bx + 2, by + 2, Math.max(3, 52 * ratio), 6, 2, {
        fill: "#fb7185"
      });
    }

    ctx.restore();
  }

  GM.Hazards = {
    create: createHazardSystem,
    update: updateHazards,
    renderCargo: renderMovingCargo,
    renderFlood: renderRisingFlood
  };
})(window);
