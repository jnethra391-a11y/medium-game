(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;
  const MAX_DELTA_SECONDS = 0.05;

  const GAME_STATES = Object.freeze({
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    WON: "WON",
    GAME_OVER: "GAME_OVER"
  });

  function createGameState() {
    const progression = GM.Levels.createProgression();
    const initialLevelId = GM.Levels.getPlayTargetLevelId(progression);
    const initialLevel = GM.Levels.getById(initialLevelId) || GM.Levels.getById(1);

    return {
      gameState: GAME_STATES.MENU,
      screen: "menu", // "menu" | "playing"
      paused: false,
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
      scoreAtLevelStart: 0,
      remainingTime: initialLevel.timeLimitSeconds || 120,
      mechanismActivations: 0,
      objectiveProgress: 0,
      levelWon: false,
      levelFailed: false,
      failureTitle: "GAME OVER",
      failureReason: "",
      crossingSafety: { safe: false, reason: "", safeCount: 0, totalCount: 0 },
      completionPopup: GM.CompletionPopup.create(),
      menu: GM.Menu.create(LOGICAL_WIDTH, LOGICAL_HEIGHT),
      pauseRect: { x: LOGICAL_WIDTH - 246, y: 12, width: 96, height: 28 },
      pauseHovered: false,
      backToMenuRect: { x: LOGICAL_WIDTH - 142, y: 12, width: 112, height: 28 },
      backToMenuHovered: false,
      nextLevelRect: { x: LOGICAL_WIDTH - 386, y: 12, width: 132, height: 28 },
      nextLevelHovered: false,
      pauseResumeRect: { x: LOGICAL_WIDTH / 2 - 120, y: 274, width: 240, height: 46 },
      pauseResumeHovered: false,
      pauseRestartRect: { x: LOGICAL_WIDTH / 2 - 120, y: 334, width: 240, height: 46 },
      pauseRestartHovered: false,
      pauseMenuRect: { x: LOGICAL_WIDTH / 2 - 120, y: 394, width: 240, height: 46 },
      pauseMenuHovered: false,
      retryRect: { x: LOGICAL_WIDTH / 2 - 190, y: 396, width: 174, height: 46 },
      retryHovered: false,
      failMenuRect: { x: LOGICAL_WIDTH / 2 + 16, y: 396, width: 174, height: 46 },
      failMenuHovered: false
    };
  }

  /**
   * Single authoritative state transition helper so multiple game states
   * can never run simultaneously.
   */
  function setGameState(state, nextState) {
    state.gameState = nextState;
    state.paused = nextState === GAME_STATES.PAUSED;
    state.levelWon = nextState === GAME_STATES.WON;
    state.levelFailed = nextState === GAME_STATES.GAME_OVER;
    state.screen = nextState === GAME_STATES.MENU ? "menu" : "playing";

    if (nextState !== GAME_STATES.WON) {
      GM.CompletionPopup.close(state.completionPopup);
    }
  }

  function pauseGame(state) {
    if (state.gameState !== GAME_STATES.PLAYING) return false;
    setGameState(state, GAME_STATES.PAUSED);
    return true;
  }

  function resumeGame(state) {
    if (state.gameState !== GAME_STATES.PAUSED) return false;
    setGameState(state, GAME_STATES.PLAYING);
    return true;
  }

  function startLevel(state, levelId, preserveScore) {
    const level = GM.Levels.getById(levelId);
    if (!level) return false;

    // Strictly prevent access to locked levels unless unlocked legitimately or via Dev Test Mode
    if (!GM.Levels.isLevelUnlocked(state.progression, level.id)) {
      if (state.audio) state.audio.playDenied();
      return false;
    }

    state.activeLevelId = level.id;
    state.progression.currentLevelId = level.id;
    if (!state.progression.devTestMode) {
      GM.Levels.saveProgression(state.progression);
    }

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
    state.scoreAtLevelStart = state.score;
    state.remainingTime = level.timeLimitSeconds || 120;
    state.mechanismActivations = 0;
    state.objectiveProgress = 0;
    state.failureTitle = "GAME OVER";
    state.failureReason = "";
    state.crossingSafety = GM.Platforms.canPlayerSafelyCross(
      state.platforms,
      state.player,
      state.tempo
    );

    setGameState(state, GAME_STATES.PLAYING);
    return true;
  }

  function restartCurrentLevel(state) {
    const levelId = state.activeLevelId || 1;
    // Restore score to what it was when entering this level (or 0 for fresh level)
    state.score = state.scoreAtLevelStart || 0;
    return startLevel(state, levelId, true);
  }

  function triggerGameOver(state, title, reason) {
    if (state.gameState !== GAME_STATES.PLAYING) return;
    state.failureTitle = title || "GAME OVER";
    state.failureReason = reason || "Voyage failed.";
    setGameState(state, GAME_STATES.GAME_OVER);
    if (state.audio) {
      state.audio.playFail();
    }
  }

  function completeLevel(state, activeLevel) {
    // Strictly never complete or open popup unless actively PLAYING
    if (state.gameState !== GAME_STATES.PLAYING) return;

    setGameState(state, GAME_STATES.WON);
    state.objectiveProgress = 1;

    const timeBonus = Math.round(state.remainingTime * 10);
    state.score += 500 + activeLevel.difficulty * 150 + timeBonus;
    if (activeLevel.finalChallenge || activeLevel.id === GM.Levels.TOTAL_COUNT) {
      state.score += 1000;
    }

    GM.Levels.markLevelCompleted(state.progression, activeLevel.id, state.score);
    GM.CompletionPopup.open(state.completionPopup, activeLevel.id);

    if (activeLevel.finalChallenge || activeLevel.id === GM.Levels.TOTAL_COUNT) {
      state.audio.playGrandFinale();
    } else {
      state.audio.playLevelWin();
    }
  }

  function handleSyncLocked(state, activeLevel) {
    // If level has a physical goal beacon, player must cross & reach it to complete
    if (state.goal) {
      state.score += 250;
      return;
    }
    completeLevel(state, activeLevel);
  }

  function updatePauseOverlay(state, input) {
    const pointer = input.getPointer();
    state.pauseResumeHovered =
      pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, state.pauseResumeRect);
    state.pauseRestartHovered =
      pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, state.pauseRestartRect);
    state.pauseMenuHovered =
      pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, state.pauseMenuRect);

    if (
      input.wasKeyPressed("KeyP") ||
      input.wasKeyPressed("Escape") ||
      input.wasKeyPressed("Enter") ||
      (state.pauseResumeHovered && pointer.justPressed)
    ) {
      state.audio.playClick();
      resumeGame(state);
      return;
    }

    if (
      input.wasKeyPressed("KeyR") ||
      (state.pauseRestartHovered && pointer.justPressed)
    ) {
      state.audio.playClick();
      restartCurrentLevel(state);
      return;
    }

    if (
      input.wasKeyPressed("KeyM") ||
      (state.pauseMenuHovered && pointer.justPressed)
    ) {
      state.audio.playClick();
      setGameState(state, GAME_STATES.MENU);
      state.menu.subScreen = "main";
    }
  }

  function updateFailureOverlay(state, input) {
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
      restartCurrentLevel(state);
      return;
    }

    if (
      input.wasKeyPressed("Escape") ||
      input.wasKeyPressed("KeyM") ||
      (state.failMenuHovered && pointer.justPressed)
    ) {
      state.audio.playClick();
      setGameState(state, GAME_STATES.MENU);
      state.menu.subScreen = "main";
    }
  }

  function updatePlaying(state, input, dt, activeLevel) {
    // Allow immediate pause, restart, or return-to-menu before advancing frame
    const pointer = input.getPointer();
    state.pauseHovered =
      pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, state.pauseRect);
    state.backToMenuHovered =
      pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, state.backToMenuRect);

    if (input.wasKeyPressed("KeyP") || (state.pauseHovered && pointer.justPressed)) {
      state.audio.playClick();
      pauseGame(state);
      return;
    }

    if (input.wasKeyPressed("KeyR")) {
      state.audio.playClick();
      restartCurrentLevel(state);
      return;
    }

    if (input.wasKeyPressed("Escape") || (state.backToMenuHovered && pointer.justPressed)) {
      state.audio.playClick();
      setGameState(state, GAME_STATES.MENU);
      state.menu.subScreen = "main";
      return;
    }

    const levelReadyToAdvance =
      (state.goal ? state.levelWon : state.tempo.syncLocked) &&
      GM.Levels.isLevelUnlocked(state.progression, activeLevel.id + 1);
    state.nextLevelHovered =
      levelReadyToAdvance &&
      activeLevel.id < GM.Levels.TOTAL_COUNT &&
      pointer.inside &&
      GM.Collision.pointInRect(pointer.x, pointer.y, state.nextLevelRect);

    if (
      levelReadyToAdvance &&
      activeLevel.id < GM.Levels.TOTAL_COUNT &&
      (input.wasKeyPressed("KeyN") || (state.nextLevelHovered && pointer.justPressed))
    ) {
      state.audio.playClick();
      startLevel(state, activeLevel.id + 1, true);
      return;
    }

    // Environment ambience & remaining timer countdown
    GM.Environment.update(state.environment, dt, activeLevel);

    const timerPaused = !state.goal && state.tempo.syncLocked;
    if (!timerPaused) {
      state.remainingTime = Math.max(0, state.remainingTime - dt);
      if (state.remainingTime <= 0) {
        triggerGameOver(
          state,
          "TIME EXPIRED!",
          "Time ran out before synchronizing and completing the voyage."
        );
        return;
      }
    }

    // 1. Update rigging ballast weights, tempo clocks, resources, platforms, conveyors & cannons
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
      if (reversedByRigging) {
        GM.Tempo.onConveyorReversed(state.tempo);
      }
    }

    GM.Tempo.update(state.tempo, state.rigging, dt, state.audio, () => {
      handleSyncLocked(state, activeLevel);
    });
    if (state.gameState !== GAME_STATES.PLAYING) return;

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
      if (conveyorResult.reversed) {
        GM.Tempo.onConveyorReversed(state.tempo);
      }
    }

    // Check Resource Depletion failure logic
    if (state.resources && state.resources.depleted) {
      triggerGameOver(
        state,
        "STEAM DEPLETED!",
        "Steam pressure collapsed after exhausting all boiler reserves."
      );
      return;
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
      if (state.tempo.syncLocked) {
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

    if (state.tempo.isSynchronized && !state.tempo.syncLocked) {
      state.score += 85 * dt;
      if (state.player.ridingPlatformId) {
        state.score += 45 * dt;
      }
    } else if (state.player.ridingPlatformId) {
      state.score += 15 * dt;
    }

    // 3. Check Win-State Detection (Goal Beacon reached after sync lock)
    if (state.goal && GM.Tutorial.checkGoalReached(state.goal, state.player, state.tempo)) {
      completeLevel(state, activeLevel);
      return;
    }

    // 4. Check Collision Failure Handling (Cannons, Moving Cargo, Rising Flood)
    const hitCannon = GM.Cannons.checkPlayerCollision(state.cannons, state.player);
    if (hitCannon) {
      const cannonCenterX = hitCannon.x + hitCannon.width / 2;
      const damaged = GM.Player.applyDamage(state.player, cannonCenterX, 1, state.audio);
      if (damaged && state.player.hp <= 0) {
        triggerGameOver(
          state,
          "SUIT BREACHED!",
          "Struck by moving cannon ballast on the deck."
        );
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
        triggerGameOver(
          state,
          "SUIT BREACHED!",
          "Struck by drifting cargo obstacle."
        );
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
        triggerGameOver(
          state,
          "FLOOD OVERWHELMED!",
          "Suit integrity failed beneath rising bilge flood water."
        );
        return;
      }
    }

    // 5. Evaluate whether the player can safely cross moving platforms
    state.crossingSafety = GM.Platforms.canPlayerSafelyCross(
      state.platforms,
      state.player,
      state.tempo
    );
  }

  function update(state, input, dt) {
    if (dt > 0) {
      state.fps = state.fps * 0.9 + (1 / dt) * 0.1;
    }

    const activeLevel =
      GM.Levels.getById(state.activeLevelId) || GM.Levels.getById(1);

    // Exclusive finite-state dispatch: only ONE state executes per frame
    switch (state.gameState) {
      case GAME_STATES.MENU:
        state.elapsedTime += dt;
        GM.Environment.update(state.environment, dt, activeLevel);
        GM.Menu.update(state.menu, input, dt, state.progression, state.audio, {
          onStartLevel: (levelId) => {
            startLevel(state, levelId, false);
          }
        });
        break;

      case GAME_STATES.PAUSED:
        // Gameplay timers, physics, and animations stay completely frozen while paused
        updatePauseOverlay(state, input);
        break;

      case GAME_STATES.WON:
        GM.CompletionPopup.update(
          state.completionPopup,
          input,
          dt,
          state,
          activeLevel,
          {
            onContinue: (nextLevelId) => {
              state.audio.playClick();
              startLevel(state, nextLevelId, true);
            },
            onReplay: () => {
              state.audio.playClick();
              restartCurrentLevel(state);
            },
            onMainMenu: () => {
              state.audio.playClick();
              setGameState(state, GAME_STATES.MENU);
              state.menu.subScreen = "main";
            }
          }
        );
        break;

      case GAME_STATES.GAME_OVER:
        updateFailureOverlay(state, input);
        break;

      case GAME_STATES.PLAYING:
        state.elapsedTime += dt;
        updatePlaying(state, input, dt, activeLevel);
        break;

      default:
        setGameState(state, GAME_STATES.MENU);
        break;
    }
  }

  function renderPauseOverlay(ctx, state, activeLevel) {
    ctx.save();
    ctx.fillStyle = "rgba(2, 12, 20, 0.72)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    GM.Renderer.drawRoundedRect(ctx, LOGICAL_WIDTH / 2 - 200, 178, 400, 294, 14, {
      fill: "rgba(6, 24, 36, 0.96)",
      stroke: "#5eead4",
      lineWidth: 2
    });

    GM.Renderer.drawText(ctx, "VOYAGE PAUSED", LOGICAL_WIDTH / 2, 228, {
      font: "800 28px system-ui, sans-serif",
      color: "#f0fdfa",
      align: "center"
    });
    GM.Renderer.drawText(
      ctx,
      `${activeLevel.code}: ${activeLevel.name}  •  Time Frozen (${GM.Hud.formatTimer(state.remainingTime)})`,
      LOGICAL_WIDTH / 2,
      254,
      {
        font: "500 13px system-ui, sans-serif",
        color: "#99e9f2",
        align: "center"
      }
    );

    const buttons = [
      { rect: state.pauseResumeRect, hover: state.pauseResumeHovered, label: "Resume (P / Esc)", primary: true },
      { rect: state.pauseRestartRect, hover: state.pauseRestartHovered, label: "Restart Level (R)", primary: false },
      { rect: state.pauseMenuRect, hover: state.pauseMenuHovered, label: "Main Menu (M)", primary: false }
    ];

    for (let i = 0; i < buttons.length; i += 1) {
      const b = buttons[i];
      GM.Renderer.drawRoundedRect(ctx, b.rect.x, b.rect.y, b.rect.width, b.rect.height, 8, {
        fill: b.primary
          ? b.hover ? "rgba(45, 212, 191, 0.96)" : "rgba(20, 142, 130, 0.92)"
          : b.hover ? "rgba(38, 68, 86, 0.94)" : "rgba(16, 38, 54, 0.9)",
        stroke: b.primary ? "#99f6e4" : "rgba(165, 243, 252, 0.4)",
        lineWidth: b.primary ? 1.8 : 1.4
      });
      GM.Renderer.drawText(
        ctx,
        b.label,
        b.rect.x + b.rect.width / 2,
        b.rect.y + 29,
        {
          font: b.primary ? "800 15px system-ui, sans-serif" : "600 14.5px system-ui, sans-serif",
          color: b.primary ? "#041a29" : "#eef9fa",
          align: "center"
        }
      );
    }

    ctx.restore();
  }

  function renderFailureOverlay(ctx, state, activeLevel) {
    ctx.save();
    ctx.fillStyle = "rgba(3, 12, 20, 0.76)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    GM.Renderer.drawRoundedRect(ctx, LOGICAL_WIDTH / 2 - 270, 218, 540, 260, 14, {
      fill: "rgba(16, 20, 32, 0.96)",
      stroke: "#fb7185",
      lineWidth: 2.2
    });

    GM.Renderer.drawText(ctx, state.failureTitle || "GAME OVER", LOGICAL_WIDTH / 2, 274, {
      font: "800 32px system-ui, sans-serif",
      color: "#fda4af",
      align: "center"
    });
    GM.Renderer.drawText(
      ctx,
      `${activeLevel.code}: ${activeLevel.name} — ${state.failureReason || "Voyage failed."}`,
      LOGICAL_WIDTH / 2,
      314,
      {
        font: "600 14.5px system-ui, sans-serif",
        color: "#e2e8f0",
        align: "center"
      }
    );
    GM.Renderer.drawText(
      ctx,
      `Score: ${GM.Hud.formatScore(state.score)}  •  Time Left: ${GM.Hud.formatTimer(state.remainingTime)}  •  Activations: ${state.mechanismActivations}`,
      LOGICAL_WIDTH / 2,
      350,
      {
        font: "500 13.5px system-ui, sans-serif",
        color: "#94a3b8",
        align: "center"
      }
    );

    const rBtn = state.retryRect;
    GM.Renderer.drawRoundedRect(ctx, rBtn.x, rBtn.y, rBtn.width, rBtn.height, 8, {
      fill: state.retryHovered ? "rgba(45, 212, 191, 0.94)" : "rgba(20, 128, 118, 0.9)",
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

    if (state.gameState === GAME_STATES.MENU) {
      GM.Menu.render(
        ctx,
        state.menu,
        state.elapsedTime,
        state.progression,
        activeLevel
      );
      return;
    }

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

    // Exclusive overlay rendering per game state
    if (state.gameState === GAME_STATES.PAUSED) {
      renderPauseOverlay(ctx, state, activeLevel);
    } else if (state.gameState === GAME_STATES.WON) {
      GM.CompletionPopup.render(ctx, state.completionPopup, state, activeLevel);
    } else if (state.gameState === GAME_STATES.GAME_OVER) {
      renderFailureOverlay(ctx, state, activeLevel);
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

    GM.GAME_STATES = GAME_STATES;
    GM.runtime = {
      getState: () => state,
      getLogicalSize: () => ({ width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT }),
      pause: () => pauseGame(state),
      resume: () => resumeGame(state),
      restartLevel: () => restartCurrentLevel(state),
      startLevel: (id, preserveScore) => startLevel(state, id, preserveScore),
      triggerGameOver: (title, reason) => triggerGameOver(state, title, reason)
    };

    global.requestAnimationFrame(gameLoop);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGame);
  } else {
    initGame();
  }
})(window);
