import { PADDLE } from '../config'
import type { Size } from '../tracking/Camera'
import type { Player } from '../tracking/PlayerTracker'
import { Paddles } from './Paddles'

export type PaddleMode = 'Solo' | 'Versus'
export type PlayerIndex = 0 | 1

export interface PaddleBall {
    x: number
    y: number
    vx: number
    vy: number
    radius: number
}

type Collision =
    | { type: 'wall'; time: number; y: number }
    | { type: 'paddle'; time: number; player: PlayerIndex; x: number }
    | { type: 'miss'; time: number; scorer: PlayerIndex }

const EPSILON = 1e-9

export class PaddleGame {
    readonly paddles = new Paddles()
    scores: [number, number] = [0, 0]
    mode: PaddleMode | null = null
    lastHitter: PlayerIndex | null = null

    private currentBall: PaddleBall | null = null
    private resetRemaining = 0
    private readonly random: () => number

    constructor(random: () => number = Math.random) {
        this.random = random
    }

    get ball(): PaddleBall | null {
        return this.currentBall
    }

    start(mode: PaddleMode): void {
        this.mode = mode
        this.scores = [0, 0]
        this.currentBall = null
        this.resetRemaining = 0
        this.lastHitter = null
        this.paddles.reset()
    }

    stop(): void {
        this.mode = null
        this.currentBall = null
        this.resetRemaining = 0
        this.lastHitter = null
        this.paddles.reset()
    }

    update(dt: number, players: (Player | null)[], viewport: Size): PlayerIndex | null {
        const frameTime = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), PADDLE.maxFrameTime) : 0
        if (!(viewport.width > 0 && viewport.height > 0)) return null

        const gamePlayers = this.mode === 'Solo' ? [players[0] ?? null, null] : players
        this.paddles.update(gamePlayers, viewport)
        if (!this.mode) return null

        if (this.mode === 'Solo') this.updateCpu(frameTime, viewport)

        let movementTime = frameTime
        if (!this.currentBall) {
            if (this.resetRemaining > frameTime + EPSILON) {
                this.resetRemaining -= frameTime
                return null
            }
            movementTime = Math.max(0, frameTime - this.resetRemaining)
            this.resetRemaining = 0
            this.serve(viewport)
        }

        return this.advance(movementTime, viewport)
    }

    private serve(viewport: Size): void {
        const direction = this.sample() < 0.5 ? -1 : 1
        const angle = (this.sample() * 2 - 1) * PADDLE.maxServeAngle
        const speed = viewport.width * PADDLE.ballSpeed
        this.currentBall = {
            x: viewport.width / 2,
            y: viewport.height / 2,
            vx: Math.cos(angle) * speed * direction,
            vy: Math.sin(angle) * speed,
            radius: viewport.height * PADDLE.ballRadius,
        }
        this.lastHitter = null
    }

    private updateCpu(dt: number, viewport: Size): void {
        const ball = this.currentBall
        const target = ball && ball.vx > 0 ? this.paddles.positionForY(ball.y, viewport) : 0.5
        const position = this.paddles.position(1)
        const maxMove = PADDLE.cpuMaxSpeed * dt
        const nextPosition = position + Math.max(-maxMove, Math.min(maxMove, target - position))
        this.paddles.setPosition(1, nextPosition)
    }

    private advance(dt: number, viewport: Size): PlayerIndex | null {
        let remaining = dt
        let collisionCount = 0

        while (remaining > EPSILON && collisionCount++ < 12 && this.currentBall) {
            const ball = this.currentBall
            const collision = this.nextCollision(ball, remaining, viewport)
            const elapsed = collision ? collision.time : remaining
            ball.x += ball.vx * elapsed
            ball.y += ball.vy * elapsed
            remaining = Math.max(0, remaining - elapsed)

            if (!collision) break
            if (collision.type === 'wall') {
                ball.y = collision.y
                ball.vy = -ball.vy
            } else if (collision.type === 'paddle') {
                ball.x = collision.x
                ball.vx = -ball.vx
                this.lastHitter = collision.player
            } else {
                this.scores[collision.scorer]++
                this.currentBall = null
                this.resetRemaining = PADDLE.resetDelay
                this.lastHitter = null
                return collision.scorer
            }
        }

        return null
    }

    private nextCollision(ball: PaddleBall, maxTime: number, viewport: Size): Collision | null {
        let next: Collision | null = null
        const offer = (collision: Collision) => {
            if (collision.time < -EPSILON || collision.time > maxTime + EPSILON) return
            collision.time = Math.max(0, collision.time)
            if (!next || collision.time < next.time) next = collision
        }

        const top = viewport.height * PADDLE.arenaMargin + ball.radius
        const bottom = viewport.height * (1 - PADDLE.arenaMargin) - ball.radius
        if (ball.vy < 0) offer({ type: 'wall', time: Math.max(0, (top - ball.y) / ball.vy), y: top })
        if (ball.vy > 0) offer({ type: 'wall', time: Math.max(0, (bottom - ball.y) / ball.vy), y: bottom })

        const player: PlayerIndex = ball.vx < 0 ? 0 : 1
        if (ball.vx !== 0 && player !== this.lastHitter) {
            const paddle = this.paddles.rect(player, viewport)
            const face = paddle.x + (player === 0 ? 1 : -1) * (paddle.width / 2 + ball.radius)
            const time = (face - ball.x) / ball.vx
            const leftEdge = paddle.x - paddle.width / 2 - ball.radius
            const rightEdge = paddle.x + paddle.width / 2 + ball.radius
            const overlapTime = time < -EPSILON && ball.x >= leftEdge - EPSILON && ball.x <= rightEdge + EPSILON ? 0 : time
            const hitY = ball.y + ball.vy * Math.max(0, overlapTime)
            if (
                overlapTime >= -EPSILON &&
                hitY >= paddle.y - paddle.height / 2 - ball.radius &&
                hitY <= paddle.y + paddle.height / 2 + ball.radius
            ) {
                offer({ type: 'paddle', time: overlapTime, player, x: face })
            }
        }

        if (ball.vx < 0) offer({ type: 'miss', time: Math.max(0, (-ball.radius - ball.x) / ball.vx), scorer: 1 })
        if (ball.vx > 0) offer({ type: 'miss', time: Math.max(0, (viewport.width + ball.radius - ball.x) / ball.vx), scorer: 0 })
        return next
    }

    private sample(): number {
        return Math.max(0, Math.min(1, this.random()))
    }
}