import './style.css'
import { Match } from './game/Match'
import { Renderer } from './rendering/Renderer'
import { Camera, describeCameraError, videoToViewport, type Point } from './tracking/Camera'
import { PlayerTracker, extractKeypoints } from './tracking/PlayerTracker'
import { PoseTracker, type PoseFrame } from './tracking/PoseTracker'
import { DebugOverlay } from './ui/DebugOverlay'
import { Hud } from './ui/Hud'

const video = document.querySelector<HTMLVideoElement>('#camera')!
const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const status = document.querySelector<HTMLElement>('#status')!

const camera = new Camera(video)
const renderer = new Renderer(canvas)
const match = new Match()
const playerTracker = new PlayerTracker()
const debug = new DebugOverlay(document.querySelector<HTMLElement>('#debug')!)
const hud = new Hud(
    document.querySelector<HTMLElement>('#hud')!,
    document.querySelector<HTMLElement>('#screen')!,
    {
        start: (mode) => match.start(mode),
        rematch: () => match.rematch(),
        mainMenu: () => match.mainMenu(),
    },
)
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
    match.update(deltaTime, players, renderer.size)
    renderer.render(players, match.ball, match.cpuHand)
    hud.render(match)
    debug.recordFrame(now, players)
    animationFrame = requestAnimationFrame(render)
}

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
    if (event.key.toLowerCase() === 'd' && !event.repeat) {
        const element = document.querySelector<HTMLElement>('#debug')!
        element.hidden = !element.hidden
    }
})

window.addEventListener('pagehide', dispose)
window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload()
})

import.meta.hot?.dispose(dispose)
