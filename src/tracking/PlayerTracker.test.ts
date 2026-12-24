import { describe, expect, it } from 'vitest'
import { videoToViewport } from './Camera'
import { PlayerTracker, type Keypoints } from './PlayerTracker'

function pose(x: number): Keypoints {
    return {
        leftShoulder: { x: x - 10, y: 100 },
        rightShoulder: { x: x + 10, y: 100 },
        leftWrist: { x: x - 20, y: 200 },
        rightWrist: null,
    }
}

describe('videoToViewport', () => {
    it('mirrors and crops a wider video to fill a narrower viewport', () => {
        const video = { width: 1280, height: 720 }
        const viewport = { width: 720, height: 720 }
        expect(videoToViewport({ x: 0.5, y: 0.5 }, video, viewport)).toEqual({ x: 360, y: 360 })
        expect(videoToViewport({ x: 0.25, y: 0 }, video, viewport)).toEqual({ x: 680, y: 0 })
    })
})

describe('PlayerTracker', () => {
    it('assigns new players from left to right', () => {
        const tracker = new PlayerTracker()
        tracker.update([pose(800), pose(200)], 0)
        const [p1, p2] = tracker.players(0)
        expect(p1?.keypoints.leftShoulder?.x).toBe(190)
        expect(p2?.keypoints.leftShoulder?.x).toBe(790)
    })

    it('keeps identities when detection order changes', () => {
        const tracker = new PlayerTracker()
        tracker.update([pose(200), pose(800)], 0)
        tracker.update([pose(850), pose(250)], 33)
        const [p1, p2] = tracker.players(33)
        expect(p1?.keypoints.rightShoulder?.x).toBe(240)
        expect(p2?.keypoints.rightShoulder?.x).toBe(840)
    })

    it('keeps a lost player within the grace period and drops it afterwards', () => {
        const tracker = new PlayerTracker()
        tracker.update([pose(200), pose(800)], 0)
        tracker.update([pose(800)], 100)
        expect(tracker.players(100)[0]?.visible).toBe(false)
        expect(tracker.players(100)[1]?.visible).toBe(true)
        expect(tracker.players(600)[0]).toBeNull()
    })
})
