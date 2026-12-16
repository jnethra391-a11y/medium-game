(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;
  const MAX_DELTA_SECONDS = 0.05;

  function createGameState() {
    const progression = GM.Levels.createProgression();
    return {
      phase: "Phase 02 — Underwater Galleon Environment",
      elapsedTime: 0,
      beatTimer: 0,
      beatCount: 0,
      fps: 60,
      showPreviewHud: true,
      progression: progression,
      selectedLevelId: progression.currentLevelId,
      hoveredLevelId: null,
      levelPillRects: [],
      environment: GM.Environment.create(LOGICAL_WIDTH, LOGICAL_HEIGHT)
    };
  }

  function buildLevelPillRects() {
    const levels = GM.Levels.getAll();
    const pillWidth = 52;
    const pillHeight = 28;
    const gap = 8;
    const totalW = levels.length * pillWidth + (levels.length - 1) * gap;
    const startX = LOGICAL_WIDTH - totalW - 24;
    const startY = 18;

    return levels.map((level, index) => ({
      levelId: level.id,
      x: startX + index * (pillWidth + gap),
      y: startY,
      width: pillWidth,
      height: pillHeight
    }));
  }

  function selectLevel(state, levelId) {
    const level = GM.Levels.getById(levelId);
    if (!level) {
      return;
    }
    state.selectedLevelId = level.id;
    state.progression.currentLevelId = level.id;
    state.beatTimer = 0;
    state.beatCount = 0;
  }

  function update(state, input, dt) {
    state.elapsedTime += dt;
    if (dt > 0) {
      state.fps = state.fps * 0.9 + (1 / dt) * 0.1;
    }

    const activeLevel =
      GM.Levels.getById(state.selectedLevelId) || GM.Levels.getById(1);
    const beatInterval = GM.Levels.getBeatIntervalSeconds(activeLevel);

    state.beatTimer += dt;
    if (state.beatTimer >= beatInterval) {
      state.beatTimer -= beatInterval;
      state.beatCount += 1;
    }

    GM.Environment.update(state.environment, dt, activeLevel);

    if (input.wasKeyPressed("KeyH")) {
      state.showPreviewHud = !state.showPreviewHud;
    }

    if (input.wasKeyPressed("ArrowRight") || input.wasKeyPressed("KeyD")) {
      const next =
        state.selectedLevelId >= GM.Levels.TOTAL_COUNT ? 1 : state.selectedLevelId + 1;
      selectLevel(state, next);
    } else if (input.wasKeyPressed("ArrowLeft") || input.wasKeyPressed("KeyA")) {
      const prev =
        state.selectedLevelId <= 1 ? GM.Levels.TOTAL_COUNT : state.selectedLevelId - 1;
      selectLevel(state, prev);
    }

    for (let num = 1; num <= GM.Levels.TOTAL_COUNT; num += 1) {
      if (input.wasKeyPressed(`Digit${num}`) || input.wasKeyPressed(`Numpad${num}`)) {
        selectLevel(state, num);
      }
    }

    const pointer = input.getPointer();
    state.hoveredLevelId = null;
    if (state.showPreviewHud) {
      for (let i = 0; i < state.levelPillRects.length; i += 1) {
        const rect = state.levelPillRects[i];
        if (pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, rect)) {
          state.hoveredLevelId = rect.levelId;
          if (pointer.justPressed) {
            selectLevel(state, rect.levelId);
          }
          break;
        }
      }
    }
  }

  function renderPreviewHud(ctx, state, activeLevel) {
    if (!state.showPreviewHud) {
      return;
    }

    // Compact top translucent strip leaving the sunken galleon deck unobstructed
    GM.Renderer.drawRoundedRect(ctx, 16, 12, LOGICAL_WIDTH - 32, 42, 8, {
      fill: "rgba(4, 18, 28, 0.72)",
      stroke: "rgba(116, 232, 224, 0.28)",
      lineWidth: 1.2
    });

    GM.Renderer.drawText(
      ctx,
      `${activeLevel.code}: ${activeLevel.name}  •  ${activeLevel.bpm} BPM  •  H: Toggle HUD`,
      30,
      38,
      {
        font: "600 14px system-ui, sans-serif",
        color: "#dff6f5"
      }
    );

    for (let i = 0; i < state.levelPillRects.length; i += 1) {
      const rect = state.levelPillRects[i];
      const isSelected = rect.levelId === state.selectedLevelId;
      const isHovered = rect.levelId === state.hoveredLevelId;

      GM.Renderer.drawRoundedRect(ctx, rect.x, rect.y, rect.width, rect.height, 6, {
        fill: isSelected
          ? "rgba(26, 118, 128, 0.92)"
          : isHovered
            ? "rgba(18, 72, 92, 0.85)"
            : "rgba(8, 32, 48, 0.8)",
        stroke: isSelected
          ? activeLevel.palette.accent
          : "rgba(165, 243, 252, 0.25)",
        lineWidth: isSelected ? 2 : 1
      });

      GM.Renderer.drawText(ctx, `L${rect.levelId}`, rect.x + rect.width / 2, rect.y + 19, {
        font: "700 12px system-ui, sans-serif",
        color: isSelected ? "#ffffff" : "#b8dde3",
        align: "center"
      });
    }
  }

  function render(ctx, state) {
    const activeLevel =
      GM.Levels.getById(state.selectedLevelId) || GM.Levels.getById(1);

    GM.Renderer.clearScreen(ctx, LOGICAL_WIDTH, LOGICAL_HEIGHT, "#041a29");
    GM.Environment.render(ctx, state.environment, activeLevel);
    renderPreviewHud(ctx, state, activeLevel);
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
    state.levelPillRects = buildLevelPillRects();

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
