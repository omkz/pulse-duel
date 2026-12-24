import * as THREE from 'three'
import { GAMEPLAY, MARKERS } from '../config'
import type { BallState } from '../game/Game'
import type { Point, Size } from '../tracking/Camera'
import { KEYPOINT_NAMES, type Player } from '../tracking/PlayerTracker'

interface PlayerMarkers {
    material: THREE.MeshBasicMaterial
    meshes: THREE.Mesh[]
}

function createGlowMaterial(color: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
        uniforms: { color: { value: new THREE.Color(color) } },
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            varying vec2 vUv;
            uniform vec3 color;
            void main() {
                float distanceFromCenter = distance(vUv, vec2(0.5)) * 2.0;
                float alpha = pow(max(0.0, 1.0 - distanceFromCenter), 2.5) * 0.8;
                gl_FragColor = vec4(color, alpha);
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    })
}

export class Renderer {
    private readonly canvas: HTMLCanvasElement
    private readonly renderer: THREE.WebGLRenderer
    private readonly scene = new THREE.Scene()
    private readonly camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 100)
    private readonly markerGeometry = new THREE.CircleGeometry(1, 32)
    private readonly ballGeometry = new THREE.CircleGeometry(1, 48)
    private readonly ballGlow: THREE.Mesh
    private readonly ballCore: THREE.Mesh
    private readonly ballGlowMaterial: THREE.ShaderMaterial
    private readonly ballCoreMaterial: THREE.MeshBasicMaterial
    private readonly cpuHandGlow: THREE.Mesh
    private readonly cpuHandCore: THREE.Mesh
    private readonly cpuHandGlowMaterial: THREE.ShaderMaterial
    private readonly cpuHandCoreMaterial: THREE.MeshBasicMaterial
    private readonly markers: PlayerMarkers[]
    private readonly onResize = () => this.resize()
    readonly size: Size = { width: 0, height: 0 }

    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
        this.renderer.setClearColor(0x000000, 0)
        this.camera.position.z = 10

        this.ballGlowMaterial = createGlowMaterial(0x31f5ff)
        this.ballGlow = new THREE.Mesh(this.ballGeometry, this.ballGlowMaterial)
        this.ballGlow.visible = false
        this.ballGlow.position.z = 1
        this.scene.add(this.ballGlow)

        this.ballCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xcaffff, depthTest: false })
        this.ballCore = new THREE.Mesh(this.ballGeometry, this.ballCoreMaterial)
        this.ballCore.visible = false
        this.ballCore.position.z = 1.1
        this.scene.add(this.ballCore)

        this.cpuHandGlowMaterial = createGlowMaterial(MARKERS.playerColors[1])
        this.cpuHandGlow = new THREE.Mesh(this.ballGeometry, this.cpuHandGlowMaterial)
        this.cpuHandGlow.visible = false
        this.cpuHandGlow.position.z = 1.2
        this.scene.add(this.cpuHandGlow)

        this.cpuHandCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xffd0d5, depthTest: false })
        this.cpuHandCore = new THREE.Mesh(this.ballGeometry, this.cpuHandCoreMaterial)
        this.cpuHandCore.visible = false
        this.cpuHandCore.position.z = 1.3
        this.scene.add(this.cpuHandCore)

        this.markers = MARKERS.playerColors.map((color) => {
            const material = new THREE.MeshBasicMaterial({ color, transparent: true })
            const meshes = KEYPOINT_NAMES.map(() => {
                const mesh = new THREE.Mesh(this.markerGeometry, material)
                mesh.visible = false
                this.scene.add(mesh)
                return mesh
            })
            return { material, meshes }
        })

        window.addEventListener('resize', this.onResize)
        this.resize()
    }

    private resize(): void {
        this.size.width = this.canvas.clientWidth
        this.size.height = this.canvas.clientHeight

        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        this.renderer.setSize(this.size.width, this.size.height, false)

        this.camera.right = this.size.width
        this.camera.top = this.size.height
        this.camera.updateProjectionMatrix()
    }

    /** Renders player markers and the ball; positions are viewport pixels with y pointing down. */
    render(players: (Player | null)[], ball: BallState | null, cpuHand: Point | null = null): void {
        this.markers.forEach(({ material, meshes }, index) => {
            const player = players[index]
            material.opacity = player?.visible ? 1 : MARKERS.lostOpacity

            KEYPOINT_NAMES.forEach((name, keypointIndex) => {
                const mesh = meshes[keypointIndex]
                const point = player?.keypoints[name]
                mesh.visible = !!point
                if (!point) return

                const radius = name.endsWith('Wrist') ? MARKERS.wristRadius : MARKERS.shoulderRadius
                mesh.position.set(point.x, this.size.height - point.y, 0)
                mesh.scale.setScalar(radius * this.size.height)
            })
        })

        this.ballGlow.visible = ball !== null
        this.ballCore.visible = ball !== null
        if (ball) {
            const x = ball.position.x
            const y = this.size.height - ball.position.y
            this.ballGlow.position.set(x, y, 1)
            this.ballGlow.scale.setScalar(ball.radius * 3.5)
            this.ballCore.position.set(x, y, 1.1)
            this.ballCore.scale.setScalar(ball.radius)
        }

        this.cpuHandGlow.visible = cpuHand !== null
        this.cpuHandCore.visible = cpuHand !== null
        if (cpuHand) {
            const x = cpuHand.x
            const y = this.size.height - cpuHand.y
            const radius = this.size.height * MARKERS.wristRadius
            this.cpuHandGlow.position.set(x, y, 1.2)
            this.cpuHandGlow.scale.setScalar(radius * 3)
            this.cpuHandCore.position.set(x, y, 1.3)
            this.cpuHandCore.scale.setScalar(Math.max(radius, this.size.height * GAMEPLAY.ballRadius))
        }

        this.renderer.render(this.scene, this.camera)
    }

    dispose(): void {
        window.removeEventListener('resize', this.onResize)
        this.markerGeometry.dispose()
        this.ballGeometry.dispose()
        this.ballGlowMaterial.dispose()
        this.ballCoreMaterial.dispose()
        this.cpuHandGlowMaterial.dispose()
        this.cpuHandCoreMaterial.dispose()
        this.markers.forEach(({ material }) => material.dispose())
        this.renderer.dispose()
    }
}
