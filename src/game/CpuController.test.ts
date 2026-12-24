import { describe, expect, it } from 'vitest'
import { CPU } from '../config'
import type { Point } from '../tracking/Camera'
import type { Keypoints, Player } from '../tracking/PlayerTracker'
import { CpuController } from './CpuController'
import type { BallState } from './Game'
import { Game } from './Game'

const viewport = { width: 1000, height: 600 }

function player(id: 0 | 1, wrist: Point | null): Player {
    const keypoints: Keypoints = {
        leftShoulder: null,
        rightShoulder: null,
        leftWrist: wrist,
        rightWrist: null,
    }
    return { id, keypoints, visible: true }
}

function incomingBall(target: Point): BallState {
    return {
        position: { x: viewport.width / 2, y: viewport.height / 2 },
        velocity: { x: 100, y: 0 },
        target,
        radius: 18,
        travelTime: 1.5,
        elapsed: 0,
    }
}

describe('CpuController', () => {
    it('observes its reaction delay and obeys the movement speed limit', () => {
        const cpu = new CpuController(() => 0.5)
        const ball = incomingBall({ x: 950, y: 550 })
        cpu.update(0, ball, 1, viewport)
        const start = cpu.hand

        cpu.update(0.1, ball, 1, viewport)
        cpu.update(CPU.reactionDelay - 0.15, ball, 1, viewport)
        expect(cpu.hand).toEqual(start)

        cpu.update(0.1, ball, 1, viewport)
        const distance = Math.hypot(cpu.hand.x - start.x, cpu.hand.y - start.y)
        expect(distance).toBeCloseTo(CPU.maxSpeed * viewport.height * 0.05)
    })

    it('moves consistently across equivalent frame-time steps', () => {
        const first = new CpuController(() => 0.5)
        const second = new CpuController(() => 0.5)
        const ball = incomingBall({ x: 950, y: 550 })
        first.update(0, ball, 1, viewport)
        second.update(0, ball, 1, viewport)

        for (let frame = 0; frame < 10; frame++) first.update(0.1, ball, 1, viewport)
        for (let frame = 0; frame < 20; frame++) second.update(0.05, ball, 1, viewport)

        expect(second.hand.x).toBeCloseTo(first.hand.x)
        expect(second.hand.y).toBeCloseTo(first.hand.y)
    })

    it('returns an incoming ball through the shared game collision rules', () => {
        const game = new Game(() => 0.5)
        const cpu = new CpuController(() => 0.5)
        const human = player(0, { x: viewport.width / 2, y: viewport.height / 2 })
        cpu.update(0, null, 0, viewport)
        game.update(0, [human, cpu.player], viewport)
        cpu.update(0.01, game.ball, game.receiver, viewport)
        game.update(0.01, [human, cpu.player], viewport)
        expect(game.receiver).toBe(1)

        for (let frame = 0; frame < 30 && game.hits < 2; frame++) {
            cpu.update(0.1, game.ball, game.receiver, viewport)
            game.update(0.1, [human, cpu.player], viewport)
        }

        expect(game.hits).toBe(2)
        expect(game.receiver).toBe(0)
    })

    it('can miss a fast ball that arrives far from its position', () => {
        const game = new Game(() => 0.5)
        const cpu = new CpuController(() => 0.5)
        const ball = incomingBall({ x: viewport.width, y: 20 })
        ball.position = { x: viewport.width - 100, y: 20 }
        ball.velocity = { x: 2000, y: 0 }
        ball.travelTime = 0.05
        game.receiver = 1
        game.ball = ball
        cpu.update(0.1, game.ball, game.receiver, viewport)

        const missed = game.update(0.1, [null, cpu.player], viewport)

        expect(missed).toBe(true)
        expect(game.ball).toBeNull()
        expect(game.hits).toBe(0)
    })

    it('resets its position and reaction state between rallies', () => {
        const cpu = new CpuController(() => 0.5)
        const ball = incomingBall({ x: 950, y: 550 })
        cpu.update(0, ball, 1, viewport)
        cpu.update(0.1, ball, 1, viewport)
        cpu.update(0.1, ball, 1, viewport)
        cpu.update(0.1, ball, 1, viewport)
        expect(cpu.hand).not.toEqual({ x: viewport.width * CPU.home.x, y: viewport.height * CPU.home.y })

        cpu.reset()

        expect(cpu.hand).toEqual({ x: viewport.width * CPU.home.x, y: viewport.height * CPU.home.y })
        cpu.update(0.1, ball, 1, viewport)
        expect(cpu.hand).toEqual({ x: viewport.width * CPU.home.x, y: viewport.height * CPU.home.y })
    })
})