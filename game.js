(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;
  const MAX_DELTA_SECONDS = 0.05;

  function createGameState() {
    const progression = GM.Levels.createProgression();
    return {
      phase: "Phase 01 — Foundation",
      screen: "architecture",
      elapsedTime: 0,
      beatTimer: 0,
      beatCount: 0,
      fps: 60,
      progression: progression,
      selectedLevelId: progression.currentLevelId,
      hoveredLevelId: null,
      levelCardRects: []
    };
  }

  /**
   * Precomputes layout rectangles for the 9-level architecture grid so
   * rendering and pointer collision checks share identical coordinates.
   */
  function buildLevelCardRects() {
    const levels = GM.Levels.getAll();
    const cols = 3;
    const cardWidth = 340;
    const cardHeight = 112;
    const gapX = 28;
    const gapY = 20;
    const totalGridWidth = cols * cardWidth + (cols - 1) * gapX;
    const startX = (LOGICAL_WIDTH - totalGridWidth) / 2;
    const startY = 216;

    return levels.map((level, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      return {
        levelId: level.id,
        x: startX + col * (cardWidth + gapX),
        y: startY + row * (cardHeight + gapY),
        width: cardWidth,
        height: cardHeight
      };
    });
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

  /**
   * Reusable per-frame update function.
   * Advances timers, processes input, and runs hit-test collision checks.
   */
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

    // Keyboard level navigation (Arrow keys or number keys 1-9)
    if (input.wasKeyPressed("ArrowRight") || input.wasKeyPressed("KeyD")) {
      const next = state.selectedLevelId >= GM.Levels.TOTAL_COUNT ? 1 : state.selectedLevelId + 1;
      selectLevel(state, next);
    } else if (input.wasKeyPressed("ArrowLeft") || input.wasKeyPressed("KeyA")) {
      const prev = state.selectedLevelId <= 1 ? GM.Levels.TOTAL_COUNT : state.selectedLevelId - 1;
      selectLevel(state, prev);
    } else if (input.wasKeyPressed("ArrowDown") || input.wasKeyPressed("KeyS")) {
      const down = ((state.selectedLevelId - 1 + 3) % GM.Levels.TOTAL_COUNT) + 1;
      selectLevel(state, down);
    } else if (input.wasKeyPressed("ArrowUp") || input.wasKeyPressed("KeyW")) {
      const up = ((state.selectedLevelId - 1 - 3 + GM.Levels.TOTAL_COUNT) % GM.Levels.TOTAL_COUNT) + 1;
      selectLevel(state, up);
    }

    for (let num = 1; num <= GM.Levels.TOTAL_COUNT; num += 1) {
      if (input.wasKeyPressed(`Digit${num}`) || input.wasKeyPressed(`Numpad${num}`)) {
        selectLevel(state, num);
      }
    }

    // Pointer hit-testing via reusable GM.Collision.pointInRect
    const pointer = input.getPointer();
    state.hoveredLevelId = null;
    for (let i = 0; i < state.levelCardRects.length; i += 1) {
      const rect = state.levelCardRects[i];
      if (pointer.inside && GM.Collision.pointInRect(pointer.x, pointer.y, rect)) {
        state.hoveredLevelId = rect.levelId;
        if (pointer.justPressed) {
          selectLevel(state, rect.levelId);
        }
        break;
      }
    }
  }

  /**
   * Reusable metronome pendulum preview indicator (visual scaffold only).
   */
  function renderMetronomePreview(ctx, state, level, cx, cy) {
    const beatInterval = GM.Levels.getBeatIntervalSeconds(level);
    const phase = (state.beatTimer / beatInterval) + (state.beatCount % 2);
    const swingAngle = Math.sin(phase * Math.PI) * 0.48;
    const armLength = 54;

    ctx.save();
    ctx.translate(cx, cy);

    // Base housing
    GM.Renderer.drawRoundedRect(ctx, -34, -10, 68, 22, 6, {
      fill: "rgba(10, 25, 41, 0.9)",
      stroke: level.palette.accent,
      lineWidth: 2
    });

    // Swinging needle
    ctx.save();
    ctx.rotate(swingAngle);
    ctx.strokeStyle = level.palette.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -armLength);
    ctx.stroke();

    ctx.fillStyle = "#f4f7fb";
    ctx.beginPath();
    ctx.arc(0, -armLength * 0.72, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  /**
   * Reusable per-frame render function.
   */
  function render(ctx, state) {
    const activeLevel =
      GM.Levels.getById(state.selectedLevelId) || GM.Levels.getById(1);

    GM.Renderer.clearScreen(ctx, LOGICAL_WIDTH, LOGICAL_HEIGHT, "#06111c");
    GM.Renderer.drawBackdrop(
      ctx,
      LOGICAL_WIDTH,
      LOGICAL_HEIGHT,
      activeLevel.palette,
      state.elapsedTime
    );

    // Header
    GM.Renderer.drawText(ctx, "GALLEON METRONOME", LOGICAL_WIDTH / 2, 66, {
      font: "700 40px system-ui, sans-serif",
      color: "#f3f7fa",
      align: "center"
    });
    GM.Renderer.drawText(
      ctx,
      "Phase 01 Scaffold — 9-Level Architecture & Engine Loop Ready",
      LOGICAL_WIDTH / 2,
      98,
      {
        font: "500 16px system-ui, sans-serif",
        color: activeLevel.palette.accent,
        align: "center"
      }
    );

    // Active level summary bar
    GM.Renderer.drawRoundedRect(ctx, 102, 122, LOGICAL_WIDTH - 204, 68, 10, {
      fill: "rgba(7, 19, 31, 0.78)",
      stroke: "rgba(255, 255, 255, 0.14)",
      lineWidth: 1.5
    });

    GM.Renderer.drawText(
      ctx,
      `${activeLevel.code}: ${activeLevel.name}`,
      128,
      152,
      {
        font: "700 20px system-ui, sans-serif",
        color: "#ffffff"
      }
    );
    GM.Renderer.drawText(
      ctx,
      `${activeLevel.subtitle}  |  ${activeLevel.bpm} BPM  |  ${activeLevel.timeSignature.beatsPerBar}/${activeLevel.timeSignature.beatUnit}  |  ${activeLevel.measures} Measures`,
      128,
      175,
      {
        font: "400 14px system-ui, sans-serif",
        color: "#b8cad9"
      }
    );

    renderMetronomePreview(ctx, state, activeLevel, LOGICAL_WIDTH - 164, 174);

    // 9-Level Architecture Cards
    for (let i = 0; i < state.levelCardRects.length; i += 1) {
      const rect = state.levelCardRects[i];
      const level = GM.Levels.getById(rect.levelId);
      const isSelected = level.id === state.selectedLevelId;
      const isHovered = level.id === state.hoveredLevelId;

      GM.Renderer.drawRoundedRect(ctx, rect.x, rect.y, rect.width, rect.height, 10, {
        fill: isSelected
          ? "rgba(22, 54, 84, 0.92)"
          : isHovered
            ? "rgba(15, 38, 61, 0.88)"
            : "rgba(9, 23, 38, 0.76)",
        stroke: isSelected
          ? level.palette.accent
          : isHovered
            ? "rgba(255, 255, 255, 0.4)"
            : "rgba(255, 255, 255, 0.14)",
        lineWidth: isSelected ? 2.5 : 1.25
      });

      GM.Renderer.drawText(ctx, level.code, rect.x + 18, rect.y + 30, {
        font: "700 13px system-ui, sans-serif",
        color: level.palette.accent
      });
      GM.Renderer.drawText(ctx, `${level.bpm} BPM`, rect.x + rect.width - 18, rect.y + 30, {
        font: "600 13px system-ui, sans-serif",
        color: "#cbd8e4",
        align: "right"
      });
      GM.Renderer.drawText(ctx, level.name, rect.x + 18, rect.y + 58, {
        font: "700 18px system-ui, sans-serif",
        color: "#f2f6fa"
      });
      GM.Renderer.drawText(ctx, level.subtitle, rect.x + 18, rect.y + 82, {
        font: "400 12.5px system-ui, sans-serif",
        color: "#9db4c7"
      });
      GM.Renderer.drawText(
        ctx,
        `Time: ${level.timeSignature.beatsPerBar}/${level.timeSignature.beatUnit} • Difficulty ${level.difficulty}/9`,
        rect.x + 18,
        rect.y + 100,
        {
          font: "500 11.5px system-ui, sans-serif",
          color: "#7f99ae"
        }
      );
    }

    // Footer status
    GM.Renderer.drawText(
      ctx,
      "Click any level card or press 1–9 / Arrow keys to preview tempo & level architecture",
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT - 44,
      {
        font: "400 14px system-ui, sans-serif",
        color: "#9db4c7",
        align: "center"
      }
    );
    GM.Renderer.drawText(
      ctx,
      `FPS: ${Math.round(state.fps)}  |  Canvas: ${LOGICAL_WIDTH}x${LOGICAL_HEIGHT} (Responsive)`,
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT - 20,
      {
        font: "500 12px system-ui, sans-serif",
        color: "#6e889e",
        align: "center"
      }
    );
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
    state.levelCardRects = buildLevelCardRects();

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

    // Expose read-only inspection hooks for debugging/testing without polluting gameplay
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
