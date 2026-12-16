(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;
  const MAX_DELTA_SECONDS = 0.05;

  function createGameState() {
    const progression = GM.Levels.createProgression();
    return {
      screen: "menu", // "menu" | "playing"
      elapsedTime: 0,
      beatTimer: 0,
      beatCount: 0,
      fps: 60,
      progression: progression,
      activeLevelId: GM.Levels.getPlayTargetLevelId(progression),
      audio: GM.Audio.createManager(),
      environment: GM.Environment.create(LOGICAL_WIDTH, LOGICAL_HEIGHT),
      rigging: GM.Rigging.create(),
      player: GM.Player.create(),
      menu: GM.Menu.create(LOGICAL_WIDTH, LOGICAL_HEIGHT),
      backToMenuRect: { x: LOGICAL_WIDTH - 166, y: 18, width: 144, height: 34 },
      backToMenuHovered: false
    };
  }

  function startLevel(state, levelId) {
    const level = GM.Levels.getById(levelId);
    if (!level) return;

    state.activeLevelId = level.id;
    state.progression.currentLevelId = level.id;
    state.progression.unlockedIds.add(level.id);
    GM.Levels.saveProgression(state.progression);
    state.beatTimer = 0;
    state.beatCount = 0;
    state.rigging = GM.Rigging.create();
    state.player = GM.Player.create();
    state.screen = "playing";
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

    // Active level metronome beat clock
    const beatInterval = GM.Levels.getBeatIntervalSeconds(activeLevel);
    state.beatTimer += dt;
    if (state.beatTimer >= beatInterval) {
      state.beatTimer -= beatInterval;
      state.beatCount += 1;
      const beatsPerBar = activeLevel.timeSignature.beatsPerBar || 4;
      state.audio.playTick(state.beatCount % beatsPerBar === 0);
    }

    GM.Rigging.update(
      state.rigging,
      input,
      dt,
      {
        beatTimer: state.beatTimer,
        beatInterval: beatInterval,
        beatCount: state.beatCount
      },
      state.audio
    );
    GM.Player.update(state.player, input, dt);

    if (input.wasKeyPressed("Escape")) {
      state.audio.playClick();
      state.screen = "menu";
      state.menu.subScreen = "main";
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
    }
  }

  function renderLevelHud(ctx, state, activeLevel) {
    GM.Renderer.drawRoundedRect(ctx, 18, 14, LOGICAL_WIDTH - 36, 42, 8, {
      fill: "rgba(4, 18, 28, 0.78)",
      stroke: "rgba(116, 232, 224, 0.28)",
      lineWidth: 1.2
    });

    GM.Renderer.drawText(
      ctx,
      `${activeLevel.code}: ${activeLevel.name}  •  ${activeLevel.bpm} BPM  •  Move: A/D or Arrows  •  Weights: Drag or Q/E`,
      34,
      40,
      {
        font: "600 15px system-ui, sans-serif",
        color: "#e6f7f8"
      }
    );

    const btn = state.backToMenuRect;
    GM.Renderer.drawRoundedRect(ctx, btn.x, btn.y, btn.width, btn.height, 6, {
      fill: state.backToMenuHovered ? "rgba(26, 98, 114, 0.9)" : "rgba(10, 38, 52, 0.85)",
      stroke: state.backToMenuHovered ? activeLevel.palette.accent : "rgba(165, 243, 252, 0.35)",
      lineWidth: 1.5
    });
    GM.Renderer.drawText(ctx, "Menu (Esc)", btn.x + btn.width / 2, btn.y + 22, {
      font: "600 13px system-ui, sans-serif",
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
      const beatInterval = GM.Levels.getBeatIntervalSeconds(activeLevel);
      GM.Rigging.render(ctx, state.rigging, activeLevel, {
        beatTimer: state.beatTimer,
        beatInterval: beatInterval,
        beatCount: state.beatCount
      });
      GM.Player.render(ctx, state.player);
      renderLevelHud(ctx, state, activeLevel);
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
