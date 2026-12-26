import { describe, expect, it } from 'vitest'
import { PADDLE } from '../config'
import type { Keypoints, Player } from '../tracking/PlayerTracker'
import { paddleControl, Paddles } from './Paddles'

const viewport = { width: 1000, height: 600 }

function player(id: 0 | 1, wristY: number, scale = 200, offset = 0, visible = true): Player {
    const keypoints: Keypoints = {
        leftShoulder: { x: 400 + offset, y: 200 + offset },
        rightShoulder: { x: 400 + scale + offset, y: 200 + offset },
        leftWrist: { x: 400 + offset, y: wristY + 80 + offset },
        rightWrist: { x: 400 + scale / 2 + offset, y: wristY + offset },
    }
    return { id, keypoints, visible }
}

describe('paddle controls', () => {
    it('maps the shoulder center to the arena center', () => {
        expect(paddleControl(player(0, 200).keypoints, viewport)).toBeCloseTo(0.5)
    })

    it('maps reach extremes to the clamped arena boundaries', () => {
        const shoulders = { leftShoulder: { x: 400, y: 200 }, rightShoulder: { x: 600, y: 200 } }
        const above: Keypoints = { ...shoulders, leftWrist: null, rightWrist: { x: 500, y: -100 } }
        const below: Keypoints = { ...shoulders, leftWrist: null, rightWrist: { x: 500, y: 500 } }

        expect(paddleControl(above, viewport)).toBe(0)
        expect(paddleControl(below, viewport)).toBe(1)
    })

    it('normalizes the same relative pose across body scales and positions', () => {
        const small = player(0, 180, 120, 20)
        const large = player(0, 133.3333333333, 400, 220)

        expect(paddleControl(small.keypoints, viewport)).toBeCloseTo(paddleControl(large.keypoints, viewport)!)
    })

    it('uses the right wrist, retaining the last paddle position when tracking is unavailable', () => {
        const paddles = new Paddles()
        paddles.update([player(0, 350), null], viewport)
        const before = paddles.rect(0, viewport)
        paddles.update([player(0, 100, 200, 0, false), null], viewport)
        expect(paddles.rect(0, viewport).y).toBe(before.y)

        const missingWrist = player(0, 100)
        missingWrist.keypoints.rightWrist = null
        paddles.update([missingWrist, null], viewport)
        expect(paddles.rect(0, viewport).y).toBe(before.y)
        expect(paddles.isTracked(0)).toBe(true)
    })

    it('keeps paddles at fixed edge positions and clamps them inside the arena', () => {
        const paddles = new Paddles()
        paddles.update([player(0, -1000), player(1, 2000)], viewport)
        const left = paddles.rect(0, viewport)
        const right = paddles.rect(1, viewport)
        const top = viewport.height * PADDLE.arenaMargin
        const bottom = viewport.height * (1 - PADDLE.arenaMargin)

        expect(left.x).toBeCloseTo(viewport.width * PADDLE.edgeInset)
        expect(right.x).toBeCloseTo(viewport.width * (1 - PADDLE.edgeInset))
        expect(left.y - left.height / 2).toBeGreaterThanOrEqual(top)
        expect(right.y + right.height / 2).toBeLessThanOrEqual(bottom)
    })
})