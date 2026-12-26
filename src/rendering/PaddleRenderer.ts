import * as THREE from 'three'
import { PADDLE } from '../config'
import { Paddles } from '../game/Paddles'
import type { PaddleBall } from '../game/PaddleGame'
import type { Size } from '../tracking/Camera'
import { KEYPOINT_NAMES, type Player } from '../tracking/PlayerTracker'

export class PaddleRenderer {
    readonly size: Size = { width: 0, height: 0 }

    private readonly renderer: THREE.WebGLRenderer
    private readonly scene = new THREE.Scene()
    private readonly camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 100)
    private readonly paddleGeometry = new THREE.PlaneGeometry(1, 1)
    private readonly markerGeometry = new THREE.CircleGeometry(1, 12)
    private readonly ballGeometry = new THREE.CircleGeometry(1, 24)
    private readonly paddleMaterials = PADDLE.playerColors.map((color) => new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
    }))
    private readonly markerMaterials = PADDLE.playerColors.map((color) => new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
    }))
    private readonly paddleMeshes = this.paddleMaterials.map((material) => new THREE.Mesh(this.paddleGeometry, material))
    private readonly ballMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff })
    private readonly ballMesh = new THREE.Mesh(this.ballGeometry, this.ballMaterial)
    private readonly boundaryMaterial = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
    })
    private readonly boundaryMeshes = [
        new THREE.Mesh(this.paddleGeometry, this.boundaryMaterial),
        new THREE.Mesh(this.paddleGeometry, this.boundaryMaterial),
    ]
    private readonly markerMeshes = this.markerMaterials.map((material) => KEYPOINT_NAMES.map(() => {
        const mesh = new THREE.Mesh(this.markerGeometry, material)
        mesh.visible = false
        return mesh
    }))
    private readonly paddles: Paddles
    private debug = false
    private readonly onResize = () => this.resize()

    constructor(canvas: HTMLCanvasElement, paddles: Paddles) {
        this.paddles = paddles
        this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
        this.renderer.setClearColor(0x000000, 0)
        this.camera.position.z = 10
        this.scene.add(...this.boundaryMeshes, ...this.paddleMeshes, this.ballMesh)
        this.markerMeshes.forEach((meshes) => this.scene.add(...meshes))
        window.addEventListener('resize', this.onResize)
        this.resize()
    }

    setDebug(enabled: boolean): void {
        this.debug = enabled
    }

    render(players: (Player | null)[], ball: PaddleBall | null): void {
        const arenaTop = this.size.height * PADDLE.arenaMargin
        const arenaBottom = this.size.height * (1 - PADDLE.arenaMargin)
        this.boundaryMeshes[0].position.set(this.size.width / 2, this.size.height - arenaTop, 0)
        this.boundaryMeshes[1].position.set(this.size.width / 2, this.size.height - arenaBottom, 0)
        this.boundaryMeshes.forEach((mesh) => mesh.scale.set(this.size.width, 1, 1))

        this.ballMesh.visible = !!ball
        if (ball) {
            this.ballMesh.position.set(ball.x, this.size.height - ball.y, 3)
            this.ballMesh.scale.setScalar(ball.radius)
        }

        for (let index = 0; index < this.paddleMeshes.length; index++) {
            const playerIndex = index as 0 | 1
            const bounds = this.paddles.rect(playerIndex, this.size)
            const paddle = this.paddleMeshes[index]
            paddle.position.set(bounds.x, this.size.height - bounds.y, 1)
            paddle.scale.set(bounds.width, bounds.height, 1)
            this.paddleMaterials[index].opacity = this.paddles.isTracked(playerIndex) ? 1 : 0.24

            const player = players[index]
            const meshes = this.markerMeshes[index]
            for (let keypointIndex = 0; keypointIndex < KEYPOINT_NAMES.length; keypointIndex++) {
                const name = KEYPOINT_NAMES[keypointIndex]
                const point = player?.keypoints[name]
                const marker = meshes[keypointIndex]
                marker.visible = this.debug && !!point
                if (!point) continue
                const radius = name.endsWith('Wrist') ? 0.014 : 0.009
                marker.position.set(point.x, this.size.height - point.y, 2)
                marker.scale.setScalar(this.size.height * radius)
            }
        }
        this.renderer.render(this.scene, this.camera)
    }

    dispose(): void {
        window.removeEventListener('resize', this.onResize)
        this.paddleGeometry.dispose()
        this.markerGeometry.dispose()
        this.ballGeometry.dispose()
        this.paddleMaterials.forEach((material) => material.dispose())
        this.markerMaterials.forEach((material) => material.dispose())
        this.ballMaterial.dispose()
        this.boundaryMaterial.dispose()
        this.renderer.dispose()
    }

    private resize(): void {
        this.size.width = window.innerWidth
        this.size.height = window.innerHeight
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
        this.renderer.setSize(this.size.width, this.size.height, false)
        this.camera.right = this.size.width
        this.camera.top = this.size.height
        this.camera.updateProjectionMatrix()
    }
}