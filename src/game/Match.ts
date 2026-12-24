import { GAMEPLAY, MATCH } from '../config'
import type { Size } from '../tracking/Camera'
import type { Player } from '../tracking/PlayerTracker'
import { CpuController } from './CpuController'
import { Game, type GameEvent } from './Game'

export type MatchMode = 'Solo' | 'Local Versus'
export type MatchState = 'Menu' | 'Calibration' | 'Countdown' | 'Playing' | 'Paused' | 'GameOver'
export type PlayerIndex = 0 | 1
export type MatchEvent = GameEvent | { type: 'countdown'; value: number } | { type: 'gameOver'; winner: PlayerIndex | null }

export class Match {
    state: MatchState = 'Menu'
    mode: MatchMode | null = null
    scores: [number, number] = [0, 0]
    timeRemaining: number = MATCH.duration
    countdownRemaining: number = MATCH.countdown
    game: Game = new Game()
    readonly cpu = new CpuController()
    events: MatchEvent[] = []

    private trackingLossTime = 0
    private hasPlayed = false

    get ball() {
        return this.game.ball
    }

    get rally(): number {
        return this.game.hits
    }

    get cpuHand() {
        return this.mode === 'Solo' && (this.state === 'Playing' || this.state === 'Paused')
            ? this.cpu.hand
            : null
    }

    get winner(): PlayerIndex | null {
        if (this.state !== 'GameOver' || this.scores[0] === this.scores[1]) return null
        return this.scores[0] > this.scores[1] ? 0 : 1
    }

    start(mode: MatchMode): void {
        if (this.state !== 'Menu') return
        this.resetMatch(mode)
    }

    rematch(): void {
        if (this.mode) this.resetMatch(this.mode)
    }

    mainMenu(): void {
        this.mode = null
        this.state = 'Menu'
        this.scores = [0, 0]
        this.timeRemaining = MATCH.duration
        this.countdownRemaining = MATCH.countdown
        this.trackingLossTime = 0
        this.hasPlayed = false
        this.game = new Game()
        this.cpu.reset()
    }

    update(deltaTime: number, players: (Player | null)[], viewport: Size): void {
        this.events = []
        const dt = Number.isFinite(deltaTime)
            ? Math.max(0, Math.min(deltaTime, GAMEPLAY.maxFrameTime))
            : 0

        if (this.state === 'Menu' || this.state === 'GameOver') return

        const detected = this.hasRequiredPlayers(players)
        if (this.state === 'Calibration') {
            if (detected) this.beginCountdown()
            return
        }

        if (this.state === 'Paused') {
            if (detected) this.beginCountdown()
            return
        }

        if (this.state === 'Countdown') {
            if (!detected) {
                this.trackingLossTime += dt
                if (this.trackingLossTime > MATCH.trackingLossTimeout) {
                    this.state = this.hasPlayed ? 'Paused' : 'Calibration'
                    this.countdownRemaining = MATCH.countdown
                    this.trackingLossTime = 0
                    this.game.resetRally()
                }
                return
            }
            this.trackingLossTime = 0
            const previousCountdown = Math.ceil(this.countdownRemaining)
            this.countdownRemaining = Math.max(0, this.countdownRemaining - dt)
            const currentCountdown = Math.ceil(this.countdownRemaining)
            if (currentCountdown > 0 && currentCountdown !== previousCountdown) {
                this.events.push({ type: 'countdown', value: currentCountdown })
            }
            if (this.countdownRemaining <= 1e-9) {
                this.countdownRemaining = 0
                this.state = 'Playing'
                this.hasPlayed = true
            }
            return
        }

        if (!detected) {
            this.trackingLossTime += dt
            if (this.trackingLossTime > MATCH.trackingLossTimeout) {
                this.state = 'Paused'
                this.trackingLossTime = 0
                return
            }
        } else {
            this.trackingLossTime = 0
        }

        if (this.mode === 'Solo') this.cpu.update(dt, this.game.ball, this.game.receiver, viewport)
        const missed = this.game.update(dt, this.playersForGame(players), viewport)
        this.events.push(...this.game.events)
        if (missed) {
            this.scores[1 - this.game.receiver]++
            this.cpu.reset()
        }
        this.timeRemaining = Math.max(0, this.timeRemaining - dt)
        if (this.timeRemaining <= 1e-9) {
            this.timeRemaining = 0
            this.state = 'GameOver'
            this.game.resetRally()
            this.cpu.reset()
            this.events.push({ type: 'gameOver', winner: this.winner })
        }
    }

    private resetMatch(mode: MatchMode): void {
        this.mode = mode
        this.state = 'Calibration'
        this.scores = [0, 0]
        this.timeRemaining = MATCH.duration
        this.countdownRemaining = MATCH.countdown
        this.trackingLossTime = 0
        this.hasPlayed = false
        this.game = new Game()
        this.cpu.reset()
    }

    private beginCountdown(): void {
        this.state = 'Countdown'
        this.countdownRemaining = MATCH.countdown
        this.events.push({ type: 'countdown', value: Math.ceil(MATCH.countdown) })
        this.trackingLossTime = 0
        this.game.resetRally()
        this.cpu.reset()
    }

    private hasRequiredPlayers(players: (Player | null)[]): boolean {
        if (!players[0]?.visible) return false
        return this.mode === 'Solo' || (this.mode === 'Local Versus' && Boolean(players[1]?.visible))
    }

    private playersForGame(players: (Player | null)[]): (Player | null)[] {
        return this.mode === 'Solo'
            ? [players[0] ?? null, this.cpu.player]
            : [players[0] ?? null, players[1] ?? null]
    }
}