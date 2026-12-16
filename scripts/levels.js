(function (global) {
  "use strict";

  const GM = (global.GalleonMetronome = global.GalleonMetronome || {});

  /**
   * Architectural definitions for all 9 playable levels of Galleon Metronome.
   * Gameplay entities, hazards, and charts will be populated in later phases.
   */
  const LEVELS = Object.freeze([
    {
      id: 1,
      code: "LVL-01",
      name: "Harbor Watch",
      subtitle: "Calm Waters & Steady Quarter Beats",
      bpm: 80,
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      difficulty: 1,
      measures: 16,
      unlockedByDefault: true,
      palette: { sky: "#0e2439", sea: "#143854", accent: "#d4a656" },
      environment: {
        waterTop: "#0a3347",
        waterMid: "#0b465c",
        waterDeep: "#041a29",
        rayColor: "rgba(116, 232, 224, 0.13)",
        causticAlpha: 0.14,
        fogAlpha: 0.08,
        particleColor: "rgba(165, 243, 252, 0.65)",
        biolumColor: "#5eead4",
        currentSpeed: 1.0
      },
      mechanics: ["basic-pulse"],
      tempoSync: {
        targetBpm: 80,
        minBpm: 56,
        maxBpm: 104,
        bpmTolerance: 3.5,
        syncHoldSeconds: 3.0,
        initialWeights: [0.24, 0.5]
      }
    },
    {
      id: 2,
      code: "LVL-02",
      name: "Breakwater Reef",
      subtitle: "Swelling Tides & Off-Beat Buoys",
      bpm: 90,
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      difficulty: 2,
      measures: 16,
      unlockedByDefault: false,
      palette: { sky: "#102840", sea: "#174263", accent: "#e0b35e" },
      environment: {
        waterTop: "#0b394f",
        waterMid: "#0d4f66",
        waterDeep: "#051e2e",
        rayColor: "rgba(104, 226, 232, 0.14)",
        causticAlpha: 0.16,
        fogAlpha: 0.1,
        particleColor: "rgba(153, 246, 228, 0.65)",
        biolumColor: "#2dd4bf",
        currentSpeed: 1.15
      },
      mechanics: ["basic-pulse", "syncopated-buoys"],
      tempoSync: {
        targetBpm: 90,
        minBpm: 62,
        maxBpm: 118,
        bpmTolerance: 3.2,
        syncHoldSeconds: 3.5,
        initialWeights: [0.78, 0.35]
      }
    },
    {
      id: 3,
      code: "LVL-03",
      name: "Tradewind Strait",
      subtitle: "Crosswinds in Triple Meter",
      bpm: 96,
      timeSignature: { beatsPerBar: 3, beatUnit: 4 },
      difficulty: 3,
      measures: 20,
      unlockedByDefault: false,
      palette: { sky: "#132c47", sea: "#1a4a6e", accent: "#5bc0be" },
      environment: {
        waterTop: "#093c4d",
        waterMid: "#0e5566",
        waterDeep: "#04202b",
        rayColor: "rgba(94, 234, 212, 0.15)",
        causticAlpha: 0.17,
        fogAlpha: 0.11,
        particleColor: "rgba(167, 243, 208, 0.65)",
        biolumColor: "#38bdf8",
        currentSpeed: 1.25
      },
      mechanics: ["triple-meter", "wind-gusts"],
      tempoSync: {
        targetBpm: 96,
        minBpm: 66,
        maxBpm: 126,
        bpmTolerance: 3.0,
        syncHoldSeconds: 4.0,
        initialWeights: [0.2, 0.7]
      }
    },
    {
      id: 4,
      code: "LVL-04",
      name: "Fogbound Shoals",
      subtitle: "Lantern Cues Through the Mist",
      bpm: 102,
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      difficulty: 4,
      measures: 20,
      unlockedByDefault: false,
      palette: { sky: "#1b2838", sea: "#233c4d", accent: "#f0c987" },
      environment: {
        waterTop: "#0c2d3d",
        waterMid: "#123f4f",
        waterDeep: "#051721",
        rayColor: "rgba(125, 211, 202, 0.10)",
        causticAlpha: 0.1,
        fogAlpha: 0.24,
        particleColor: "rgba(204, 251, 241, 0.55)",
        biolumColor: "#f0c987",
        currentSpeed: 0.9
      },
      mechanics: ["audio-cues", "visibility-fog"],
      tempoSync: {
        targetBpm: 102,
        minBpm: 72,
        maxBpm: 132,
        bpmTolerance: 2.8,
        syncHoldSeconds: 4.0,
        initialWeights: [0.82, 0.22]
      }
    },
    {
      id: 5,
      code: "LVL-05",
      name: "Corsair Channel",
      subtitle: "Broadside Cadence & Reef Dodging",
      bpm: 112,
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      difficulty: 5,
      measures: 24,
      unlockedByDefault: false,
      palette: { sky: "#1f2238", sea: "#2a3554", accent: "#e07a5f" },
      environment: {
        waterTop: "#0a2c44",
        waterMid: "#0e3e59",
        waterDeep: "#041524",
        rayColor: "rgba(92, 214, 214, 0.12)",
        causticAlpha: 0.13,
        fogAlpha: 0.14,
        particleColor: "rgba(147, 233, 245, 0.6)",
        biolumColor: "#f59e0b",
        currentSpeed: 1.35
      },
      mechanics: ["broadside-volleys", "lane-shifts"],
      tempoSync: {
        targetBpm: 112,
        minBpm: 80,
        maxBpm: 144,
        bpmTolerance: 2.6,
        syncHoldSeconds: 4.5,
        initialWeights: [0.18, 0.68]
      }
    },
    {
      id: 6,
      code: "LVL-06",
      name: "Siren's Eddy",
      subtitle: "Shifting Currents & 5/4 Pulses",
      bpm: 116,
      timeSignature: { beatsPerBar: 5, beatUnit: 4 },
      difficulty: 6,
      measures: 24,
      unlockedByDefault: false,
      palette: { sky: "#181f36", sea: "#1e3a52", accent: "#9b72cf" },
      environment: {
        waterTop: "#082942",
        waterMid: "#0e3c57",
        waterDeep: "#031321",
        rayColor: "rgba(79, 209, 197, 0.13)",
        causticAlpha: 0.15,
        fogAlpha: 0.15,
        particleColor: "rgba(129, 230, 217, 0.7)",
        biolumColor: "#67e8f9",
        currentSpeed: 1.5
      },
      mechanics: ["odd-meter", "whirlpool-drift"],
      tempoSync: {
        targetBpm: 116,
        minBpm: 84,
        maxBpm: 148,
        bpmTolerance: 2.4,
        syncHoldSeconds: 4.5,
        initialWeights: [0.74, 0.72]
      }
    },
    {
      id: 7,
      code: "LVL-07",
      name: "Squall Line",
      subtitle: "Lightning Downbeats & High Swells",
      bpm: 124,
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      difficulty: 7,
      measures: 28,
      unlockedByDefault: false,
      palette: { sky: "#121726", sea: "#1b2b40", accent: "#7bdff2" },
      environment: {
        waterTop: "#072238",
        waterMid: "#0a334d",
        waterDeep: "#020e1a",
        rayColor: "rgba(125, 223, 242, 0.14)",
        causticAlpha: 0.14,
        fogAlpha: 0.18,
        particleColor: "rgba(165, 243, 252, 0.75)",
        biolumColor: "#7bdff2",
        currentSpeed: 1.65
      },
      mechanics: ["tempo-surges", "storm-gusts"],
      tempoSync: {
        targetBpm: 124,
        minBpm: 90,
        maxBpm: 158,
        bpmTolerance: 2.2,
        syncHoldSeconds: 5.0,
        initialWeights: [0.22, 0.25]
      }
    },
    {
      id: 8,
      code: "LVL-08",
      name: "Maelstrom Gate",
      subtitle: "Compound Rhythms at the Abyss",
      bpm: 132,
      timeSignature: { beatsPerBar: 6, beatUnit: 8 },
      difficulty: 8,
      measures: 32,
      unlockedByDefault: false,
      palette: { sky: "#1a1426", sea: "#261d3a", accent: "#f28482" },
      environment: {
        waterTop: "#061e33",
        waterMid: "#092d45",
        waterDeep: "#020a14",
        rayColor: "rgba(72, 199, 194, 0.11)",
        causticAlpha: 0.12,
        fogAlpha: 0.2,
        particleColor: "rgba(110, 231, 224, 0.7)",
        biolumColor: "#5eead4",
        currentSpeed: 1.8
      },
      mechanics: ["compound-meter", "maelstrom-pull"],
      tempoSync: {
        targetBpm: 132,
        minBpm: 96,
        maxBpm: 168,
        bpmTolerance: 2.0,
        syncHoldSeconds: 5.0,
        initialWeights: [0.85, 0.18]
      }
    },
    {
      id: 9,
      code: "LVL-09",
      name: "The Sovereign Tempest",
      subtitle: "Final Polyrhythmic Crossing",
      bpm: 140,
      timeSignature: { beatsPerBar: 7, beatUnit: 8 },
      difficulty: 9,
      measures: 36,
      unlockedByDefault: false,
      palette: { sky: "#1c1018", sea: "#2b1929", accent: "#f6bd60" },
      environment: {
        waterTop: "#05192b",
        waterMid: "#082940",
        waterDeep: "#020812",
        rayColor: "rgba(86, 212, 200, 0.15)",
        causticAlpha: 0.16,
        fogAlpha: 0.19,
        particleColor: "rgba(153, 246, 228, 0.78)",
        biolumColor: "#f6bd60",
        currentSpeed: 2.0
      },
      mechanics: ["polyrhythm", "tempo-modulation", "storm-boss"],
      tempoSync: {
        targetBpm: 140,
        minBpm: 100,
        maxBpm: 180,
        bpmTolerance: 1.8,
        syncHoldSeconds: 5.5,
        initialWeights: [0.15, 0.85]
      }
    }
  ]);

  /**
   * Returns all 9 level definitions.
   */
  function getAllLevels() {
    return LEVELS;
  }

  /**
   * Returns a single level definition by 1-based id, or null if out of range.
   */
  function getLevelById(levelId) {
    const id = Number(levelId);
    return LEVELS.find((level) => level.id === id) || null;
  }

  /**
   * Computes beat interval in seconds for a given level configuration.
   */
  function getBeatIntervalSeconds(level) {
    if (!level || !level.bpm || level.bpm <= 0) {
      return 0.5;
    }
    return 60 / level.bpm;
  }

  const PROGRESSION_STORAGE_KEY = "galleon_metronome_progression_v1";

  /**
   * Creates or loads progression state tracking the 9 levels.
   * New games start with Level 1 unlocked; existing saves resume at the highest unlocked level.
   */
  function createLevelProgression() {
    const defaultUnlocked = LEVELS.filter((lvl) => lvl.unlockedByDefault).map((lvl) => lvl.id);
    const unlockedIds = new Set(defaultUnlocked);
    const completedIds = new Set();
    let hasSave = false;

    try {
      const raw = global.localStorage.getItem(PROGRESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.unlockedIds)) {
          parsed.unlockedIds.forEach((id) => {
            if (getLevelById(id)) unlockedIds.add(Number(id));
          });
        }
        if (Array.isArray(parsed.completedIds)) {
          parsed.completedIds.forEach((id) => {
            if (getLevelById(id)) completedIds.add(Number(id));
          });
        }
        hasSave = Boolean(parsed.hasSave);
      }
    } catch (_err) {
      // Fall back to default new-game progression
    }

    const highestUnlocked = getHighestUnlockedLevelId(unlockedIds);

    return {
      totalLevels: LEVELS.length,
      currentLevelId: highestUnlocked,
      unlockedIds: unlockedIds,
      completedIds: completedIds,
      hasSave: hasSave
    };
  }

  function getHighestUnlockedLevelId(unlockedIds) {
    let highest = 1;
    unlockedIds.forEach((id) => {
      if (id > highest && id <= LEVELS.length) {
        highest = id;
      }
    });
    return highest;
  }

  function saveProgression(progression) {
    if (!progression) return;
    progression.hasSave = true;
    try {
      global.localStorage.setItem(
        PROGRESSION_STORAGE_KEY,
        JSON.stringify({
          hasSave: true,
          unlockedIds: Array.from(progression.unlockedIds),
          completedIds: Array.from(progression.completedIds)
        })
      );
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function getPlayTargetLevelId(progression) {
    if (!progression || !progression.hasSave) {
      return 1;
    }
    return getHighestUnlockedLevelId(progression.unlockedIds);
  }

  GM.Levels = {
    TOTAL_COUNT: LEVELS.length,
    getAll: getAllLevels,
    getById: getLevelById,
    getBeatIntervalSeconds: getBeatIntervalSeconds,
    createProgression: createLevelProgression,
    saveProgression: saveProgression,
    getPlayTargetLevelId: getPlayTargetLevelId
  };
})(window);
