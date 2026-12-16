(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});
  const STORAGE_KEY = "galleon_metronome_sound_enabled";

  function loadSoundPreference() {
    try {
      const saved = global.localStorage.getItem(STORAGE_KEY);
      if (saved === "false") return false;
      if (saved === "true") return true;
    } catch (_err) {
      // Ignore storage access errors in restricted contexts
    }
    return true;
  }

  function saveSoundPreference(enabled) {
    try {
      global.localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
    } catch (_err) {
      // Ignore storage access errors
    }
  }

  function createAudioManager() {
    let enabled = loadSoundPreference();
    let audioCtx = null;

    function ensureContext() {
      if (!enabled) return null;
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) {
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }

    function playTone(freq, duration, type, gainPeak, endFreq) {
      const ctx = ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak || 0.08, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.01);
    }

    return {
      isEnabled: () => enabled,
      setEnabled: (next) => {
        enabled = Boolean(next);
        saveSoundPreference(enabled);
        if (enabled) {
          playTone(520, 0.09, "triangle", 0.07, 680);
        }
        return enabled;
      },
      toggle: () => {
        enabled = !enabled;
        saveSoundPreference(enabled);
        if (enabled) {
          playTone(520, 0.09, "triangle", 0.07, 680);
        }
        return enabled;
      },
      playHover: () => {
        playTone(440, 0.05, "sine", 0.035, 510);
      },
      playClick: () => {
        playTone(320, 0.08, "triangle", 0.075, 190);
      },
      playTick: (isAccent) => {
        if (isAccent) {
          playTone(880, 0.07, "triangle", 0.09, 620);
        } else {
          playTone(620, 0.05, "sine", 0.055, 480);
        }
      },
      playPlatformBeat: (isAccent) => {
        playTone(isAccent ? 330 : 247, 0.06, "sine", 0.032, isAccent ? 290 : 220);
      },
      playSyncChime: (isFullLock) => {
        if (isFullLock) {
          playTone(523.25, 0.22, "triangle", 0.09, 523.25);
          playTone(659.25, 0.26, "sine", 0.07, 659.25);
          playTone(783.99, 0.34, "sine", 0.07, 783.99);
        } else {
          playTone(587.33, 0.14, "triangle", 0.06, 659.25);
        }
      },
      playMechanismActivate: (isWarningNext) => {
        if (isWarningNext) {
          playTone(466.16, 0.11, "sawtooth", 0.05, 523.25);
        } else {
          playTone(392, 0.08, "triangle", 0.06, 440);
        }
      },
      playConveyorReverse: () => {
        playTone(280, 0.18, "sawtooth", 0.07, 140);
        playTone(520, 0.16, "triangle", 0.06, 310);
      },
      playCannonWarn: () => {
        playTone(680, 0.09, "square", 0.04, 520);
      },
      playDamage: () => {
        playTone(165, 0.22, "sawtooth", 0.1, 72);
        playTone(110, 0.24, "triangle", 0.09, 55);
      },
      playFail: () => {
        playTone(220, 0.2, "sawtooth", 0.08, 160);
        playTone(155, 0.35, "sawtooth", 0.08, 88);
      },
      playDenied: () => {
        playTone(190, 0.09, "square", 0.055, 145);
      },
      playLevelWin: () => {
        playTone(523.25, 0.16, "triangle", 0.09, 523.25);
        playTone(659.25, 0.22, "triangle", 0.08, 659.25);
        playTone(783.99, 0.28, "sine", 0.08, 783.99);
        playTone(1046.5, 0.42, "sine", 0.08, 1046.5);
      },
      playTempoWarning: () => {
        playTone(740, 0.1, "sawtooth", 0.045, 587.33);
        playTone(587.33, 0.12, "triangle", 0.045, 740);
      },
      playTargetShift: () => {
        playTone(440, 0.11, "triangle", 0.075, 554.37);
        playTone(659.25, 0.18, "sine", 0.07, 880);
      },
      playGrandFinale: () => {
        playTone(523.25, 0.22, "triangle", 0.09, 523.25);
        playTone(659.25, 0.28, "triangle", 0.08, 659.25);
        playTone(783.99, 0.34, "sine", 0.08, 783.99);
        playTone(1046.5, 0.55, "sine", 0.09, 1046.5);
        playTone(1318.5, 0.65, "triangle", 0.07, 1318.5);
      }
    };
  }

  GM.Audio = {
    createManager: createAudioManager
  };
})(window);
