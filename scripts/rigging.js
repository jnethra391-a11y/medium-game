(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  function createRiggingSystem(level) {
    const initial =
      (level && level.tempoSync && level.tempoSync.initialWeights) || [0.5, 0.5];
    const pos1 = clampNorm(initial[0] !== undefined ? initial[0] : 0.5);
    const pos2 = clampNorm(initial[1] !== undefined ? initial[1] : 0.5);
    const trackCount =
      (level && level.rigging && level.rigging.trackCount) || 2;
    const showTargetMarker = Boolean(
      level && level.rigging && level.rigging.showTargetMarker
    );

    const allTracks = [
      {
        id: "upper",
        index: 1,
        label: "Upper Main Rigging",
        x: 220,
        y: trackCount === 1 ? 128 : 114,
        width: 840,
        pulleyRadius: 14,
        pendulumLength: trackCount === 1 ? 46 : 36,
        weightRadius: trackCount === 1 ? 16 : 14,
        normPos: pos1,
        targetNormPos: pos1,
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
        y: 208,
        width: 680,
        pulleyRadius: 12,
        pendulumLength: 36,
        weightRadius: 13,
        normPos: pos2,
        targetNormPos: pos2,
        velocityX: 0,
        pulleyAngle: 0,
        ropeOffset: 0,
        swingAngle: 0,
        swingTilt: 0,
        hovered: false
      }
    ];

    const tracks = allTracks.slice(0, Math.max(1, Math.min(2, trackCount)));

    return {
      tracks: tracks,
      showTargetMarker: showTargetMarker,
      selectedTrackIndex: 0,
      draggingTrackIndex: -1,
      dragOffsetX: 0,
      dragStartNormPos: 0,
      keyboardSlidingActive: false,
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

  function updateRigging(rigging, input, dt, tempoState, audio, resources, effects) {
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

    const prevDraggingIndex = rigging.draggingTrackIndex;
    if (pointer.justPressed && hoveredIndex !== -1) {
      if (!resources || GM.Resources.tryConsume(resources, undefined, audio)) {
        const track = rigging.tracks[hoveredIndex];
        rigging.draggingTrackIndex = hoveredIndex;
        rigging.selectedTrackIndex = hoveredIndex;
        rigging.dragOffsetX = pointer.x - getCarriageX(track);
        rigging.dragStartNormPos = track.normPos;
        if (audio) audio.playClick();
      }
    }

    let mechanismActivated = false;
    if (!pointer.isDown || pointer.justReleased) {
      if (prevDraggingIndex !== -1) {
        const draggedTrack = rigging.tracks[prevDraggingIndex];
        if (
          draggedTrack &&
          Math.abs(draggedTrack.normPos - (rigging.dragStartNormPos || 0)) >= 0.025
        ) {
          mechanismActivated = true;
        }
      }
      rigging.draggingTrackIndex = -1;
    }

    // Keyboard slide controls (Q/E and J/L), gated by available resources
    const keyLeft = input.isKeyDown("KeyQ") || input.isKeyDown("KeyJ");
    const keyRight = input.isKeyDown("KeyE") || input.isKeyDown("KeyL");
    const slideJustStarted =
      input.wasKeyPressed("KeyQ") ||
      input.wasKeyPressed("KeyE") ||
      input.wasKeyPressed("KeyJ") ||
      input.wasKeyPressed("KeyL");

    if (!rigging.keyboardSlidingActive && slideJustStarted) {
      if (!resources || GM.Resources.tryConsume(resources, undefined, audio)) {
        rigging.keyboardSlidingActive = true;
      }
    }

    let keyDir = 0;
    if (rigging.keyboardSlidingActive) {
      if (keyLeft && !keyRight) keyDir = -1;
      else if (keyRight && !keyLeft) keyDir = 1;
    }

    if (!keyLeft && !keyRight && rigging.keyboardSlidingActive) {
      rigging.keyboardSlidingActive = false;
      mechanismActivated = true;
    }

    const pendulumPhase =
      tempoState && tempoState.pendulumPhase !== undefined
        ? tempoState.pendulumPhase
        : 0;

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

      // Mechanical sliding sound & subtle carriage sparks when moving weights
      if (Math.abs(track.velocityX) > 32) {
        if (audio && (rigging.draggingTrackIndex === i || (i === rigging.selectedTrackIndex && keyDir !== 0))) {
          audio.playSlideTick(track.velocityX);
        }
        if (effects && GM.Effects && Math.random() < dt * 16) {
          GM.Effects.emitBurst(effects, nextX, track.y, 1, {
            color: "#fbbf24",
            kind: "spark",
            speedMin: 18,
            speedMax: 52,
            gravity: 40,
            lifeMin: 0.2,
            lifeMax: 0.4,
            radiusMin: 1.4,
            radiusMax: 2.4
          });
        }
      }

      // Pendulum swing driven directly by the BPM-based pendulum clock (per-lane when split)
      const lanePhase =
        tempoState &&
        tempoState.mode === "split" &&
        tempoState.lanes &&
        tempoState.lanes[i]
          ? tempoState.lanes[i].pendulumPhase
          : pendulumPhase;
      track.swingAngle = Math.sin(lanePhase + i * Math.PI) * 0.44;

      // Inertia lag tilt when weight slides horizontally
      const targetTilt = Math.max(-0.32, Math.min(0.32, -track.velocityX * 0.00055));
      track.swingTilt += (targetTilt - track.swingTilt) * Math.min(1, dt * 9);
    }

    return { mechanismActivated: mechanismActivated };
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
    GM.Renderer.drawRoundedRect(ctx, bob.cx - 36, track.y - 31, 72, 16, 4, {
      fill: "rgba(4, 18, 28, 0.88)",
      stroke: isSelected ? accentColor : "rgba(165, 243, 252, 0.3)",
      lineWidth: 1
    });
    GM.Renderer.drawText(ctx, posText, bob.cx, track.y - 19, {
      font: "700 10.5px system-ui, sans-serif",
      color: isSelected ? accentColor : "#d8f2f5",
      align: "center"
    });

    ctx.restore();
  }

  function renderRigging(ctx, rigging, activeLevel, tempoState) {
    const baseAccent =
      (activeLevel && activeLevel.palette && activeLevel.palette.accent) || "#d4a656";
    const isSplit = Boolean(
      tempoState && tempoState.mode === "split" && Array.isArray(tempoState.lanes)
    );

    for (let i = 0; i < rigging.tracks.length; i += 1) {
      const track = rigging.tracks[i];
      const lane = isSplit && tempoState.lanes[i] ? tempoState.lanes[i] : tempoState;
      const laneSynced = Boolean(lane && lane.isSynchronized);
      const accentColor = laneSynced ? "#5eead4" : baseAccent;
      const beatGlow = lane ? lane.pendulumPulse || 0 : 0;

      const isSelected = i === rigging.selectedTrackIndex;
      const isDragging = i === rigging.draggingTrackIndex;

      drawTrackAndRopes(ctx, track, isSelected, accentColor);

      // Optional target calibration marker (per-track when split, or primary track)
      const targetCfg =
        isSplit && tempoState.lanes[i]
          ? tempoState.lanes[i]
          : i === 0 && tempoState && tempoState.config
            ? {
                targetBpm: tempoState.targetBpm,
                minBpm: tempoState.config.minBpm,
                maxBpm: tempoState.config.maxBpm
              }
            : null;
      if (rigging.showTargetMarker && targetCfg) {
        const targetNorm = GM.Tempo.getTargetNorm(targetCfg);
        const markerX = track.x + targetNorm * track.width;
        const markerColor =
          tempoState && tempoState.instabilityState === "unstable"
            ? "#fb7185"
            : tempoState && tempoState.instabilityState === "warning"
              ? "#fbbf24"
              : "#5eead4";
        ctx.save();
        ctx.fillStyle = laneSynced ? "#5eead4" : markerColor;
        ctx.beginPath();
        ctx.moveTo(markerX, track.y + 11);
        ctx.lineTo(markerX - 6, track.y + 20);
        ctx.lineTo(markerX + 6, track.y + 20);
        ctx.closePath();
        ctx.fill();
        GM.Renderer.drawText(
          ctx,
          `TARGET (${targetCfg.targetBpm} BPM)`,
          markerX,
          track.y + 32,
          {
            font: "700 10px system-ui, sans-serif",
            color: markerColor,
            align: "center"
          }
        );
        ctx.restore();
      }

      // Separate synchronization indicator badge per track in split mode
      if (isSplit && lane) {
        const badgeX = track.x - 108;
        const badgeY = track.y - 16;
        GM.Renderer.drawRoundedRect(ctx, badgeX, badgeY, 92, 32, 6, {
          fill: laneSynced ? "rgba(10, 56, 58, 0.9)" : "rgba(6, 22, 34, 0.88)",
          stroke: laneSynced ? "#5eead4" : accentColor,
          lineWidth: laneSynced ? 1.8 : 1.2
        });
        GM.Renderer.drawText(
          ctx,
          `L${i + 1}: ${lane.pendulumBpm.toFixed(0)}/${lane.targetBpm}`,
          badgeX + 46,
          badgeY + 13,
          {
            font: "800 10.5px system-ui, sans-serif",
            color: laneSynced ? "#ccfbf1" : "#f1f5f9",
            align: "center"
          }
        );
        GM.Renderer.drawText(
          ctx,
          laneSynced ? "SYNCED ✓" : "OFF-BEAT",
          badgeX + 46,
          badgeY + 26,
          {
            font: "700 9.5px system-ui, sans-serif",
            color: laneSynced ? "#5eead4" : "#fbbf24",
            align: "center"
          }
        );
      }

      drawPendulumAndCarriage(ctx, track, isSelected, isDragging, accentColor, beatGlow);
    }
  }

  GM.Rigging = {
    create: createRiggingSystem,
    update: updateRigging,
    render: renderRigging,
    getCarriageX: getCarriageX,
    getPendulumBobPos: getPendulumBobPos,
    formatWeightPosition: formatWeightPosition
  };
})(window);
