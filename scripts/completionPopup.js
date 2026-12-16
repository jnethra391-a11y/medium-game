(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  const POPUP_CONFIGS = Object.freeze({
    1: {
      congrats: "Excellent work, Captain! You mastered basic weight sliding.",
      nextChallenge: "NEXT: Level 2 – Synchronize two platforms across split lanes.",
      nextInstructions:
        "Use Tab (or 1 / 2) to switch between Port & Starboard tracks, adjust both weights with Drag or Q/E, then cross both ferries."
    },
    2: {
      congrats: "Amazing! Both platforms are synchronized.",
      nextChallenge:
        "NEXT: Level 3 – Watch every third activation because conveyors will reverse.",
      nextInstructions:
        "Track the 3-step Cycle LEDs! Every 3rd mechanism activation flips belt directions and shifts the current BPM."
    },
    3: {
      congrats: "Fantastic! You survived the reversing currents.",
      nextChallenge:
        "NEXT: Level 4 – Avoid moving cannon ballast while synchronizing platforms.",
      nextInstructions:
        "Watch for red breech sparks and 'ROLLING!' rail telegraphs, jump over rolling cannons, and conserve Steam carefully."
    },
    4: {
      congrats: "Great job! You navigated the cannon chamber.",
      nextChallenge:
        "NEXT: Level 5 – Handle unstable tempos and adjust your pendulum weights.",
      nextInstructions:
        "Listen for tempo warning chimes, adapt ballast positions as target BPM shifts, and stay calm during temporary surges."
    },
    5: {
      congrats: "Outstanding! You mastered unstable rhythms.",
      nextChallenge:
        "NEXT: Level 6 – Control two independent metronomes across separate decks.",
      nextInstructions:
        "Balance Upper Deck (112 BPM) and Lower Deck (126 BPM) chronometers simultaneously while timing 3 reversing deck belts."
    },
    6: {
      congrats: "Excellent sailing! Both decks are under control.",
      nextChallenge:
        "NEXT: Level 7 – Manage limited resources in the flooded cargo hold.",
      nextInstructions:
        "Climb synchronized high platforms before bilge water rises, dodge swaying cargo crates, and budget your strict Steam cap."
    },
    7: {
      congrats: "Incredible! You survived the flooded cargo hold.",
      nextChallenge:
        "NEXT: Level 8 – Combine all previous mechanics in the Captain's Engine.",
      nextInstructions:
        "Stay sharp through 4 changing tempos, 5 reversing belts, elevated cannon ballast, and tight Steam recovery."
    },
    8: {
      congrats: "Brilliant work! You conquered the Captain's Engine.",
      nextChallenge:
        "NEXT: Level 9 – Prepare for the ultimate Galleon Master Challenge.",
      nextInstructions:
        "Synchronize two unstable split lanes at high speed, outmaneuver cannons & reversals, and ring the Sovereign Bell!"
    },
    9: {
      congrats:
        "LEGENDARY CAPTAIN! You mastered every rigging-ballast mechanism and conquered the sunken galleon! You have completed all 9 levels!",
      nextChallenge: null,
      nextInstructions: null
    }
  });

  function createPopupState() {
    return {
      visible: false,
      animProgress: 0,
      levelId: 1,
      continueRect: { x: 0, y: 0, width: 170, height: 46 },
      replayRect: { x: 0, y: 0, width: 146, height: 46 },
      menuRect: { x: 0, y: 0, width: 154, height: 46 },
      continueHovered: false,
      replayHovered: false,
      menuHovered: false
    };
  }

  function openPopup(popup, levelId) {
    if (!popup) return;
    popup.visible = true;
    popup.animProgress = 0;
    popup.levelId = levelId;
    popup.continueHovered = false;
    popup.replayHovered = false;
    popup.menuHovered = false;
  }

  function closePopup(popup) {
    if (!popup) return;
    popup.visible = false;
    popup.animProgress = 0;
  }

  function computePerformance(state, activeLevel) {
    const totalLimit = activeLevel.timeLimitSeconds || 120;
    const timeRatio = Math.max(0, Math.min(1, state.remainingTime / totalLimit));
    const hpRatio = state.player ? state.player.hp / state.player.maxHp : 1;

    let stars = 1;
    let rating = "Steady Sailor";
    if (hpRatio >= 1 && timeRatio >= 0.32) {
      stars = 3;
      rating = "Master Quartermaster";
    } else if (hpRatio >= 0.66 && timeRatio >= 0.16) {
      stars = 2;
      rating = "Skilled Navigator";
    }

    return {
      stars: stars,
      rating: rating,
      hp: state.player ? state.player.hp : 3,
      maxHp: state.player ? state.player.maxHp : 3
    };
  }

  function layoutButtons(popup, isFinal) {
    const btnY = isFinal ? 470 : 488;
    const btnH = 46;
    if (isFinal) {
      popup.continueRect = { x: -9999, y: -9999, width: 0, height: 0 };
      popup.replayRect = { x: 640 - 166, y: btnY, width: 152, height: btnH };
      popup.menuRect = { x: 640 + 14, y: btnY, width: 152, height: btnH };
    } else {
      popup.continueRect = { x: 640 - 252, y: btnY, width: 172, height: btnH };
      popup.replayRect = { x: 640 - 66, y: btnY, width: 142, height: btnH };
      popup.menuRect = { x: 640 + 90, y: btnY, width: 162, height: btnH };
    }
  }

  function wrapLines(ctx, text, maxWidth, font) {
    if (!text) return [];
    ctx.save();
    ctx.font = font;
    const words = text.split(/\s+/);
    const lines = [];
    let current = "";
    for (let i = 0; i < words.length; i += 1) {
      const test = current ? `${current} ${words[i]}` : words[i];
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = words[i];
      }
    }
    if (current) lines.push(current);
    ctx.restore();
    return lines;
  }

  function drawWrappedText(ctx, text, cx, startY, maxWidth, lineHeight, options) {
    const lines = wrapLines(ctx, text, maxWidth, options.font);
    for (let i = 0; i < lines.length; i += 1) {
      GM.Renderer.drawText(ctx, lines[i], cx, startY + i * lineHeight, options);
    }
    return lines.length;
  }

  function updatePopup(popup, input, dt, state, activeLevel, callbacks) {
    // Safety guard: never allow popup interaction if level is not won or was lost
    if (!popup || !popup.visible || !state.levelWon || state.levelFailed) {
      return;
    }

    popup.animProgress = Math.min(1, popup.animProgress + dt * 5.2);

    const hasNext = activeLevel.id < GM.Levels.TOTAL_COUNT;
    const isFinal = !hasNext || Boolean(activeLevel.finalChallenge);
    layoutButtons(popup, isFinal);

    const pointer = input.getPointer();
    popup.continueHovered =
      !isFinal &&
      pointer.inside &&
      GM.Collision.pointInRect(pointer.x, pointer.y, popup.continueRect);
    popup.replayHovered =
      pointer.inside &&
      GM.Collision.pointInRect(pointer.x, pointer.y, popup.replayRect);
    popup.menuHovered =
      pointer.inside &&
      GM.Collision.pointInRect(pointer.x, pointer.y, popup.menuRect);

    if (
      !isFinal &&
      (input.wasKeyPressed("Enter") ||
        input.wasKeyPressed("KeyN") ||
        input.wasKeyPressed("Space") ||
        (popup.continueHovered && pointer.justPressed))
    ) {
      if (callbacks && typeof callbacks.onContinue === "function") {
        callbacks.onContinue(activeLevel.id + 1);
      }
      return;
    }

    if (input.wasKeyPressed("KeyR") || (popup.replayHovered && pointer.justPressed)) {
      if (callbacks && typeof callbacks.onReplay === "function") {
        callbacks.onReplay(activeLevel.id);
      }
      return;
    }

    if (input.wasKeyPressed("Escape") || (popup.menuHovered && pointer.justPressed)) {
      if (callbacks && typeof callbacks.onMainMenu === "function") {
        callbacks.onMainMenu();
      }
    }
  }

  function drawPopupButton(ctx, rect, label, hovered, variant, accentColor) {
    const scale = hovered ? 1.03 : 1.0;
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    const rx = -rect.width / 2;
    const ry = -rect.height / 2;

    let fill = hovered ? "rgba(38, 68, 86, 0.96)" : "rgba(16, 38, 54, 0.92)";
    let stroke = accentColor || "rgba(165, 243, 252, 0.45)";
    let textColor = "#eef9fa";

    if (variant === "primary") {
      fill = hovered ? "rgba(45, 212, 191, 0.98)" : "rgba(20, 142, 130, 0.94)";
      stroke = "#99f6e4";
      textColor = "#041a29";
      if (hovered) {
        ctx.shadowColor = "#5eead4";
        ctx.shadowBlur = 14;
      }
    } else if (variant === "gold" && hovered) {
      ctx.shadowColor = "#f6bd60";
      ctx.shadowBlur = 12;
    }

    GM.Renderer.drawRoundedRect(ctx, rx, ry, rect.width, rect.height, 8, {
      fill: fill,
      stroke: stroke,
      lineWidth: variant === "primary" ? 2 : 1.5
    });
    ctx.shadowBlur = 0;

    GM.Renderer.drawText(ctx, label, 0, 5, {
      font: variant === "primary" ? "800 14.5px system-ui, sans-serif" : "600 14px system-ui, sans-serif",
      color: textColor,
      align: "center"
    });
    ctx.restore();
  }

  function renderPopup(ctx, popup, state, activeLevel) {
    // Strictly never render if level is incomplete or lost
    if (!popup || !popup.visible || !state.levelWon || state.levelFailed) {
      return;
    }

    const cfg = POPUP_CONFIGS[activeLevel.id] || POPUP_CONFIGS[1];
    const hasNext = activeLevel.id < GM.Levels.TOTAL_COUNT;
    const isFinal = !hasNext || Boolean(activeLevel.finalChallenge);
    layoutButtons(popup, isFinal);

    const perf = computePerformance(state, activeLevel);
    const ease = 1 - Math.pow(1 - popup.animProgress, 3);
    const scale = 0.92 + 0.08 * ease;

    const cardW = 660;
    const cardH = isFinal ? 364 : 410;
    const cardX = -cardW / 2;
    const cardY = -cardH / 2;
    const centerY = isFinal ? 348 : 356;

    ctx.save();
    ctx.fillStyle = `rgba(2, 10, 18, ${0.78 * ease})`;
    ctx.fillRect(0, 0, 1280, 720);

    ctx.translate(640, centerY);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.max(0.05, ease);

    const borderColor = isFinal ? "#f6bd60" : "#5eead4";
    ctx.shadowColor = borderColor;
    ctx.shadowBlur = isFinal ? 26 : 18;

    GM.Renderer.drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16, {
      fill: isFinal ? "rgba(22, 16, 30, 0.97)" : "rgba(6, 26, 38, 0.96)",
      stroke: borderColor,
      lineWidth: isFinal ? 2.6 : 2.2
    });
    ctx.shadowBlur = 0;

    // Header badge: Level Number & Name
    GM.Renderer.drawRoundedRect(ctx, -185, cardY + 18, 370, 26, 13, {
      fill: isFinal ? "rgba(104, 66, 18, 0.72)" : "rgba(14, 62, 74, 0.78)",
      stroke: isFinal ? "#f6bd60" : "rgba(94, 234, 212, 0.55)",
      lineWidth: 1.2
    });
    GM.Renderer.drawText(
      ctx,
      `LEVEL ${activeLevel.id} COMPLETE  •  ${activeLevel.name.toUpperCase()}`,
      0,
      cardY + 35,
      {
        font: "800 11.5px system-ui, sans-serif",
        color: isFinal ? "#fde68a" : "#99f6e4",
        align: "center"
      }
    );

    // Main title (Special Final Victory header on Level 9)
    GM.Renderer.drawText(
      ctx,
      isFinal ? "FINAL VICTORY — GALLEON MASTER!" : "VOYAGE COMPLETE!",
      0,
      cardY + 76,
      {
        font: "800 28px system-ui, sans-serif",
        color: isFinal ? "#f6bd60" : "#5eead4",
        align: "center"
      }
    );

    // Performance Stars & Score Box
    GM.Renderer.drawRoundedRect(ctx, cardX + 28, cardY + 92, cardW - 56, 54, 10, {
      fill: "rgba(3, 14, 22, 0.82)",
      stroke: "rgba(165, 243, 252, 0.22)",
      lineWidth: 1.1
    });

    let starLine = "";
    for (let s = 0; s < 3; s += 1) {
      starLine += s < perf.stars ? "★ " : "☆ ";
    }
    GM.Renderer.drawText(
      ctx,
      `${starLine.trim()}   ${perf.rating}`,
      0,
      cardY + 114,
      {
        font: "800 14.5px system-ui, sans-serif",
        color: "#fbbf24",
        align: "center"
      }
    );
    GM.Renderer.drawText(
      ctx,
      `Score: ${GM.Hud.formatScore(state.score)}   •   Time Left: ${GM.Hud.formatTimer(state.remainingTime)}   •   Suit: ${perf.hp}/${perf.maxHp}   •   Activations: ${state.mechanismActivations}`,
      0,
      cardY + 135,
      {
        font: "600 12.5px system-ui, sans-serif",
        color: "#d4eff2",
        align: "center"
      }
    );

    // Unique Congratulation Message
    drawWrappedText(ctx, cfg.congrats, 0, cardY + 174, cardW - 76, 20, {
      font: isFinal ? "700 15.5px system-ui, sans-serif" : "600 14.5px system-ui, sans-serif",
      color: isFinal ? "#fef3c7" : "#f0fdfa",
      align: "center"
    });

    if (!isFinal && cfg.nextChallenge) {
      // Next Level Challenge & Instructions Panel (Levels 1-8 only)
      GM.Renderer.drawRoundedRect(ctx, cardX + 28, cardY + 214, cardW - 56, 110, 10, {
        fill: "rgba(10, 36, 50, 0.85)",
        stroke: "rgba(94, 234, 212, 0.34)",
        lineWidth: 1.3
      });

      drawWrappedText(ctx, cfg.nextChallenge, 0, cardY + 238, cardW - 88, 19, {
        font: "800 13.5px system-ui, sans-serif",
        color: "#5eead4",
        align: "center"
      });

      if (cfg.nextInstructions) {
        drawWrappedText(
          ctx,
          `HOW TO PLAY NEXT: ${cfg.nextInstructions}`,
          0,
          cardY + 280,
          cardW - 92,
          17,
          {
            font: "500 12.5px system-ui, sans-serif",
            color: "#cbe8ed",
            align: "center"
          }
        );
      }
    } else if (isFinal) {
      // Special Level 9 Mastery Plaque instead of next-level instructions
      GM.Renderer.drawRoundedRect(ctx, cardX + 40, cardY + 228, cardW - 80, 56, 10, {
        fill: "rgba(74, 46, 14, 0.55)",
        stroke: "#f6bd60",
        lineWidth: 1.5
      });
      GM.Renderer.drawText(
        ctx,
        "ALL 9 SUNKEN DEPTHS COMPLETED — CAPTAIN'S LEGACY SEALED",
        0,
        cardY + 261,
        {
          font: "800 13px system-ui, sans-serif",
          color: "#fde68a",
          align: "center"
        }
      );
    }

    ctx.restore();

    // Draw interactive buttons in screen coordinates so rects match hitboxes 1:1
    ctx.save();
    ctx.globalAlpha = Math.max(0.05, ease);
    if (!isFinal) {
      drawPopupButton(
        ctx,
        popup.continueRect,
        "Continue (Enter)",
        popup.continueHovered,
        "primary",
        borderColor
      );
    }
    drawPopupButton(
      ctx,
      popup.replayRect,
      "Replay (R)",
      popup.replayHovered,
      isFinal ? "gold" : "secondary",
      borderColor
    );
    drawPopupButton(
      ctx,
      popup.menuRect,
      "Main Menu (Esc)",
      popup.menuHovered,
      isFinal ? "gold" : "secondary",
      borderColor
    );
    ctx.restore();
  }

  GM.CompletionPopup = {
    create: createPopupState,
    open: openPopup,
    close: closePopup,
    update: updatePopup,
    render: renderPopup,
    getConfigForLevel: (levelId) => POPUP_CONFIGS[levelId] || POPUP_CONFIGS[1]
  };
})(window);
