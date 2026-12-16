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
      hazards: GM.Hazards.create(initialLevel),
      resources: GM.Resources.create(initialLevel),
      rigging: GM.Rigging.create(initialLevel),
      player: GM.Player.create(),
      goal: GM.Tutorial.createGoal(initialLevel),
      score: 0,
      remainingTime: initialLevel.timeLimitSeconds || 120,
      mechanismActivations: 0,
      objectiveProgress: 0,
      levelWon: false,
      levelFailed: false,
      failureReason: "",
      crossingSafety: { safe: false, reason: "", safeCount: 0, totalCount: 0 },
      menu: GM.Menu.create(LOGICAL_WIDTH, LOGICAL_HEIGHT),
      backToMenuRect: { x: LOGICAL_WIDTH - 142, y: 12, width: 112, height: 28 },
      backToMenuHovered: false,
      nextLevelRect: { x: LOGICAL_WIDTH - 284, y: 12, width: 132, height: 28 },
      nextLevelHovered: false,
      retryRect: { x: LOGICAL_WIDTH / 2 - 190, y: 396, width: 174, height: 46 },
      retryHovered: false,
      failMenuRect: { x: LOGICAL_WIDTH / 2 + 16, y: 396, width: 174, height: 46 },
      failMenuHovered: false,
      winNextRect: { x: LOGICAL_WIDTH / 2 - 220, y: 396, width: 140, height: 46 },
      winNextHovered: false,
      winReplayRect: { x: LOGICAL_WIDTH / 2 - 68, y: 396, width: 136, height: 46 },
      winReplayHovered: false,
      winMenuRect: { x: LOGICAL_WIDTH / 2 + 80, y: 396, width: 140, height: 46 },
      winMenuHovered: false
    };
  }

  function startLevel(state, levelId, preserveScore) {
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
    state.hazards = GM.Hazards.create(level);
    state.resources = GM.Resources.create(level);
    state.rigging = GM.Rigging.create(level);
    state.player = GM.Player.create();
    state.goal = GM.Tutorial.createGoal(level);
    if (!preserveScore) {
      state.score = 0;
    }
    state.remainingTime = level.timeLimitSeconds || 120;
    state.mechanismActivations = 0;
    state.objectiveProgress = 0;
    state.levelWon = false;
    state.levelFailed = false;
    state.failureReason = "";
    state.crossingSafety = GM.Platforms.canPlayerSafelyCross(
      state.platforms,
      state.player,
      state.tempo
    );
    state.screen = "playing";
  }

  function completeLevel(state, activeLevel) {
    if (state.levelWon) return;
    state.levelWon = true;
    state.objectiveProgress = 1;
    state.progression.completedIds.add(activeLevel.id);
    if (activeLevel.id < GM.Levels.TOTAL_COUNT) {
      state.progression.unlockedIds.add(activeLevel.id + 1);
    }
    const timeBonus = Math.round(state.remainingTime * 10);
    state.score += 500 + activeLevel.difficulty * 150 + timeBonus;
    if (activeLevel.finalChallenge) {
      state.score += 1000;
    }
    GM.Levels.saveProgression(state.progression);
    if (activeLevel.finalChallenge) {
      state.audio.playGrandFinale();
    } else {
      state.audio.playLevelWin();
    }
  }

  function handleSyncLocked(state, activeLevel) {
    // If level has a physical goal beacon (e.g. Level 1 Tutorial), player must also cross & reach it
    if (state.goal) {
      state.score += 250;
      return;
    }
    state.progression.completedIds.add(activeLevel.id);
    if (activeLevel.id < GM.Levels.TOTAL_COUNT) {
      state.progression.unlockedIds.add(activeLevel.id + 1);
    }
    const timeBonus = Math.round(state.remainingTime * 10);
    state.score += 500 + activeLevel.difficulty * 150 + timeBonus;
    GM.Levels.saveProgression(state.progression);
  }

  function updateWinOverlay(state, input, activeLevel) {
    const pointer = input.getPointer();
    const hasNext = activeLevel.id < GM.Levels.TOTAL_COUNT;

    state.winNextHovered =
      hasNext && pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, state.winNextRect);
    state.winReplayHovered =
      pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, state.winReplayRect);
    state.winMenuHovered =
      pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, state.winMenuRect);

    if (
      hasNext &&
      (input.wasKeyPressed("KeyN") ||
        input.wasKeyPressed("Enter") ||
        (state.winNextHovered && pointer.justPressed))
    ) {
      state.audio.playClick();
      startLevel(state, activeLevel.id + 1, true);
      return;
    }

    if (input.wasKeyPressed("KeyR") || (state.winReplayHovered && pointer.justPressed)) {
      state.audio.playClick();
      startLevel(state, activeLevel.id, false);
      return;
    }

    if (input.wasKeyPressed("Escape") || (state.winMenuHovered && pointer.justPressed)) {
      state.audio.playClick();
      state.screen = "menu";
      state.menu.subScreen = "main";
    }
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
      startLevel(state, activeLevel.id, false);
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
          startLevel(state, levelId, false);
        }
      });
      return;
    }

    if (state.levelWon) {
      updateWinOverlay(state, input, activeLevel);
      return;
    }

    if (state.levelFailed) {
      updateFailureOverlay(state, input, activeLevel);
      return;
    }

    // Remaining level timer countdown (pauses once level is won or goal-less sync locks)
    const timerPaused = state.levelWon || (!state.goal && state.tempo.syncLocked);
    if (!timerPaused) {
      state.remainingTime = Math.max(0, state.remainingTime - dt);
      if (state.remainingTime <= 0) {
        state.levelFailed = true;
        state.failureReason = "Time expired before completing the objective.";
        state.audio.playFail();
        return;
      }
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
      state.mechanismActivations += 1;
      state.score += 25;
      const reversedByRigging = GM.Conveyors.activate(state.conveyors, state.audio);
      if (reversedByRigging && !state.levelWon) {
        GM.Tempo.onConveyorReversed(state.tempo);
      }
    }

    GM.Tempo.update(state.tempo, state.rigging, dt, state.audio, () => {
      handleSyncLocked(state, activeLevel);
    });
    GM.Resources.update(state.resources, dt, state.tempo.isSynchronized);
    GM.Platforms.update(state.platforms, state.tempo, dt);

    const conveyorResult = GM.Conveyors.update(
      state.conveyors,
      input,
      dt,
      state.audio,
      state.resources
    );
    if (conveyorResult && conveyorResult.activated) {
      state.mechanismActivations += 1;
      state.score += 20;
      if (conveyorResult.reversed && !state.levelWon) {
        GM.Tempo.onConveyorReversed(state.tempo);
      }
    }

    GM.Cannons.update(state.cannons, dt, state.audio);

    // 2. Update player physics, conveyor belt push & platform collisions
    const activeMovingPlatforms = GM.Platforms.getActivePlatforms(state.platforms);
    const conveyorVx = GM.Conveyors.getSurfaceVelocityForPlayer(
      state.conveyors,
      state.player
    );
    GM.Player.update(state.player, input, dt, activeMovingPlatforms, conveyorVx);

    // Continuous real-time score & objective progress updates
    const totalTargets = Math.max(1, state.tempo.totalTargets || 1);
    const stageWeight =
      (state.tempo.targetIndex + state.tempo.syncProgress) / totalTargets;

    if (state.goal) {
      if (state.levelWon) {
        state.objectiveProgress = 1;
      } else if (state.tempo.syncLocked) {
        state.objectiveProgress = 0.75;
      } else {
        const holdPortion = stageWeight * 0.55;
        const resonancePortion = state.tempo.resonance * (0.2 / totalTargets);
        state.objectiveProgress = Math.max(0, Math.min(0.74, holdPortion + resonancePortion));
      }
    } else if (state.tempo.syncLocked) {
      state.objectiveProgress = 1;
    } else {
      const holdPortion = stageWeight * 0.7;
      const resonancePortion = state.tempo.resonance * (0.3 / totalTargets);
      state.objectiveProgress = Math.max(0, Math.min(0.99, holdPortion + resonancePortion));
    }

    // Check Goal Beacon completion (e.g. Level 1 Harbor Bell after synchronizing platform)
    if (state.goal && GM.Tutorial.checkGoalReached(state.goal, state.player, state.tempo)) {
      completeLevel(state, activeLevel);
      return;
    }

    if (state.tempo.isSynchronized && !state.tempo.syncLocked) {
      state.score += 85 * dt;
      if (state.player.ridingPlatformId) {
        state.score += 45 * dt;
      }
    } else if (state.player.ridingPlatformId) {
      state.score += 15 * dt;
    }

    // 3. Check fair cannon, moving cargo & rising flood hazards
    const hitCannon = GM.Cannons.checkPlayerCollision(state.cannons, state.player);
    if (hitCannon) {
      const cannonCenterX = hitCannon.x + hitCannon.width / 2;
      const damaged = GM.Player.applyDamage(state.player, cannonCenterX, 1, state.audio);
      if (damaged && state.player.hp <= 0) {
        state.levelFailed = true;
        state.failureReason = "Struck by moving cannon ballast.";
        return;
      }
    }

    const hazardResult = GM.Hazards.update(
      state.hazards,
      state.player,
      dt,
      state.audio
    );
    if (hazardResult.hitCargo) {
      const cargoCenterX =
        hazardResult.hitCargo.x + hazardResult.hitCargo.width / 2;
      const damaged = GM.Player.applyDamage(state.player, cargoCenterX, 1, state.audio);
      if (damaged && state.player.hp <= 0) {
        state.levelFailed = true;
        state.failureReason = "Struck by drifting cargo obstacle.";
        return;
      }
    }
    if (hazardResult.floodDamage) {
      const damaged = GM.Player.applyDamage(
        state.player,
        state.player.x + state.player.width / 2,
        1,
        state.audio
      );
      if (damaged && state.player.hp <= 0) {
        state.levelFailed = true;
        state.failureReason = "Overwhelmed by rising bilge flood water.";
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
      startLevel(state, activeLevel.id, false);
      return;
    }

    const levelReadyToAdvance = state.goal ? state.levelWon : state.tempo.syncLocked;

    if (
      levelReadyToAdvance &&
      activeLevel.id < GM.Levels.TOTAL_COUNT &&
      input.wasKeyPressed("KeyN")
    ) {
      state.audio.playClick();
      startLevel(state, activeLevel.id + 1, true);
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
      levelReadyToAdvance && activeLevel.id < GM.Levels.TOTAL_COUNT;
    state.nextLevelHovered =
      canAdvance &&
      pointer.inside &&
      GM.Collision.pointInRect(pointer.x, pointer.y, state.nextLevelRect);

    if (state.nextLevelHovered && pointer.justPressed) {
      state.audio.playClick();
      startLevel(state, activeLevel.id + 1, true);
    }
  }

  function renderWinOverlay(ctx, state, activeLevel) {
    const hasNext = activeLevel.id < GM.Levels.TOTAL_COUNT;
    const isFinal = Boolean(activeLevel.finalChallenge || !hasNext);

    ctx.save();
    ctx.fillStyle = "rgba(3, 14, 22, 0.76)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    GM.Renderer.drawRoundedRect(ctx, LOGICAL_WIDTH / 2 - 285, 210, 570, 274, 16, {
      fill: isFinal ? "rgba(24, 18, 32, 0.96)" : "rgba(8, 32, 44, 0.95)",
      stroke: isFinal ? "#f6bd60" : "#5eead4",
      lineWidth: isFinal ? 2.8 : 2.2
    });

    if (isFinal) {
      // Golden Sovereign Master emblem above finale title
      const pulse = 0.5 + 0.5 * Math.sin(state.elapsedTime * 4);
      ctx.save();
      ctx.shadowColor = "#f6bd60";
      ctx.shadowBlur = 16 + pulse * 10;
      ctx.fillStyle = "#f6bd60";
      ctx.beginPath();
      ctx.moveTo(LOGICAL_WIDTH / 2 - 24, 250);
      ctx.lineTo(LOGICAL_WIDTH / 2 - 18, 228);
      ctx.lineTo(LOGICAL_WIDTH / 2 - 8, 239);
      ctx.lineTo(LOGICAL_WIDTH / 2, 222);
      ctx.lineTo(LOGICAL_WIDTH / 2 + 8, 239);
      ctx.lineTo(LOGICAL_WIDTH / 2 + 18, 228);
      ctx.lineTo(LOGICAL_WIDTH / 2 + 24, 250);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    GM.Renderer.drawText(
      ctx,
      isFinal ? "GALLEON MASTER!" : "VOYAGE COMPLETE!",
      LOGICAL_WIDTH / 2,
      isFinal ? 292 : 278,
      {
        font: "800 34px system-ui, sans-serif",
        color: isFinal ? "#f6bd60" : "#5eead4",
        align: "center"
      }
    );
    GM.Renderer.drawText(
      ctx,
      isFinal
        ? "All 9 Depths Conquered — The Sunken Galleon Beats as One!"
        : `${activeLevel.code}: ${activeLevel.name} — Platform Synchronized & Bell Rung!`,
      LOGICAL_WIDTH / 2,
      328,
      {
        font: "600 15px system-ui, sans-serif",
        color: "#e2f6f8",
        align: "center"
      }
    );
    GM.Renderer.drawText(
      ctx,
      `Final Score: ${GM.Hud.formatScore(state.score)}  •  Time Left: ${GM.Hud.formatTimer(state.remainingTime)}  •  Activations: ${state.mechanismActivations}`,
      LOGICAL_WIDTH / 2,
      362,
      {
        font: "500 14px system-ui, sans-serif",
        color: isFinal ? "#fde68a" : "#99e9f2",
        align: "center"
      }
    );

    if (hasNext) {
      const nBtn = state.winNextRect;
      GM.Renderer.drawRoundedRect(ctx, nBtn.x, nBtn.y, nBtn.width, nBtn.height, 8, {
        fill: state.winNextHovered ? "rgba(45, 212, 191, 0.95)" : "rgba(20, 128, 118, 0.9)",
        stroke: "#99f6e4",
        lineWidth: 1.8
      });
      GM.Renderer.drawText(ctx, "Next Level (N)", nBtn.x + nBtn.width / 2, nBtn.y + 29, {
        font: "700 14px system-ui, sans-serif",
        color: "#041a29",
        align: "center"
      });
    }

    const rBtn = hasNext
      ? state.winReplayRect
      : { x: LOGICAL_WIDTH / 2 - 156, y: 396, width: 144, height: 46 };
    const mBtn = hasNext
      ? state.winMenuRect
      : { x: LOGICAL_WIDTH / 2 + 12, y: 396, width: 144, height: 46 };
    if (!hasNext) {
      state.winReplayRect = rBtn;
      state.winMenuRect = mBtn;
    }

    GM.Renderer.drawRoundedRect(ctx, rBtn.x, rBtn.y, rBtn.width, rBtn.height, 8, {
      fill: state.winReplayHovered ? "rgba(38, 66, 84, 0.94)" : "rgba(18, 40, 56, 0.9)",
      stroke: isFinal ? "#f6bd60" : "rgba(165, 243, 252, 0.4)",
      lineWidth: 1.5
    });
    GM.Renderer.drawText(ctx, "Replay (R)", rBtn.x + rBtn.width / 2, rBtn.y + 29, {
      font: "600 14px system-ui, sans-serif",
      color: "#eef9fa",
      align: "center"
    });

    GM.Renderer.drawRoundedRect(ctx, mBtn.x, mBtn.y, mBtn.width, mBtn.height, 8, {
      fill: state.winMenuHovered ? "rgba(38, 66, 84, 0.94)" : "rgba(18, 40, 56, 0.9)",
      stroke: isFinal ? "#f6bd60" : "rgba(165, 243, 252, 0.4)",
      lineWidth: 1.5
    });
    GM.Renderer.drawText(ctx, "Menu (Esc)", mBtn.x + mBtn.width / 2, mBtn.y + 29, {
      font: "600 14px system-ui, sans-serif",
      color: "#eef9fa",
      align: "center"
    });

    ctx.restore();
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

    GM.Renderer.drawText(ctx, "VOYAGE HALTED!", LOGICAL_WIDTH / 2, 282, {
      font: "800 32px system-ui, sans-serif",
      color: "#fda4af",
      align: "center"
    });
    GM.Renderer.drawText(
      ctx,
      `${activeLevel.code}: ${activeLevel.name} — ${state.failureReason || "Suit breached"}`,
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
      `Final Score: ${GM.Hud.formatScore(state.score)}  •  Activations: ${state.mechanismActivations}`,
      LOGICAL_WIDTH / 2,
      354,
      {
        font: "500 14px system-ui, sans-serif",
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
      GM.Hazards.renderCargo(ctx, state.hazards);
      GM.Tutorial.renderGoalBeacon(ctx, state.goal, state.tempo, state.elapsedTime);
      GM.Rigging.render(ctx, state.rigging, activeLevel, state.tempo);
      GM.Tutorial.renderTutorialOverlay(ctx, state, activeLevel);
      GM.Player.render(ctx, state.player);
      GM.Hazards.renderFlood(ctx, state.hazards, state.player);
      GM.Hud.render(ctx, state, activeLevel);
      GM.Resources.renderWarningOverlay(ctx, state.resources, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Brief screen edge red tint when hurt
      if (state.player.hurtFlashTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.32, state.player.hurtFlashTimer);
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
        ctx.restore();
      }

      if (state.levelWon) {
        renderWinOverlay(ctx, state, activeLevel);
      } else if (state.levelFailed) {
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
