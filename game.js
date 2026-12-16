(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;
  const MAX_DELTA_SECONDS = 0.05;

  function createGameState() {
    const progression = GM.Levels.createProgression();
    const initialLevelId = GM.Levels.getPlayTargetLevelId(progression);
    const initialLevel = GM.Levels.getById(initialLevelId) || GM.Levels.getById(1);

    return {
      screen: "menu", // "menu" | "playing"
      elapsedTime: 0,
      fps: 60,
      progression: progression,
      activeLevelId: initialLevel.id,
      audio: GM.Audio.createManager(),
      environment: GM.Environment.create(LOGICAL_WIDTH, LOGICAL_HEIGHT),
      tempo: GM.Tempo.create(initialLevel),
      platforms: GM.Platforms.create(initialLevel),
      conveyors: GM.Conveyors.create(initialLevel),
      cannons: GM.Cannons.create(initialLevel),
      resources: GM.Resources.create(initialLevel),
      rigging: GM.Rigging.create(initialLevel),
      player: GM.Player.create(),
      levelFailed: false,
      crossingSafety: { safe: false, reason: "", safeCount: 0, totalCount: 0 },
      menu: GM.Menu.create(LOGICAL_WIDTH, LOGICAL_HEIGHT),
      backToMenuRect: { x: LOGICAL_WIDTH - 146, y: 15, width: 120, height: 28 },
      backToMenuHovered: false,
      nextLevelRect: { x: LOGICAL_WIDTH - 302, y: 15, width: 146, height: 28 },
      nextLevelHovered: false,
      retryRect: { x: LOGICAL_WIDTH / 2 - 190, y: 396, width: 174, height: 46 },
      retryHovered: false,
      failMenuRect: { x: LOGICAL_WIDTH / 2 + 16, y: 396, width: 174, height: 46 },
      failMenuHovered: false
    };
  }

  function startLevel(state, levelId) {
    const level = GM.Levels.getById(levelId);
    if (!level) return;

    state.activeLevelId = level.id;
    state.progression.currentLevelId = level.id;
    state.progression.unlockedIds.add(level.id);
    GM.Levels.saveProgression(state.progression);

    state.tempo = GM.Tempo.create(level);
    state.platforms = GM.Platforms.create(level);
    state.conveyors = GM.Conveyors.create(level);
    state.cannons = GM.Cannons.create(level);
    state.resources = GM.Resources.create(level);
    state.rigging = GM.Rigging.create(level);
    state.player = GM.Player.create();
    state.levelFailed = false;
    state.crossingSafety = GM.Platforms.canPlayerSafelyCross(
      state.platforms,
      state.player,
      state.tempo
    );
    state.screen = "playing";
  }

  function handleSyncLocked(state, activeLevel) {
    state.progression.completedIds.add(activeLevel.id);
    if (activeLevel.id < GM.Levels.TOTAL_COUNT) {
      state.progression.unlockedIds.add(activeLevel.id + 1);
    }
    GM.Levels.saveProgression(state.progression);
  }

  function updateFailureOverlay(state, input, activeLevel) {
    const pointer = input.getPointer();
    state.retryHovered =
      pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, state.retryRect);
    state.failMenuHovered =
      pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, state.failMenuRect);

    if (
      input.wasKeyPressed("KeyR") ||
      input.wasKeyPressed("Enter") ||
      (state.retryHovered && pointer.justPressed)
    ) {
      state.audio.playClick();
      startLevel(state, activeLevel.id);
      return;
    }

    if (
      input.wasKeyPressed("Escape") ||
      (state.failMenuHovered && pointer.justPressed)
    ) {
      state.audio.playClick();
      state.screen = "menu";
      state.menu.subScreen = "main";
    }
  }

  function update(state, input, dt) {
    state.elapsedTime += dt;
    if (dt > 0) {
      state.fps = state.fps * 0.9 + (1 / dt) * 0.1;
    }

    const activeLevel =
      GM.Levels.getById(state.activeLevelId) || GM.Levels.getById(1);
    GM.Environment.update(state.environment, dt, activeLevel);

    if (state.screen === "menu") {
      GM.Menu.update(state.menu, input, dt, state.progression, state.audio, {
        onStartLevel: (levelId) => {
          startLevel(state, levelId);
        }
      });
      return;
    }

    if (state.levelFailed) {
      updateFailureOverlay(state, input, activeLevel);
      return;
    }

    // 1. Update rigging ballast weights, tempo clocks, platforms, conveyors, resources & cannons
    const riggingResult = GM.Rigging.update(
      state.rigging,
      input,
      dt,
      state.tempo,
      state.audio,
      state.resources
    );
    if (riggingResult && riggingResult.mechanismActivated) {
      GM.Conveyors.activate(state.conveyors, state.audio);
    }

    GM.Tempo.update(state.tempo, state.rigging, dt, state.audio, () => {
      handleSyncLocked(state, activeLevel);
    });
    GM.Resources.update(state.resources, dt, state.tempo.isSynchronized);
    GM.Platforms.update(state.platforms, state.tempo, dt);
    GM.Conveyors.update(state.conveyors, input, dt, state.audio, state.resources);
    GM.Cannons.update(state.cannons, dt, state.audio);

    // 2. Update player physics, conveyor belt push & platform collisions
    const activeMovingPlatforms = GM.Platforms.getActivePlatforms(state.platforms);
    const conveyorVx = GM.Conveyors.getSurfaceVelocityForPlayer(
      state.conveyors,
      state.player
    );
    GM.Player.update(state.player, input, dt, activeMovingPlatforms, conveyorVx);

    // 3. Check fair cannon collision & apply obstacle damage / failure
    const hitCannon = GM.Cannons.checkPlayerCollision(state.cannons, state.player);
    if (hitCannon) {
      const cannonCenterX = hitCannon.x + hitCannon.width / 2;
      const damaged = GM.Player.applyDamage(state.player, cannonCenterX, 1, state.audio);
      if (damaged && state.player.hp <= 0) {
        state.levelFailed = true;
        return;
      }
    }

    // 4. Evaluate whether the player can safely cross moving platforms
    state.crossingSafety = GM.Platforms.canPlayerSafelyCross(
      state.platforms,
      state.player,
      state.tempo
    );

    if (input.wasKeyPressed("Escape")) {
      state.audio.playClick();
      state.screen = "menu";
      state.menu.subScreen = "main";
      return;
    }

    if (input.wasKeyPressed("KeyR")) {
      state.audio.playClick();
      startLevel(state, activeLevel.id);
      return;
    }

    if (
      state.tempo.syncLocked &&
      activeLevel.id < GM.Levels.TOTAL_COUNT &&
      input.wasKeyPressed("KeyN")
    ) {
      state.audio.playClick();
      startLevel(state, activeLevel.id + 1);
      return;
    }

    const pointer = input.getPointer();
    state.backToMenuHovered =
      pointer.inside &&
      GM.Collision.pointInRect(pointer.x, pointer.y, state.backToMenuRect);

    if (state.backToMenuHovered && pointer.justPressed) {
      state.audio.playClick();
      state.screen = "menu";
      state.menu.subScreen = "main";
      return;
    }

    const canAdvance =
      state.tempo.syncLocked && activeLevel.id < GM.Levels.TOTAL_COUNT;
    state.nextLevelHovered =
      canAdvance &&
      pointer.inside &&
      GM.Collision.pointInRect(pointer.x, pointer.y, state.nextLevelRect);

    if (state.nextLevelHovered && pointer.justPressed) {
      state.audio.playClick();
      startLevel(state, activeLevel.id + 1);
    }
  }

  function renderSuitIntegrity(ctx, player, startX, centerY) {
    GM.Renderer.drawText(ctx, "SUIT:", startX, centerY + 4, {
      font: "700 11px system-ui, sans-serif",
      color: "#98c4cc"
    });

    for (let i = 0; i < player.maxHp; i += 1) {
      const intact = i < player.hp;
      const hx = startX + 46 + i * 20;
      ctx.save();
      ctx.fillStyle = intact ? "#fb7185" : "rgba(148, 163, 184, 0.25)";
      ctx.strokeStyle = intact ? "#fecdd3" : "rgba(148, 163, 184, 0.35)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(hx - 3.2, centerY - 2, 3.6, 0, Math.PI * 2);
      ctx.arc(hx + 3.2, centerY - 2, 3.6, 0, Math.PI * 2);
      ctx.lineTo(hx, centerY + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function renderFailureOverlay(ctx, state, activeLevel) {
    ctx.save();
    ctx.fillStyle = "rgba(3, 12, 20, 0.72)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    GM.Renderer.drawRoundedRect(ctx, LOGICAL_WIDTH / 2 - 260, 226, 520, 248, 14, {
      fill: "rgba(12, 24, 36, 0.94)",
      stroke: "#fb7185",
      lineWidth: 2
    });

    GM.Renderer.drawText(ctx, "SUIT BREACHED!", LOGICAL_WIDTH / 2, 282, {
      font: "800 32px system-ui, sans-serif",
      color: "#fda4af",
      align: "center"
    });
    GM.Renderer.drawText(
      ctx,
      `${activeLevel.code}: ${activeLevel.name} — Struck by moving cannon ballast`,
      LOGICAL_WIDTH / 2,
      320,
      {
        font: "500 15px system-ui, sans-serif",
        color: "#e2e8f0",
        align: "center"
      }
    );
    GM.Renderer.drawText(
      ctx,
      "Watch for the red breech flash and dashed rail warning before cannons roll.",
      LOGICAL_WIDTH / 2,
      354,
      {
        font: "400 13.5px system-ui, sans-serif",
        color: "#94a3b8",
        align: "center"
      }
    );

    const rBtn = state.retryRect;
    GM.Renderer.drawRoundedRect(ctx, rBtn.x, rBtn.y, rBtn.width, rBtn.height, 8, {
      fill: state.retryHovered ? "rgba(45, 212, 191, 0.92)" : "rgba(20, 128, 118, 0.88)",
      stroke: "#99f6e4",
      lineWidth: 1.8
    });
    GM.Renderer.drawText(ctx, "Retry (R)", rBtn.x + rBtn.width / 2, rBtn.y + 29, {
      font: "700 16px system-ui, sans-serif",
      color: "#041a29",
      align: "center"
    });

    const mBtn = state.failMenuRect;
    GM.Renderer.drawRoundedRect(ctx, mBtn.x, mBtn.y, mBtn.width, mBtn.height, 8, {
      fill: state.failMenuHovered ? "rgba(38, 66, 84, 0.94)" : "rgba(18, 40, 56, 0.9)",
      stroke: "rgba(165, 243, 252, 0.4)",
      lineWidth: 1.5
    });
    GM.Renderer.drawText(ctx, "Main Menu (Esc)", mBtn.x + mBtn.width / 2, mBtn.y + 29, {
      font: "600 15px system-ui, sans-serif",
      color: "#eef9fa",
      align: "center"
    });

    ctx.restore();
  }

  function renderLevelHud(ctx, state, activeLevel) {
    GM.Renderer.drawRoundedRect(ctx, 18, 12, LOGICAL_WIDTH - 36, 34, 6, {
      fill: "rgba(4, 18, 28, 0.82)",
      stroke: state.tempo.isSynchronized
        ? "rgba(94, 234, 212, 0.55)"
        : "rgba(116, 232, 224, 0.28)",
      lineWidth: 1.2
    });

    GM.Renderer.drawText(
      ctx,
      `${activeLevel.code}: ${activeLevel.name}  •  A/D: Move  •  Q/E or Drag: Weights`,
      32,
      34,
      {
        font: "600 13px system-ui, sans-serif",
        color: "#e6f7f8"
      }
    );

    GM.Resources.renderGauge(ctx, state.resources, 632, 26, 166, 14);
    renderSuitIntegrity(ctx, state.player, 824, 29);

    // Crossing safety indicator pill (compact bottom deck apron banner)
    const safety = state.crossingSafety;
    if (safety && safety.totalCount > 0) {
      const badgeW = 460;
      const badgeX = (LOGICAL_WIDTH - badgeW) / 2;
      const badgeY = LOGICAL_HEIGHT - 34;
      GM.Renderer.drawRoundedRect(ctx, badgeX, badgeY, badgeW, 24, 5, {
        fill: safety.safe ? "rgba(8, 52, 54, 0.88)" : "rgba(48, 26, 12, 0.86)",
        stroke: safety.safe ? "#5eead4" : "#f59e0b",
        lineWidth: 1.3
      });
      GM.Renderer.drawText(
        ctx,
        `CROSSING (${safety.safeCount}/${safety.totalCount}): ${safety.reason}`,
        LOGICAL_WIDTH / 2,
        badgeY + 16,
        {
          font: "700 11.5px system-ui, sans-serif",
          color: safety.safe ? "#5eead4" : "#fbbf24",
          align: "center"
        }
      );
    }

    if (state.tempo.syncLocked && activeLevel.id < GM.Levels.TOTAL_COUNT) {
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
            ? "rgba(45, 212, 191, 0.92)"
            : "rgba(20, 128, 118, 0.88)",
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
          font: "700 12px system-ui, sans-serif",
          color: "#041a29",
          align: "center"
        }
      );
    }

    const btn = state.backToMenuRect;
    GM.Renderer.drawRoundedRect(ctx, btn.x, btn.y, btn.width, btn.height, 6, {
      fill: state.backToMenuHovered
        ? "rgba(26, 98, 114, 0.9)"
        : "rgba(10, 38, 52, 0.85)",
      stroke: state.backToMenuHovered
        ? activeLevel.palette.accent
        : "rgba(165, 243, 252, 0.35)",
      lineWidth: 1.5
    });
    GM.Renderer.drawText(ctx, "Menu (Esc)", btn.x + btn.width / 2, btn.y + 18, {
      font: "600 12px system-ui, sans-serif",
      color: "#eef9fa",
      align: "center"
    });
  }

  function render(ctx, state) {
    const activeLevel =
      GM.Levels.getById(state.activeLevelId) || GM.Levels.getById(1);

    GM.Renderer.clearScreen(ctx, LOGICAL_WIDTH, LOGICAL_HEIGHT, "#041a29");
    GM.Environment.render(ctx, state.environment, activeLevel);

    if (state.screen === "menu") {
      GM.Menu.render(
        ctx,
        state.menu,
        state.elapsedTime,
        state.progression,
        activeLevel
      );
    } else {
      GM.Tempo.renderPlatformCadence(ctx, state.tempo, activeLevel);
      GM.Tempo.renderChronometer(ctx, state.tempo, activeLevel);
      GM.Platforms.render(ctx, state.platforms, state.tempo, activeLevel);
      GM.Conveyors.render(ctx, state.conveyors, activeLevel);
      GM.Cannons.render(ctx, state.cannons);
      GM.Rigging.render(ctx, state.rigging, activeLevel, state.tempo);
      GM.Player.render(ctx, state.player);
      renderLevelHud(ctx, state, activeLevel);
      GM.Tempo.renderHud(ctx, state.tempo, activeLevel);
      GM.Resources.renderWarningOverlay(ctx, state.resources, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Brief screen edge red tint when hurt
      if (state.player.hurtFlashTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.32, state.player.hurtFlashTimer);
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
        ctx.restore();
      }

      if (state.levelFailed) {
        renderFailureOverlay(ctx, state, activeLevel);
      }
    }
  }

  function initGame() {
    const canvas = document.getElementById("game-canvas");
    if (!canvas) {
      throw new Error("Could not find #game-canvas element.");
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not acquire 2D rendering context.");
    }

    const state = createGameState();

    const input = GM.Input.createManager(canvas, () => ({
      width: LOGICAL_WIDTH,
      height: LOGICAL_HEIGHT
    }));

    function handleResize() {
      GM.Renderer.resizeResponsiveCanvas(
        canvas,
        ctx,
        LOGICAL_WIDTH,
        LOGICAL_HEIGHT
      );
    }

    handleResize();
    global.addEventListener("resize", handleResize);

    if (typeof global.ResizeObserver === "function" && canvas.parentElement) {
      const resizeObserver = new global.ResizeObserver(handleResize);
      resizeObserver.observe(canvas.parentElement);
    }

    let lastTimestamp = 0;

    function gameLoop(timestamp) {
      if (lastTimestamp === 0) {
        lastTimestamp = timestamp;
      }
      const rawDelta = (timestamp - lastTimestamp) / 1000;
      lastTimestamp = timestamp;
      const dt = Math.min(Math.max(rawDelta, 0), MAX_DELTA_SECONDS);

      update(state, input, dt);
      render(ctx, state);
      input.endFrame();

      global.requestAnimationFrame(gameLoop);
    }

    GM.runtime = {
      getState: () => state,
      getLogicalSize: () => ({ width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT })
    };

    global.requestAnimationFrame(gameLoop);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGame);
  } else {
    initGame();
  }
})(window);
