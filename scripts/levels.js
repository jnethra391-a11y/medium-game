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
      name: "Sunken Tutorial",
      subtitle: "Basic Rigging-Ballast Metronome Training",
      bpm: 80,
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      difficulty: 1,
      measures: 16,
      unlockedByDefault: true,
      tutorial: true,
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
        currentSpeed: 0.85
      },
      mechanics: ["basic-pulse"],
      rigging: {
        trackCount: 1,
        showTargetMarker: true
      },
      tempoSync: {
        targetBpm: 80,
        minBpm: 56,
        maxBpm: 104,
        bpmTolerance: 6.0,
        syncHoldSeconds: 2.0,
        initialWeights: [0.22]
      },
      movingPlatforms: [
        {
          id: "mp-1",
          label: "Tutorial Ferry",
          startX: 392,
          startY: 454,
          endX: 748,
          endY: 454,
          width: 140,
          height: 20,
          speedMultiplier: 1.0,
          cadenceBeats: 2,
          phaseOffset: 0
        }
      ],
      cannons: [],
      conveyors: [],
      resources: {
        maxCapacity: 120,
        activationCost: 10,
        regenRate: 18,
        regenDelay: 0.35,
        lowThresholdRatio: 0.25
      },
      timeLimitSeconds: 180,
      goal: {
        x: 1018,
        y: 468,
        width: 52,
        height: 66,
        label: "HARBOR BELL"
      },
      objective: {
        title: "Sync Pendulum & Cross Ferry to Bell",
        targetSyncPercent: 100
      }
    },
    {
      id: 2,
      code: "LVL-02",
      name: "Split Rigging",
      subtitle: "Synchronize Two Independent Lanes",
      bpm: 96,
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
      mechanics: ["basic-pulse", "split-rigging"],
      rigging: {
        trackCount: 2,
        showTargetMarker: true
      },
      tempoSync: {
        mode: "split",
        targetBpm: 96,
        minBpm: 64,
        maxBpm: 132,
        bpmTolerance: 3.5,
        syncHoldSeconds: 3.0,
        initialWeights: [0.18, 0.82],
        lanes: [
          {
            label: "Port Lane",
            targetBpm: 88,
            minBpm: 64,
            maxBpm: 112,
            bpmTolerance: 3.5
          },
          {
            label: "Stbd Lane",
            targetBpm: 104,
            minBpm: 76,
            maxBpm: 132,
            bpmTolerance: 3.5
          }
        ]
      },
      movingPlatforms: [
        {
          id: "mp-1",
          label: "Port Split Ferry",
          startX: 376,
          startY: 454,
          endX: 486,
          endY: 392,
          width: 116,
          height: 20,
          speedMultiplier: 1.0,
          cadenceBeats: 2,
          phaseOffset: 0,
          tempoChannel: 0
        },
        {
          id: "mp-2",
          label: "Stbd Split Ferry",
          startX: 786,
          startY: 392,
          endX: 896,
          endY: 454,
          width: 116,
          height: 20,
          speedMultiplier: 1.25,
          cadenceBeats: 2,
          phaseOffset: Math.PI,
          tempoChannel: 1
        }
      ],
      cannons: [
        {
          id: "can-1",
          startX: 500,
          endX: 950,
          y: 604,
          idleDuration: 1.7,
          warningDuration: 1.1,
          moveDuration: 1.5,
          initialDelay: 0.8
        }
      ],
      resources: {
        maxCapacity: 95,
        activationCost: 16,
        regenRate: 10,
        regenDelay: 0.7,
        lowThresholdRatio: 0.3
      },
      timeLimitSeconds: 135,
      goal: {
        x: 1018,
        y: 468,
        width: 52,
        height: 66,
        label: "HARBOR BELL"
      },
      objective: {
        title: "Sync Both Lanes (88 & 104 BPM) & Ring Bell",
        targetSyncPercent: 100
      }
    },
    {
      id: 3,
      code: "LVL-03",
      name: "Reversing Currents",
      subtitle: "Adapt Ballast & Cross as Belts Reverse",
      bpm: 96,
      timeSignature: { beatsPerBar: 3, beatUnit: 4 },
      difficulty: 3,
      measures: 20,
      unlockedByDefault: false,
      conveyorGuide: true,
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
      mechanics: ["triple-meter", "conveyor-reversal"],
      rigging: {
        trackCount: 2,
        showTargetMarker: true
      },
      tempoSync: {
        targetBpm: 96,
        reversalCadences: [96, 114],
        minBpm: 66,
        maxBpm: 132,
        bpmTolerance: 2.8,
        syncHoldSeconds: 3.5,
        initialWeights: [0.2, 0.65]
      },
      movingPlatforms: [
        {
          id: "mp-1",
          label: "Port Lift",
          startX: 382,
          startY: 464,
          endX: 382,
          endY: 320,
          width: 112,
          height: 20,
          speedMultiplier: 1.1,
          cadenceBeats: 2,
          phaseOffset: 0
        },
        {
          id: "mp-2",
          label: "Starboard Shuttle",
          startX: 774,
          startY: 452,
          endX: 520,
          endY: 452,
          width: 124,
          height: 20,
          speedMultiplier: 1.35,
          cadenceBeats: 2,
          phaseOffset: Math.PI
        }
      ],
      conveyors: [
        { id: "conv-1", x: 420, y: 598, width: 216, height: 14, direction: 1, speed: 82 },
        { id: "conv-2", x: 644, y: 598, width: 216, height: 14, direction: -1, speed: 82 }
      ],
      cannons: [
        {
          id: "can-1",
          startX: 356,
          endX: 540,
          y: 604,
          idleDuration: 1.5,
          warningDuration: 1.0,
          moveDuration: 1.4,
          initialDelay: 0.6
        },
        {
          id: "can-2",
          startX: 948,
          endX: 720,
          y: 604,
          idleDuration: 1.5,
          warningDuration: 1.0,
          moveDuration: 1.4,
          initialDelay: 2.0
        }
      ],
      resources: {
        maxCapacity: 90,
        activationCost: 18,
        regenRate: 9.5,
        regenDelay: 0.75,
        lowThresholdRatio: 0.3
      },
      timeLimitSeconds: 120,
      goal: {
        x: 1018,
        y: 468,
        width: 52,
        height: 66,
        label: "HARBOR BELL"
      },
      objective: {
        title: "Adapt to Reversals, Sync & Ring Bell",
        targetSyncPercent: 100
      }
    },
    {
      id: 4,
      code: "LVL-04",
      name: "Cannon Chamber",
      subtitle: "Dodge Rolling Ballast Around Split Ferries",
      bpm: 104,
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      difficulty: 4,
      measures: 20,
      unlockedByDefault: false,
      palette: { sky: "#1b2838", sea: "#233c4d", accent: "#f0c987" },
      environment: {
        waterTop: "#0c2d3d",
        waterMid: "#123f4f",
        waterDeep: "#051721",
        rayColor: "rgba(125, 211, 202, 0.12)",
        causticAlpha: 0.12,
        fogAlpha: 0.18,
        particleColor: "rgba(204, 251, 241, 0.58)",
        biolumColor: "#f0c987",
        currentSpeed: 1.25
      },
      mechanics: ["cannon-hazards", "split-rigging", "conveyor-reversal"],
      rigging: {
        trackCount: 2,
        showTargetMarker: true
      },
      tempoSync: {
        mode: "split",
        targetBpm: 104,
        minBpm: 72,
        maxBpm: 138,
        bpmTolerance: 2.6,
        syncHoldSeconds: 3.5,
        initialWeights: [0.82, 0.22],
        lanes: [
          {
            label: "West Chamber",
            targetBpm: 96,
            minBpm: 72,
            maxBpm: 120,
            bpmTolerance: 2.6
          },
          {
            label: "East Chamber",
            targetBpm: 112,
            minBpm: 84,
            maxBpm: 140,
            bpmTolerance: 2.6
          }
        ]
      },
      movingPlatforms: [
        {
          id: "mp-1",
          label: "West Rigging Ferry",
          startX: 376,
          startY: 456,
          endX: 488,
          endY: 392,
          width: 116,
          height: 20,
          speedMultiplier: 1.1,
          cadenceBeats: 2,
          phaseOffset: 0,
          tempoChannel: 0
        },
        {
          id: "mp-2",
          label: "East Rigging Ferry",
          startX: 786,
          startY: 392,
          endX: 896,
          endY: 454,
          width: 116,
          height: 20,
          speedMultiplier: 1.4,
          cadenceBeats: 2,
          phaseOffset: Math.PI * 0.5,
          tempoChannel: 1
        }
      ],
      conveyors: [
        { id: "conv-1", x: 420, y: 598, width: 216, height: 14, direction: 1, speed: 86 },
        { id: "conv-2", x: 644, y: 598, width: 216, height: 14, direction: -1, speed: 86 }
      ],
      cannons: [
        {
          id: "can-1",
          startX: 348,
          endX: 590,
          y: 604,
          idleDuration: 1.35,
          warningDuration: 0.95,
          moveDuration: 1.3,
          initialDelay: 0.35
        },
        {
          id: "can-2",
          startX: 952,
          endX: 660,
          y: 604,
          idleDuration: 1.35,
          warningDuration: 0.95,
          moveDuration: 1.3,
          initialDelay: 1.65
        },
        {
          id: "can-3",
          startX: 158,
          endX: 314,
          y: 468,
          idleDuration: 1.5,
          warningDuration: 1.0,
          moveDuration: 1.35,
          initialDelay: 0.85
        },
        {
          id: "can-4",
          startX: 506,
          endX: 720,
          y: 382,
          idleDuration: 1.45,
          warningDuration: 1.0,
          moveDuration: 1.3,
          initialDelay: 1.25
        }
      ],
      resources: {
        maxCapacity: 76,
        activationCost: 20,
        regenRate: 7.5,
        regenDelay: 0.95,
        lowThresholdRatio: 0.34
      },
      timeLimitSeconds: 115,
      goal: {
        x: 1018,
        y: 468,
        width: 52,
        height: 66,
        label: "HARBOR BELL"
      },
      objective: {
        title: "Sync Both Chambers, Dodge Cannons & Ring Bell",
        targetSyncPercent: 100
      }
    },
    {
      id: 5,
      code: "LVL-05",
      name: "Broken Pendulum",
      subtitle: "Unstable Tempos & Shifting Targets",
      bpm: 98,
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
      mechanics: ["unstable-tempo", "multi-target", "tempo-warnings"],
      rigging: {
        trackCount: 2,
        showTargetMarker: true
      },
      tempoSync: {
        targetBpm: 98,
        targets: [98, 124, 108],
        instability: {
          intervalSeconds: 10.5,
          warningSeconds: 2.2,
          durationSeconds: 3.0,
          wobbleAmplitudeBpm: 5.5
        },
        minBpm: 74,
        maxBpm: 142,
        bpmTolerance: 2.8,
        syncHoldSeconds: 2.4,
        initialWeights: [0.16, 0.25]
      },
      movingPlatforms: [
        {
          id: "mp-1",
          label: "Port Hoist",
          startX: 376,
          startY: 472,
          endX: 376,
          endY: 304,
          width: 110,
          height: 20,
          speedMultiplier: 1.0,
          cadenceBeats: 2,
          phaseOffset: 0
        },
        {
          id: "mp-2",
          label: "Upper Crossing",
          startX: 432,
          startY: 288,
          endX: 734,
          endY: 288,
          width: 114,
          height: 18,
          speedMultiplier: 1.25,
          cadenceBeats: 2,
          phaseOffset: Math.PI * 0.5
        },
        {
          id: "mp-3",
          label: "Starboard Hoist",
          startX: 794,
          startY: 304,
          endX: 794,
          endY: 472,
          width: 110,
          height: 20,
          speedMultiplier: 1.5,
          cadenceBeats: 2,
          phaseOffset: Math.PI
        }
      ],
      conveyors: [
        { id: "conv-1", x: 420, y: 598, width: 216, height: 14, direction: -1, speed: 90 },
        { id: "conv-2", x: 644, y: 598, width: 216, height: 14, direction: 1, speed: 90 }
      ],
      cannons: [
        {
          id: "can-1",
          startX: 348,
          endX: 605,
          y: 604,
          idleDuration: 1.35,
          warningDuration: 1.0,
          moveDuration: 1.3,
          initialDelay: 0.5
        },
        {
          id: "can-2",
          startX: 954,
          endX: 685,
          y: 604,
          idleDuration: 1.35,
          warningDuration: 1.0,
          moveDuration: 1.3,
          initialDelay: 1.85
        }
      ],
      resources: {
        maxCapacity: 88,
        activationCost: 16,
        regenRate: 10.0,
        regenDelay: 0.7,
        lowThresholdRatio: 0.3
      },
      timeLimitSeconds: 135,
      goal: {
        x: 1018,
        y: 468,
        width: 52,
        height: 66,
        label: "HARBOR BELL"
      },
      objective: {
        title: "Lock 3 Shifting Targets (98→124→108) & Ring Bell",
        targetSyncPercent: 100
      }
    },
    {
      id: 6,
      code: "LVL-06",
      name: "Twin Deck Challenge",
      subtitle: "Synchronize Upper & Lower Ship Decks",
      bpm: 118,
      timeSignature: { beatsPerBar: 5, beatUnit: 4 },
      difficulty: 6,
      measures: 24,
      unlockedByDefault: false,
      twinDecks: true,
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
      mechanics: ["twin-decks", "split-rigging", "conveyor-reversal"],
      rigging: {
        trackCount: 2,
        showTargetMarker: true
      },
      tempoSync: {
        mode: "split",
        targetBpm: 118,
        minBpm: 82,
        maxBpm: 158,
        bpmTolerance: 2.3,
        syncHoldSeconds: 3.8,
        initialWeights: [0.76, 0.24],
        lanes: [
          {
            label: "Upper Deck",
            targetBpm: 112,
            minBpm: 82,
            maxBpm: 142,
            bpmTolerance: 2.3
          },
          {
            label: "Lower Deck",
            targetBpm: 126,
            minBpm: 94,
            maxBpm: 158,
            bpmTolerance: 2.3
          }
        ]
      },
      movingPlatforms: [
        {
          id: "mp-1",
          label: "Upper West Ferry",
          startX: 376,
          startY: 462,
          endX: 488,
          endY: 382,
          width: 114,
          height: 20,
          speedMultiplier: 1.15,
          cadenceBeats: 2,
          phaseOffset: 0,
          tempoChannel: 0
        },
        {
          id: "mp-2",
          label: "Upper Sky Span",
          startX: 432,
          startY: 286,
          endX: 734,
          endY: 286,
          width: 114,
          height: 18,
          speedMultiplier: 1.5,
          cadenceBeats: 2,
          phaseOffset: Math.PI,
          tempoChannel: 0
        },
        {
          id: "mp-3",
          label: "Lower East Ferry",
          startX: 786,
          startY: 382,
          endX: 896,
          endY: 462,
          width: 114,
          height: 20,
          speedMultiplier: 1.35,
          cadenceBeats: 2,
          phaseOffset: Math.PI * 0.5,
          tempoChannel: 1
        }
      ],
      conveyors: [
        { id: "conv-1", x: 382, y: 598, width: 168, height: 14, direction: 1, speed: 98 },
        { id: "conv-2", x: 556, y: 598, width: 168, height: 14, direction: -1, speed: 98 },
        { id: "conv-3", x: 730, y: 598, width: 168, height: 14, direction: 1, speed: 98 }
      ],
      cannons: [
        {
          id: "can-1",
          startX: 346,
          endX: 590,
          y: 604,
          idleDuration: 1.15,
          warningDuration: 0.9,
          moveDuration: 1.2,
          initialDelay: 0.4
        },
        {
          id: "can-2",
          startX: 954,
          endX: 690,
          y: 604,
          idleDuration: 1.15,
          warningDuration: 0.9,
          moveDuration: 1.2,
          initialDelay: 1.5
        },
        {
          id: "can-3",
          startX: 158,
          endX: 314,
          y: 468,
          idleDuration: 1.35,
          warningDuration: 0.95,
          moveDuration: 1.2,
          initialDelay: 0.9
        }
      ],
      resources: {
        maxCapacity: 70,
        activationCost: 22,
        regenRate: 6.8,
        regenDelay: 1.0,
        lowThresholdRatio: 0.35
      },
      timeLimitSeconds: 110,
      goal: {
        x: 1018,
        y: 468,
        width: 52,
        height: 66,
        label: "HARBOR BELL"
      },
      objective: {
        title: "Sync Twin Decks (112 & 126 BPM) & Ring Bell",
        targetSyncPercent: 100
      }
    },
    {
      id: 7,
      code: "LVL-07",
      name: "Flooded Cargo Hold",
      subtitle: "Rising Bilge Water, Drifting Cargo & Strict Steam",
      bpm: 112,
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
      mechanics: ["rising-water", "moving-cargo", "multi-target", "conveyor-reversal"],
      rigging: {
        trackCount: 2,
        showTargetMarker: true
      },
      tempoSync: {
        targetBpm: 112,
        targets: [112, 134, 120, 142],
        instability: {
          intervalSeconds: 9.0,
          warningSeconds: 1.9,
          durationSeconds: 2.6,
          wobbleAmplitudeBpm: 6.0
        },
        minBpm: 86,
        maxBpm: 162,
        bpmTolerance: 2.1,
        syncHoldSeconds: 2.0,
        initialWeights: [0.16, 0.78]
      },
      movingPlatforms: [
        {
          id: "mp-1",
          label: "Port Swell Lift",
          startX: 376,
          startY: 478,
          endX: 376,
          endY: 292,
          width: 108,
          height: 20,
          speedMultiplier: 1.25,
          cadenceBeats: 2,
          phaseOffset: 0
        },
        {
          id: "mp-2",
          label: "Mid Deck Shuttle",
          startX: 400,
          startY: 500,
          endX: 772,
          endY: 500,
          width: 108,
          height: 20,
          speedMultiplier: 1.75,
          cadenceBeats: 2,
          phaseOffset: Math.PI * 0.35
        },
        {
          id: "mp-3",
          label: "Upper Squall Span",
          startX: 432,
          startY: 284,
          endX: 738,
          endY: 284,
          width: 108,
          height: 18,
          speedMultiplier: 1.15,
          cadenceBeats: 2,
          phaseOffset: Math.PI
        },
        {
          id: "mp-4",
          label: "Starboard Lift",
          startX: 796,
          startY: 292,
          endX: 796,
          endY: 478,
          width: 108,
          height: 20,
          speedMultiplier: 1.5,
          cadenceBeats: 2,
          phaseOffset: Math.PI * 0.7
        }
      ],
      conveyors: [
        { id: "conv-1", x: 382, y: 598, width: 168, height: 14, direction: -1, speed: 108 },
        { id: "conv-2", x: 556, y: 598, width: 168, height: 14, direction: 1, speed: 108 },
        { id: "conv-3", x: 730, y: 598, width: 168, height: 14, direction: -1, speed: 108 }
      ],
      cannons: [
        {
          id: "can-1",
          startX: 346,
          endX: 615,
          y: 604,
          idleDuration: 1.0,
          warningDuration: 0.85,
          moveDuration: 1.05,
          initialDelay: 0.3
        },
        {
          id: "can-2",
          startX: 954,
          endX: 665,
          y: 604,
          idleDuration: 1.0,
          warningDuration: 0.85,
          moveDuration: 1.05,
          initialDelay: 1.35
        },
        {
          id: "can-3",
          startX: 158,
          endX: 316,
          y: 468,
          idleDuration: 1.2,
          warningDuration: 0.85,
          moveDuration: 1.1,
          initialDelay: 0.8
        }
      ],
      flood: {
        startY: 668,
        minY: 508,
        riseSpeed: 5.4,
        oscillationAmp: 7,
        oscillationFreq: 1.4,
        damageInterval: 2.3
      },
      cargoObstacles: [
        {
          id: "cargo-1",
          label: "Swaying Crate",
          kind: "crate",
          startX: 430,
          startY: 342,
          endX: 595,
          endY: 342,
          width: 38,
          height: 38,
          periodSeconds: 3.4,
          phaseOffset: 0
        },
        {
          id: "cargo-2",
          label: "Buoyant Barrel",
          kind: "barrel",
          startX: 675,
          startY: 422,
          endX: 830,
          endY: 422,
          width: 34,
          height: 44,
          periodSeconds: 3.0,
          phaseOffset: Math.PI
        },
        {
          id: "cargo-3",
          label: "Deck Crate",
          kind: "crate",
          startX: 505,
          startY: 540,
          endX: 745,
          endY: 540,
          width: 40,
          height: 40,
          periodSeconds: 3.8,
          phaseOffset: Math.PI * 0.5
        }
      ],
      resources: {
        maxCapacity: 56,
        activationCost: 22,
        regenRate: 5.8,
        regenDelay: 1.15,
        lowThresholdRatio: 0.38
      },
      timeLimitSeconds: 120,
      goal: {
        x: 1018,
        y: 468,
        width: 52,
        height: 66,
        label: "HARBOR BELL"
      },
      objective: {
        title: "Outlast Flood, Lock 4 Tempos & Ring Bell",
        targetSyncPercent: 100
      }
    },
    {
      id: 8,
      code: "LVL-08",
      name: "The Captain's Engine",
      subtitle: "All Mechanics Combined in the Heart of the Galleon",
      bpm: 118,
      timeSignature: { beatsPerBar: 6, beatUnit: 8 },
      difficulty: 8,
      measures: 32,
      unlockedByDefault: false,
      palette: { sky: "#1a1426", sea: "#261d3a", accent: "#f28482" },
      environment: {
        waterTop: "#061e33",
        waterMid: "#092d45",
        waterDeep: "#020a14",
        rayColor: "rgba(72, 199, 194, 0.12)",
        causticAlpha: 0.13,
        fogAlpha: 0.17,
        particleColor: "rgba(110, 231, 224, 0.72)",
        biolumColor: "#5eead4",
        currentSpeed: 1.8
      },
      mechanics: [
        "multi-rigging",
        "multi-target",
        "unstable-tempo",
        "conveyor-reversal",
        "cannon-hazards"
      ],
      rigging: {
        trackCount: 2,
        showTargetMarker: true
      },
      tempoSync: {
        targetBpm: 118,
        targets: [118, 146, 128, 156],
        instability: {
          intervalSeconds: 8.5,
          warningSeconds: 1.8,
          durationSeconds: 2.5,
          wobbleAmplitudeBpm: 5.5
        },
        minBpm: 92,
        maxBpm: 170,
        bpmTolerance: 1.9,
        syncHoldSeconds: 2.2,
        initialWeights: [0.84, 0.2]
      },
      movingPlatforms: [
        {
          id: "mp-1",
          label: "Engine Lift West",
          startX: 374,
          startY: 482,
          endX: 470,
          endY: 300,
          width: 104,
          height: 20,
          speedMultiplier: 1.5,
          cadenceBeats: 2,
          phaseOffset: 0
        },
        {
          id: "mp-2",
          label: "Lower Piston Ferry",
          startX: 410,
          startY: 506,
          endX: 766,
          endY: 506,
          width: 104,
          height: 20,
          speedMultiplier: 2.0,
          cadenceBeats: 2,
          phaseOffset: Math.PI * 0.5
        },
        {
          id: "mp-3",
          label: "Upper Engine Span",
          startX: 432,
          startY: 282,
          endX: 744,
          endY: 282,
          width: 104,
          height: 18,
          speedMultiplier: 1.25,
          cadenceBeats: 2,
          phaseOffset: Math.PI
        },
        {
          id: "mp-4",
          label: "Engine Lift East",
          startX: 706,
          startY: 300,
          endX: 802,
          endY: 482,
          width: 104,
          height: 20,
          speedMultiplier: 1.75,
          cadenceBeats: 2,
          phaseOffset: Math.PI * 1.25
        }
      ],
      conveyors: [
        { id: "conv-1", x: 382, y: 598, width: 168, height: 14, direction: 1, speed: 118 },
        { id: "conv-2", x: 556, y: 598, width: 168, height: 14, direction: -1, speed: 118 },
        { id: "conv-3", x: 730, y: 598, width: 168, height: 14, direction: 1, speed: 118 },
        { id: "conv-4", x: 502, y: 378, width: 136, height: 12, direction: -1, speed: 106 },
        { id: "conv-5", x: 642, y: 378, width: 136, height: 12, direction: 1, speed: 106 }
      ],
      cannons: [
        {
          id: "can-1",
          startX: 346,
          endX: 625,
          y: 604,
          idleDuration: 0.85,
          warningDuration: 0.8,
          moveDuration: 0.95,
          initialDelay: 0.25
        },
        {
          id: "can-2",
          startX: 954,
          endX: 655,
          y: 604,
          idleDuration: 0.85,
          warningDuration: 0.8,
          moveDuration: 0.95,
          initialDelay: 1.2
        },
        {
          id: "can-3",
          startX: 158,
          endX: 316,
          y: 468,
          idleDuration: 1.0,
          warningDuration: 0.8,
          moveDuration: 0.95,
          initialDelay: 0.65
        },
        {
          id: "can-4",
          startX: 1068,
          endX: 912,
          y: 468,
          idleDuration: 1.0,
          warningDuration: 0.8,
          moveDuration: 0.95,
          initialDelay: 1.55
        }
      ],
      cargoObstacles: [
        {
          id: "cargo-1",
          label: "Engine Counterweight",
          kind: "crate",
          startX: 496,
          startY: 320,
          endX: 744,
          endY: 320,
          width: 36,
          height: 36,
          periodSeconds: 3.1,
          phaseOffset: 0
        }
      ],
      resources: {
        maxCapacity: 54,
        activationCost: 20,
        regenRate: 5.5,
        regenDelay: 1.15,
        lowThresholdRatio: 0.36
      },
      timeLimitSeconds: 115,
      goal: {
        x: 1018,
        y: 468,
        width: 52,
        height: 66,
        label: "HARBOR BELL"
      },
      objective: {
        title: "Master Captain's Engine (4 Tempos) & Ring Bell",
        targetSyncPercent: 100
      }
    },
    {
      id: 9,
      code: "LVL-09",
      name: "Galleon Master Challenge",
      subtitle: "Final Trial of All Sunken Mechanisms",
      bpm: 132,
      timeSignature: { beatsPerBar: 7, beatUnit: 8 },
      difficulty: 9,
      measures: 36,
      unlockedByDefault: false,
      finalChallenge: true,
      palette: { sky: "#1c1018", sea: "#2b1929", accent: "#f6bd60" },
      environment: {
        waterTop: "#05192b",
        waterMid: "#082940",
        waterDeep: "#020812",
        rayColor: "rgba(86, 212, 200, 0.16)",
        causticAlpha: 0.17,
        fogAlpha: 0.18,
        particleColor: "rgba(153, 246, 228, 0.8)",
        biolumColor: "#f6bd60",
        currentSpeed: 1.9
      },
      mechanics: [
        "split-rigging",
        "unstable-tempo",
        "conveyor-reversal",
        "cannon-hazards",
        "strict-steam"
      ],
      rigging: {
        trackCount: 2,
        showTargetMarker: true
      },
      tempoSync: {
        mode: "split",
        targetBpm: 132,
        minBpm: 92,
        maxBpm: 176,
        bpmTolerance: 2.2,
        syncHoldSeconds: 3.8,
        initialWeights: [0.15, 0.85],
        instability: {
          intervalSeconds: 9.5,
          warningSeconds: 2.0,
          durationSeconds: 2.5,
          wobbleAmplitudeBpm: 4.5
        },
        lanes: [
          {
            label: "Port Rigging",
            targetBpm: 122,
            minBpm: 92,
            maxBpm: 156,
            bpmTolerance: 2.2
          },
          {
            label: "Stbd Rigging",
            targetBpm: 142,
            minBpm: 108,
            maxBpm: 176,
            bpmTolerance: 2.2
          }
        ]
      },
      movingPlatforms: [
        {
          id: "mp-1",
          label: "Tempest Hoist West",
          startX: 374,
          startY: 484,
          endX: 374,
          endY: 288,
          width: 104,
          height: 20,
          speedMultiplier: 1.5,
          cadenceBeats: 2,
          phaseOffset: 0,
          tempoChannel: 0
        },
        {
          id: "mp-2",
          label: "Keel Runner",
          startX: 396,
          startY: 508,
          endX: 784,
          endY: 508,
          width: 104,
          height: 20,
          speedMultiplier: 1.85,
          cadenceBeats: 2,
          phaseOffset: Math.PI * 0.4,
          tempoChannel: 1
        },
        {
          id: "mp-3",
          label: "Sovereign Sky Span",
          startX: 430,
          startY: 282,
          endX: 750,
          endY: 282,
          width: 104,
          height: 18,
          speedMultiplier: 1.65,
          cadenceBeats: 2,
          phaseOffset: Math.PI * 0.9,
          tempoChannel: 0
        },
        {
          id: "mp-4",
          label: "Tempest Hoist East",
          startX: 806,
          startY: 288,
          endX: 806,
          endY: 484,
          width: 104,
          height: 20,
          speedMultiplier: 1.35,
          cadenceBeats: 2,
          phaseOffset: Math.PI * 1.4,
          tempoChannel: 1
        }
      ],
      conveyors: [
        { id: "conv-1", x: 382, y: 598, width: 168, height: 14, direction: -1, speed: 124 },
        { id: "conv-2", x: 556, y: 598, width: 168, height: 14, direction: 1, speed: 124 },
        { id: "conv-3", x: 730, y: 598, width: 168, height: 14, direction: -1, speed: 124 },
        { id: "conv-4", x: 502, y: 378, width: 136, height: 12, direction: 1, speed: 112 },
        { id: "conv-5", x: 642, y: 378, width: 136, height: 12, direction: -1, speed: 112 }
      ],
      cannons: [
        {
          id: "can-1",
          startX: 346,
          endX: 640,
          y: 604,
          idleDuration: 0.8,
          warningDuration: 0.78,
          moveDuration: 0.9,
          initialDelay: 0.2
        },
        {
          id: "can-2",
          startX: 954,
          endX: 645,
          y: 604,
          idleDuration: 0.8,
          warningDuration: 0.78,
          moveDuration: 0.9,
          initialDelay: 1.05
        },
        {
          id: "can-3",
          startX: 158,
          endX: 316,
          y: 468,
          idleDuration: 0.95,
          warningDuration: 0.78,
          moveDuration: 0.92,
          initialDelay: 0.55
        },
        {
          id: "can-4",
          startX: 1068,
          endX: 912,
          y: 468,
          idleDuration: 0.95,
          warningDuration: 0.78,
          moveDuration: 0.92,
          initialDelay: 1.35
        }
      ],
      cargoObstacles: [
        {
          id: "cargo-1",
          label: "Sovereign Ballast Crate",
          kind: "crate",
          startX: 486,
          startY: 320,
          endX: 750,
          endY: 320,
          width: 36,
          height: 36,
          periodSeconds: 2.9,
          phaseOffset: 0
        }
      ],
      resources: {
        maxCapacity: 52,
        activationCost: 19,
        regenRate: 5.5,
        regenDelay: 1.1,
        lowThresholdRatio: 0.36
      },
      timeLimitSeconds: 125,
      goal: {
        x: 1018,
        y: 468,
        width: 52,
        height: 66,
        label: "SOVEREIGN BELL"
      },
      objective: {
        title: "Sync Both Lanes (122 & 142 BPM) & Ring Sovereign Bell",
        targetSyncPercent: 100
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
    const bestScores = {};
    let hasSave = false;
    let gameCompleted = false;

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
        if (parsed.bestScores && typeof parsed.bestScores === "object") {
          Object.keys(parsed.bestScores).forEach((key) => {
            const lvlId = Number(key);
            const val = Number(parsed.bestScores[key]);
            if (getLevelById(lvlId) && Number.isFinite(val) && val >= 0) {
              bestScores[lvlId] = val;
            }
          });
        }
        hasSave = Boolean(parsed.hasSave);
        gameCompleted = Boolean(parsed.gameCompleted) || completedIds.has(LEVELS.length);
      }
    } catch (_err) {
      // Fall back to default new-game progression
    }

    // Level 1 is always unlocked initially
    unlockedIds.add(1);

    const highestUnlocked = getHighestUnlockedLevelId(unlockedIds);

    return {
      totalLevels: LEVELS.length,
      currentLevelId: highestUnlocked,
      unlockedIds: unlockedIds,
      completedIds: completedIds,
      bestScores: bestScores,
      hasSave: hasSave,
      gameCompleted: gameCompleted,
      devTestMode: false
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

  function isLevelUnlocked(progression, levelId) {
    const id = Number(levelId);
    if (!getLevelById(id)) return false;
    if (!progression) return id === 1;
    if (progression.devTestMode) return true;
    return progression.unlockedIds.has(id);
  }

  function isLevelCompleted(progression, levelId) {
    if (!progression) return false;
    return progression.completedIds.has(Number(levelId));
  }

  function saveProgression(progression) {
    if (!progression) return;
    progression.hasSave = true;
    try {
      global.localStorage.setItem(
        PROGRESSION_STORAGE_KEY,
        JSON.stringify({
          hasSave: true,
          gameCompleted: Boolean(progression.gameCompleted),
          unlockedIds: Array.from(progression.unlockedIds).sort((a, b) => a - b),
          completedIds: Array.from(progression.completedIds).sort((a, b) => a - b),
          bestScores: progression.bestScores || {}
        })
      );
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function markLevelCompleted(progression, levelId, score) {
    if (!progression) return;
    const id = Number(levelId);
    if (!getLevelById(id)) return;

    progression.unlockedIds.add(id);
    progression.completedIds.add(id);

    if (id < LEVELS.length) {
      progression.unlockedIds.add(id + 1);
    }

    if (typeof score === "number" && Number.isFinite(score)) {
      const rounded = Math.max(0, Math.floor(score));
      const prev = progression.bestScores[id] || 0;
      if (rounded > prev) {
        progression.bestScores[id] = rounded;
      }
    }

    if (id === LEVELS.length || progression.completedIds.size >= LEVELS.length) {
      progression.gameCompleted = true;
    }

    progression.currentLevelId = getHighestUnlockedLevelId(progression.unlockedIds);
    saveProgression(progression);
  }

  function setDevTestMode(progression, enabled) {
    if (!progression) return false;
    progression.devTestMode = Boolean(enabled);
    return progression.devTestMode;
  }

  function resetProgression(progression) {
    if (!progression) return;
    progression.unlockedIds = new Set([1]);
    progression.completedIds = new Set();
    progression.bestScores = {};
    progression.currentLevelId = 1;
    progression.hasSave = false;
    progression.gameCompleted = false;
    try {
      global.localStorage.removeItem(PROGRESSION_STORAGE_KEY);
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
    markLevelCompleted: markLevelCompleted,
    isLevelUnlocked: isLevelUnlocked,
    isLevelCompleted: isLevelCompleted,
    setDevTestMode: setDevTestMode,
    resetProgression: resetProgression,
    getPlayTargetLevelId: getPlayTargetLevelId
  };
})(window);
