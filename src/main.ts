import './style.css'
import { Renderer } from './rendering/Renderer'
import { Camera, describeCameraError } from './tracking/Camera'

const video = document.querySelector<HTMLVideoElement>('#camera')!
const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const status = document.querySelector<HTMLElement>('#status')!

const camera = new Camera(video)
const renderer = new Renderer(canvas)
let disposed = false

function showError(message: string) {
    status.textContent = message
    status.hidden = false
}

function dispose() {
    if (disposed) return
    disposed = true
    camera.stop()
    renderer.dispose()
}

camera
    .start(() => showError('The camera was disconnected. Reconnect it and reload the page.'))
    .catch((error: unknown) => {
        if (!disposed) showError(describeCameraError(error))
    })

window.addEventListener('pagehide', dispose)
window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload()
})

import.meta.hot?.dispose(dispose)
