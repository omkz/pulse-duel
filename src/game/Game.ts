import { GAMEPLAY } from '../config'
import type { Size, Point } from '../tracking/Camera'
import type { Player } from '../tracking/PlayerTracker'
import { sweptCircleHit } from './Physics'

type PlayerId = 0 | 1
type WristName = 'leftWrist' | 'rightWrist'

export interface BallState {
    position: Point
    velocity: Point
    target: Point
    radius: number
    travelTime: number
    elapsed: number
}

interface WristPosition {
    playerId: PlayerId
    name: WristName
    point: Point
}

export class Game {
    ball: BallState | null = null
    receiver: PlayerId = 0
    hits = 0
    autoReturn: boolean = GAMEPLAY.autoReturnMissingPlayer

    private readonly random: () => number
    private previousWrists = new Map<string, Point>()
    private baseSpeed = 0
    private delayRemaining: number | null = null
    private nextServeReceiver: PlayerId = 0
    private missedThisUpdate = false

    constructor(random: () => number = Math.random) {
        this.random = random
    }

    update(deltaTime: number, players: (Player | null)[], viewport: Size): boolean {
        this.missedThisUpdate = false
        if (!(viewport.width > 0 && viewport.height > 0)) return false

        const dt = Number.isFinite(deltaTime)
            ? Math.max(0, Math.min(deltaTime, GAMEPLAY.maxFrameTime))
            : 0
        const wrists = this.currentWrists(players)
        let remaining = dt

        if (!this.ball) {
            if (this.delayRemaining !== null) {
                const waited = Math.min(remaining, this.delayRemaining)
                this.delayRemaining -= waited
                remaining -= waited
                if (this.delayRemaining > 1e-9) {
                    this.previousWrists = this.wristMap(wrists)
                    return false
                }
                this.delayRemaining = null
                if (remaining < 1e-9) remaining = 0
            }
            this.serve(viewport)
        }

        const ball = this.ball
        if (!ball) return false
        ball.radius = viewport.height * GAMEPLAY.ballRadius

        const displacement = { x: ball.velocity.x * remaining, y: ball.velocity.y * remaining }
        const hit = this.findHit(ball, displacement, wrists, viewport)
        if (hit !== null) {
            ball.position = {
                x: ball.position.x + displacement.x * hit,
                y: ball.position.y + displacement.y * hit,
            }
            this.deflect(viewport)
            this.advance(remaining * (1 - hit), viewport)
        } else {
            const autoReturnTime = this.autoReturnTime(players, remaining)
            if (autoReturnTime !== null) {
                ball.position = {
                    x: ball.position.x + ball.velocity.x * autoReturnTime,
                    y: ball.position.y + ball.velocity.y * autoReturnTime,
                }
                if (this.outsideViewport(ball.position, viewport, ball.radius)) {
                    this.miss()
                } else {
                    this.deflect(viewport)
                    this.advance(remaining - autoReturnTime, viewport)
                }
            } else {
                this.advance(remaining, viewport)
            }
        }

        this.previousWrists = this.wristMap(wrists)
        return this.missedThisUpdate
    }

    resetRally(): void {
        this.ball = null
        this.hits = 0
        this.baseSpeed = 0
        this.delayRemaining = null
        this.previousWrists.clear()
        this.missedThisUpdate = false
    }

    private currentWrists(players: (Player | null)[]): WristPosition[] {
        const wrists: WristPosition[] = []
        for (const player of players) {
            if (!player?.visible || (player.id !== 0 && player.id !== 1)) continue
            for (const name of ['leftWrist', 'rightWrist'] as const) {
                const point = player.keypoints[name]
                if (point) wrists.push({ playerId: player.id, name, point })
            }
        }
        return wrists
    }

    private wristMap(wrists: WristPosition[]): Map<string, Point> {
        return new Map(wrists.map(({ playerId, name, point }) => [`${playerId}:${name}`, point]))
    }

