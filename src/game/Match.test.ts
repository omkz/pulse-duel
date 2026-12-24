import { describe, expect, it } from 'vitest'
import { MATCH } from '../config'
import type { Point } from '../tracking/Camera'
import type { Keypoints, Player } from '../tracking/PlayerTracker'
import { Match, type MatchMode } from './Match'

const viewport = { width: 1000, height: 600 }

function player(id: 0 | 1, visible = true, wrist: Point | null = null): Player {
    const keypoints: Keypoints = {
        leftShoulder: null,
        rightShoulder: null,
        leftWrist: wrist,
        rightWrist: null,
    }
    return { id, keypoints, visible }
}

function activeMatch(mode: MatchMode = 'Local Versus'): Match {
    const match = new Match()
    match.start(mode)
    const players = mode === 'Solo' ? [player(0)] : [player(0), player(1)]
    match.update(0, players, viewport)
    for (let frame = 0; frame < 30; frame++) match.update(0.1, players, viewport)
    expect(match.state).toBe('Playing')
    match.update(0.01, players, viewport)
    return match
}

describe('Match', () => {
    it('only accepts mode selection from the menu', () => {
        const match = new Match()
        match.start('Solo')
        match.start('Local Versus')

        expect(match.state).toBe('Calibration')
        expect(match.mode).toBe('Solo')
        expect(match.cpu.player.id).toBe(1)
        expect(match.cpu.player.visible).toBe(true)
    })

    it('waits for the required players before starting a countdown', () => {
        const solo = new Match()
        solo.start('Solo')
        solo.update(0, [], viewport)
        expect(solo.state).toBe('Calibration')
        solo.update(0, [player(0)], viewport)
        expect(solo.state).toBe('Countdown')
        expect(solo.cpu.player.id).toBe(1)

        const versus = new Match()
        versus.start('Local Versus')
        versus.update(0, [player(0)], viewport)
        expect(versus.state).toBe('Calibration')
        versus.update(0, [player(0), player(1)], viewport)
        expect(versus.state).toBe('Countdown')
        expect(versus.cpuHand).toBeNull()
    })

    it('enters play after the three-second countdown', () => {
        const match = new Match()
        match.start('Solo')
        const players = [player(0)]
        match.update(0, players, viewport)

        for (let frame = 0; frame < 30; frame++) match.update(0.1, players, viewport)

        expect(match.countdownRemaining).toBe(0)
        expect(match.state).toBe('Playing')
        expect(match.cpuHand).not.toBeNull()
    })

    it('emits countdown values three, two, and one', () => {
        const match = new Match()
        match.start('Solo')
        const players = [player(0)]
        match.update(0, players, viewport)
        const countdowns = match.events.flatMap((event) => event.type === 'countdown' ? [event.value] : [])

        for (let frame = 0; frame < 30; frame++) {
            match.update(0.1, players, viewport)
            countdowns.push(...match.events.flatMap((event) => event.type === 'countdown' ? [event.value] : []))
        }

        expect(countdowns).toEqual([3, 2, 1])
    })

    it('forwards hit and miss events and emits game over once', () => {
        const match = activeMatch()
        const ball = match.game.ball!
        const receiver = match.game.receiver
        const wrists: Player[] = [player(0), player(1)]
        wrists[receiver] = player(receiver, true, { ...ball.position })
        match.update(0, wrists, viewport)
        expect(match.events.some((event) => event.type === 'hit')).toBe(true)

        const currentBall = match.game.ball!
        currentBall.position = { x: viewport.width + 10, y: viewport.height / 2 }
        currentBall.velocity = { x: 100, y: 0 }
        match.update(0.1, [player(0), player(1)], viewport)
        expect(match.events.some((event) => event.type === 'miss')).toBe(true)

        match.timeRemaining = 0.01
        match.update(0.1, [player(0), player(1)], viewport)
        expect(match.events.filter((event) => event.type === 'gameOver')).toHaveLength(1)
        match.update(0.1, [player(0), player(1)], viewport)
        expect(match.events).toEqual([])
    })

    it('awards the opponent once per miss', () => {
        const match = activeMatch()
        match.game.receiver = 0
        match.game.ball = {
            position: { x: viewport.width + 10, y: viewport.height / 2 },
            velocity: { x: 100, y: 0 },
            target: { x: viewport.width, y: viewport.height / 2 },
            radius: 18,
            travelTime: 1.5,
            elapsed: 0,
        }
        const players = [player(0), player(1)]

        match.update(0.1, players, viewport)
        expect(match.scores).toEqual([0, 1])
        match.update(0.1, players, viewport)
        expect(match.scores).toEqual([0, 1])
    })

    it('ends on time with a winner or a draw', () => {
        const winnerMatch = activeMatch()
        winnerMatch.scores[0] = 2
        winnerMatch.timeRemaining = 0.01
        winnerMatch.update(0.1, [player(0), player(1)], viewport)
        expect(winnerMatch.state).toBe('GameOver')
        expect(winnerMatch.winner).toBe(0)

        const drawMatch = activeMatch()
        drawMatch.timeRemaining = 0.01
        drawMatch.update(0.1, [player(0), player(1)], viewport)
        expect(drawMatch.state).toBe('GameOver')
        expect(drawMatch.winner).toBeNull()
    })

    it('pauses after tracking loss, freezes the match, and resumes with a fresh countdown', () => {
        const match = activeMatch()
        match.scores[1] = 1
        const present = [player(0), player(1)]
        match.update(0.01, present, viewport)
        const beforePauseTime = match.timeRemaining
        const beforePausePosition = { ...match.ball!.position }

        for (let frame = 0; frame < 6; frame++) match.update(0.1, [null, null], viewport)

        expect(match.state).toBe('Paused')
        const pausedTime = match.timeRemaining
        const pausedPosition = { ...match.ball!.position }
        match.update(0.1, [null, null], viewport)
        expect(match.timeRemaining).toBe(pausedTime)
        expect(match.ball?.position).toEqual(pausedPosition)
        expect(pausedTime).toBeLessThan(beforePauseTime)
        expect(pausedPosition).not.toEqual(beforePausePosition)

        match.update(0.1, present, viewport)
        expect(match.state).toBe('Countdown')
        expect(match.countdownRemaining).toBe(MATCH.countdown)
        expect(match.ball).toBeNull()
        expect(match.scores).toEqual([0, 1])
    })

    it('resets match data on rematch and returns to the menu on request', () => {
        const match = activeMatch()
        match.scores[0] = 2
        match.timeRemaining = 0.01
        match.update(0.1, [player(0), player(1)], viewport)
        expect(match.state).toBe('GameOver')

        match.rematch()
        expect(match.state).toBe('Calibration')
        expect(match.scores).toEqual([0, 0])
        expect(match.timeRemaining).toBe(MATCH.duration)
        expect(match.ball).toBeNull()

        match.mainMenu()
        expect(match.state).toBe('Menu')
        expect(match.mode).toBeNull()
        expect(match.scores).toEqual([0, 0])
    })
})