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
      rigging: GM.Rigging.create(initialLevel),
      player: GM.Player.create(),
      crossingSafety: { safe: false, reason: "", safeCount: 0, totalCount: 0 },
      menu: GM.Menu.create(LOGICAL_WIDTH, LOGICAL_HEIGHT),
      backToMenuRect: { x: LOGICAL_WIDTH - 146, y: 15, width: 120, height: 28 },
      backToMenuHovered: false,
      nextLevelRect: { x: LOGICAL_WIDTH - 302, y: 15, width: 146, height: 28 },
      nextLevelHovered: false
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
    state.rigging = GM.Rigging.create(level);
    state.player = GM.Player.create();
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

    // 1. Update rigging ballast weights, tempo clocks, moving platforms & conveyors
    const riggingResult = GM.Rigging.update(
      state.rigging,
      input,
      dt,
      state.tempo,
      state.audio
    );
    if (riggingResult && riggingResult.mechanismActivated) {
      GM.Conveyors.activate(state.conveyors, state.audio);
    }

    GM.Tempo.update(state.tempo, state.rigging, dt, state.audio, () => {
      handleSyncLocked(state, activeLevel);
    });
    GM.Platforms.update(state.platforms, state.tempo, dt);
    GM.Conveyors.update(state.conveyors, input, dt, state.audio);

    // 2. Update player physics, conveyor belt push & platform collisions
    const activeMovingPlatforms = GM.Platforms.getActivePlatforms(state.platforms);
    const conveyorVx = GM.Conveyors.getSurfaceVelocityForPlayer(
      state.conveyors,
      state.player
    );
    GM.Player.update(state.player, input, dt, activeMovingPlatforms, conveyorVx);

    // 3. Evaluate whether the player can safely cross moving platforms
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

  function renderLevelHud(ctx, state, activeLevel) {
    GM.Renderer.drawRoundedRect(ctx, 18, 12, LOGICAL_WIDTH - 36, 34, 6, {
      fill: "rgba(4, 18, 28, 0.82)",
      stroke: state.tempo.isSynchronized
        ? "rgba(94, 234, 212, 0.55)"
        : "rgba(116, 232, 224, 0.28)",
      lineWidth: 1.2
    });

    const selectedTrack = state.rigging.tracks[state.rigging.selectedTrackIndex];
    const weightInfo = GM.Rigging.formatWeightPosition(selectedTrack);

    GM.Renderer.drawText(
      ctx,
      `${activeLevel.code}: ${activeLevel.name}  •  Move: A/D or ←/→  •  Weights: Drag or Q/E  •  W${selectedTrack.index}: ${weightInfo}`,
      32,
      34,
      {
        font: "600 13px system-ui, sans-serif",
        color: "#e6f7f8"
      }
    );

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
      GM.Rigging.render(ctx, state.rigging, activeLevel, state.tempo);
      GM.Player.render(ctx, state.player);
      renderLevelHud(ctx, state, activeLevel);
      GM.Tempo.renderHud(ctx, state.tempo, activeLevel);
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
