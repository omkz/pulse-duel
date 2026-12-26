import { PADDLE } from '../config'
import type { Point, Size } from '../tracking/Camera'
import type { Keypoints, Player } from '../tracking/PlayerTracker'

export interface PaddleBounds {
    x: number
    y: number
    width: number
    height: number
}

export function paddleControl(keypoints: Keypoints, viewport: Size): number | null {
    if (!(viewport.width > 0 && viewport.height > 0)) return null
    const wrist = keypoints.rightWrist
    const leftShoulder = keypoints.leftShoulder
    const rightShoulder = keypoints.rightShoulder
    if (!wrist || (!leftShoulder && !rightShoulder)) return null

    const shoulderCenter: Point = leftShoulder && rightShoulder
        ? { x: (leftShoulder.x + rightShoulder.x) / 2, y: (leftShoulder.y + rightShoulder.y) / 2 }
        : leftShoulder ?? rightShoulder!
    const shoulderWidth = leftShoulder && rightShoulder
        ? Math.hypot(rightShoulder.x - leftShoulder.x, rightShoulder.y - leftShoulder.y)
        : PADDLE.minBodyScale * viewport.height
    const bodyScale = Math.max(shoulderWidth, PADDLE.minBodyScale * viewport.height)
    const relativeY = (wrist.y - shoulderCenter.y) / bodyScale
    return Math.max(0, Math.min(1, (relativeY + PADDLE.reachAbove) / (PADDLE.reachAbove + PADDLE.reachBelow)))
}

export class Paddles {
    private readonly positions = [0.5, 0.5]
    private readonly tracked = [false, false]

    update(players: (Player | null)[], viewport: Size): void {
        for (let index = 0; index < this.positions.length; index++) {
            const player = players[index]
            this.tracked[index] = !!player?.visible
            if (!player?.visible) continue
            const control = paddleControl(player.keypoints, viewport)
            if (control !== null) this.positions[index] = control
        }
    }

    rect(index: 0 | 1, viewport: Size): PaddleBounds {
        const arenaTop = viewport.height * PADDLE.arenaMargin
        const arenaHeight = viewport.height * (1 - 2 * PADDLE.arenaMargin)
        const height = arenaHeight * PADDLE.height
        const width = viewport.height * PADDLE.width
        return {
            x: viewport.width * (index === 0 ? PADDLE.edgeInset : 1 - PADDLE.edgeInset),
            y: arenaTop + height / 2 + this.positions[index] * (arenaHeight - height),
            width,
            height,
        }
    }

    position(index: 0 | 1): number {
        return this.positions[index]
    }

    setPosition(index: 0 | 1, position: number): void {
        this.positions[index] = Math.max(0, Math.min(1, position))
        this.tracked[index] = true
    }

    positionForY(y: number, viewport: Size): number {
        const arenaTop = viewport.height * PADDLE.arenaMargin
        const arenaHeight = viewport.height * (1 - 2 * PADDLE.arenaMargin)
        const height = arenaHeight * PADDLE.height
        const usableHeight = arenaHeight - height
        if (!(usableHeight > 0)) return 0.5
        return Math.max(0, Math.min(1, (y - arenaTop - height / 2) / usableHeight))
    }

    reset(): void {
        this.positions.fill(0.5)
        this.tracked.fill(false)
    }

    isTracked(index: 0 | 1): boolean {
        return this.tracked[index]
    }
}