import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { TRACKING } from '../config'
import type { Point } from './Camera'

export const KEYPOINTS = {
    leftShoulder: 11,
    rightShoulder: 12,
    leftWrist: 15,
    rightWrist: 16,
} as const

export type Keypoint = keyof typeof KEYPOINTS
export type Keypoints = Record<Keypoint, Point | null>

export const KEYPOINT_NAMES = Object.keys(KEYPOINTS) as Keypoint[]

export interface Player {
    /** 0 for Player 1, 1 for Player 2. */
    id: number
    keypoints: Keypoints
    /** False while the player is missing but still within the grace period. */
    visible: boolean
}

interface Slot {
    keypoints: Keypoints
    center: Point
    lastSeen: number
}

interface Candidate {
    keypoints: Keypoints
    center: Point
}

export function extractKeypoints(landmarks: NormalizedLandmark[], project: (point: Point) => Point): Keypoints {
    const keypoints = {} as Keypoints
    for (const name of KEYPOINT_NAMES) {
        const landmark = landmarks[KEYPOINTS[name]]
        const visible = landmark && (landmark.visibility ?? 1) >= TRACKING.minLandmarkVisibility
        keypoints[name] = visible ? project(landmark) : null
    }
    return keypoints
}

function shoulderCenter({ leftShoulder, rightShoulder }: Keypoints): Point | null {
    if (leftShoulder && rightShoulder) {
        return { x: (leftShoulder.x + rightShoulder.x) / 2, y: (leftShoulder.y + rightShoulder.y) / 2 }
    }
    return leftShoulder ?? rightShoulder
}

function smooth(previous: Keypoints, next: Keypoints): Keypoints {
    const result = {} as Keypoints
    for (const name of KEYPOINT_NAMES) {
        const from = previous[name]
        const to = next[name]
        result[name] = from && to
            ? { x: to.x + (from.x - to.x) * TRACKING.smoothing, y: to.y + (from.y - to.y) * TRACKING.smoothing }
            : to
    }
    return result
}

/** Assigns detected poses to stable player slots. Coordinates are in screen space (mirrored). */
export class PlayerTracker {
    private readonly slots: (Slot | null)[] = Array.from({ length: TRACKING.maxPlayers }, () => null)
    private lastUpdate = -Infinity
    private calibrated = false

    update(poses: Keypoints[], timestamp: number): void {
        this.lastUpdate = timestamp
        this.slots.forEach((slot, index) => {
            if (slot && timestamp - slot.lastSeen > TRACKING.lossGracePeriodMs) this.slots[index] = null
        })
        if (this.slots.every((slot) => slot === null)) this.calibrated = false

        const candidates = poses.flatMap((keypoints): Candidate[] => {
            const center = shoulderCenter(keypoints)
            return center ? [{ keypoints, center }] : []
        })

        // Keep identities by matching known players to the nearest detected pose.
        const pairs = this.slots
            .flatMap((slot, slotIndex) =>
                slot
                    ? candidates.map((candidate, candidateIndex) => ({
                          slotIndex,
                          candidateIndex,
                          distance: Math.hypot(candidate.center.x - slot.center.x, candidate.center.y - slot.center.y),
                      }))
                    : [],
            )
            .sort((a, b) => a.distance - b.distance)

        const assignments = new Map<number, number>()
        const matchedSlots = new Set<number>()
        for (const { slotIndex, candidateIndex } of pairs) {
            if (matchedSlots.has(slotIndex) || assignments.has(candidateIndex)) continue
            matchedSlots.add(slotIndex)
            assignments.set(candidateIndex, slotIndex)
        }

        // New players fill free slots from left to right.
        const freeSlots = this.slots.flatMap((slot, index) => (slot ? [] : [index]))
        candidates
            .map((_, index) => index)
            .filter((index) => !assignments.has(index))
            .sort((a, b) => candidates[a].center.x - candidates[b].center.x)
            .forEach((candidateIndex, order) => {
                if (order < freeSlots.length) assignments.set(candidateIndex, freeSlots[order])
            })

        for (const [candidateIndex, slotIndex] of assignments) {
            const { keypoints, center } = candidates[candidateIndex]
            const previous = this.slots[slotIndex]
            this.slots[slotIndex] = {
                keypoints: previous ? smooth(previous.keypoints, keypoints) : keypoints,
                center,
                lastSeen: timestamp,
            }
        }

        if (
            !this.calibrated &&
            this.slots.length === TRACKING.maxPlayers &&
            this.slots.every((slot) => slot?.lastSeen === timestamp)
        ) {
            const [first, second] = this.slots
            if (first && second && first.center.x > second.center.x) {
                this.slots[0] = second
                this.slots[1] = first
            }
            this.calibrated = true
        }
    }

    players(now: number): (Player | null)[] {
        return this.slots.map((slot, id) =>
            slot && now - slot.lastSeen <= TRACKING.lossGracePeriodMs
                ? { id, keypoints: slot.keypoints, visible: slot.lastSeen === this.lastUpdate }
                : null,
        )
    }
}
