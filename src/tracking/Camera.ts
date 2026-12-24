import { CAMERA } from '../config'

const ERROR_MESSAGES: Record<string, string> = {
    NotAllowedError: 'Camera access was denied. Allow camera access and reload the page.',
    SecurityError: 'Camera access is blocked by the browser security settings.',
    NotFoundError: 'No camera was found. Connect a webcam and reload the page.',
    NotReadableError: 'The camera is already in use by another application.',
    OverconstrainedError: 'The camera does not support the required settings.',
}

export interface Point {
    x: number
    y: number
}

export interface Size {
    width: number
    height: number
}

/** Maps normalized video coordinates to viewport pixels for a mirrored `object-fit: cover` video. */
export function videoToViewport(point: Point, video: Size, viewport: Size): Point {
    const scale = Math.max(viewport.width / video.width, viewport.height / video.height)
    const offsetX = (viewport.width - video.width * scale) / 2
    const offsetY = (viewport.height - video.height * scale) / 2
    return {
        x: viewport.width - (offsetX + point.x * video.width * scale),
        y: offsetY + point.y * video.height * scale,
    }
}

export function describeCameraError(error: unknown): string {
    if (error instanceof DOMException && error.name in ERROR_MESSAGES) {
        return ERROR_MESSAGES[error.name]
    }
    return error instanceof Error ? error.message : 'The camera could not be started.'
}

export class Camera {
    readonly video: HTMLVideoElement
    private stream: MediaStream | null = null
    private stopped = false

    constructor(video: HTMLVideoElement) {
        this.video = video
    }

    async start(onEnded: () => void): Promise<void> {
        if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error('This browser does not support camera access.')
        }

        const stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
                facingMode: 'user',
                width: { ideal: CAMERA.width },
                height: { ideal: CAMERA.height },
                frameRate: { ideal: CAMERA.frameRate },
            },
        })

        if (this.stopped) {
            stream.getTracks().forEach((track) => track.stop())
            return
        }

        this.stream = stream
        stream.getVideoTracks()[0]?.addEventListener('ended', onEnded, { once: true })
        this.video.srcObject = stream
        await this.video.play()
    }

    stop(): void {
        this.stopped = true
        this.stream?.getTracks().forEach((track) => track.stop())
        this.stream = null
        this.video.srcObject = null
    }
}
