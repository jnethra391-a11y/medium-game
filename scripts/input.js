(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  /**
   * Creates a reusable keyboard and pointer input manager bound to a target canvas.
   * Coordinates are automatically mapped into logical canvas space.
   */
  function createInputManager(canvas, getLogicalSize) {
    const keysDown = new Set();
    const keysJustPressed = new Set();
    const keysJustReleased = new Set();

    const pointer = {
      x: 0,
      y: 0,
      isDown: false,
      justPressed: false,
      justReleased: false,
      inside: false
    };

    const PREVENT_DEFAULT_CODES = new Set([
      "Space",
      "Tab",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight"
    ]);

    function mapClientToLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const logical = getLogicalSize();
      if (rect.width <= 0 || rect.height <= 0) {
        return { x: 0, y: 0 };
      }
      return {
        x: ((clientX - rect.left) / rect.width) * logical.width,
        y: ((clientY - rect.top) / rect.height) * logical.height
      };
    }

    function onKeyDown(event) {
      if (PREVENT_DEFAULT_CODES.has(event.code)) {
        event.preventDefault();
      }
      if (!keysDown.has(event.code)) {
        keysJustPressed.add(event.code);
      }
      keysDown.add(event.code);
    }

    function onKeyUp(event) {
      if (keysDown.has(event.code)) {
        keysDown.delete(event.code);
        keysJustReleased.add(event.code);
      }
    }

    function onPointerMove(event) {
      const pos = mapClientToLogical(event.clientX, event.clientY);
      pointer.x = pos.x;
      pointer.y = pos.y;
      pointer.inside = true;
    }

    function onPointerDown(event) {
      const pos = mapClientToLogical(event.clientX, event.clientY);
      pointer.x = pos.x;
      pointer.y = pos.y;
      pointer.inside = true;
      if (!pointer.isDown) {
        pointer.justPressed = true;
      }
      pointer.isDown = true;
      if (typeof canvas.focus === "function") {
        canvas.focus({ preventScroll: true });
      }
    }

    function onPointerUp(event) {
      const pos = mapClientToLogical(event.clientX, event.clientY);
      pointer.x = pos.x;
      pointer.y = pos.y;
      if (pointer.isDown) {
        pointer.justReleased = true;
      }
      pointer.isDown = false;
    }

    function onPointerLeave() {
      pointer.inside = false;
    }

    function onBlur() {
      keysDown.clear();
      keysJustPressed.clear();
      keysJustReleased.clear();
      pointer.isDown = false;
      pointer.justPressed = false;
      pointer.justReleased = false;
    }

    global.addEventListener("keydown", onKeyDown);
    global.addEventListener("keyup", onKeyUp);
    global.addEventListener("blur", onBlur);

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);
    global.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeave);

    return {
      isKeyDown: (code) => keysDown.has(code),
      wasKeyPressed: (code) => keysJustPressed.has(code),
      wasKeyReleased: (code) => keysJustReleased.has(code),
      isAnyKeyPressed: () => keysJustPressed.size > 0,
      getPointer: () => ({
        x: pointer.x,
        y: pointer.y,
        isDown: pointer.isDown,
        justPressed: pointer.justPressed,
        justReleased: pointer.justReleased,
        inside: pointer.inside
      }),
      endFrame: () => {
        keysJustPressed.clear();
        keysJustReleased.clear();
        pointer.justPressed = false;
        pointer.justReleased = false;
      },
      destroy: () => {
        global.removeEventListener("keydown", onKeyDown);
        global.removeEventListener("keyup", onKeyUp);
        global.removeEventListener("blur", onBlur);
        canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerdown", onPointerDown);
        global.removeEventListener("pointerup", onPointerUp);
        canvas.removeEventListener("pointerleave", onPointerLeave);
      }
    };
  }

  GM.Input = {
    createManager: createInputManager
  };
})(window);
