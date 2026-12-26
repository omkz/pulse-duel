import { describe, expect, it } from 'vitest'
import { PADDLE } from '../config'
import { PaddleGame } from './PaddleGame'

const viewport = { width: 1000, height: 600 }

describe('paddle game', () => {
    it('serves from the center with a randomized angle and configured speed', () => {
        const game = new PaddleGame(() => 0.75)
        game.start('Versus')
        game.update(0, [null, null], viewport)

        const ball = game.ball!
        expect(ball.x).toBe(viewport.width / 2)
        expect(ball.y).toBe(viewport.height / 2)
        expect(ball.radius).toBe(viewport.height * PADDLE.ballRadius)
        expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(viewport.width * PADDLE.ballSpeed)
        expect(ball.vy).toBeGreaterThan(0)
    })

    it('bounces off the top and bottom boundaries', () => {
        const viewport = { width: 1000, height: 200 }
        const topBounce = new PaddleGame(() => 0.001)
        topBounce.start('Versus')
        topBounce.update(0, [null, null], viewport)
        for (let frame = 0; frame < 3; frame++) topBounce.update(0.1, [null, null], viewport)
        expect(topBounce.ball!.vy).toBeGreaterThan(0)

        const bottomBounce = new PaddleGame(() => 0.999)
        bottomBounce.start('Versus')
        bottomBounce.update(0, [null, null], viewport)
        for (let frame = 0; frame < 3; frame++) bottomBounce.update(0.1, [null, null], viewport)
        expect(bottomBounce.ball!.vy).toBeLessThan(0)
    })

    it('sweeps through a paddle contact and reflects horizontally only once', () => {
        const game = new PaddleGame(() => 0.5)
        game.start('Versus')
        game.update(0, [null, null], viewport)
        for (let frame = 0; frame < 7; frame++) game.update(0.1, [null, null], viewport)

        expect(game.ball!.vx).toBeLessThan(0)
        expect(game.lastHitter).toBe(1)
        const velocity = game.ball!.vx
        game.update(0.1, [null, null], viewport)
        expect(game.ball!.vx).toBe(velocity)
        expect(game.lastHitter).toBe(1)
    })

    it('moves the tracked player paddle and collides at its updated position', () => {
        const game = new PaddleGame(() => 0.5)
        game.start('Versus')
        const player = {
            id: 1,
            visible: true,
            keypoints: {
                leftShoulder: { x: 400, y: 300 },
                rightShoulder: { x: 600, y: 300 },
                leftWrist: null,
                rightWrist: { x: 500, y: 260 },
            },
        }
        game.update(0, [null, player], viewport)

        expect(game.paddles.position(1)).not.toBe(0.5)
        for (let frame = 0; frame < 10 && game.lastHitter === null; frame++) {
            game.update(0.1, [null, player], viewport)
        }

        expect(game.lastHitter).toBe(1)
        expect(game.ball!.vx).toBeLessThan(0)
    })

    it('awards one point for a miss and serves again after the reset delay', () => {
        const game = new PaddleGame(() => 0.5)
        game.start('Versus')
        game.update(0, [null, null], viewport)
        game.paddles.setPosition(1, 0)

        let scorer: number | null = null
        for (let frame = 0; frame < 10 && scorer === null; frame++) {
            scorer = game.update(0.1, [null, null], viewport)
        }
        expect(scorer).toBe(0)
        expect(game.scores).toEqual([1, 0])
        expect(game.ball).toBeNull()
        for (let frame = 0; frame < 9; frame++) {
            expect(game.update(0.1, [null, null], viewport)).toBeNull()
        }
        expect(game.ball).toBeNull()
        game.update(0.1, [null, null], viewport)
        expect(game.ball).not.toBeNull()
        expect(game.scores).toEqual([1, 0])
    })

    it('scores immediately when a resize leaves the ball beyond an arena edge', () => {
        const game = new PaddleGame(() => 0.5)
        game.start('Versus')
        game.update(0, [null, null], viewport)

        expect(game.update(0.01, [null, null], { width: 300, height: 600 })).toBe(0)
        expect(game.scores).toEqual([1, 0])
    })

    it('moves the Solo CPU toward the incoming ball at a limited speed', () => {
        const game = new PaddleGame(() => 0.75)
        game.start('Solo')
        game.paddles.setPosition(1, 0.5)
        game.update(0, [null, null], viewport)
        game.update(0.1, [null, null], viewport)
        game.update(0.1, [null, null], viewport)

        expect(game.paddles.position(1)).toBeGreaterThan(0.5)
        expect(game.paddles.position(1)).toBeLessThanOrEqual(0.5 + PADDLE.cpuMaxSpeed * 0.1)
    })

    it('produces equivalent movement across different frame partitions', () => {
        const singleStep = new PaddleGame(() => 0.75)
        const splitSteps = new PaddleGame(() => 0.75)
        singleStep.start('Versus')
        splitSteps.start('Versus')
        singleStep.update(0, [null, null], viewport)
        splitSteps.update(0, [null, null], viewport)
        singleStep.update(0.1, [null, null], viewport)
        splitSteps.update(0.05, [null, null], viewport)
        splitSteps.update(0.05, [null, null], viewport)

        expect(splitSteps.ball!.x).toBeCloseTo(singleStep.ball!.x)
        expect(splitSteps.ball!.y).toBeCloseTo(singleStep.ball!.y)
    })

    it('resets match scores when starting another mode', () => {
        const game = new PaddleGame(() => 0.5)
        game.start('Versus')
        game.update(0, [null, null], viewport)
        game.paddles.setPosition(1, 0)
        for (let frame = 0; frame < 10 && game.scores[0] === 0; frame++) game.update(0.1, [null, null], viewport)

        game.start('Solo')
        expect(game.scores).toEqual([0, 0])
        expect(game.ball).toBeNull()
    })
})