import { describe, expect, it } from 'vitest'
import { GAMEPLAY } from '../config'
import type { Point } from '../tracking/Camera'
import type { Keypoints, Player } from '../tracking/PlayerTracker'
import { Game } from './Game'
import { sweptCircleHit } from './Physics'

const viewport = { width: 1000, height: 600 }
const center = { x: viewport.width / 2, y: viewport.height / 2 }

function player(id: 0 | 1, wrist: Point | null, visible = true): Player {
    const keypoints: Keypoints = {
        leftShoulder: null,
        rightShoulder: null,
        leftWrist: wrist,
        rightWrist: null,
    }
    return { id, keypoints, visible }
}

function speed(game: Game): number {
    const velocity = game.ball!.velocity
    return Math.hypot(velocity.x, velocity.y)
}

function ticks(game: Game, count: number, players: (Player | null)[] = []): void {
    for (let frame = 0; frame < count; frame++) game.update(0.1, players, viewport)
}

describe('sweptCircleHit', () => {
    it('detects a fast pass through a circle', () => {
        expect(sweptCircleHit({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 0 }, 5)).toBeCloseTo(0.45)
    })

    it('detects an initial overlap and ignores motion away from the circle', () => {
        expect(sweptCircleHit({ x: 4, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }, 5)).toBe(0)
        expect(sweptCircleHit({ x: 10, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }, 5)).toBeNull()
    })
})

describe('Game', () => {
    it('deflects toward the opponent and increases speed by eight percent', () => {
        const game = new Game(() => 0.5)
        game.update(0, [], viewport)
        expect(game.events).toContainEqual({ type: 'serve', position: center })
        const initialSpeed = speed(game)

        game.update(0.01, [player(0, center)], viewport)

        expect(game.receiver).toBe(1)
        expect(game.hits).toBe(1)
        expect(game.ball?.target.x).toBeGreaterThan(viewport.width / 2)
        expect(speed(game)).toBeCloseTo(initialSpeed * 1.08)
        expect(game.ball?.travelTime).toBeCloseTo(GAMEPLAY.initialTravelTime / 1.08)
        expect(game.events).toContainEqual({ type: 'hit', player: 0, position: center, hits: 1 })
    })

    it('does not allow the same player to hit twice in succession', () => {
        const game = new Game(() => 0.5)
        game.update(0, [], viewport)
        game.update(0.01, [player(0, center)], viewport)

        ticks(game, 5, [player(0, center), null])

        expect(game.receiver).toBe(1)
        expect(game.hits).toBe(1)
    })

    it('accelerates to the minimum travel time and stops increasing there', () => {
        const game = new Game(() => 0.5)
        game.update(0, [], viewport)

        for (let hit = 0; hit < 15; hit++) {
            game.update(0, [], viewport)
            const receiver = game.receiver
            game.update(0.001, [player(receiver, game.ball!.position)], viewport)
        }

        expect(game.ball?.travelTime).toBe(GAMEPLAY.minimumTravelTime)
        expect(game.hits).toBe(15)
    })

    it('ignores invisible players and missing wrists', () => {
        const game = new Game(() => 0.5)
        game.update(0, [], viewport)
        game.update(0.1, [player(0, center, false)], viewport)
        game.update(0.1, [player(0, null)], viewport)

        expect(game.hits).toBe(0)
        expect(game.receiver).toBe(0)
    })

    it('resets speed and serves again after the one-second miss delay', () => {
        const game = new Game(() => 0.5)
        game.update(0, [], viewport)
        game.update(0.01, [player(0, center)], viewport)
        expect(game.hits).toBe(1)

        for (let frame = 0; game.ball && frame < 60; frame++) game.update(0.1, [], viewport)
        expect(game.ball).toBeNull()

        ticks(game, 9)
        expect(game.ball).toBeNull()
        game.update(0.1, [], viewport)

        expect(game.ball?.travelTime).toBe(GAMEPLAY.initialTravelTime)
        expect(game.hits).toBe(0)
    })

    it('misses naturally when the receiver has no wrist', () => {
        const game = new Game(() => 0.5)
        game.update(0, [player(0, center)], viewport)
        game.update(0.01, [player(0, center)], viewport)
        expect(game.receiver).toBe(1)

        for (let frame = 0; game.ball && frame < 60; frame++) game.update(0.1, [player(0, center), null], viewport)

        expect(game.ball).toBeNull()
        expect(game.hits).toBe(0)
        expect(game.events.some((event) => event.type === 'miss' && event.player === 1)).toBe(true)
    })

    it('moves consistently across equivalent frame-time steps', () => {
        const first = new Game(() => 0.5)
        const second = new Game(() => 0.5)
        first.update(0, [], viewport)
        second.update(0, [], viewport)

        for (let frame = 0; frame < 10; frame++) first.update(0.1, [], viewport)
        for (let frame = 0; frame < 20; frame++) second.update(0.05, [], viewport)

        expect(second.ball?.position.x).toBeCloseTo(first.ball!.position.x)
        expect(second.ball?.position.y).toBeCloseTo(first.ball!.position.y)
    })
})