(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  function createMenuState(width, height) {
    const buttonW = 310;
    const buttonH = 54;
    const centerX = (width - buttonW) / 2;
    const startY = 278;
    const gap = 16;

    const mainButtons = [
      {
        id: "play",
        label: "Play",
        x: centerX,
        y: startY,
        width: buttonW,
        height: buttonH,
        hover: 0,
        press: 0,
        ripple: 0
      },
      {
        id: "levels",
        label: "Level Selection",
        x: centerX,
        y: startY + (buttonH + gap),
        width: buttonW,
        height: buttonH,
        hover: 0,
        press: 0,
        ripple: 0
      },
      {
        id: "howto",
        label: "How to Play",
        x: centerX,
        y: startY + (buttonH + gap) * 2,
        width: buttonW,
        height: buttonH,
        hover: 0,
        press: 0,
        ripple: 0
      },
      {
        id: "sound",
        label: "Sound: On",
        x: centerX,
        y: startY + (buttonH + gap) * 3,
        width: buttonW,
        height: buttonH,
        hover: 0,
        press: 0,
        ripple: 0
      }
    ];

    // 9-level selection card rects inside overlay panel
    const levels = GM.Levels.getAll();
    const cols = 3;
    const cardW = 290;
    const cardH = 104;
    const gapX = 24;
    const gapY = 18;
    const gridW = cols * cardW + (cols - 1) * gapX;
    const gridStartX = (width - gridW) / 2;
    const gridStartY = 192;

    const levelCards = levels.map((lvl, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      return {
        levelId: lvl.id,
        x: gridStartX + col * (cardW + gapX),
        y: gridStartY + row * (cardH + gapY),
        width: cardW,
        height: cardH,
        hover: 0,
        press: 0
      };
    });

    const backButton = {
      id: "back",
      label: "Back to Menu",
      x: (width - 220) / 2,
      y: height - 92,
      width: 220,
      height: 46,
      hover: 0,
      press: 0,
      ripple: 0
    };

    const closeHowToButton = {
      id: "close-howto",
      label: "Got It",
      x: (width - 220) / 2,
      y: height - 122,
      width: 220,
      height: 48,
      hover: 0,
      press: 0,
      ripple: 0
    };

    return {
      width: width,
      height: height,
      subScreen: "main", // "main" | "levels" | "howto"
      focusedIndex: 0,
      lastHoveredId: null,
      activePressedId: null,
      mainButtons: mainButtons,
      levelCards: levelCards,
      backButton: backButton,
      closeHowToButton: closeHowToButton
    };
  }

  function animateButton(btn, isHovered, isPressed, dt) {
    const hoverTarget = isHovered ? 1 : 0;
    const pressTarget = isPressed ? 1 : 0;
    const rate = Math.min(1, dt * 14);
    btn.hover += (hoverTarget - btn.hover) * rate;
    btn.press += (pressTarget - btn.press) * Math.min(1, dt * 22);
    if (btn.ripple > 0) {
      btn.ripple = Math.max(0, btn.ripple - dt * 2.6);
    }
  }

  function triggerMainAction(menu, actionId, progression, audio, callbacks) {
    if (actionId === "play") {
      const targetId = GM.Levels.getPlayTargetLevelId(progression);
      if (callbacks && typeof callbacks.onStartLevel === "function") {
        callbacks.onStartLevel(targetId);
      }
    } else if (actionId === "levels") {
      menu.subScreen = "levels";
      menu.lastHoveredId = null;
    } else if (actionId === "howto") {
      menu.subScreen = "howto";
      menu.lastHoveredId = null;
    } else if (actionId === "sound") {
      if (audio) {
        audio.toggle();
      }
    }
  }

  function updateButtonList(menu, buttons, pointer, audio, dt, onClick) {
    let hoveredId = null;

    for (let i = 0; i < buttons.length; i += 1) {
      const btn = buttons[i];
      const hit = pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, btn);
      if (hit) {
        hoveredId = btn.id;
        menu.focusedIndex = i;
      }

      if (hit && pointer.justPressed) {
        menu.activePressedId = btn.id;
      }

      const isPressed =
        menu.activePressedId === btn.id && pointer.isDown && hit;

      if (menu.activePressedId === btn.id && pointer.justReleased) {
        menu.activePressedId = null;
        if (hit) {
          btn.ripple = 1;
          if (audio && btn.id !== "sound") {
            audio.playClick();
          }
          onClick(btn);
        }
      }

      animateButton(btn, hit || (menu.subScreen === "main" && menu.focusedIndex === i), isPressed, dt);
    }

    if (hoveredId && hoveredId !== menu.lastHoveredId && audio) {
      audio.playHover();
    }
    menu.lastHoveredId = hoveredId;
  }

  function updateMenu(menu, input, dt, progression, audio, callbacks) {
    const pointer = input.getPointer();

    // Sync Sound button label & Play sub-label
    const soundBtn = menu.mainButtons.find((b) => b.id === "sound");
    if (soundBtn && audio) {
      soundBtn.label = audio.isEnabled() ? "Sound: On" : "Sound: Off";
    }

    const playBtn = menu.mainButtons.find((b) => b.id === "play");
    if (playBtn) {
      const targetId = GM.Levels.getPlayTargetLevelId(progression);
      playBtn.label =
        progression && progression.hasSave && targetId > 1
          ? `Play (Level ${targetId})`
          : "Play";
    }

    if (menu.subScreen === "main") {
      if (input.wasKeyPressed("ArrowDown") || input.wasKeyPressed("KeyS")) {
        menu.focusedIndex = (menu.focusedIndex + 1) % menu.mainButtons.length;
        if (audio) audio.playHover();
      } else if (input.wasKeyPressed("ArrowUp") || input.wasKeyPressed("KeyW")) {
        menu.focusedIndex =
          (menu.focusedIndex - 1 + menu.mainButtons.length) % menu.mainButtons.length;
        if (audio) audio.playHover();
      } else if (input.wasKeyPressed("Enter") || input.wasKeyPressed("Space")) {
        const focused = menu.mainButtons[menu.focusedIndex];
        if (focused) {
          focused.ripple = 1;
          if (audio && focused.id !== "sound") audio.playClick();
          triggerMainAction(menu, focused.id, progression, audio, callbacks);
        }
      }

      updateButtonList(menu, menu.mainButtons, pointer, audio, dt, (btn) => {
        triggerMainAction(menu, btn.id, progression, audio, callbacks);
      });
    } else if (menu.subScreen === "levels") {
      if (input.wasKeyPressed("Escape")) {
        if (audio) audio.playClick();
        menu.subScreen = "main";
        return;
      }

      let hoveredCardId = null;
      for (let i = 0; i < menu.levelCards.length; i += 1) {
        const card = menu.levelCards[i];
        const unlocked = progression.unlockedIds.has(card.levelId);
        const hit = pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, card);
        if (hit && unlocked) {
          hoveredCardId = `card-${card.levelId}`;
        }
        if (hit && unlocked && pointer.justPressed) {
          menu.activePressedId = `card-${card.levelId}`;
        }
        const isPressed =
          menu.activePressedId === `card-${card.levelId}` && pointer.isDown && hit;

        if (menu.activePressedId === `card-${card.levelId}` && pointer.justReleased) {
          menu.activePressedId = null;
          if (hit && unlocked) {
            if (audio) audio.playClick();
            if (callbacks && typeof callbacks.onStartLevel === "function") {
              callbacks.onStartLevel(card.levelId);
            }
            return;
          }
        }
        animateButton(card, hit && unlocked, isPressed, dt);
      }

      if (hoveredCardId && hoveredCardId !== menu.lastHoveredId && audio) {
        audio.playHover();
      }
      if (hoveredCardId) {
        menu.lastHoveredId = hoveredCardId;
      }

      updateButtonList(menu, [menu.backButton], pointer, audio, dt, () => {
        menu.subScreen = "main";
      });
    } else if (menu.subScreen === "howto") {
      if (
        input.wasKeyPressed("Escape") ||
        input.wasKeyPressed("Enter") ||
        input.wasKeyPressed("Space")
      ) {
        if (audio) audio.playClick();
        menu.subScreen = "main";
        return;
      }

      updateButtonList(menu, [menu.closeHowToButton], pointer, audio, dt, () => {
        menu.subScreen = "main";
      });
    }

    if (pointer.justReleased) {
      menu.activePressedId = null;
    }
  }

  function drawStyledButton(ctx, btn, accentColor, isPrimary) {
    const scale = 1 + btn.hover * 0.035 - btn.press * 0.03;
    const liftY = -btn.hover * 2 + btn.press * 2.5;
    const cx = btn.x + btn.width / 2;
    const cy = btn.y + btn.height / 2 + liftY;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    const w = btn.width;
    const h = btn.height;
    const rx = -w / 2;
    const ry = -h / 2;

    // Soft underwater glow on hover
    if (btn.hover > 0.02) {
      ctx.shadowColor = isPrimary ? accentColor : "rgba(94, 234, 212, 0.55)";
      ctx.shadowBlur = 18 * btn.hover;
    }

    const grad = ctx.createLinearGradient(0, ry, 0, ry + h);
    if (isPrimary) {
      grad.addColorStop(0, btn.hover > 0.4 ? "#257082" : "#1a5363");
      grad.addColorStop(1, "#0c2b38");
    } else {
      grad.addColorStop(0, btn.hover > 0.4 ? "#174254" : "#102f3d");
      grad.addColorStop(1, "#081c26");
    }

    GM.Renderer.drawRoundedRect(ctx, rx, ry, w, h, 10, {
      fill: grad,
      stroke: btn.hover > 0.15 ? accentColor : "rgba(165, 243, 252, 0.35)",
      lineWidth: btn.hover > 0.15 ? 2.4 : 1.5
    });

    // Click ripple highlight
    if (btn.ripple > 0) {
      ctx.globalAlpha = btn.ripple * 0.35;
      GM.Renderer.drawRoundedRect(ctx, rx + 3, ry + 3, w - 6, h - 6, 8, {
        fill: "#a5f3fc"
      });
      ctx.globalAlpha = 1;
    }

    // Brass corner rivets
    ctx.shadowBlur = 0;
    ctx.fillStyle = accentColor;
    const rivets = [
      [rx + 12, 0],
      [rx + w - 12, 0]
    ];
    for (let i = 0; i < rivets.length; i += 1) {
      ctx.beginPath();
      ctx.arc(rivets[i][0], rivets[i][1], 3, 0, Math.PI * 2);
      ctx.fill();
    }

    GM.Renderer.drawText(ctx, btn.label, 0, 6, {
      font: "700 18px system-ui, sans-serif",
      color: btn.hover > 0.3 ? "#ffffff" : "#dff5f6",
      align: "center"
    });

    ctx.restore();
  }

  function renderTitleBanner(ctx, width, elapsed, accentColor) {
    const bob = Math.sin(elapsed * 1.5) * 4;
    const cx = width / 2;

    // Subtle dark scrim behind menu center for readability
    GM.Renderer.drawRoundedRect(ctx, cx - 290, 62, 580, 520, 18, {
      fill: "rgba(3, 16, 26, 0.56)",
      stroke: "rgba(116, 232, 224, 0.24)",
      lineWidth: 1.5
    });

    // Animated miniature swinging metronome crest
    ctx.save();
    ctx.translate(cx, 128 + bob);
    const swing = Math.sin(elapsed * 2.2) * 0.42;
    ctx.fillStyle = "rgba(12, 38, 52, 0.9)";
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-22, 16);
    ctx.lineTo(-10, -24);
    ctx.lineTo(10, -24);
    ctx.lineTo(22, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.rotate(swing);
    ctx.strokeStyle = "#f4f7fb";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, -34);
    ctx.stroke();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(0, -22, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    GM.Renderer.drawText(ctx, "GALLEON METRONOME", cx, 198 + bob * 0.5, {
      font: "800 44px system-ui, sans-serif",
      color: "#f2fafb",
      align: "center"
    });

    GM.Renderer.drawText(
      ctx,
      "Keep the Sunken Ship Steady Through Nine Tempest Seas",
      cx,
      230 + bob * 0.5,
      {
        font: "500 15px system-ui, sans-serif",
        color: accentColor,
        align: "center"
      }
    );
  }

  function renderMainScreen(ctx, menu, elapsed, accentColor) {
    renderTitleBanner(ctx, menu.width, elapsed, accentColor);

    for (let i = 0; i < menu.mainButtons.length; i += 1) {
      const btn = menu.mainButtons[i];
      drawStyledButton(ctx, btn, accentColor, btn.id === "play");
    }

    GM.Renderer.drawText(
      ctx,
      "Use Mouse or Arrow Keys + Enter to navigate",
      menu.width / 2,
      562,
      {
        font: "400 13px system-ui, sans-serif",
        color: "#99c8ce",
        align: "center"
      }
    );
  }

  function renderLevelSelection(ctx, menu, progression, accentColor) {
    GM.Renderer.drawRoundedRect(ctx, 110, 64, menu.width - 220, menu.height - 116, 16, {
      fill: "rgba(3, 16, 26, 0.84)",
      stroke: "rgba(116, 232, 224, 0.34)",
      lineWidth: 1.5
    });

    GM.Renderer.drawText(ctx, "SELECT A VOYAGE", menu.width / 2, 118, {
      font: "800 32px system-ui, sans-serif",
      color: "#f2fafb",
      align: "center"
    });
    GM.Renderer.drawText(
      ctx,
      "Choose an unlocked depth to board the sunken galleon",
      menu.width / 2,
      148,
      {
        font: "400 15px system-ui, sans-serif",
        color: accentColor,
        align: "center"
      }
    );

    for (let i = 0; i < menu.levelCards.length; i += 1) {
      const card = menu.levelCards[i];
      const lvl = GM.Levels.getById(card.levelId);
      const unlocked = progression.unlockedIds.has(lvl.id);
      const completed = progression.completedIds.has(lvl.id);

      const scale = unlocked ? 1 + card.hover * 0.03 - card.press * 0.03 : 1;
      const cx = card.x + card.width / 2;
      const cy = card.y + card.height / 2;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      const rx = -card.width / 2;
      const ry = -card.height / 2;

      GM.Renderer.drawRoundedRect(ctx, rx, ry, card.width, card.height, 10, {
        fill: unlocked
          ? card.hover > 0.2
            ? "rgba(21, 68, 86, 0.94)"
            : "rgba(11, 38, 52, 0.88)"
          : "rgba(7, 20, 30, 0.72)",
        stroke: unlocked
          ? card.hover > 0.2
            ? lvl.palette.accent
            : "rgba(153, 246, 228, 0.35)"
          : "rgba(120, 145, 160, 0.2)",
        lineWidth: unlocked && card.hover > 0.2 ? 2.2 : 1.2
      });

      GM.Renderer.drawText(ctx, lvl.code, rx + 16, ry + 26, {
        font: "700 12px system-ui, sans-serif",
        color: unlocked ? lvl.palette.accent : "#5e7585"
      });

      const statusLabel = completed ? "CLEARED" : unlocked ? "UNLOCKED" : "LOCKED";
      GM.Renderer.drawText(ctx, statusLabel, rx + card.width - 16, ry + 26, {
        font: "700 11px system-ui, sans-serif",
        color: completed ? "#5eead4" : unlocked ? "#cbd8e4" : "#5e7585",
        align: "right"
      });

      GM.Renderer.drawText(ctx, lvl.name, rx + 16, ry + 54, {
        font: "700 17px system-ui, sans-serif",
        color: unlocked ? "#ffffff" : "#778b99"
      });

      GM.Renderer.drawText(
        ctx,
        `${lvl.bpm} BPM  •  ${lvl.timeSignature.beatsPerBar}/${lvl.timeSignature.beatUnit}`,
        rx + 16,
        ry + 80,
        {
          font: "500 13px system-ui, sans-serif",
          color: unlocked ? "#a9d4dc" : "#596d7a"
        }
      );

      ctx.restore();
    }

    drawStyledButton(ctx, menu.backButton, accentColor, false);
  }

  function renderHowToPlay(ctx, menu, accentColor) {
    GM.Renderer.drawRoundedRect(ctx, 190, 82, menu.width - 380, menu.height - 150, 16, {
      fill: "rgba(3, 16, 26, 0.88)",
      stroke: "rgba(116, 232, 224, 0.36)",
      lineWidth: 1.5
    });

    const cx = menu.width / 2;
    GM.Renderer.drawText(ctx, "HOW TO PLAY", cx, 140, {
      font: "800 32px system-ui, sans-serif",
      color: "#f2fafb",
      align: "center"
    });
    GM.Renderer.drawText(
      ctx,
      "Master the sunken ship's ballast weights to steady the metronome",
      cx,
      172,
      {
        font: "500 15px system-ui, sans-serif",
        color: accentColor,
        align: "center"
      }
    );

    const instructions = [
      {
        title: "1. Move the Ship Mechanic",
        body: "Use Arrow Keys or A / D to walk smoothly across the sunken galleon deck."
      },
      {
        title: "2. Shift Rigging-Ballast Weights",
        body: "Drag weights with the Mouse or use Q / E (and J / L) to slide weights along tracks."
      },
      {
        title: "3. Keep the Metronome Steady",
        body: "Balance the ballast rhythm as currents, swells, and tempos escalate across 9 levels."
      },
      {
        title: "4. Pause or Return",
        body: "Press Escape at any time during a voyage to return to the Main Menu."
      }
    ];

    for (let i = 0; i < instructions.length; i += 1) {
      const item = instructions[i];
      const y = 212 + i * 82;
      GM.Renderer.drawRoundedRect(ctx, 240, y, menu.width - 480, 68, 10, {
        fill: "rgba(10, 36, 50, 0.78)",
        stroke: "rgba(165, 243, 252, 0.18)",
        lineWidth: 1
      });
      GM.Renderer.drawText(ctx, item.title, 264, y + 26, {
        font: "700 16px system-ui, sans-serif",
        color: accentColor
      });
      GM.Renderer.drawText(ctx, item.body, 264, y + 50, {
        font: "400 14px system-ui, sans-serif",
        color: "#d4ebef"
      });
    }

    drawStyledButton(ctx, menu.closeHowToButton, accentColor, true);
  }

  function renderMenu(ctx, menu, elapsed, progression, activeLevel) {
    const accentColor =
      (activeLevel && activeLevel.palette && activeLevel.palette.accent) || "#d4a656";

    if (menu.subScreen === "main") {
      renderMainScreen(ctx, menu, elapsed, accentColor);
    } else if (menu.subScreen === "levels") {
      renderLevelSelection(ctx, menu, progression, accentColor);
    } else if (menu.subScreen === "howto") {
      renderHowToPlay(ctx, menu, accentColor);
    }
  }

  GM.Menu = {
    create: createMenuState,
    update: updateMenu,
    render: renderMenu
  };
})(window);
