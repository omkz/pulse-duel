import { AUDIO } from '../config'
import type { MatchEvent } from '../game/Match'

export type SoundName = 'serve' | 'impact' | 'miss' | 'countdown' | 'victory'

type AudioStorage = Pick<Storage, 'getItem' | 'setItem'>

export interface AudioManagerOptions {
    contextFactory?: () => AudioContext | null
    fetchAsset?: (url: string) => Promise<ArrayBuffer | null>
    storage?: AudioStorage | null
}

export class AudioManager {
    private readonly contextFactory: () => AudioContext | null
    private readonly fetchAsset: (url: string) => Promise<ArrayBuffer | null>
    private readonly storage: AudioStorage | null
    private readonly buffers = new Map<SoundName, Promise<AudioBuffer | null>>()
    private context: AudioContext | null = null
    private muted: boolean

    constructor(options: AudioManagerOptions = {}) {
        this.contextFactory = options.contextFactory ?? (() => {
            if (typeof AudioContext === 'undefined') return null
            return new AudioContext()
        })
        this.fetchAsset = options.fetchAsset ?? (async (url) => {
            const response = await fetch(url)
            return response.ok ? response.arrayBuffer() : null
        })
        this.storage = options.storage === undefined ? this.getStorage() : options.storage
        this.muted = this.readMuted()
    }

    get isMuted(): boolean {
        return this.muted
    }

    unlock(): void {
        const context = this.getContext()
        if (context?.state === 'suspended') void context.resume().catch(() => undefined)
    }

    toggleMute(): boolean {
        this.muted = !this.muted
        try {
            this.storage?.setItem(AUDIO.mutedStorageKey, String(this.muted))
        } catch {
            // Storage can be unavailable in private or restricted browsing contexts.
        }
        return this.muted
    }

    async handle(events: MatchEvent[]): Promise<void> {
        for (const event of events) {
            const sound = event.type === 'hit' ? 'impact'
                : event.type === 'gameOver' ? 'victory'
                    : event.type === 'countdown' ? 'countdown'
                        : event.type === 'miss' ? 'miss'
                            : 'serve'
            await this.play(sound)
        }
    }

    async play(sound: SoundName): Promise<void> {
        if (this.muted) return
        const context = this.getContext()
        if (!context || context.state === 'closed') return

        try {
            if (context.state === 'suspended') await context.resume()
            const buffer = await this.loadBuffer(sound, context)
            if (buffer) {
                const source = context.createBufferSource()
                const gain = context.createGain()
                source.buffer = buffer
                gain.gain.setValueAtTime(AUDIO.masterVolume, context.currentTime)
                source.connect(gain)
                gain.connect(context.destination)
                source.start()
            } else {
                this.playFallback(context, sound)
            }
        } catch {
            // Sound is optional; tracking and gameplay continue if audio is unavailable.
        }
    }

    dispose(): void {
        this.buffers.clear()
        if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => undefined)
        this.context = null
    }

    private getContext(): AudioContext | null {
        if (this.context) return this.context
        try {
            this.context = this.contextFactory()
        } catch {
            this.context = null
        }
        return this.context
    }

    private async loadBuffer(sound: SoundName, context: AudioContext): Promise<AudioBuffer | null> {
        let pending = this.buffers.get(sound)
        if (!pending) {
            pending = (async () => {
                try {
                    const data = await this.fetchAsset(`${AUDIO.assetsPath}${sound}.wav`)
                    return data ? await context.decodeAudioData(data) : null
                } catch {
                    return null
                }
            })()
            this.buffers.set(sound, pending)
        }
        return pending
    }

    private playFallback(context: AudioContext, sound: SoundName): void {
        const settings: Record<SoundName, [number, number, number]> = {
            serve: [420, 760, 0.18],
            impact: [880, 230, 0.12],
            miss: [280, 110, 0.34],
            countdown: [520, 680, 0.1],
            victory: [620, 1040, 0.42],
        }
        const [startFrequency, endFrequency, duration] = settings[sound]
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        const now = context.currentTime
        oscillator.type = 'sine'
        oscillator.frequency.setValueAtTime(startFrequency, now)
        oscillator.frequency.exponentialRampToValueAtTime(endFrequency, now + duration)
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.exponentialRampToValueAtTime(AUDIO.masterVolume, now + 0.015)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
        oscillator.connect(gain)
        gain.connect(context.destination)
        oscillator.start(now)
        oscillator.stop(now + duration + 0.01)
    }

    private readMuted(): boolean {
        try {
            return this.storage?.getItem(AUDIO.mutedStorageKey) === 'true'
        } catch {
            return false
        }
    }

    private getStorage(): AudioStorage | null {
        try {
            return typeof localStorage === 'undefined' ? null : localStorage
        } catch {
            return null
        }
    }
}