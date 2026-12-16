(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  function createRiggingSystem() {
    const tracks = [
      {
        id: "upper",
        index: 1,
        label: "Upper Main Rigging",
        x: 220,
        y: 112,
        width: 840,
        pulleyRadius: 15,
        pendulumLength: 52,
        weightRadius: 17,
        normPos: 0.5, // 0..1 along track
        targetNormPos: 0.5,
        velocityX: 0,
        pulleyAngle: 0,
        ropeOffset: 0,
        swingAngle: 0,
        swingTilt: 0,
        hovered: false
      },
      {
        id: "lower",
        index: 2,
        label: "Lower Ballast Track",
        x: 300,
        y: 204,
        width: 680,
        pulleyRadius: 13,
        pendulumLength: 44,
        weightRadius: 15,
        normPos: 0.5,
        targetNormPos: 0.5,
        velocityX: 0,
        pulleyAngle: 0,
        ropeOffset: 0,
        swingAngle: 0,
        swingTilt: 0,
        hovered: false
      }
    ];

    return {
      tracks: tracks,
      selectedTrackIndex: 0,
      draggingTrackIndex: -1,
      dragOffsetX: 0,
      keyboardSlideSpeed: 420 // pixels per second along track
    };
  }

  function getCarriageX(track) {
    return track.x + track.normPos * track.width;
  }

  function getPendulumBobPos(track) {
    const cx = getCarriageX(track);
    const totalAngle = track.swingAngle + track.swingTilt;
    return {
      cx: cx,
      cy: track.y + 8,
      x: cx + Math.sin(totalAngle) * track.pendulumLength,
      y: track.y + 8 + Math.cos(totalAngle) * track.pendulumLength
    };
  }

  function clampNorm(value) {
    return Math.max(0, Math.min(1, value));
  }

  function formatWeightPosition(track) {
    const percent = Math.round(track.normPos * 100);
    const trim = Math.round((track.normPos - 0.5) * 200);
    const side =
      trim === 0 ? "CENTER" : trim < 0 ? `${Math.abs(trim)}% PORT` : `${trim}% STBD`;
    return `${percent}% (${side})`;
  }

  function updateRigging(rigging, input, dt, beatState, audio) {
    const pointer = input.getPointer();

    // Switch active track via Tab or 1/2 keys
    if (input.wasKeyPressed("Tab") || input.wasKeyPressed("Digit1") || input.wasKeyPressed("Digit2")) {
      if (input.wasKeyPressed("Digit1")) {
        rigging.selectedTrackIndex = 0;
      } else if (input.wasKeyPressed("Digit2")) {
        rigging.selectedTrackIndex = 1;
      } else {
        rigging.selectedTrackIndex =
          (rigging.selectedTrackIndex + 1) % rigging.tracks.length;
      }
      if (audio) audio.playHover();
    }

    // Check pointer hover & drag initiation across tracks
    let hoveredIndex = -1;
    for (let i = 0; i < rigging.tracks.length; i += 1) {
      const track = rigging.tracks[i];
      const bob = getPendulumBobPos(track);
      const carriageRect = {
        x: bob.cx - 22,
        y: track.y - 16,
        width: 44,
        height: 32
      };
      const bobCircle = {
        x: bob.x,
        y: bob.y,
        radius: track.weightRadius + 10
      };

      const isHit =
        pointer.inside &&
        (GM.Collision.pointInRect(pointer.x, pointer.y, carriageRect) ||
          GM.Collision.pointInCircle(pointer.x, pointer.y, bobCircle));

      track.hovered = isHit;
      if (isHit) {
        hoveredIndex = i;
      }
    }

    if (pointer.justPressed && hoveredIndex !== -1) {
      const track = rigging.tracks[hoveredIndex];
      rigging.draggingTrackIndex = hoveredIndex;
      rigging.selectedTrackIndex = hoveredIndex;
      rigging.dragOffsetX = pointer.x - getCarriageX(track);
      if (audio) audio.playClick();
    }

    if (!pointer.isDown || pointer.justReleased) {
      rigging.draggingTrackIndex = -1;
    }

    // Keyboard slide controls (Q/E and J/L)
    const keyLeft = input.isKeyDown("KeyQ") || input.isKeyDown("KeyJ");
    const keyRight = input.isKeyDown("KeyE") || input.isKeyDown("KeyL");
    let keyDir = 0;
    if (keyLeft && !keyRight) keyDir = -1;
    else if (keyRight && !keyLeft) keyDir = 1;

    const beatInterval = beatState.beatInterval || 0.75;
    const beatPhase =
      (beatState.beatTimer / beatInterval + (beatState.beatCount % 2)) * Math.PI;

    for (let i = 0; i < rigging.tracks.length; i += 1) {
      const track = rigging.tracks[i];
      const prevX = getCarriageX(track);

      if (rigging.draggingTrackIndex === i) {
        const desiredX = pointer.x - rigging.dragOffsetX;
        const clampedX = Math.max(track.x, Math.min(desiredX, track.x + track.width));
        track.targetNormPos = clampNorm((clampedX - track.x) / track.width);
        // Responsive direct follow while dragging
        track.normPos += (track.targetNormPos - track.normPos) * Math.min(1, dt * 28);
      } else if (i === rigging.selectedTrackIndex && keyDir !== 0) {
        const deltaNorm = (keyDir * rigging.keyboardSlideSpeed * dt) / track.width;
        track.targetNormPos = clampNorm(track.targetNormPos + deltaNorm);
        track.normPos += (track.targetNormPos - track.normPos) * Math.min(1, dt * 18);
      } else {
        track.normPos += (track.targetNormPos - track.normPos) * Math.min(1, dt * 14);
      }

      const nextX = getCarriageX(track);
      const dx = nextX - prevX;
      track.velocityX = dt > 0 ? dx / dt : 0;

      // Rotate pulleys and advance rope strand animation proportionally to displacement
      track.pulleyAngle += dx / track.pulleyRadius;
      track.ropeOffset = (track.ropeOffset + dx) % 24;

      // Metronome pendulum swing (amplitude slightly shaped by ballast offset)
      const trimFactor = 1 + (track.normPos - 0.5) * 0.35;
      const baseSwing = Math.sin(beatPhase + i * Math.PI) * 0.42 * trimFactor;
      track.swingAngle = baseSwing;

      // Inertia lag tilt when weight slides horizontally
      const targetTilt = Math.max(-0.32, Math.min(0.32, -track.velocityX * 0.00055));
      track.swingTilt += (targetTilt - track.swingTilt) * Math.min(1, dt * 9);
    }
  }

  function drawPulleyWheel(ctx, x, y, radius, angle, accentColor) {
    ctx.save();
    ctx.translate(x, y);

    // Bracket mount to ship beam
    ctx.fillStyle = "#2b3842";
    ctx.strokeStyle = "#141c22";
    ctx.lineWidth = 2;
    ctx.fillRect(-5, -radius - 6, 10, radius + 6);
    ctx.strokeRect(-5, -radius - 6, 10, radius + 6);

    // Outer brass/iron pulley sheave
    ctx.rotate(angle);
    ctx.fillStyle = "#3f4e59";
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner groove & rotating spokes
    ctx.strokeStyle = "#8a6d3b";
    ctx.lineWidth = 2;
    for (let s = 0; s < 4; s += 1) {
      const a = (s / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (radius - 3), Math.sin(a) * (radius - 3));
      ctx.stroke();
    }

    // Center axle pin
    ctx.fillStyle = "#e6c17a";
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawTrackAndRopes(ctx, track, isSelected, accentColor) {
    const startX = track.x;
    const endX = track.x + track.width;
    const y = track.y;
    const carriageX = getCarriageX(track);

    ctx.save();

    // Wooden/iron horizontal rail backing
    GM.Renderer.drawRoundedRect(ctx, startX - 8, y - 6, track.width + 16, 12, 5, {
      fill: "#2c1d13",
      stroke: isSelected ? accentColor : "#5c432b",
      lineWidth: isSelected ? 2 : 1.4
    });

    // Calibration ticks along the track (0%, 25%, 50%, 75%, 100%)
    for (let step = 0; step <= 8; step += 1) {
      const tx = startX + (step / 8) * track.width;
      const isCenter = step === 4;
      ctx.strokeStyle = isCenter ? accentColor : "rgba(216, 236, 240, 0.35)";
      ctx.lineWidth = isCenter ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(tx, y - (isCenter ? 10 : 7));
      ctx.lineTo(tx, y + (isCenter ? 10 : 7));
      ctx.stroke();
    }

    // Mechanical upper return rope & lower drive rope (with animated dashed strand motion)
    ctx.strokeStyle = "#9c7e54";
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -track.ropeOffset;
    ctx.beginPath();
    ctx.moveTo(startX, y - track.pulleyRadius + 2);
    ctx.lineTo(endX, y - track.pulleyRadius + 2);
    ctx.stroke();

    // Lower rope connecting left pulley -> carriage -> right pulley
    ctx.lineDashOffset = track.ropeOffset;
    ctx.beginPath();
    ctx.moveTo(startX, y + 3);
    ctx.lineTo(carriageX - 14, y + 3);
    ctx.moveTo(carriageX + 14, y + 3);
    ctx.lineTo(endX, y + 3);
    ctx.stroke();
    ctx.setLineDash([]);

    // Vertical anchor/tension ropes dropping from pulleys
    ctx.strokeStyle = "rgba(156, 126, 84, 0.55)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(startX - track.pulleyRadius + 2, y);
    ctx.lineTo(startX - track.pulleyRadius + 2, y + 38);
    ctx.moveTo(endX + track.pulleyRadius - 2, y);
    ctx.lineTo(endX + track.pulleyRadius - 2, y + 38);
    ctx.stroke();

    // Rotating end pulleys
    drawPulleyWheel(ctx, startX, y, track.pulleyRadius, track.pulleyAngle, accentColor);
    drawPulleyWheel(ctx, endX, y, track.pulleyRadius, track.pulleyAngle, accentColor);

    ctx.restore();
  }

  function drawPendulumAndCarriage(ctx, track, isSelected, isDragging, accentColor, beatGlow) {
    const bob = getPendulumBobPos(track);
    const activeHighlight = isDragging || track.hovered || isSelected;

    ctx.save();

    // Sliding trolley carriage on track
    if (isDragging || track.hovered) {
      ctx.shadowColor = accentColor;
      ctx.shadowBlur = 14;
    }

    GM.Renderer.drawRoundedRect(ctx, bob.cx - 18, track.y - 12, 36, 24, 6, {
      fill: isDragging ? "#c99746" : isSelected ? "#3b5e6e" : "#2b424d",
      stroke: activeHighlight ? accentColor : "#9db8c4",
      lineWidth: activeHighlight ? 2.4 : 1.5
    });

    // Small carriage rollers
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#e6c17a";
    ctx.beginPath();
    ctx.arc(bob.cx - 10, track.y - 4, 3.2, 0, Math.PI * 2);
    ctx.arc(bob.cx + 10, track.y - 4, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Pendulum suspension rod/rope
    ctx.strokeStyle = "#d4b483";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(bob.cx, bob.cy);
    ctx.lineTo(bob.x, bob.y);
    ctx.stroke();

    // Heavy pendulum ballast weight
    if (beatGlow > 0.05 || isDragging || track.hovered) {
      ctx.shadowColor = accentColor;
      ctx.shadowBlur = 12 + beatGlow * 14;
    }

    const weightGrad = ctx.createRadialGradient(
      bob.x - 4,
      bob.y - 4,
      2,
      bob.x,
      bob.y,
      track.weightRadius
    );
    weightGrad.addColorStop(0, "#f5d796");
    weightGrad.addColorStop(0.55, "#b38339");
    weightGrad.addColorStop(1, "#4d3514");

    ctx.fillStyle = weightGrad;
    ctx.strokeStyle = activeHighlight ? "#ffffff" : accentColor;
    ctx.lineWidth = isDragging ? 2.8 : 2;
    ctx.beginPath();
    ctx.arc(bob.x, bob.y, track.weightRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner brass ring on pendulum weight
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(35, 22, 8, 0.7)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(bob.x, bob.y, track.weightRadius * 0.56, 0, Math.PI * 2);
    ctx.stroke();

    // Live position readout badge right above the carriage
    const posText = `W${track.index}: ${Math.round(track.normPos * 100)}%`;
    GM.Renderer.drawRoundedRect(ctx, bob.cx - 40, track.y - 35, 80, 18, 4, {
      fill: "rgba(4, 18, 28, 0.86)",
      stroke: isSelected ? accentColor : "rgba(165, 243, 252, 0.3)",
      lineWidth: 1
    });
    GM.Renderer.drawText(ctx, posText, bob.cx, track.y - 22, {
      font: "700 11px system-ui, sans-serif",
      color: isSelected ? accentColor : "#d8f2f5",
      align: "center"
    });

    ctx.restore();
  }

  function renderTelemetryBar(ctx, rigging, accentColor, beatGlow) {
    const selected = rigging.tracks[rigging.selectedTrackIndex];
    const barW = 540;
    const barX = (1280 - barW) / 2;
    const barY = 62;

    GM.Renderer.drawRoundedRect(ctx, barX, barY, barW, 28, 6, {
      fill: "rgba(4, 18, 28, 0.76)",
      stroke: "rgba(116, 232, 224, 0.25)",
      lineWidth: 1
    });

    // Beat pulse indicator dot
    ctx.save();
    ctx.fillStyle = beatGlow > 0.55 ? accentColor : "#2dd4bf";
    ctx.globalAlpha = 0.45 + beatGlow * 0.55;
    ctx.beginPath();
    ctx.arc(barX + 18, barY + 14, 5 + beatGlow * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    GM.Renderer.drawText(
      ctx,
      `${selected.label}: ${formatWeightPosition(selected)}   |   Drag Weight or Q/E • Tab: Switch Track`,
      barX + 34,
      barY + 18,
      {
        font: "600 12px system-ui, sans-serif",
        color: "#d4f1f4"
      }
    );
  }

  function renderRigging(ctx, rigging, activeLevel, beatState) {
    const accentColor =
      (activeLevel && activeLevel.palette && activeLevel.palette.accent) || "#d4a656";
    const beatInterval = beatState.beatInterval || 0.75;
    const beatGlow = Math.max(0, 1 - (beatState.beatTimer / beatInterval) * 2.5);

    for (let i = 0; i < rigging.tracks.length; i += 1) {
      const track = rigging.tracks[i];
      const isSelected = i === rigging.selectedTrackIndex;
      const isDragging = i === rigging.draggingTrackIndex;

      drawTrackAndRopes(ctx, track, isSelected, accentColor);
      drawPendulumAndCarriage(ctx, track, isSelected, isDragging, accentColor, beatGlow);
    }

    renderTelemetryBar(ctx, rigging, accentColor, beatGlow);
  }

  GM.Rigging = {
    create: createRiggingSystem,
    update: updateRigging,
    render: renderRigging,
    getCarriageX: getCarriageX,
    getPendulumBobPos: getPendulumBobPos
  };
})(window);
