import { PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url'
import modelAssetPath from '../assets/models/pose_landmarker_lite.task?url'
import { TRACKING } from '../config'

export interface PoseFrame {
    poses: NormalizedLandmark[][]
    timestamp: number
    latency: number
}

export class PoseTracker {
    private readonly landmarker: PoseLandmarker
    private video: HTMLVideoElement | null = null
    private frameRequest = 0
    private lastTimestamp = 0

    private constructor(landmarker: PoseLandmarker) {
        this.landmarker = landmarker
    }

    static async create(): Promise<PoseTracker> {
        const load = (delegate: 'GPU' | 'CPU') =>
            PoseLandmarker.createFromOptions(
                { wasmLoaderPath, wasmBinaryPath },
                {
                    baseOptions: { modelAssetPath, delegate },
                    runningMode: 'VIDEO',
                    numPoses: TRACKING.maxPlayers,
                    minPoseDetectionConfidence: TRACKING.minDetectionConfidence,
                    minPosePresenceConfidence: TRACKING.minPresenceConfidence,
                    minTrackingConfidence: TRACKING.minTrackingConfidence,
                },
            )
        return new PoseTracker(await load('GPU').catch(() => load('CPU')))
    }

    /** Runs inference once per new video frame; the next frame is requested only after the current one completes. */
    start(video: HTMLVideoElement, onFrame: (frame: PoseFrame) => void, onError: (error: unknown) => void): void {
        this.stop()
        this.video = video

        const step = () => {
            if (this.video !== video) return
            try {
                const start = performance.now()
                const timestamp = Math.max(start, this.lastTimestamp + 1)
                this.lastTimestamp = timestamp
                const { landmarks } = this.landmarker.detectForVideo(video, timestamp)
                onFrame({ poses: landmarks, timestamp, latency: performance.now() - start })
            } catch (error) {
                this.stop()
                onError(error)
                return
            }
            this.frameRequest = video.requestVideoFrameCallback(step)
        }
        this.frameRequest = video.requestVideoFrameCallback(step)
    }

    stop(): void {
        this.video?.cancelVideoFrameCallback(this.frameRequest)
        this.video = null
    }

    close(): void {
        this.stop()
        this.landmarker.close()
    }
}
