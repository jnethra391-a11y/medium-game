(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  function formatTimer(seconds) {
    const clamped = Math.max(0, Math.ceil(seconds));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function formatScore(score) {
    return Math.max(0, Math.floor(score)).toLocaleString("en-US");
  }

  function renderSuitHearts(ctx, player, startX, centerY) {
    GM.Renderer.drawText(ctx, "SUIT", startX, centerY - 6, {
      font: "700 9.5px system-ui, sans-serif",
      color: "#89b7c0"
    });

    for (let i = 0; i < player.maxHp; i += 1) {
      const intact = i < player.hp;
      const hx = startX + 7 + i * 17;
      const hy = centerY + 6;
      ctx.save();
      ctx.fillStyle = intact ? "#fb7185" : "rgba(148, 163, 184, 0.22)";
      ctx.strokeStyle = intact ? "#fecdd3" : "rgba(148, 163, 184, 0.35)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(hx - 2.8, hy - 1.5, 3.2, 0, Math.PI * 2);
      ctx.arc(hx + 2.8, hy - 1.5, 3.2, 0, Math.PI * 2);
      ctx.lineTo(hx, hy + 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function renderBeatPips(ctx, startX, centerY, beatCount, beatsPerBar, pulse, activeColor, dimColor) {
    const idx = beatCount % beatsPerBar;
    for (let b = 0; b < beatsPerBar; b += 1) {
      const bx = startX + b * 13;
      const active = b === idx;
      const r = active ? 4.0 + pulse * 1.5 : 2.8;
      ctx.fillStyle = active ? activeColor : dimColor;
      ctx.beginPath();
      ctx.arc(bx, centerY, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderResourcePanel(ctx, resources, x, y, w, h) {
    if (!resources) return;
    const ratio = Math.max(0, Math.min(1, resources.displayCurrent / resources.maxCapacity));
    const costRatio = Math.max(0, Math.min(1, resources.activationCost / resources.maxCapacity));
    const lowPulse = resources.isLow ? 0.5 + 0.5 * Math.sin(resources.elapsed * 10) : 0;
    const denied = resources.insufficientTimer > 0;
    const shakeX = denied ? Math.sin(resources.elapsed * 48) * 3 : 0;

    ctx.save();
    ctx.translate(shakeX, 0);

    const remaining = Math.floor(resources.current);
    const label = denied
      ? `NO STEAM (${remaining}/${resources.maxCapacity})`
      : resources.isLow
        ? `LOW STEAM ${remaining}/${resources.maxCapacity}`
        : `STEAM ${remaining}/${resources.maxCapacity}`;

    GM.Renderer.drawText(ctx, label, x, y + 11, {
      font: "700 10px system-ui, sans-serif",
      color: denied ? "#fda4af" : resources.isLow ? "#fbbf24" : "#99e9f2"
    });

    const barY = y + 16;
    const barH = h - 18;
    const borderColor = denied
      ? "#fb7185"
      : resources.isLow
        ? `rgba(251, 191, 36, ${0.65 + lowPulse * 0.35})`
        : "rgba(165, 243, 252, 0.35)";

    GM.Renderer.drawRoundedRect(ctx, x, barY, w, barH, 4, {
      fill: "rgba(2, 12, 20, 0.92)",
      stroke: borderColor,
      lineWidth: denied || resources.isLow ? 1.6 : 1.1
    });

    if (ratio > 0.01) {
      const fillW = Math.max(4, (w - 4) * ratio);
      const fillColor = denied
        ? "#fb7185"
        : resources.isLow
          ? lowPulse > 0.5
            ? "#f59e0b"
            : "#fb923c"
          : resources.spendFlashTimer > 0
            ? "#a5f3fc"
            : "#38bdf8";
      GM.Renderer.drawRoundedRect(ctx, x + 2, barY + 2, fillW, barH - 4, 2.5, {
        fill: fillColor
      });
    }

    const costX = x + 2 + (w - 4) * costRatio;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(costX, barY + 1);
    ctx.lineTo(costX, barY + barH - 1);
    ctx.stroke();

    ctx.restore();
  }

  function renderTopBarRow1(ctx, state, activeLevel) {
    const accent = (activeLevel.palette && activeLevel.palette.accent) || "#d4a656";
    const rowY = 8;
    const rowH = 36;

    GM.Renderer.drawRoundedRect(ctx, 16, rowY, 1248, rowH, 7, {
      fill: "rgba(4, 18, 28, 0.86)",
      stroke: state.tempo.isSynchronized
        ? "rgba(94, 234, 212, 0.65)"
        : "rgba(116, 232, 224, 0.3)",
      lineWidth: 1.3
    });

    // 1. Level Number & Level Name
    GM.Renderer.drawRoundedRect(ctx, 24, rowY + 5, 62, 26, 5, {
      fill: "rgba(21, 68, 86, 0.85)",
      stroke: accent,
      lineWidth: 1.2
    });
    GM.Renderer.drawText(
      ctx,
      `LVL ${activeLevel.id}/${GM.Levels.TOTAL_COUNT}`,
      55,
      rowY + 22,
      {
        font: "800 11.5px system-ui, sans-serif",
        color: accent,
        align: "center"
      }
    );
    GM.Renderer.drawText(ctx, activeLevel.name, 96, rowY + 17, {
      font: "700 13.5px system-ui, sans-serif",
      color: "#f0f9fa"
    });
    GM.Renderer.drawText(
      ctx,
      `${activeLevel.timeSignature.beatsPerBar}/${activeLevel.timeSignature.beatUnit} • Diff ${activeLevel.difficulty}/9`,
      96,
      rowY + 30,
      {
        font: "500 10px system-ui, sans-serif",
        color: "#8ebac2"
      }
    );

    // 2. Player Score
    GM.Renderer.drawRoundedRect(ctx, 316, rowY + 4, 128, 28, 5, {
      fill: "rgba(7, 26, 38, 0.85)",
      stroke: "rgba(165, 243, 252, 0.2)",
      lineWidth: 1
    });
    GM.Renderer.drawText(ctx, "SCORE", 326, rowY + 15, {
      font: "700 9.5px system-ui, sans-serif",
      color: "#89b7c0"
    });
    GM.Renderer.drawText(ctx, formatScore(state.score), 326, rowY + 28, {
      font: "800 13.5px system-ui, sans-serif",
      color: "#fef08a"
    });

    // 3. Remaining Timer
    const lowTime = state.remainingTime <= 20;
    const timerPulse = lowTime ? 0.5 + 0.5 * Math.sin(state.elapsedTime * 8) : 0;
    GM.Renderer.drawRoundedRect(ctx, 454, rowY + 4, 114, 28, 5, {
      fill: lowTime ? "rgba(75, 20, 28, 0.88)" : "rgba(7, 26, 38, 0.85)",
      stroke: lowTime
        ? `rgba(251, 113, 133, ${0.65 + timerPulse * 0.35})`
        : "rgba(165, 243, 252, 0.2)",
      lineWidth: lowTime ? 1.4 : 1
    });
    GM.Renderer.drawText(ctx, "TIME LEFT", 464, rowY + 15, {
      font: "700 9.5px system-ui, sans-serif",
      color: lowTime ? "#fda4af" : "#89b7c0"
    });
    GM.Renderer.drawText(ctx, formatTimer(state.remainingTime), 464, rowY + 28, {
      font: "800 13.5px system-ui, sans-serif",
      color: lowTime ? "#fecdd3" : "#e2f6f8"
    });

    // 4. Resource Gauge
    renderResourcePanel(ctx, state.resources, 580, rowY + 3, 198, 29);

    // 5. Suit Integrity
    renderSuitHearts(ctx, state.player, 778, rowY + 18);

    // 6. Sound, Pause, Next & Menu Controls
    const soundBtn = state.soundRect;
    if (soundBtn && state.audio) {
      const sndOn = state.audio.isEnabled();
      GM.Renderer.drawRoundedRect(
        ctx,
        soundBtn.x,
        soundBtn.y,
        soundBtn.width,
        soundBtn.height,
        6,
        {
          fill: state.soundHovered
            ? "rgba(38, 86, 104, 0.94)"
            : sndOn
              ? "rgba(12, 48, 62, 0.88)"
              : "rgba(58, 22, 28, 0.88)",
          stroke: state.soundHovered
            ? accent
            : sndOn
              ? "rgba(94, 234, 212, 0.45)"
              : "rgba(251, 113, 133, 0.55)",
          lineWidth: 1.3
        }
      );
      GM.Renderer.drawText(
        ctx,
        sndOn ? "Snd: On" : "Snd: Off",
        soundBtn.x + soundBtn.width / 2,
        soundBtn.y + 18,
        {
          font: "600 11.5px system-ui, sans-serif",
          color: sndOn ? "#ccfbf1" : "#fecdd3",
          align: "center"
        }
      );
    }

    const levelReadyToAdvance =
      (state.goal ? state.levelWon : state.tempo.syncLocked) &&
      GM.Levels.isLevelUnlocked(state.progression, activeLevel.id + 1);
    if (levelReadyToAdvance && activeLevel.id < GM.Levels.TOTAL_COUNT) {
      const nextBtn = state.nextLevelRect;
      GM.Renderer.drawRoundedRect(
        ctx,
        nextBtn.x,
        nextBtn.y,
        nextBtn.width,
        nextBtn.height,
        6,
        {
          fill: state.nextLevelHovered
            ? "rgba(45, 212, 191, 0.95)"
            : "rgba(20, 128, 118, 0.9)",
          stroke: "#99f6e4",
          lineWidth: 1.5
        }
      );
      GM.Renderer.drawText(
        ctx,
        "Next Depth (N)",
        nextBtn.x + nextBtn.width / 2,
        nextBtn.y + 18,
        {
          font: "700 11.5px system-ui, sans-serif",
          color: "#041a29",
          align: "center"
        }
      );
    }

    const pauseBtn = state.pauseRect;
    if (pauseBtn) {
      GM.Renderer.drawRoundedRect(
        ctx,
        pauseBtn.x,
        pauseBtn.y,
        pauseBtn.width,
        pauseBtn.height,
        6,
        {
          fill: state.pauseHovered
            ? "rgba(38, 86, 104, 0.94)"
            : "rgba(12, 42, 58, 0.88)",
          stroke: state.pauseHovered ? accent : "rgba(165, 243, 252, 0.35)",
          lineWidth: 1.4
        }
      );
      GM.Renderer.drawText(
        ctx,
        "Pause (P)",
        pauseBtn.x + pauseBtn.width / 2,
        pauseBtn.y + 18,
        {
          font: "600 11.5px system-ui, sans-serif",
          color: "#eef9fa",
          align: "center"
        }
      );
    }

    const menuBtn = state.backToMenuRect;
    GM.Renderer.drawRoundedRect(
      ctx,
      menuBtn.x,
      menuBtn.y,
      menuBtn.width,
      menuBtn.height,
      6,
      {
        fill: state.backToMenuHovered
          ? "rgba(26, 98, 114, 0.92)"
          : "rgba(10, 38, 52, 0.88)",
        stroke: state.backToMenuHovered ? accent : "rgba(165, 243, 252, 0.35)",
        lineWidth: 1.4
      }
    );
    GM.Renderer.drawText(
      ctx,
      "Menu (Esc)",
      menuBtn.x + menuBtn.width / 2,
      menuBtn.y + 18,
      {
        font: "600 12px system-ui, sans-serif",
        color: "#eef9fa",
        align: "center"
      }
    );
  }

  function renderTopBarRow2(ctx, state, activeLevel) {
    const accent = (activeLevel.palette && activeLevel.palette.accent) || "#d4a656";
    const tempo = state.tempo;
    const conveyors = state.conveyors;
    const beatsPerBar = tempo.config.beatsPerBar;
    const rowY = 48;
    const rowH = 34;

    GM.Renderer.drawRoundedRect(ctx, 16, rowY, 1248, rowH, 7, {
      fill: tempo.isSynchronized
        ? "rgba(8, 46, 52, 0.88)"
        : "rgba(4, 18, 28, 0.82)",
      stroke: tempo.isSynchronized ? "#5eead4" : "rgba(116, 232, 224, 0.25)",
      lineWidth: tempo.isSynchronized ? 1.6 : 1.1
    });

    const isSplit = Boolean(tempo.mode === "split" && tempo.lanes && tempo.lanes.length >= 2);

    if (isSplit) {
      const l1 = tempo.lanes[0];
      const l2 = tempo.lanes[1];

      // Lane 1 Pendulum vs Target Cadence + Sync Indicator
      GM.Renderer.drawText(ctx, "L1:", 26, rowY + 21, {
        font: "800 11px system-ui, sans-serif",
        color: "#99d5dc"
      });
      GM.Renderer.drawText(
        ctx,
        `${l1.pendulumBpm.toFixed(1)}/${l1.targetBpm} BPM`,
        50,
        rowY + 21,
        {
          font: "800 12px system-ui, sans-serif",
          color: l1.isSynchronized ? "#5eead4" : accent
        }
      );
      GM.Renderer.drawRoundedRect(ctx, 146, rowY + 6, 54, 22, 4, {
        fill: l1.isSynchronized ? "rgba(16, 90, 88, 0.9)" : "rgba(55, 32, 14, 0.85)",
        stroke: l1.isSynchronized ? "#5eead4" : "#f59e0b",
        lineWidth: 1.2
      });
      GM.Renderer.drawText(
        ctx,
        l1.isSynchronized ? "SYNC ✓" : "OFF",
        173,
        rowY + 21,
        {
          font: "800 10px system-ui, sans-serif",
          color: l1.isSynchronized ? "#ccfbf1" : "#fbbf24",
          align: "center"
        }
      );
      renderBeatPips(
        ctx,
        212,
        rowY + 17,
        l1.pendulumBeatCount,
        beatsPerBar,
        l1.pendulumPulse,
        l1.isSynchronized ? "#5eead4" : accent,
        "rgba(152, 196, 204, 0.25)"
      );

      // Divider
      ctx.strokeStyle = "rgba(165, 243, 252, 0.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(272, rowY + 6);
      ctx.lineTo(272, rowY + rowH - 6);
      ctx.stroke();

      // Lane 2 Pendulum vs Target Cadence + Sync Indicator
      GM.Renderer.drawText(ctx, "L2:", 282, rowY + 21, {
        font: "800 11px system-ui, sans-serif",
        color: "#99d5dc"
      });
      GM.Renderer.drawText(
        ctx,
        `${l2.pendulumBpm.toFixed(1)}/${l2.targetBpm} BPM`,
        306,
        rowY + 21,
        {
          font: "800 12px system-ui, sans-serif",
          color: l2.isSynchronized ? "#5eead4" : accent
        }
      );
      GM.Renderer.drawRoundedRect(ctx, 412, rowY + 6, 54, 22, 4, {
        fill: l2.isSynchronized ? "rgba(16, 90, 88, 0.9)" : "rgba(55, 32, 14, 0.85)",
        stroke: l2.isSynchronized ? "#5eead4" : "#f59e0b",
        lineWidth: 1.2
      });
      GM.Renderer.drawText(
        ctx,
        l2.isSynchronized ? "SYNC ✓" : "OFF",
        439,
        rowY + 21,
        {
          font: "800 10px system-ui, sans-serif",
          color: l2.isSynchronized ? "#ccfbf1" : "#fbbf24",
          align: "center"
        }
      );
      renderBeatPips(
        ctx,
        478,
        rowY + 17,
        l2.pendulumBeatCount,
        beatsPerBar,
        l2.pendulumPulse,
        l2.isSynchronized ? "#5eead4" : accent,
        "rgba(152, 196, 204, 0.25)"
      );
    } else {
      // 7. Current Pendulum BPM + Beat Pips
      GM.Renderer.drawText(ctx, "PENDULUM BPM:", 28, rowY + 21, {
        font: "700 10.5px system-ui, sans-serif",
        color: "#8ebac2"
      });
      GM.Renderer.drawText(ctx, `${tempo.pendulumBpm.toFixed(1)}`, 120, rowY + 21, {
        font: "800 13.5px system-ui, sans-serif",
        color: tempo.isSynchronized ? "#5eead4" : accent
      });
      renderBeatPips(
        ctx,
        166,
        rowY + 17,
        tempo.pendulumBeatCount,
        beatsPerBar,
        tempo.pendulumPulse,
        tempo.isSynchronized ? "#5eead4" : accent,
        "rgba(152, 196, 204, 0.25)"
      );

      // Divider
      ctx.strokeStyle = "rgba(165, 243, 252, 0.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(272, rowY + 6);
      ctx.lineTo(272, rowY + rowH - 6);
      ctx.stroke();

      // 8. Target Platform Cadence + Beat Pips
      const instWarn = tempo.instabilityState === "warning";
      const instUnstable = tempo.instabilityState === "unstable";
      const cadenceColor = instUnstable
        ? "#fb7185"
        : instWarn
          ? "#fbbf24"
          : "#5eead4";
      const targetLabel =
        tempo.totalTargets > 1
          ? `TARGET (${tempo.targetIndex + 1}/${tempo.totalTargets}):`
          : "TARGET CADENCE:";

      GM.Renderer.drawText(ctx, targetLabel, 282, rowY + 21, {
        font: "700 10.5px system-ui, sans-serif",
        color: instWarn || instUnstable ? cadenceColor : "#8ebac2"
      });
      GM.Renderer.drawText(ctx, `${tempo.targetBpm} BPM`, 388, rowY + 21, {
        font: "800 13.5px system-ui, sans-serif",
        color: cadenceColor
      });
      renderBeatPips(
        ctx,
        458,
        rowY + 17,
        tempo.platformBeatCount,
        beatsPerBar,
        tempo.platformPulse,
        cadenceColor,
        "rgba(94, 234, 212, 0.22)"
      );
    }

    // Divider
    ctx.beginPath();
    ctx.moveTo(558, rowY + 6);
    ctx.lineTo(558, rowY + rowH - 6);
    ctx.stroke();

    // 9. Mechanism Activation Count & Conveyor Reversal Warning
    const convEnabled = Boolean(conveyors && conveyors.enabled);
    const warnActive = Boolean(convEnabled && conveyors.warningActive);
    const reversedFlash = Boolean(convEnabled && conveyors.reversalAnim > 0.08);
    const warnPulse = warnActive ? 0.5 + 0.5 * Math.sin(state.elapsedTime * 10) : 0;

    GM.Renderer.drawText(
      ctx,
      `ACTIVATIONS: ${state.mechanismActivations}`,
      570,
      rowY + 14,
      {
        font: "700 10.5px system-ui, sans-serif",
        color: "#cfeff2"
      }
    );

    if (convEnabled) {
      GM.Renderer.drawText(
        ctx,
        `Cycle ${conveyors.activationCount}/3`,
        570,
        rowY + 27,
        {
          font: "600 10px system-ui, sans-serif",
          color: warnActive ? "#fde047" : "#8ebac2"
        }
      );

      // 3 cycle pips
      for (let p = 0; p < 3; p += 1) {
        ctx.fillStyle =
          p < conveyors.activationCount
            ? warnActive
              ? "#fbbf24"
              : accent
            : "rgba(152, 196, 204, 0.25)";
        ctx.beginPath();
        ctx.arc(642 + p * 12, rowY + 24, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Conveyor Reversal Warning Pill
      const warnX = 684;
      const warnW = 166;
      if (warnActive) {
        GM.Renderer.drawRoundedRect(ctx, warnX, rowY + 5, warnW, 24, 5, {
          fill: `rgba(120, 40, 12, ${0.85 + warnPulse * 0.15})`,
          stroke: "#fbbf24",
          lineWidth: 1.6
        });
        GM.Renderer.drawText(ctx, "WARN: REVERSAL NEXT!", warnX + warnW / 2, rowY + 21, {
          font: "800 10.5px system-ui, sans-serif",
          color: "#fef08a",
          align: "center"
        });
      } else if (reversedFlash) {
        GM.Renderer.drawRoundedRect(ctx, warnX, rowY + 5, warnW, 24, 5, {
          fill: "rgba(14, 78, 84, 0.92)",
          stroke: "#5eead4",
          lineWidth: 1.5
        });
        GM.Renderer.drawText(ctx, "BELTS REVERSED!", warnX + warnW / 2, rowY + 21, {
          font: "800 10.5px system-ui, sans-serif",
          color: "#ccfbf1",
          align: "center"
        });
      } else {
        GM.Renderer.drawRoundedRect(ctx, warnX, rowY + 5, warnW, 24, 5, {
          fill: "rgba(8, 28, 40, 0.8)",
          stroke: "rgba(165, 243, 252, 0.2)",
          lineWidth: 1
        });
        GM.Renderer.drawText(ctx, "CONVEYORS: STEADY", warnX + warnW / 2, rowY + 21, {
          font: "700 10.5px system-ui, sans-serif",
          color: "#99d5dc",
          align: "center"
        });
      }
    } else {
      GM.Renderer.drawText(ctx, "Conveyors unlock Lv 3", 570, rowY + 27, {
        font: "500 10px system-ui, sans-serif",
        color: "#6e98a1"
      });
    }

    // Divider
    ctx.strokeStyle = "rgba(165, 243, 252, 0.16)";
    ctx.beginPath();
    ctx.moveTo(862, rowY + 6);
    ctx.lineTo(862, rowY + rowH - 6);
    ctx.stroke();

    // 10. Level Objective & Progress
    const objTitle =
      (activeLevel.objective && activeLevel.objective.title) ||
      `Sync Pendulum to ${tempo.targetBpm} BPM`;
    const pct = Math.round(state.objectiveProgress * 100);
    const barX = 874;
    const barW = 376;

    GM.Renderer.drawText(
      ctx,
      tempo.syncLocked ? `OBJ COMPLETE: ${objTitle}` : `OBJ: ${objTitle}`,
      barX,
      rowY + 14,
      {
        font: "700 10.5px system-ui, sans-serif",
        color: tempo.syncLocked ? "#5eead4" : "#e5f6f8"
      }
    );
    GM.Renderer.drawText(ctx, `${pct}%`, barX + barW, rowY + 14, {
      font: "800 11px system-ui, sans-serif",
      color: tempo.syncLocked ? "#5eead4" : accent,
      align: "right"
    });

    GM.Renderer.drawRoundedRect(ctx, barX, rowY + 19, barW, 10, 4, {
      fill: "rgba(2, 10, 16, 0.9)",
      stroke: "rgba(165, 243, 252, 0.25)",
      lineWidth: 1
    });

    if (state.objectiveProgress > 0.01) {
      GM.Renderer.drawRoundedRect(
        ctx,
        barX + 2,
        rowY + 21,
        Math.max(6, (barW - 4) * state.objectiveProgress),
        6,
        3,
        {
          fill: tempo.syncLocked
            ? "#5eead4"
            : tempo.isSynchronized
              ? "#2dd4bf"
              : accent
        }
      );
    }
  }

  function renderCrossingBanner(ctx, state) {
    const safety = state.crossingSafety;
    if (!safety || safety.totalCount <= 0) return;

    const badgeW = 480;
    const badgeX = (1280 - badgeW) / 2;
    const badgeY = 720 - 32;
    GM.Renderer.drawRoundedRect(ctx, badgeX, badgeY, badgeW, 24, 5, {
      fill: safety.safe ? "rgba(8, 52, 54, 0.88)" : "rgba(48, 26, 12, 0.86)",
      stroke: safety.safe ? "#5eead4" : "#f59e0b",
      lineWidth: 1.3
    });
    GM.Renderer.drawText(
      ctx,
      `CROSSING (${safety.safeCount}/${safety.totalCount}): ${safety.reason}`,
      640,
      badgeY + 16,
      {
        font: "700 11.5px system-ui, sans-serif",
        color: safety.safe ? "#5eead4" : "#fbbf24",
        align: "center"
      }
    );
  }

  function renderHud(ctx, state, activeLevel) {
    renderTopBarRow1(ctx, state, activeLevel);
    renderTopBarRow2(ctx, state, activeLevel);
    renderCrossingBanner(ctx, state);
  }

  GM.Hud = {
    render: renderHud,
    formatTimer: formatTimer,
    formatScore: formatScore
  };
})(window);
