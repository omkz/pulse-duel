import './style.css'
import { PaddleGame, type PaddleMode } from './game/PaddleGame'
import { PaddleRenderer } from './rendering/PaddleRenderer'
import { Camera, describeCameraError, videoToViewport, type Point } from './tracking/Camera'
import { PlayerTracker, extractKeypoints } from './tracking/PlayerTracker'
import { PoseTracker, type PoseFrame } from './tracking/PoseTracker'
import { DebugOverlay } from './ui/DebugOverlay'

const video = document.querySelector<HTMLVideoElement>('#camera')!
const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const status = document.querySelector<HTMLElement>('#status')!
const menu = document.querySelector<HTMLElement>('#paddle-menu')!
const scoreboard = document.querySelector<HTMLElement>('#paddle-score')!
const scoreP1 = document.querySelector<HTMLElement>('#paddle-score-p1')!
const scoreP2 = document.querySelector<HTMLElement>('#paddle-score-p2')!
const scoreP2Label = document.querySelector<HTMLElement>('#paddle-score-p2-label')!

const camera = new Camera(video)
const game = new PaddleGame()
const renderer = new PaddleRenderer(canvas, game.paddles)
const playerTracker = new PlayerTracker()
const debug = new DebugOverlay(document.querySelector<HTMLElement>('#debug')!)
let poseTracker: PoseTracker | null = null
let animationFrame = 0
let disposed = false
let previousFrameTime: number | null = null

function showError(message: string) {
    status.textContent = message
    status.hidden = false
}

function onPoseFrame({ poses, timestamp, latency }: PoseFrame) {
    const source = { width: video.videoWidth, height: video.videoHeight }
    const project = (point: Point) => videoToViewport(point, source, renderer.size)
    playerTracker.update(poses.map((landmarks) => extractKeypoints(landmarks, project)), timestamp)
    debug.recordInference(latency)
}

function onCameraEnded() {
    poseTracker?.stop()
    showError('The camera was disconnected. Reconnect it and reload the page.')
}

function onTrackingError(error: unknown) {
    console.error(error)
    showError('Pose tracking stopped unexpectedly. Reload the page.')
}

function render(now: number) {
    const players = playerTracker.players(now)
    const deltaTime = previousFrameTime === null ? 0 : (now - previousFrameTime) / 1000
    previousFrameTime = now
    game.update(deltaTime, players, renderer.size)
    const renderPlayers = game.mode === 'Solo' ? [players[0] ?? null, null] : players
    renderer.render(renderPlayers, game.ball)
    scoreP1.textContent = String(game.scores[0])
    scoreP2.textContent = String(game.scores[1])
    scoreP2Label.textContent = game.mode === 'Solo' ? 'CPU' : 'P2'
    debug.recordFrame(now, players)
    animationFrame = requestAnimationFrame(render)
}

function startMatch(mode: PaddleMode): void {
    game.start(mode)
    previousFrameTime = null
    menu.hidden = true
    scoreboard.hidden = false
}

function returnToMenu(): void {
    game.stop()
    previousFrameTime = null
    scoreboard.hidden = true
    menu.hidden = false
}

document.querySelector<HTMLButtonElement>('#start-solo')!.addEventListener('click', () => startMatch('Solo'))
document.querySelector<HTMLButtonElement>('#start-versus')!.addEventListener('click', () => startMatch('Versus'))
document.querySelector<HTMLButtonElement>('#return-menu')!.addEventListener('click', returnToMenu)

async function start() {
    try {
        await camera.start(onCameraEnded)
    } catch (error) {
        if (!disposed) showError(describeCameraError(error))
        return
    }

    try {
        const tracker = await PoseTracker.create()
        if (disposed) {
            tracker.close()
            return
        }
        poseTracker = tracker
        tracker.start(video, onPoseFrame, onTrackingError)
    } catch (error) {
        console.error(error)
        if (!disposed) showError('Pose tracking could not be started.')
    }
}

function dispose() {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(animationFrame)
    poseTracker?.close()
    camera.stop()
    renderer.dispose()
}

animationFrame = requestAnimationFrame(render)
void start()

window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !scoreboard.hidden) {
        returnToMenu()
        return
    }
    if (!menu.hidden && event.key === '1' && !event.repeat) startMatch('Solo')
    if (!menu.hidden && event.key === '2' && !event.repeat) startMatch('Versus')
    if (event.key.toLowerCase() === 'd' && !event.repeat) {
        const element = document.querySelector<HTMLElement>('#debug')!
        element.hidden = !element.hidden
        renderer.setDebug(!element.hidden)
    }
})

window.addEventListener('pagehide', dispose)
window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload()
})

import.meta.hot?.dispose(dispose)