    private findHit(ball: BallState, displacement: Point, wrists: WristPosition[], viewport: Size): number | null {
        let earliest: number | null = null
        for (const wrist of wrists) {
            if (wrist.playerId !== this.receiver) continue
            const previous = this.previousWrists.get(`${wrist.playerId}:${wrist.name}`) ?? wrist.point
            const wristMotion = { x: wrist.point.x - previous.x, y: wrist.point.y - previous.y }
            const relativeMotion = {
                x: displacement.x - wristMotion.x,
                y: displacement.y - wristMotion.y,
            }
            const time = sweptCircleHit(
                ball.position,
                relativeMotion,
                previous,
                viewport.height * (GAMEPLAY.ballRadius + GAMEPLAY.handCollisionRadius),
            )
            if (time !== null && (earliest === null || time < earliest)) earliest = time
        }
        return earliest
    }

    private autoReturnTime(players: (Player | null)[], dt: number): number | null {
        if (!this.autoReturn || this.ball === null || players[this.receiver]) return null
        const opponent = players[1 - this.receiver]
        if (!opponent?.visible) return null

        const time = this.ball.travelTime - this.ball.elapsed
        return time >= 0 && time <= dt ? time : null
    }

    private serve(viewport: Size): void {
        this.receiver = this.nextServeReceiver
        this.nextServeReceiver = this.receiver === 0 ? 1 : 0
        this.hits = 0

        const center = { x: viewport.width / 2, y: viewport.height / 2 }
        const target = this.randomTarget(this.receiver, viewport)
        const dx = target.x - center.x
        const dy = target.y - center.y
        const distance = Math.hypot(dx, dy) || 1
        this.baseSpeed = distance / GAMEPLAY.initialTravelTime
        this.ball = {
            position: center,
            velocity: { x: (dx / distance) * this.baseSpeed, y: (dy / distance) * this.baseSpeed },
            target,
            radius: viewport.height * GAMEPLAY.ballRadius,
            travelTime: GAMEPLAY.initialTravelTime,
            elapsed: 0,
        }
    }

    private deflect(viewport: Size): void {
        const ball = this.ball
        if (!ball) return

        this.receiver = this.receiver === 0 ? 1 : 0
        this.hits += 1
        ball.target = this.randomTarget(this.receiver, viewport)
        ball.travelTime = Math.max(
            GAMEPLAY.minimumTravelTime,
            GAMEPLAY.initialTravelTime / (1 + GAMEPLAY.speedIncreasePerDeflection) ** this.hits,
        )
        ball.elapsed = 0

        const maxSpeedFactor = GAMEPLAY.initialTravelTime / GAMEPLAY.minimumTravelTime
        const speedFactor = Math.min(
            (1 + GAMEPLAY.speedIncreasePerDeflection) ** this.hits,
            maxSpeedFactor,
        )
        const speed = this.baseSpeed * speedFactor
        const dx = ball.target.x - ball.position.x
        const dy = ball.target.y - ball.position.y
        const distance = Math.hypot(dx, dy) || 1
        const direction = distance === 1 && dx === 0 && dy === 0 ? (this.receiver === 0 ? -1 : 1) : 0
        ball.velocity = direction
            ? { x: speed * direction, y: 0 }
            : { x: (dx / distance) * speed, y: (dy / distance) * speed }
    }

    private randomTarget(playerId: PlayerId, viewport: Size): Point {
        const area = GAMEPLAY.playerAreas[playerId]
        const x = this.randomFraction()
        const y = this.randomFraction()
        return {
            x: viewport.width * (area.minX + x * (area.maxX - area.minX)),
            y: viewport.height * (0.1 + y * 0.8),
        }
    }

    private randomFraction(): number {
        const value = this.random()
        return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5
    }

    private advance(dt: number, viewport: Size): void {
        const ball = this.ball
        if (!ball || dt <= 0) return

        ball.position = {
            x: ball.position.x + ball.velocity.x * dt,
            y: ball.position.y + ball.velocity.y * dt,
        }
        ball.elapsed += dt
        if (this.outsideViewport(ball.position, viewport, ball.radius)) this.miss()
    }

    private outsideViewport(point: Point, viewport: Size, radius: number): boolean {
        return (
            point.x + radius < 0 ||
            point.x - radius > viewport.width ||
            point.y + radius < 0 ||
            point.y - radius > viewport.height
        )
    }

    private miss(): void {
        this.nextServeReceiver = this.receiver === 0 ? 1 : 0
        this.ball = null
        this.hits = 0
        this.baseSpeed = 0
        this.delayRemaining = GAMEPLAY.rallyDelay
        this.missedThisUpdate = true
    }
}