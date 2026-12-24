import { CPU, GAMEPLAY } from '../config'
import type { Point, Size } from '../tracking/Camera'
import type { Player } from '../tracking/PlayerTracker'
import type { BallState } from './Game'

export class CpuController {
    private readonly random: () => number
    private viewport: Size = { width: 1, height: 1 }
    private position: Point | null = null
    private aim: Point | null = null
    private engaged = false
    private reactionRemaining = 0

    constructor(random: () => number = Math.random) {
        this.random = random
    }

    get hand(): Point {
        return { ...(this.position ?? this.homePosition()) }
    }

    get player(): Player {
        const hand = this.hand
        return {
            id: 1,
            keypoints: {
                leftShoulder: null,
                rightShoulder: null,
                leftWrist: hand,
                rightWrist: null,
            },
            visible: true,
        }
    }

    update(deltaTime: number, ball: BallState | null, receiver: 0 | 1, viewport: Size): void {
        if (!(viewport.width > 0 && viewport.height > 0)) return
        this.viewport = viewport
        this.position ??= this.homePosition()

        const dt = Number.isFinite(deltaTime)
            ? Math.max(0, Math.min(deltaTime, GAMEPLAY.maxFrameTime))
            : 0
        let movementTime = dt
        const home = this.homePosition()

        if (receiver === 1 && ball) {
            if (!this.engaged) {
                this.engaged = true
                this.reactionRemaining = CPU.reactionDelay
                this.aim = this.aimAt(ball.target)
            }
            const reactionTime = Math.min(movementTime, this.reactionRemaining)
            this.reactionRemaining -= reactionTime
            movementTime -= reactionTime
        } else {
            this.engaged = false
            this.reactionRemaining = 0
            this.aim = home
        }

        if (movementTime > 0 && this.aim) this.moveToward(this.aim, movementTime, viewport)
    }

    reset(): void {
        this.engaged = false
        this.reactionRemaining = 0
        this.aim = this.homePosition()
        this.position = this.viewport.width > 1 && this.viewport.height > 1 ? { ...this.aim } : null
    }

    private homePosition(): Point {
        return {
            x: this.viewport.width * CPU.home.x,
            y: this.viewport.height * CPU.home.y,
        }
    }

    private aimAt(target: Point): Point {
        const offset = this.viewport.height * CPU.aimError
        return {
            x: Math.max(0, Math.min(this.viewport.width, target.x + this.randomOffset(offset))),
            y: Math.max(0, Math.min(this.viewport.height, target.y + this.randomOffset(offset))),
        }
    }

    private randomOffset(maximum: number): number {
        const value = this.random()
        const fraction = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5
        return (fraction * 2 - 1) * maximum
    }

    private moveToward(target: Point, deltaTime: number, viewport: Size): void {
        const position = this.position
        if (!position) return

        const dx = target.x - position.x
        const dy = target.y - position.y
        const distance = Math.hypot(dx, dy)
        const maxDistance = CPU.maxSpeed * viewport.height * deltaTime
        if (distance <= maxDistance || distance === 0) {
            this.position = { ...target }
        } else {
            const fraction = maxDistance / distance
            this.position = { x: position.x + dx * fraction, y: position.y + dy * fraction }
        }
    }
}