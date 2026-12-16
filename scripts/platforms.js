(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  function createMovingPlatformSystem(level) {
    const defs = (level && Array.isArray(level.movingPlatforms))
      ? level.movingPlatforms
      : [];

    const platforms = defs.map((def, index) => {
      const startPhase = def.phaseOffset || 0;
      const t = 0.5 - 0.5 * Math.cos(startPhase);
      const x = def.startX + (def.endX - def.startX) * t;
      const y = def.startY + (def.endY - def.startY) * t;

      return {
        id: def.id || `mp-${index + 1}`,
        label: def.label || `Platform ${index + 1}`,
        kind: "moving",
        startX: def.startX,
        startY: def.startY,
        endX: def.endX,
        endY: def.endY,
        width: def.width || 120,
        height: def.height || 20,
        speedMultiplier: def.speedMultiplier || 1.0,
        cadenceBeats: def.cadenceBeats || 2,
        phaseOffset: startPhase,
        tempoChannel: def.tempoChannel !== undefined ? def.tempoChannel : 0,
        phase: startPhase,
        progress: t,
        x: x,
        y: y,
        dx: 0,
        dy: 0,
        stability: 0.4,
        safeToCross: false,
        jitterOffsetY: 0
      };
    });

    return {
      platforms: platforms,
      elapsed: 0
    };
  }

  function resolvePlatformChannel(tempo, plat) {
    if (
      tempo &&
      tempo.mode === "split" &&
      Array.isArray(tempo.lanes) &&
      tempo.lanes[plat.tempoChannel]
    ) {
      return tempo.lanes[plat.tempoChannel];
    }
    return tempo;
  }

  function updateMovingPlatforms(system, tempo, dt) {
    if (!system) return;
    system.elapsed += dt;

    for (let i = 0; i < system.platforms.length; i += 1) {
      const plat = system.platforms[i];
      const ch = resolvePlatformChannel(tempo, plat);
      const targetBpm = (ch && ch.targetBpm) || 80;
      const pendulumBpm = (ch && ch.pendulumBpm) || targetBpm;
      const isSynced = Boolean(ch && ch.isSynchronized);
      const resonance = ch ? ch.resonance : 0.5;

      const prevX = plat.x;
      const prevY = plat.y;

      // Cadence angular speed driven by assigned speedMultiplier & cadenceBeats;
      // synchronized smoothly with the assigned lane pendulum phase when BPM matches.
      const activeBpm = isSynced
        ? pendulumBpm
        : targetBpm * 0.5 + pendulumBpm * 0.5;
      const beatRate = (activeBpm / 60) * (plat.speedMultiplier / plat.cadenceBeats);
      const targetPhase =
        ((ch ? ch.pendulumPhase : system.elapsed * Math.PI) *
          (plat.speedMultiplier / plat.cadenceBeats)) +
        plat.phaseOffset;

      if (isSynced) {
        // Lock smoothly to pendulum harmonic phase
        plat.phase += (targetPhase - plat.phase) * Math.min(1, dt * 8);
        if (Math.abs(targetPhase - plat.phase) > Math.PI * 4) {
          plat.phase = targetPhase;
        }
        plat.stability = Math.min(1, plat.stability + dt * 2.2);
      } else {
        plat.phase += beatRate * Math.PI * dt;
        const targetStability = 0.25 + resonance * 0.45;
        plat.stability += (targetStability - plat.stability) * Math.min(1, dt * 3);
      }

      // Smooth cosine ease-in-out oscillation (0 -> 1 -> 0)
      const smoothT = 0.5 - 0.5 * Math.cos(plat.phase);
      plat.progress = smoothT;

      // Subtle underwater current shudder when out of sync; vanishes when synchronized
      const turbulenceAmp = isSynced ? 0 : (1 - plat.stability) * 4.2;
      plat.jitterOffsetY =
        turbulenceAmp * Math.sin(system.elapsed * 14 + i * 2.1);

      plat.x = plat.startX + (plat.endX - plat.startX) * smoothT;
      plat.y =
        plat.startY + (plat.endY - plat.startY) * smoothT + plat.jitterOffsetY;

      plat.dx = plat.x - prevX;
      plat.dy = plat.y - prevY;

      // Crossing safety check per platform: requires tempo sync & settled stability
      plat.safeToCross = isSynced && plat.stability >= 0.72;
    }
  }

  /**
   * Evaluates whether the player can safely cross moving platforms right now.
   */
  function canPlayerSafelyCross(system, player, tempo) {
    if (!system || system.platforms.length === 0) {
      return {
        safe: true,
        reason: "No moving crossings",
        nearestPlatform: null,
        safeCount: 0,
        totalCount: 0
      };
    }

    let safeCount = 0;
    let nearest = null;
    let bestDist = Infinity;
    const px = player ? player.x + player.width / 2 : 640;
    const py = player ? player.y + player.height / 2 : 540;

    for (let i = 0; i < system.platforms.length; i += 1) {
      const plat = system.platforms[i];
      if (plat.safeToCross) safeCount += 1;

      const cx = plat.x + plat.width / 2;
      const cy = plat.y + plat.height / 2;
      const d = Math.hypot(px - cx, py - cy);
      if (d < bestDist) {
        bestDist = d;
        nearest = plat;
      }
    }

    const tempoSynced = Boolean(tempo && tempo.isSynchronized);
    const allSafe = safeCount === system.platforms.length;
    const safe = tempoSynced && (nearest ? nearest.safeToCross : allSafe);

    let reason = "SAFE TO CROSS (Cadence Locked)";
    if (!tempoSynced) {
      reason = "UNSAFE CROSSING — Sync Pendulum to Platform BPM";
    } else if (!safe) {
      reason = "STABILIZING CROSSING...";
    }

    return {
      safe: safe,
      reason: reason,
      nearestPlatform: nearest,
      safeCount: safeCount,
      totalCount: system.platforms.length
    };
  }

  function renderMovingPlatforms(ctx, system, tempo, activeLevel) {
    if (!system || system.platforms.length === 0) return;

    const accent =
      (activeLevel && activeLevel.palette && activeLevel.palette.accent) || "#d4a656";
    const pulse = tempo ? tempo.platformPulse : 0;

    for (let i = 0; i < system.platforms.length; i += 1) {
      const plat = system.platforms[i];
      const startCx = plat.startX + plat.width / 2;
      const startCy = plat.startY + plat.height / 2;
      const endCx = plat.endX + plat.width / 2;
      const endCy = plat.endY + plat.height / 2;

      ctx.save();

      // Guide cable track between start and end positions
      ctx.strokeStyle = plat.safeToCross
        ? "rgba(94, 234, 212, 0.32)"
        : "rgba(212, 166, 86, 0.24)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(startCx, startCy);
      ctx.lineTo(endCx, endCy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Endpoint pulley anchors
      ctx.fillStyle = "#2b3944";
      ctx.strokeStyle = plat.safeToCross ? "#5eead4" : accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(startCx, startCy, 5, 0, Math.PI * 2);
      ctx.arc(endCx, endCy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Platform wooden shuttle body
      const glowColor = plat.safeToCross ? "#5eead4" : "#f59e0b";
      if (plat.safeToCross || pulse > 0.25) {
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = plat.safeToCross ? 14 : 8 * pulse;
      }

      const grad = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.height);
      grad.addColorStop(0, "#7c5438");
      grad.addColorStop(0.35, "#543723");
      grad.addColorStop(1, "#2f1e13");

      GM.Renderer.drawRoundedRect(ctx, plat.x, plat.y, plat.width, plat.height, 5, {
        fill: grad,
        stroke: plat.safeToCross ? "#5eead4" : "#f59e0b",
        lineWidth: plat.safeToCross ? 2.2 : 1.6
      });
      ctx.shadowBlur = 0;

      // Top safety cadence strip
      ctx.fillStyle = plat.safeToCross ? "#5eead4" : "#f59e0b";
      ctx.globalAlpha = plat.safeToCross ? 0.65 + 0.35 * pulse : 0.35 + 0.45 * pulse;
      ctx.fillRect(plat.x + 8, plat.y - 2, plat.width - 16, 3.5);
      ctx.globalAlpha = 1;

      // Side lantern beacons
      const beacons = [plat.x + 10, plat.x + plat.width - 10];
      for (let b = 0; b < beacons.length; b += 1) {
        ctx.fillStyle = glowColor;
        ctx.beginPath();
        ctx.arc(beacons[b], plat.y + plat.height / 2, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Speed & safety tag underneath the platform
      const speedLabel = `${plat.speedMultiplier.toFixed(2).replace(/\.00$/, ".0")}x`;
      const lanePrefix =
        tempo && tempo.mode === "split" ? `L${plat.tempoChannel + 1} ` : "";
      const tag = plat.safeToCross
        ? `${lanePrefix}SAFE • ${speedLabel}`
        : `${lanePrefix}WAIT • ${speedLabel}`;
      GM.Renderer.drawText(
        ctx,
        tag,
        plat.x + plat.width / 2,
        plat.y + plat.height + 13,
        {
          font: "700 10px system-ui, sans-serif",
          color: plat.safeToCross ? "#5eead4" : "#fbbf24",
          align: "center"
        }
      );

      ctx.restore();
    }
  }

  GM.Platforms = {
    create: createMovingPlatformSystem,
    update: updateMovingPlatforms,
    render: renderMovingPlatforms,
    canPlayerSafelyCross: canPlayerSafelyCross,
    getActivePlatforms: (system) => (system ? system.platforms : [])
  };
})(window);
