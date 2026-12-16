(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  function createResourceSystem(level) {
    const cfg = (level && level.resources) || {};
    const maxCapacity = cfg.maxCapacity || 100;
    const activationCost = cfg.activationCost || 18;

    return {
      maxCapacity: maxCapacity,
      current: maxCapacity,
      displayCurrent: maxCapacity,
      activationCost: activationCost,
      regenRate: cfg.regenRate || 9.0,
      regenDelay: cfg.regenDelay || 0.75,
      lowThresholdRatio: cfg.lowThresholdRatio || 0.3,
      regenDelayTimer: 0,
      insufficientTimer: 0,
      spendFlashTimer: 0,
      burnoutStrikes: 0,
      maxBurnoutStrikes: 3,
      zeroStallTimer: 0,
      depleted: false,
      isLow: false,
      elapsed: 0
    };
  }

  function canAfford(system, costOverride) {
    if (!system) return true;
    const cost = costOverride !== undefined ? costOverride : system.activationCost;
    return system.current >= cost;
  }

  function tryConsume(system, costOverride, audio) {
    if (!system) return true;
    const cost = costOverride !== undefined ? costOverride : system.activationCost;

    if (system.current >= cost) {
      system.current = Math.max(0, system.current - cost);
      system.regenDelayTimer = system.regenDelay;
      system.spendFlashTimer = 0.25;
      system.isLow =
        system.current / system.maxCapacity <= system.lowThresholdRatio ||
        system.current < system.activationCost;
      return true;
    }

    system.insufficientTimer = 0.85;
    system.burnoutStrikes += 1;
    if (system.burnoutStrikes >= system.maxBurnoutStrikes) {
      system.depleted = true;
    }
    if (audio) {
      audio.playDenied();
    }
    return false;
  }

  function updateResources(system, dt, isSynchronized) {
    if (!system) return;
    system.elapsed += dt;

    if (system.insufficientTimer > 0) {
      system.insufficientTimer = Math.max(0, system.insufficientTimer - dt);
    }
    if (system.spendFlashTimer > 0) {
      system.spendFlashTimer = Math.max(0, system.spendFlashTimer - dt);
    }

    // Controlled resource recovery after brief spend cooldown
    if (system.regenDelayTimer > 0) {
      system.regenDelayTimer = Math.max(0, system.regenDelayTimer - dt);
    } else if (system.current < system.maxCapacity) {
      const rateMultiplier = isSynchronized ? 1.25 : 1.0;
      system.current = Math.min(
        system.maxCapacity,
        system.current + system.regenRate * rateMultiplier * dt
      );
    }

    // Reset burnout overload strikes once steam recovers above 55% capacity
    if (system.burnoutStrikes > 0 && system.current >= system.maxCapacity * 0.55) {
      system.burnoutStrikes = 0;
    }

    // If steam remains completely at 0 without recovering, mark depleted
    if (system.current <= 0.01) {
      system.zeroStallTimer += dt;
      if (system.zeroStallTimer >= 2.0) {
        system.depleted = true;
      }
    } else {
      system.zeroStallTimer = 0;
    }

    system.displayCurrent +=
      (system.current - system.displayCurrent) * Math.min(1, dt * 16);

    system.isLow =
      system.current / system.maxCapacity <= system.lowThresholdRatio ||
      system.current < system.activationCost;
  }

  function renderResourceGauge(ctx, system, x, y, width, height) {
    if (!system) return;

    const ratio = Math.max(0, Math.min(1, system.displayCurrent / system.maxCapacity));
    const costRatio = Math.max(0, Math.min(1, system.activationCost / system.maxCapacity));
    const lowPulse = system.isLow ? 0.5 + 0.5 * Math.sin(system.elapsed * 10) : 0;
    const denied = system.insufficientTimer > 0;
    const shakeX = denied ? Math.sin(system.elapsed * 48) * 3.5 : 0;

    ctx.save();
    ctx.translate(shakeX, 0);

    // Label & numeric remaining resource readout
    const remaining = Math.floor(system.current);
    const labelText = denied
      ? `NO STEAM (${remaining}/${system.maxCapacity})`
      : system.isLow
        ? `LOW STEAM: ${remaining}/${system.maxCapacity}`
        : `STEAM: ${remaining}/${system.maxCapacity}`;

    GM.Renderer.drawText(ctx, labelText, x, y - 3, {
      font: "700 10.5px system-ui, sans-serif",
      color: denied ? "#fda4af" : system.isLow ? "#fbbf24" : "#99e9f2"
    });

    // Gauge housing
    const borderColor = denied
      ? "#fb7185"
      : system.isLow
        ? `rgba(251, 191, 36, ${0.65 + lowPulse * 0.35})`
        : "rgba(165, 243, 252, 0.35)";

    if (system.isLow || denied) {
      ctx.shadowColor = denied ? "#ef4444" : "#f59e0b";
      ctx.shadowBlur = denied ? 12 : 8 * lowPulse;
    }

    GM.Renderer.drawRoundedRect(ctx, x, y, width, height, 4, {
      fill: "rgba(2, 12, 20, 0.9)",
      stroke: borderColor,
      lineWidth: denied || system.isLow ? 1.8 : 1.2
    });
    ctx.shadowBlur = 0;

    // Resource fill bar
    if (ratio > 0.01) {
      const fillW = Math.max(4, (width - 4) * ratio);
      const fillColor = denied
        ? "#fb7185"
        : system.isLow
          ? lowPulse > 0.5
            ? "#f59e0b"
            : "#fb923c"
          : system.spendFlashTimer > 0
            ? "#a5f3fc"
            : "#38bdf8";

      GM.Renderer.drawRoundedRect(ctx, x + 2, y + 2, fillW, height - 4, 2.5, {
        fill: fillColor
      });
    }

    // Activation cost threshold notch so player sees minimum required steam
    const costX = x + 2 + (width - 4) * costRatio;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(costX, y + 1);
    ctx.lineTo(costX, y + height - 1);
    ctx.stroke();

    ctx.restore();
  }

  function renderLowWarningOverlay(ctx, system, canvasWidth, canvasHeight) {
    if (!system) return;

    if (system.insufficientTimer > 0) {
      const alpha = Math.min(1, system.insufficientTimer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      GM.Renderer.drawRoundedRect(ctx, canvasWidth / 2 - 220, 84, 440, 26, 6, {
        fill: "rgba(105, 20, 32, 0.9)",
        stroke: "#fb7185",
        lineWidth: 1.6
      });
      GM.Renderer.drawText(
        ctx,
        `INSUFFICIENT STEAM! Need ${system.activationCost} (Overload ${system.burnoutStrikes}/${system.maxBurnoutStrikes})`,
        canvasWidth / 2,
        101,
        {
          font: "700 12px system-ui, sans-serif",
          color: "#ffe4e6",
          align: "center"
        }
      );
      ctx.restore();
    } else if (system.isLow) {
      // Subtle pulsing amber border glow along canvas edges on low resources
      const pulse = 0.08 + 0.08 * Math.sin(system.elapsed * 8);
      ctx.save();
      ctx.strokeStyle = `rgba(245, 158, 11, ${pulse * 3})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, canvasWidth - 6, canvasHeight - 6);
      ctx.restore();
    }
  }

  GM.Resources = {
    create: createResourceSystem,
    canAfford: canAfford,
    tryConsume: tryConsume,
    update: updateResources,
    renderGauge: renderResourceGauge,
    renderWarningOverlay: renderLowWarningOverlay
  };
})(window);
