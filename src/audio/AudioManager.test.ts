import { describe, expect, it, vi } from 'vitest'
import { AUDIO } from '../config'
import { AudioManager } from './AudioManager'

function audioContext() {
    const oscillator = {
        frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
    }
    const gain = {
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
    }
    const context = {
        state: 'running',
        currentTime: 0,
        destination: {},
        createOscillator: vi.fn(() => oscillator),
        createGain: vi.fn(() => gain),
    } as unknown as AudioContext
    return { context, oscillator }
}

describe('AudioManager', () => {
    it('synthesizes a fallback when a local sound asset is missing', async () => {
        const { context, oscillator } = audioContext()
        const fetchAsset = vi.fn(async () => null)
        const audio = new AudioManager({ contextFactory: () => context, fetchAsset, storage: null })

        await audio.play('impact')

        expect(fetchAsset).toHaveBeenCalledWith(`${AUDIO.assetsPath}impact.wav`)
        expect(context.createOscillator).toHaveBeenCalledOnce()
        expect(oscillator.start).toHaveBeenCalledOnce()
    })

    it('does not request or play sounds while muted and persists the toggle', async () => {
        const { context } = audioContext()
        const fetchAsset = vi.fn(async () => null)
        const storage = { getItem: vi.fn(() => null), setItem: vi.fn() }
        const audio = new AudioManager({ contextFactory: () => context, fetchAsset, storage })

        expect(audio.toggleMute()).toBe(true)
        await audio.play('serve')

        expect(storage.setItem).toHaveBeenCalledWith(AUDIO.mutedStorageKey, 'true')
        expect(fetchAsset).not.toHaveBeenCalled()
        expect(context.createOscillator).not.toHaveBeenCalled()
    })

    it('restores the saved mute setting and handles unavailable audio', async () => {
        const storage = { getItem: vi.fn(() => 'true'), setItem: vi.fn() }
        const audio = new AudioManager({ contextFactory: () => null, storage })

        expect(audio.isMuted).toBe(true)
        await expect(audio.play('victory')).resolves.toBeUndefined()
    })
})