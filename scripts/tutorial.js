(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  function createGoalState(level) {
    const def = level && level.goal;
    if (!def) {
      return null;
    }
    return {
      x: def.x,
      y: def.y - (def.height || 66),
      deckY: def.y,
      width: def.width || 52,
      height: def.height || 66,
      label: def.label || "HARBOR BELL",
      elapsed: 0
    };
  }

  function checkGoalReached(goal, player, tempo) {
    if (!goal || !player || !tempo || !tempo.syncLocked) {
      return false;
    }
    const hitbox = {
      x: goal.x + 6,
      y: goal.y + 8,
      width: goal.width - 12,
      height: goal.height - 8
    };
    return GM.Collision.rectsOverlap(player, hitbox);
  }

  function renderGoalBeacon(ctx, goal, tempo, elapsedTime) {
    if (!goal) return;

    const unlocked = Boolean(tempo && tempo.syncLocked);
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5);
    const cx = goal.x + goal.width / 2;
    const baseY = goal.deckY;

    ctx.save();

    // Vertical light pillar when unlocked
    if (unlocked) {
      const beamGrad = ctx.createLinearGradient(cx, baseY - 140, cx, baseY);
      beamGrad.addColorStop(0, "rgba(94, 234, 212, 0)");
      beamGrad.addColorStop(1, `rgba(94, 234, 212, ${0.22 + pulse * 0.14})`);
      ctx.fillStyle = beamGrad;
      ctx.fillRect(cx - 24, baseY - 140, 48, 140);
    }

    // Timber arch gallows holding the Harbor Bell
    ctx.strokeStyle = "#5c3b24";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 20, baseY);
    ctx.lineTo(cx - 20, baseY - 58);
    ctx.lineTo(cx + 16, baseY - 58);
    ctx.stroke();

    // Bell swing when unlocked
    ctx.save();
    ctx.translate(cx + 2, baseY - 54);
    ctx.rotate(unlocked ? Math.sin(elapsedTime * 4) * 0.14 : 0);

    if (unlocked) {
      ctx.shadowColor = "#5eead4";
      ctx.shadowBlur = 14 + pulse * 8;
    }

    // Brass Harbor Bell silhouette
    ctx.fillStyle = unlocked ? "#f6bd60" : "#5a6770";
    ctx.strokeStyle = unlocked ? "#fef08a" : "#2b3740";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, 26);
    ctx.quadraticCurveTo(-11, 6, -5, 2);
    ctx.lineTo(5, 2);
    ctx.quadraticCurveTo(11, 6, 12, 26);
    ctx.lineTo(15, 31);
    ctx.lineTo(-15, 31);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bell clapper
    ctx.fillStyle = unlocked ? "#5eead4" : "#3a454d";
    ctx.beginPath();
    ctx.arc(0, 33, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Floating status badge above bell
    const isSovereign = goal.label === "SOVEREIGN BELL";
    const badgeText = unlocked
      ? isSovereign
        ? "RING SOVEREIGN!"
        : "RING BELL! (WIN)"
      : "SYNC FIRST";
    GM.Renderer.drawRoundedRect(ctx, cx - 58, baseY - 84, 116, 20, 5, {
      fill: unlocked
        ? isSovereign
          ? "rgba(88, 52, 14, 0.94)"
          : "rgba(12, 68, 72, 0.92)"
        : "rgba(12, 24, 34, 0.85)",
      stroke: unlocked ? (isSovereign ? "#f6bd60" : "#5eead4") : "rgba(212, 166, 86, 0.55)",
      lineWidth: 1.5
    });
    GM.Renderer.drawText(ctx, badgeText, cx, baseY - 70, {
      font: "800 10.5px system-ui, sans-serif",
      color: unlocked ? (isSovereign ? "#fef08a" : "#ccfbf1") : "#e2c185",
      align: "center"
    });

    ctx.restore();
  }

  function renderTutorialOverlay(ctx, state, activeLevel) {
    if (!activeLevel || !activeLevel.tutorial) return;

    const tempo = state.tempo;
    const step1Done = tempo.isSynchronized || tempo.syncLocked;
    const step2Done = tempo.syncLocked;
    const step3Done = state.levelWon;

    const currentStep = !step1Done ? 1 : !step2Done ? 2 : 3;

    const panelX = 112;
    const panelY = 196;
    const panelW = 376;
    const panelH = 176;

    ctx.save();
    GM.Renderer.drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 10, {
      fill: "rgba(4, 20, 32, 0.88)",
      stroke: step2Done ? "#5eead4" : "#d4a656",
      lineWidth: 1.8
    });

    GM.Renderer.drawText(ctx, "SUNKEN TUTORIAL — STEP-BY-STEP", panelX + 16, panelY + 24, {
      font: "800 12.5px system-ui, sans-serif",
      color: step2Done ? "#5eead4" : "#f6bd60"
    });

    const steps = [
      {
        num: 1,
        done: step1Done,
        title: "Slide Ballast Weight to Target",
        detail: "Drag the brass weight (or press Q / E) toward 50% (80 BPM)."
      },
      {
        num: 2,
        done: step2Done,
        title: "Lock the Moving Platform",
        detail: "Hold near 80 BPM for 2s until the ferry turns Teal & SAFE."
      },
      {
        num: 3,
        done: step3Done,
        title: "Cross Ferry & Ring Harbor Bell",
        detail: "Move (A/D) & Jump (W) onto Port Deck -> Ferry -> Starboard Bell!"
      }
    ];

    for (let i = 0; i < steps.length; i += 1) {
      const s = steps[i];
      const isCurrent = s.num === currentStep;
      const sy = panelY + 42 + i * 42;

      GM.Renderer.drawRoundedRect(ctx, panelX + 12, sy, panelW - 24, 36, 6, {
        fill: s.done
          ? "rgba(15, 68, 70, 0.55)"
          : isCurrent
            ? "rgba(24, 58, 78, 0.85)"
            : "rgba(8, 24, 36, 0.55)",
        stroke: s.done
          ? "#5eead4"
          : isCurrent
            ? "#f6bd60"
            : "rgba(165, 243, 252, 0.14)",
        lineWidth: isCurrent ? 1.5 : 1
      });

      const badge = s.done ? "✓" : `${s.num}`;
      ctx.fillStyle = s.done ? "#5eead4" : isCurrent ? "#f6bd60" : "#64748b";
      ctx.beginPath();
      ctx.arc(panelX + 29, sy + 18, 9, 0, Math.PI * 2);
      ctx.fill();

      GM.Renderer.drawText(ctx, badge, panelX + 29, sy + 22, {
        font: "800 11px system-ui, sans-serif",
        color: "#041a29",
        align: "center"
      });

      GM.Renderer.drawText(ctx, s.title, panelX + 46, sy + 15, {
        font: "700 11.5px system-ui, sans-serif",
        color: s.done ? "#99f6e4" : isCurrent ? "#ffffff" : "#94a3b8"
      });

      GM.Renderer.drawText(ctx, s.detail, panelX + 46, sy + 29, {
        font: "500 10px system-ui, sans-serif",
        color: s.done ? "#6ee7b7" : isCurrent ? "#d4eff2" : "#6e8896"
      });
    }

    ctx.restore();
  }

  function renderConveyorGuide(ctx, state, activeLevel) {
    if (!activeLevel || !activeLevel.conveyorGuide) return;
    const conv = state.conveyors;
    const tempo = state.tempo;
    if (!conv || !conv.enabled) return;

    const panelX = 112;
    const panelY = 258;
    const panelW = 248;
    const panelH = 110;
    const warn = conv.warningActive;
    const shifted = tempo && tempo.shiftBannerTimer > 0;

    ctx.save();
    GM.Renderer.drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 8, {
      fill: warn
        ? "rgba(74, 28, 10, 0.88)"
        : shifted
          ? "rgba(10, 52, 58, 0.9)"
          : "rgba(4, 20, 32, 0.86)",
      stroke: warn ? "#fbbf24" : shifted ? "#5eead4" : "rgba(91, 192, 190, 0.55)",
      lineWidth: warn || shifted ? 1.8 : 1.3
    });

    GM.Renderer.drawText(ctx, "REVERSING CURRENTS", panelX + 12, panelY + 20, {
      font: "800 11px system-ui, sans-serif",
      color: warn ? "#fef08a" : shifted ? "#99f6e4" : "#5bc0be"
    });
    GM.Renderer.drawText(
      ctx,
      "Every 3rd activation reverses belts",
      panelX + 12,
      panelY + 38,
      {
        font: "600 10.5px system-ui, sans-serif",
        color: "#e2f6f8"
      }
    );
    GM.Renderer.drawText(
      ctx,
      "& shifts target BPM — adapt weights!",
      panelX + 12,
      panelY + 52,
      {
        font: "600 10.5px system-ui, sans-serif",
        color: "#b8dde3"
      }
    );

    const statusLine = warn
      ? `WARN (${conv.activationCount}/3): Reverses NEXT!`
      : shifted
        ? `REVERSED! New Target: ${tempo.targetBpm} BPM`
        : `Cycle ${conv.activationCount}/3  •  Target: ${tempo.targetBpm} BPM`;

    GM.Renderer.drawRoundedRect(ctx, panelX + 10, panelY + 68, panelW - 20, 28, 5, {
      fill: "rgba(2, 12, 20, 0.85)",
      stroke: warn ? "#fbbf24" : shifted ? "#5eead4" : "rgba(165, 243, 252, 0.22)",
      lineWidth: 1
    });
    GM.Renderer.drawText(ctx, statusLine, panelX + panelW / 2, panelY + 86, {
      font: "700 10.5px system-ui, sans-serif",
      color: warn ? "#fde047" : shifted ? "#5eead4" : "#d9eef2",
      align: "center"
    });

    ctx.restore();
  }

  function renderLevelGuide(ctx, state, activeLevel) {
    renderTutorialOverlay(ctx, state, activeLevel);
    renderConveyorGuide(ctx, state, activeLevel);
  }

  GM.Tutorial = {
    createGoal: createGoalState,
    checkGoalReached: checkGoalReached,
    renderGoalBeacon: renderGoalBeacon,
    renderTutorialOverlay: renderLevelGuide
  };
})(window);
