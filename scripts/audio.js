(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});
  const STORAGE_KEY = "galleon_metronome_audio_prefs_v2";
  const LEGACY_STORAGE_KEY = "galleon_metronome_sound_enabled";

  function loadAudioPrefs() {
    const prefs = { enabled: true, musicEnabled: true, sfxEnabled: true };
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.enabled === "boolean") prefs.enabled = parsed.enabled;
        if (typeof parsed.musicEnabled === "boolean") prefs.musicEnabled = parsed.musicEnabled;
        if (typeof parsed.sfxEnabled === "boolean") prefs.sfxEnabled = parsed.sfxEnabled;
        return prefs;
      }
      const legacy = global.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy === "false") prefs.enabled = false;
    } catch (_err) {
      // Ignore storage access errors in restricted contexts
    }
    return prefs;
  }

  function saveAudioPrefs(prefs) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
      global.localStorage.setItem(LEGACY_STORAGE_KEY, prefs.enabled ? "true" : "false");
    } catch (_err) {
      // Ignore storage access errors
    }
  }

  function createAudioManager() {
    const prefs = loadAudioPrefs();
    let enabled = prefs.enabled;
    let musicEnabled = prefs.musicEnabled;
    let sfxEnabled = prefs.sfxEnabled;

    let audioCtx = null;
    let masterGain = null;
    let musicGain = null;
    let sfxGain = null;
    let musicStarted = false;
    let musicNodes = null;
    let musicStepTimer = 0;
    let musicStepIndex = 0;
    let activeSfxVoices = 0;
    const MAX_SFX_VOICES = 12;

    // Per-effect cooldown registry to prevent excessive repetition or overlap
    const lastPlayedByKey = Object.create(null);

    function nowMs() {
      return typeof performance !== "undefined" ? performance.now() : Date.now();
    }

    function canTrigger(key, minCooldownMs) {
      if (!enabled || !sfxEnabled) return false;
      if (activeSfxVoices >= MAX_SFX_VOICES) return false;
      const t = nowMs();
      const prev = lastPlayedByKey[key] || 0;
      if (t - prev < minCooldownMs) {
        return false;
      }
      lastPlayedByKey[key] = t;
      return true;
    }

    function ensureContext() {
      if (!enabled) return null;
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;

      if (!audioCtx) {
        audioCtx = new Ctx();
        masterGain = audioCtx.createGain();
        musicGain = audioCtx.createGain();
        sfxGain = audioCtx.createGain();

        masterGain.gain.value = enabled ? 0.9 : 0;
        musicGain.gain.value = musicEnabled ? 0.28 : 0;
        sfxGain.gain.value = sfxEnabled ? 0.9 : 0;

        musicGain.connect(masterGain);
        sfxGain.connect(masterGain);
        masterGain.connect(audioCtx.destination);
      }

      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }

      return audioCtx;
    }

    function syncGainLevels(gameState) {
      if (!audioCtx || !masterGain || !musicGain || !sfxGain) return;
      const t = audioCtx.currentTime;
      const ducked =
        gameState === "PAUSED" || gameState === "WON" || gameState === "GAME_OVER";

      masterGain.gain.setTargetAtTime(enabled ? 0.9 : 0.0001, t, 0.06);
      musicGain.gain.setTargetAtTime(
        enabled && musicEnabled ? (ducked ? 0.1 : 0.28) : 0.0001,
        t,
        0.15
      );
      sfxGain.gain.setTargetAtTime(
        enabled && sfxEnabled ? 0.9 : 0.0001,
        t,
        0.04
      );
    }

    /**
     * Builds an original, serene underwater ambient music bed using filtered
     * harmonic oscillators and gentle LFO modulation.
     */
    function startBackgroundMusic() {
      const ctx = ensureContext();
      if (!ctx || !musicGain || musicStarted) return;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 440;
      filter.Q.value = 1.4;
      filter.connect(musicGain);

      // Slow LFO sweeping the underwater low-pass cutoff
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.value = 0.11;
      lfoGain.gain.value = 160;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      // Deep nautical drone triad (D2, A2, F3)
      const droneFreqs = [73.42, 110.0, 174.61];
      const drones = droneFreqs.map((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? "sine" : "triangle";
        osc.frequency.value = f;
        osc.detune.value = idx === 1 ? -4 : idx === 2 ? 5 : 0;
        g.gain.value = idx === 0 ? 0.22 : 0.09;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        return osc;
      });

      musicNodes = { filter: filter, lfo: lfo, drones: drones };
      musicStarted = true;
    }

    function playMusicNote(freq, duration) {
      if (!enabled || !musicEnabled || !audioCtx || !musicNodes) return;
      if (audioCtx.state !== "running") return;

      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(musicNodes.filter);

      osc.start(now);
      osc.stop(now + duration + 0.05);
    }

    function playTone(freq, duration, type, gainPeak, endFreq, key, cooldownMs) {
      if (key && !canTrigger(key, cooldownMs || 40)) return;
      const ctx = ensureContext();
      if (!ctx || !sfxGain) return;
      if (ctx.state === "suspended") return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type || "sine";
      osc.frequency.setValueAtTime(Math.max(20, freq), now);
      if (endFreq && endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak || 0.08, now + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(sfxGain);

      activeSfxVoices += 1;
      osc.onended = () => {
        activeSfxVoices = Math.max(0, activeSfxVoices - 1);
      };

      osc.start(now);
      osc.stop(now + duration + 0.015);
    }

    // D Dorian underwater arpeggio scale for gentle background melody
    const MELODY_NOTES = [293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 349.23, 329.63];

    function updateMusic(dt, gameState) {
      if (!enabled) return;
      syncGainLevels(gameState);

      if (!musicEnabled || !musicStarted || !audioCtx || audioCtx.state !== "running") {
        return;
      }

      const stepInterval = gameState === "PLAYING" ? 1.05 : 1.45;
      musicStepTimer += dt;
      if (musicStepTimer >= stepInterval) {
        musicStepTimer -= stepInterval;
        const note = MELODY_NOTES[musicStepIndex % MELODY_NOTES.length];
        musicStepIndex += 1;
        playMusicNote(note, stepInterval * 1.6);
      }
    }

    function persist() {
      saveAudioPrefs({
        enabled: enabled,
        musicEnabled: musicEnabled,
        sfxEnabled: sfxEnabled
      });
    }

    return {
      unlock: () => {
        const ctx = ensureContext();
        if (ctx && !musicStarted) {
          startBackgroundMusic();
        }
      },
      updateMusic: updateMusic,
      isEnabled: () => enabled,
      isMusicEnabled: () => enabled && musicEnabled,
      isSfxEnabled: () => enabled && sfxEnabled,
      setEnabled: (next) => {
        enabled = Boolean(next);
        persist();
        syncGainLevels();
        if (enabled) {
          startBackgroundMusic();
          playTone(520, 0.09, "triangle", 0.07, 680, "toggle", 60);
        }
        return enabled;
      },
      toggle: () => {
        enabled = !enabled;
        persist();
        syncGainLevels();
        if (enabled) {
          startBackgroundMusic();
          playTone(520, 0.09, "triangle", 0.07, 680, "toggle", 60);
        }
        return enabled;
      },
      toggleMusic: () => {
        musicEnabled = !musicEnabled;
        if (musicEnabled && !enabled) enabled = true;
        persist();
        syncGainLevels();
        if (enabled && musicEnabled) {
          startBackgroundMusic();
        }
        return musicEnabled;
      },
      toggleSfx: () => {
        sfxEnabled = !sfxEnabled;
        if (sfxEnabled && !enabled) enabled = true;
        persist();
        syncGainLevels();
        if (enabled && sfxEnabled) {
          playTone(580, 0.08, "triangle", 0.06, 720, "toggleSfx", 60);
        }
        return sfxEnabled;
      },
      playHover: () => {
        playTone(460, 0.045, "sine", 0.032, 540, "hover", 75);
      },
      playClick: () => {
        ensureContext();
        if (!musicStarted) startBackgroundMusic();
        playTone(320, 0.075, "triangle", 0.075, 195, "click", 55);
      },
      playTick: (isAccent) => {
        if (isAccent) {
          playTone(920, 0.065, "triangle", 0.085, 620, "tick", 70);
        } else {
          playTone(640, 0.048, "sine", 0.05, 480, "tick", 70);
        }
      },
      playPlatformBeat: (isAccent) => {
        playTone(
          isAccent ? 330 : 247,
          0.055,
          "sine",
          0.028,
          isAccent ? 290 : 220,
          "platBeat",
          90
        );
      },
      playSlideTick: (intensity) => {
        const pitch = 210 + Math.min(180, Math.abs(intensity || 0) * 0.25);
        playTone(pitch, 0.045, "triangle", 0.032, pitch * 1.15, "slide", 85);
      },
      playCannonMove: () => {
        playTone(115, 0.16, "triangle", 0.05, 84, "cannonMove", 280);
      },
      playSyncChime: (isFullLock) => {
        if (isFullLock) {
          if (!canTrigger("syncLock", 250)) return;
          playTone(523.25, 0.22, "triangle", 0.085, 523.25);
          playTone(659.25, 0.26, "sine", 0.065, 659.25);
          playTone(783.99, 0.34, "sine", 0.065, 783.99);
        } else {
          playTone(587.33, 0.14, "triangle", 0.055, 659.25, "syncMatch", 300);
        }
      },
      playMechanismActivate: (isWarningNext) => {
        if (isWarningNext) {
          playTone(466.16, 0.11, "sawtooth", 0.048, 523.25, "mech", 90);
        } else {
          playTone(392, 0.08, "triangle", 0.055, 440, "mech", 90);
        }
      },
      playConveyorReverse: () => {
        if (!canTrigger("convRev", 180)) return;
        playTone(280, 0.18, "sawtooth", 0.065, 140);
        playTone(520, 0.16, "triangle", 0.055, 310);
      },
      playCannonWarn: () => {
        playTone(680, 0.085, "square", 0.036, 520, "cannonWarn", 180);
      },
      playDamage: () => {
        if (!canTrigger("damage", 200)) return;
        playTone(165, 0.22, "sawtooth", 0.095, 72);
        playTone(110, 0.24, "triangle", 0.085, 55);
      },
      playFail: () => {
        if (!canTrigger("fail", 300)) return;
        playTone(220, 0.2, "sawtooth", 0.08, 160);
        playTone(155, 0.36, "sawtooth", 0.08, 88);
      },
      playDenied: () => {
        playTone(190, 0.09, "square", 0.05, 145, "denied", 150);
      },
      playLevelWin: () => {
        if (!canTrigger("win", 300)) return;
        playTone(523.25, 0.16, "triangle", 0.085, 523.25);
        playTone(659.25, 0.22, "triangle", 0.075, 659.25);
        playTone(783.99, 0.28, "sine", 0.075, 783.99);
        playTone(1046.5, 0.42, "sine", 0.075, 1046.5);
      },
      playTempoWarning: () => {
        if (!canTrigger("tempoWarn", 400)) return;
        playTone(740, 0.1, "sawtooth", 0.04, 587.33);
        playTone(587.33, 0.12, "triangle", 0.04, 740);
      },
      playTargetShift: () => {
        if (!canTrigger("targetShift", 300)) return;
        playTone(440, 0.11, "triangle", 0.07, 554.37);
        playTone(659.25, 0.18, "sine", 0.065, 880);
      },
      playGrandFinale: () => {
        if (!canTrigger("finale", 400)) return;
        playTone(523.25, 0.22, "triangle", 0.085, 523.25);
        playTone(659.25, 0.28, "triangle", 0.075, 659.25);
        playTone(783.99, 0.34, "sine", 0.075, 783.99);
        playTone(1046.5, 0.55, "sine", 0.085, 1046.5);
        playTone(1318.5, 0.65, "triangle", 0.065, 1318.5);
      }
    };
  }

  GM.Audio = {
    createManager: createAudioManager
  };
})(window);
