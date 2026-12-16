(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  function resolveTempoConfig(level) {
    const baseBpm = (level && level.bpm) || 80;
    const custom = (level && level.tempoSync) || {};
    return {
      mode: custom.mode || "combined",
      lanes: Array.isArray(custom.lanes) ? custom.lanes : null,
      reversalCadences: Array.isArray(custom.reversalCadences)
        ? custom.reversalCadences
        : null,
      targets: Array.isArray(custom.targets) && custom.targets.length > 0
        ? custom.targets
        : null,
      instability: custom.instability || null,
      targetBpm: custom.targetBpm || baseBpm,
      minBpm: custom.minBpm || Math.max(40, baseBpm - 24),
      maxBpm: custom.maxBpm || baseBpm + 24,
      bpmTolerance: custom.bpmTolerance || 3.0,
      syncHoldSeconds: custom.syncHoldSeconds || 3.5,
      initialWeights: custom.initialWeights || [0.25, 0.5],
      beatsPerBar:
        (level && level.timeSignature && level.timeSignature.beatsPerBar) || 4
    };
  }

  function createLaneState(laneCfg, idx, defaultBpm) {
    const targetBpm = laneCfg.targetBpm || defaultBpm;
    return {
      index: idx,
      label: laneCfg.label || `Lane ${idx + 1}`,
      baseTargetBpm: targetBpm,
      targetBpm: targetBpm,
      minBpm: laneCfg.minBpm || Math.max(40, targetBpm - 24),
      maxBpm: laneCfg.maxBpm || targetBpm + 24,
      bpmTolerance: laneCfg.bpmTolerance || 3.5,
      pendulumBpm: targetBpm,
      bpmDiff: 0,
      pendulumTimer: 0,
      pendulumBeatCount: 0,
      pendulumPulse: 0,
      pendulumPhase: 0,
      platformTimer: 0,
      platformBeatCount: 0,
      platformPulse: 0,
      platformPhase: 0,
      resonance: 0,
      isSynchronized: false,
      wasSynchronized: false,
      syncWavePhase: 0
    };
  }

  function createTempoSystem(level) {
    const cfg = resolveTempoConfig(level);
    const lanes =
      cfg.mode === "split" && cfg.lanes
        ? cfg.lanes.map((laneCfg, idx) => createLaneState(laneCfg, idx, cfg.targetBpm))
        : null;

    const targetList = cfg.targets || [cfg.targetBpm];
    const initialTarget = targetList[0];

    return {
      mode: cfg.mode,
      config: cfg,
      lanes: lanes,
      targets: targetList,
      targetIndex: 0,
      totalTargets: targetList.length,
      reversalStage: 0,
      shiftBannerTimer: 0,
      instabilityState: "stable", // "stable" | "warning" | "unstable"
      instabilityTimer: 0,
      instabilityOffsetBpm: 0,
      pendulumBpm: initialTarget,
      targetBpm: initialTarget,
      baseTargetBpm: initialTarget,
      bpmDiff: 0,
      pendulumTimer: 0,
      pendulumBeatCount: 0,
      pendulumPulse: 0,
      pendulumPhase: 0,
      platformTimer: 0,
      platformBeatCount: 0,
      platformPulse: 0,
      platformPhase: 0,
      resonance: 0,
      isSynchronized: false,
      wasSynchronized: false,
      syncTimer: 0,
      syncProgress: 0,
      syncLocked: false,
      syncWavePhase: 0
    };
  }

  function computePendulumBpm(rigging, cfg) {
    if (!rigging || !rigging.tracks || rigging.tracks.length === 0) {
      return cfg.targetBpm;
    }
    const t1 = rigging.tracks[0];
    const t2 = rigging.tracks[1] || t1;
    // Track 1 carries primary weight (70%), Track 2 acts as fine counter-ballast trim (30%)
    const combinedNorm = Math.max(0, Math.min(1, t1.normPos * 0.7 + t2.normPos * 0.3));
    return cfg.minBpm + combinedNorm * (cfg.maxBpm - cfg.minBpm);
  }

  /**
   * Computes the ideal norm position on a track/lane for its targetBpm.
   */
  function getTargetNorm(cfg) {
    const span = cfg.maxBpm - cfg.minBpm;
    if (span <= 0) return 0.5;
    return Math.max(0, Math.min(1, (cfg.targetBpm - cfg.minBpm) / span));
  }

  function updateClockChannel(channel, normPos, beatsPerBar, dt, audio, playAudio) {
    const span = channel.maxBpm - channel.minBpm;
    channel.pendulumBpm = channel.minBpm + Math.max(0, Math.min(1, normPos)) * span;
    channel.bpmDiff = Math.abs(channel.pendulumBpm - channel.targetBpm);

    const pendulumInterval = 60 / Math.max(30, channel.pendulumBpm);
    channel.pendulumTimer += dt;
    while (channel.pendulumTimer >= pendulumInterval) {
      channel.pendulumTimer -= pendulumInterval;
      channel.pendulumBeatCount += 1;
      channel.pendulumPulse = 1;
      if (audio && playAudio) {
        audio.playTick(channel.pendulumBeatCount % beatsPerBar === 0);
      }
    }
    channel.pendulumPulse = Math.max(0, channel.pendulumPulse - dt * 3.4);
    channel.pendulumPhase =
      (channel.pendulumTimer / pendulumInterval + (channel.pendulumBeatCount % 2)) *
      Math.PI;

    const platformInterval = 60 / Math.max(30, channel.targetBpm);
    channel.platformTimer += dt;
    while (channel.platformTimer >= platformInterval) {
      channel.platformTimer -= platformInterval;
      channel.platformBeatCount += 1;
      channel.platformPulse = 1;
      if (audio && playAudio && !channel.isSynchronized) {
        audio.playPlatformBeat(channel.platformBeatCount % beatsPerBar === 0);
      }
    }
    channel.platformPulse = Math.max(0, channel.platformPulse - dt * 3.4);
    channel.platformPhase =
      (channel.platformTimer / platformInterval + (channel.platformBeatCount % 2)) *
      Math.PI;

    const maxSpread = channel.bpmTolerance * 3.5;
    channel.resonance = Math.max(0, Math.min(1, 1 - channel.bpmDiff / maxSpread));
    channel.wasSynchronized = channel.isSynchronized;
    channel.isSynchronized = channel.bpmDiff <= channel.bpmTolerance;

    if (channel.isSynchronized) {
      channel.syncWavePhase += dt * 4.5;
    }
    if (channel.isSynchronized && !channel.wasSynchronized && audio) {
      audio.playSyncChime(false);
    }
  }

  /**
   * Shifts the target cadence when conveyors reverse on every 3rd activation,
   * requiring the player to re-adapt ballast weight positions.
   */
  function onConveyorReversed(tempo) {
    if (!tempo || !tempo.config || !tempo.config.reversalCadences) return false;
    const list = tempo.config.reversalCadences;
    if (list.length < 2) return false;

    tempo.reversalStage = (tempo.reversalStage + 1) % list.length;
    const nextBpm = list[tempo.reversalStage];
    tempo.config.targetBpm = nextBpm;
    tempo.targetBpm = nextBpm;
    tempo.shiftBannerTimer = 3.6;

    // Require re-synchronizing under the reversed current if not yet won
    tempo.syncLocked = false;
    tempo.syncTimer = 0;
    tempo.syncProgress = 0;
    tempo.isSynchronized = false;
    return true;
  }

  function updateInstability(tempo, dt, audio) {
    const inst = tempo.config && tempo.config.instability;
    if (!inst || tempo.syncLocked) {
      tempo.instabilityState = "stable";
      tempo.instabilityOffsetBpm = 0;
      return;
    }

    const interval = inst.intervalSeconds || 10.5;
    const warnSec = inst.warningSeconds || 2.2;
    const durSec = inst.durationSeconds || 3.0;
    const amp = inst.wobbleAmplitudeBpm || 5.5;
    const stableSec = Math.max(2.0, interval - warnSec);

    tempo.instabilityTimer += dt;

    if (tempo.instabilityState === "stable") {
      tempo.instabilityOffsetBpm = 0;
      if (tempo.instabilityTimer >= stableSec) {
        tempo.instabilityState = "warning";
        tempo.instabilityTimer = 0;
        if (audio) audio.playTempoWarning();
      }
    } else if (tempo.instabilityState === "warning") {
      tempo.instabilityOffsetBpm = 0;
      if (tempo.instabilityTimer >= warnSec) {
        tempo.instabilityState = "unstable";
        tempo.instabilityTimer = 0;
      }
    } else if (tempo.instabilityState === "unstable") {
      const progress = Math.min(1, tempo.instabilityTimer / durSec);
      // Smooth bell envelope so the surge rises & settles cleanly without sudden snaps
      const envelope = Math.sin(progress * Math.PI);
      tempo.instabilityOffsetBpm =
        Math.sin(tempo.instabilityTimer * 3.1) * amp * envelope;

      if (tempo.instabilityTimer >= durSec) {
        tempo.instabilityState = "stable";
        tempo.instabilityTimer = 0;
        tempo.instabilityOffsetBpm = 0;
      }
    }
  }

  function updateTempoSystem(tempo, rigging, dt, audio, onSyncLocked) {
    const cfg = tempo.config;
    if (tempo.shiftBannerTimer > 0) {
      tempo.shiftBannerTimer = Math.max(0, tempo.shiftBannerTimer - dt);
    }

    updateInstability(tempo, dt, audio);

    if (tempo.mode === "split" && tempo.lanes && tempo.lanes.length > 0) {
      let allSynced = true;
      let resonanceSum = 0;

      for (let i = 0; i < tempo.lanes.length; i += 1) {
        const lane = tempo.lanes[i];
        const track = rigging && rigging.tracks && rigging.tracks[i];
        const normPos = track ? track.normPos : 0.5;
        const isSelected = !rigging || rigging.selectedTrackIndex === i;
        lane.targetBpm =
          Math.round((lane.baseTargetBpm + tempo.instabilityOffsetBpm) * 10) / 10;

        updateClockChannel(lane, normPos, cfg.beatsPerBar, dt, audio, isSelected);
        if (!lane.isSynchronized) {
          allSynced = false;
        }
        resonanceSum += lane.resonance;
      }

      const primary = tempo.lanes[0];
      tempo.pendulumBpm = primary.pendulumBpm;
      tempo.targetBpm = primary.targetBpm;
      tempo.bpmDiff = primary.bpmDiff;
      tempo.pendulumBeatCount = primary.pendulumBeatCount;
      tempo.pendulumPulse = primary.pendulumPulse;
      tempo.pendulumPhase = primary.pendulumPhase;
      tempo.platformBeatCount = primary.platformBeatCount;
      tempo.platformPulse = primary.platformPulse;
      tempo.platformPhase = primary.platformPhase;
      tempo.resonance = resonanceSum / tempo.lanes.length;

      tempo.wasSynchronized = tempo.isSynchronized;
      tempo.isSynchronized = allSynced;
    } else {
      const baseTarget = tempo.targets[tempo.targetIndex] || cfg.targetBpm;
      tempo.baseTargetBpm = baseTarget;
      tempo.targetBpm = Math.round((baseTarget + tempo.instabilityOffsetBpm) * 10) / 10;
      cfg.targetBpm = baseTarget;
      tempo.pendulumBpm = computePendulumBpm(rigging, cfg);
      tempo.bpmDiff = Math.abs(tempo.pendulumBpm - tempo.targetBpm);

      // 1. Pendulum clock driven by ballast weight BPM
      const pendulumInterval = 60 / Math.max(30, tempo.pendulumBpm);
      tempo.pendulumTimer += dt;
      while (tempo.pendulumTimer >= pendulumInterval) {
        tempo.pendulumTimer -= pendulumInterval;
        tempo.pendulumBeatCount += 1;
        tempo.pendulumPulse = 1;
        if (audio) {
          audio.playTick(tempo.pendulumBeatCount % cfg.beatsPerBar === 0);
        }
      }
      tempo.pendulumPulse = Math.max(0, tempo.pendulumPulse - dt * 3.4);
      tempo.pendulumPhase =
        (tempo.pendulumTimer / pendulumInterval + (tempo.pendulumBeatCount % 2)) *
        Math.PI;

      // 2. Platform cadence clock driven by live target BPM (includes instability offset)
      const platformInterval = 60 / Math.max(30, tempo.targetBpm);
      tempo.platformTimer += dt;
      while (tempo.platformTimer >= platformInterval) {
        tempo.platformTimer -= platformInterval;
        tempo.platformBeatCount += 1;
        tempo.platformPulse = 1;
        if (audio && !tempo.isSynchronized) {
          audio.playPlatformBeat(tempo.platformBeatCount % cfg.beatsPerBar === 0);
        }
      }
      tempo.platformPulse = Math.max(0, tempo.platformPulse - dt * 3.4);
      tempo.platformPhase =
        (tempo.platformTimer / platformInterval + (tempo.platformBeatCount % 2)) *
        Math.PI;

      // 3. Synchronization detection
      const maxSpread = cfg.bpmTolerance * 3.5;
      tempo.resonance = Math.max(0, Math.min(1, 1 - tempo.bpmDiff / maxSpread));
      tempo.wasSynchronized = tempo.isSynchronized;
      tempo.isSynchronized = tempo.bpmDiff <= cfg.bpmTolerance;

      if (tempo.isSynchronized && !tempo.wasSynchronized && audio) {
        audio.playSyncChime(false);
      }
    }

    if (tempo.isSynchronized) {
      tempo.syncWavePhase += dt * 4.5;
      if (!tempo.syncLocked) {
        tempo.syncTimer = Math.min(cfg.syncHoldSeconds, tempo.syncTimer + dt);
        tempo.syncProgress = tempo.syncTimer / cfg.syncHoldSeconds;
        if (tempo.syncProgress >= 1) {
          // Advance through multiple synchronization targets if configured
          if (tempo.targetIndex < tempo.totalTargets - 1) {
            tempo.targetIndex += 1;
            const nextTarget = tempo.targets[tempo.targetIndex];
            cfg.targetBpm = nextTarget;
            tempo.baseTargetBpm = nextTarget;
            tempo.targetBpm = nextTarget;
            tempo.syncTimer = 0;
            tempo.syncProgress = 0;
            tempo.isSynchronized = false;
            tempo.shiftBannerTimer = 3.2;
            if (audio) audio.playTargetShift();
          } else {
            tempo.syncLocked = true;
            if (audio) audio.playSyncChime(true);
            if (typeof onSyncLocked === "function") {
              onSyncLocked();
            }
          }
        }
      }
    } else {
      // Fair decay: pause or barely decay during temporary instability surges
      if (!tempo.syncLocked) {
        const decayRate = tempo.instabilityState === "unstable" ? 0.15 : 0.65;
        tempo.syncTimer = Math.max(0, tempo.syncTimer - dt * decayRate);
        tempo.syncProgress = tempo.syncTimer / cfg.syncHoldSeconds;
      }
    }
  }

  /**
   * Renders rhythmic platform cadence bars along the wooden platforms and
   * visual feedback when the pendulum tempo matches the platform cadence.
   */
  function renderPlatformCadence(ctx, tempo, activeLevel) {
    const platforms = GM.Environment.getPlatforms();
    const accent = (activeLevel && activeLevel.palette && activeLevel.palette.accent) || "#d4a656";
    const syncColor = "#5eead4";
    const activeColor = tempo.isSynchronized ? syncColor : accent;
    const pulse = tempo.platformPulse;

    ctx.save();
    for (let i = 1; i < platforms.length; i += 1) {
      const plat = platforms[i];
      const glowAlpha = tempo.isSynchronized
        ? 0.45 + 0.5 * pulse
        : 0.14 + 0.55 * pulse;

      if (tempo.isSynchronized || pulse > 0.25) {
        ctx.shadowColor = activeColor;
        ctx.shadowBlur = tempo.isSynchronized ? 14 : 8 * pulse;
      } else {
        ctx.shadowBlur = 0;
      }

      // Top cadence light rail on each wooden platform
      ctx.globalAlpha = glowAlpha;
      ctx.fillStyle = activeColor;
      ctx.fillRect(plat.x + 6, plat.y - 2, plat.width - 12, 4);

      // Rhythmic cadence nodes along platform edge
      const nodeCount = Math.max(3, Math.floor(plat.width / 56));
      for (let n = 0; n < nodeCount; n += 1) {
        const nx =
          plat.x + 18 + (n / Math.max(1, nodeCount - 1)) * (plat.width - 36);
        const beatActive =
          tempo.platformBeatCount % nodeCount === n || tempo.isSynchronized;
        ctx.globalAlpha = beatActive ? 0.9 : 0.28;
        ctx.beginPath();
        ctx.arc(nx, plat.y + plat.height / 2, beatActive ? 3.5 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawChronometerDial(ctx, cx, cy, radius, channel, accent, badgeLabel) {
    ctx.save();
    ctx.translate(cx, cy);

    if (channel.isSynchronized) {
      const wave = (channel.syncWavePhase % (Math.PI * 2)) / (Math.PI * 2);
      ctx.globalAlpha = (1 - wave) * 0.55;
      ctx.strokeStyle = "#5eead4";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, radius + wave * 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (channel.isSynchronized) {
      ctx.shadowColor = "#5eead4";
      ctx.shadowBlur = 18;
    }
    ctx.fillStyle = "rgba(5, 22, 34, 0.84)";
    ctx.strokeStyle = channel.isSynchronized ? "#5eead4" : accent;
    ctx.lineWidth = channel.isSynchronized ? 3 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Platform Cadence hand
    const platAngle = Math.sin(channel.platformPhase) * 0.65;
    ctx.save();
    ctx.rotate(platAngle);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.72)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, -(radius - 8));
    ctx.stroke();
    ctx.fillStyle = "#5eead4";
    ctx.beginPath();
    ctx.arc(0, -(radius - 12), 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Ballast Pendulum hand
    const pendAngle = Math.sin(channel.pendulumPhase) * 0.65;
    ctx.save();
    ctx.rotate(pendAngle);
    ctx.strokeStyle = channel.isSynchronized ? "#ffffff" : accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, -(radius - 6));
    ctx.stroke();
    ctx.fillStyle = channel.isSynchronized ? "#ffffff" : accent;
    ctx.beginPath();
    ctx.arc(0, -(radius - 10), 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = channel.isSynchronized ? "#5eead4" : "#e6c17a";
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    GM.Renderer.drawText(
      ctx,
      badgeLabel,
      0,
      radius - 13,
      {
        font: "700 9px system-ui, sans-serif",
        color: channel.isSynchronized ? "#5eead4" : "#9dc7cf",
        align: "center"
      }
    );

    ctx.restore();
  }

  /**
   * Renders the central Galleon Cadence Chronometer (single dial or dual split dials).
   */
  function renderChronometer(ctx, tempo, activeLevel) {
    const accent = (activeLevel && activeLevel.palette && activeLevel.palette.accent) || "#d4a656";

    if (tempo.mode === "split" && tempo.lanes && tempo.lanes.length >= 2) {
      const isTwinDecks = Boolean(activeLevel && activeLevel.twinDecks);
      if (isTwinDecks) {
        drawChronometerDial(
          ctx,
          640,
          334,
          36,
          tempo.lanes[0],
          accent,
          tempo.lanes[0].isSynchronized ? "UP SYNC" : "UPPER DECK"
        );
        drawChronometerDial(
          ctx,
          640,
          524,
          36,
          tempo.lanes[1],
          accent,
          tempo.lanes[1].isSynchronized ? "LO SYNC" : "LOWER DECK"
        );
        return;
      }

      drawChronometerDial(
        ctx,
        580,
        320,
        38,
        tempo.lanes[0],
        accent,
        tempo.lanes[0].isSynchronized ? "L1 SYNC" : "LANE 1"
      );
      drawChronometerDial(
        ctx,
        700,
        320,
        38,
        tempo.lanes[1],
        accent,
        tempo.lanes[1].isSynchronized ? "L2 SYNC" : "LANE 2"
      );

      if (tempo.instabilityState === "warning" || tempo.instabilityState === "unstable") {
        const isUnstable = tempo.instabilityState === "unstable";
        GM.Renderer.drawRoundedRect(ctx, 640 - 148, 366, 296, 20, 5, {
          fill: isUnstable ? "rgba(105, 22, 34, 0.92)" : "rgba(92, 44, 12, 0.92)",
          stroke: isUnstable ? "#fb7185" : "#fbbf24",
          lineWidth: 1.4
        });
        GM.Renderer.drawText(
          ctx,
          isUnstable ? "TEMPEST SURGE: CADENCES SHIFTING!" : "TEMPO INSTABILITY INCOMING!",
          640,
          380,
          {
            font: "800 10px system-ui, sans-serif",
            color: "#ffffff",
            align: "center"
          }
        );
      }
      return;
    }

    const isWarn = tempo.instabilityState === "warning";
    const isUnstable = tempo.instabilityState === "unstable";
    const dialAccent = isUnstable ? "#fb7185" : isWarn ? "#fbbf24" : accent;
    const label = tempo.isSynchronized
      ? "SYNCED"
      : isUnstable
        ? "UNSTABLE"
        : isWarn
          ? "SURGE!"
          : tempo.totalTargets > 1
            ? `TGT ${tempo.targetIndex + 1}/${tempo.totalTargets}`
            : "CADENCE";

    drawChronometerDial(ctx, 640, 320, 44, tempo, dialAccent, label);

    // Visual instability warning / target shift callout right below the chronometer
    if (isWarn || isUnstable || tempo.shiftBannerTimer > 0) {
      const msg = isWarn
        ? "TEMPO INSTABILITY INCOMING!"
        : isUnstable
          ? `UNSTABLE CADENCE (${tempo.targetBpm.toFixed(1)} BPM)`
          : `TARGET ${tempo.targetIndex + 1}/${tempo.totalTargets}: SHIFTED TO ${tempo.targetBpm} BPM!`;

      const pillColor = isUnstable
        ? "rgba(105, 22, 34, 0.92)"
        : isWarn
          ? "rgba(92, 44, 12, 0.92)"
          : "rgba(12, 62, 68, 0.92)";
      const strokeColor = isUnstable ? "#fb7185" : isWarn ? "#fbbf24" : "#5eead4";

      GM.Renderer.drawRoundedRect(ctx, 640 - 148, 372, 296, 22, 5, {
        fill: pillColor,
        stroke: strokeColor,
        lineWidth: 1.4
      });
      GM.Renderer.drawText(ctx, msg, 640, 387, {
        font: "800 10.5px system-ui, sans-serif",
        color: "#ffffff",
        align: "center"
      });
    }
  }

  /**
   * Renders the BPM readout, dual beat indicators, and sync meter in the top HUD.
   */
  function renderTempoHud(ctx, tempo, activeLevel) {
    const accent = (activeLevel && activeLevel.palette && activeLevel.palette.accent) || "#d4a656";
    const beatsPerBar = tempo.config.beatsPerBar;

    // Compact second HUD strip at y=50..78 inside top margin
    GM.Renderer.drawRoundedRect(ctx, 18, 48, 1244, 30, 6, {
      fill: tempo.isSynchronized
        ? "rgba(8, 46, 52, 0.86)"
        : "rgba(4, 18, 28, 0.78)",
      stroke: tempo.isSynchronized ? "#5eead4" : "rgba(116, 232, 224, 0.26)",
      lineWidth: tempo.isSynchronized ? 1.8 : 1
    });

    // Current Pendulum BPM vs Target Platform Cadence BPM
    const pendBpmText = `${tempo.pendulumBpm.toFixed(1)} BPM`;
    const targetBpmText = `${tempo.targetBpm} BPM`;

    GM.Renderer.drawText(ctx, "PENDULUM:", 32, 67, {
      font: "700 11px system-ui, sans-serif",
      color: "#98c4cc"
    });
    GM.Renderer.drawText(ctx, pendBpmText, 102, 67, {
      font: "800 13px system-ui, sans-serif",
      color: tempo.isSynchronized ? "#5eead4" : accent
    });

    // Pendulum beat indicator pips
    const pendBeatIdx = tempo.pendulumBeatCount % beatsPerBar;
    for (let b = 0; b < beatsPerBar; b += 1) {
      const bx = 186 + b * 15;
      const active = b === pendBeatIdx;
      const r = active ? 4.5 + tempo.pendulumPulse * 1.8 : 3.2;
      ctx.fillStyle = active
        ? tempo.isSynchronized
          ? "#5eead4"
          : accent
        : "rgba(152, 196, 204, 0.28)";
      ctx.beginPath();
      ctx.arc(bx, 63, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Platform Cadence BPM + beat indicator pips
    const platSectionX = 322;
    GM.Renderer.drawText(ctx, "PLATFORM:", platSectionX, 67, {
      font: "700 11px system-ui, sans-serif",
      color: "#98c4cc"
    });
    GM.Renderer.drawText(ctx, targetBpmText, platSectionX + 70, 67, {
      font: "800 13px system-ui, sans-serif",
      color: "#5eead4"
    });

    const platBeatIdx = tempo.platformBeatCount % beatsPerBar;
    for (let b = 0; b < beatsPerBar; b += 1) {
      const bx = platSectionX + 142 + b * 15;
      const active = b === platBeatIdx;
      const r = active ? 4.5 + tempo.platformPulse * 1.8 : 3.2;
      ctx.fillStyle = active ? "#5eead4" : "rgba(94, 234, 212, 0.25)";
      ctx.beginPath();
      ctx.arc(bx, 63, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sync status & resonance bar on the right half of the tempo strip
    const meterX = 630;
    const meterW = 240;
    GM.Renderer.drawRoundedRect(ctx, meterX, 56, meterW, 14, 4, {
      fill: "rgba(2, 10, 16, 0.85)",
      stroke: "rgba(165, 243, 252, 0.25)",
      lineWidth: 1
    });

    const fillRatio = tempo.syncLocked
      ? 1
      : tempo.isSynchronized
        ? Math.max(0.15, tempo.syncProgress)
        : tempo.resonance * 0.65;
    if (fillRatio > 0.01) {
      GM.Renderer.drawRoundedRect(
        ctx,
        meterX + 2,
        58,
        Math.max(6, (meterW - 4) * fillRatio),
        10,
        3,
        {
          fill: tempo.isSynchronized ? "#5eead4" : accent
        }
      );
    }

    const statusText = tempo.syncLocked
      ? "TEMPO SYNCHRONIZED! (Next Depth Unlocked)"
      : tempo.isSynchronized
        ? `MATCHED! Holding Lock ${Math.round(tempo.syncProgress * 100)}%`
        : tempo.pendulumBpm < tempo.targetBpm
          ? `TOO SLOW (-${tempo.bpmDiff.toFixed(1)} BPM) • Slide Right`
          : `TOO FAST (+${tempo.bpmDiff.toFixed(1)} BPM) • Slide Left`;

    GM.Renderer.drawText(ctx, statusText, 888, 67, {
      font: "700 12px system-ui, sans-serif",
      color: tempo.isSynchronized ? "#5eead4" : "#d9eef2"
    });
  }

  GM.Tempo = {
    create: createTempoSystem,
    update: updateTempoSystem,
    onConveyorReversed: onConveyorReversed,
    renderPlatformCadence: renderPlatformCadence,
    renderChronometer: renderChronometer,
    renderHud: renderTempoHud,
    getTargetNorm: getTargetNorm,
    resolveConfig: resolveTempoConfig
  };
})(window);
