(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  /**
   * Resizes a canvas to fit its container while preserving a 16:9 logical resolution
   * and scaling backing pixels for devicePixelRatio sharpness.
   */
  function resizeResponsiveCanvas(canvas, ctx, logicalWidth, logicalHeight) {
    const parent = canvas.parentElement || document.body;
    const style = global.getComputedStyle(parent);
    const padX =
      parseFloat(style.paddingLeft || "0") +
      parseFloat(style.paddingRight || "0");
    const padY =
      parseFloat(style.paddingTop || "0") +
      parseFloat(style.paddingBottom || "0");

    const availW = Math.max(320, parent.clientWidth - padX);
    const availH = Math.max(180, parent.clientHeight - padY);
    const targetAspect = logicalWidth / logicalHeight;

    let displayWidth = availW;
    let displayHeight = displayWidth / targetAspect;

    if (displayHeight > availH) {
      displayHeight = availH;
      displayWidth = displayHeight * targetAspect;
    }

    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const backingWidth = Math.round(logicalWidth * dpr);
    const backingHeight = Math.round(logicalHeight * dpr);

    if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
      canvas.width = backingWidth;
      canvas.height = backingHeight;
    }

    canvas.style.width = `${Math.floor(displayWidth)}px`;
    canvas.style.height = `${Math.floor(displayHeight)}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function clearScreen(ctx, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
  }

  function drawRoundedRect(ctx, x, y, width, height, radius, options) {
    const opts = options || {};
    const r = Math.min(radius, width / 2, height / 2);

    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();

    if (opts.fill) {
      ctx.fillStyle = opts.fill;
      ctx.fill();
    }
    if (opts.stroke) {
      ctx.strokeStyle = opts.stroke;
      ctx.lineWidth = opts.lineWidth || 1;
      ctx.stroke();
    }
  }

  function drawText(ctx, text, x, y, options) {
    const opts = options || {};
    ctx.save();
    ctx.font = opts.font || "16px system-ui, sans-serif";
    ctx.fillStyle = opts.color || "#e6eef5";
    ctx.textAlign = opts.align || "left";
    ctx.textBaseline = opts.baseline || "alphabetic";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawBackdrop(ctx, width, height, palette, elapsedTime) {
    const horizonY = Math.round(height * 0.56);

    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, "#06111c");
    skyGrad.addColorStop(1, palette.sky);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, horizonY);

    const seaGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    seaGrad.addColorStop(0, palette.sea);
    seaGrad.addColorStop(1, "#050f19");
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    // Subtle animated horizon swell lines (purely visual scaffold)
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1.5;
    for (let row = 0; row < 5; row += 1) {
      const y = horizonY + 18 + row * 48;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 32) {
        const wave = Math.sin(x * 0.015 + elapsedTime * 1.4 + row) * 3;
        if (x === 0) {
          ctx.moveTo(x, y + wave);
        } else {
          ctx.lineTo(x, y + wave);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  GM.Renderer = {
    resizeResponsiveCanvas: resizeResponsiveCanvas,
    clearScreen: clearScreen,
    drawRoundedRect: drawRoundedRect,
    drawText: drawText,
    drawBackdrop: drawBackdrop
  };
})(window);
