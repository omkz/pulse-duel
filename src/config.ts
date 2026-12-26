export const CAMERA = {
    width: 1280,
    height: 720,
    frameRate: 30,
} as const

export const TRACKING = {
    maxPlayers: 2,
    minDetectionConfidence: 0.5,
    minPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    minLandmarkVisibility: 0.5,
    lossGracePeriodMs: 500,
    /** Fraction of the previous position kept each frame (0 disables smoothing). */
    smoothing: 0.4,
} as const

export const MARKERS = {
    playerColors: [0x00e5ff, 0xff2d55],
    wristRadius: 0.025,
    shoulderRadius: 0.015,
    lostOpacity: 0.35,
} as const

export const GAMEPLAY = {
    initialTravelTime: 1.5,
    minimumTravelTime: 0.6,
    speedIncreasePerDeflection: 0.08,
    ballRadius: 0.03,
    handCollisionRadius: 0.07,
    rallyDelay: 1,
    maxFrameTime: 0.1,
    playerAreas: [
        { minX: 0.05, maxX: 0.45 },
        { minX: 0.55, maxX: 0.95 },
    ],
} as const

export const MATCH = {
    duration: 60,
    countdown: 3,
    trackingLossTimeout: 0.5,
} as const

export const CPU = {
    reactionDelay: 0.2,
    maxSpeed: 1.6,
    aimError: 0.06,
    home: { x: 0.75, y: 0.5 },
} as const

export const VFX = {
    playerColors: [0x00e5ff, 0xff2d55],
    trailPoints: 18,
    particleCount: 72,
    burstParticleCount: 24,
    shockwaveCount: 6,
    maxRallyIntensity: 12,
    maxPixelRatio: 1.5,
} as const

export const AUDIO = {
    assetsPath: '/audio/',
    masterVolume: 0.32,
    mutedStorageKey: 'pulse-duel-muted',
} as const

export const PADDLE = {
    playerColors: [0x00e5ff, 0xff2d55],
    width: 0.02,
    height: 0.18,
    edgeInset: 0.055,
    arenaMargin: 0.04,
    reachAbove: 1.15,
    reachBelow: 1.15,
    minBodyScale: 0.1,
    ballRadius: 0.012,
    ballSpeed: 0.65,
    maxServeAngle: Math.PI / 6,
    resetDelay: 1,
    maxFrameTime: 0.1,
    cpuMaxSpeed: 0.42,
} as const
