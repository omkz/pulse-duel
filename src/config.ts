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
    playerColors: [0x00e5ff, 0xff3b4f],
    wristRadius: 0.025,
    shoulderRadius: 0.015,
    lostOpacity: 0.35,
} as const
