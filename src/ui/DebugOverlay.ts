import type { Player } from '../tracking/PlayerTracker'

const UPDATE_INTERVAL_MS = 500

export class DebugOverlay {
    private readonly element: HTMLElement
    private frames = 0
    private inferences = 0
    private latencyTotal = 0
    private windowStart = performance.now()

    constructor(element: HTMLElement) {
        this.element = element
    }

    recordInference(latency: number): void {
        this.inferences++
        this.latencyTotal += latency
    }

    recordFrame(now: number, players: (Player | null)[]): void {
        this.frames++
        const elapsed = now - this.windowStart
        if (elapsed < UPDATE_INTERVAL_MS) return

        const renderFps = (this.frames * 1000) / elapsed
        const poseFps = (this.inferences * 1000) / elapsed
        const latency = this.inferences ? this.latencyTotal / this.inferences : 0
        const status = players
            .map((player, index) => `P${index + 1} ${player ? (player.visible ? 'tracked' : 'lost') : '-'}`)
            .join('  ')

        this.element.textContent = [
            `Render ${renderFps.toFixed(0)} FPS`,
            `Pose   ${poseFps.toFixed(0)} FPS  ${latency.toFixed(1)} ms`,
            status,
        ].join('\n')

        this.frames = 0
        this.inferences = 0
        this.latencyTotal = 0
        this.windowStart = now
    }
}
