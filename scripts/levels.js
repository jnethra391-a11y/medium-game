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
      mechanics: ["basic-pulse"]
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
      mechanics: ["basic-pulse", "syncopated-buoys"]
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
      mechanics: ["triple-meter", "wind-gusts"]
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
      mechanics: ["audio-cues", "visibility-fog"]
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
      mechanics: ["broadside-volleys", "lane-shifts"]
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
      mechanics: ["odd-meter", "whirlpool-drift"]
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
      mechanics: ["tempo-surges", "storm-gusts"]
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
      mechanics: ["compound-meter", "maelstrom-pull"]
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
      mechanics: ["polyrhythm", "tempo-modulation", "storm-boss"]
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

  /**
   * Creates an initial progression state tracking the 9 levels.
   */
  function createLevelProgression() {
    return {
      totalLevels: LEVELS.length,
      currentLevelId: 1,
      unlockedIds: new Set(
        LEVELS.filter((lvl) => lvl.unlockedByDefault).map((lvl) => lvl.id)
      ),
      completedIds: new Set()
    };
  }

  GM.Levels = {
    TOTAL_COUNT: LEVELS.length,
    getAll: getAllLevels,
    getById: getLevelById,
    getBeatIntervalSeconds: getBeatIntervalSeconds,
    createProgression: createLevelProgression
  };
})(window);
