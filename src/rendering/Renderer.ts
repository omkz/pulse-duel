import * as THREE from 'three'

export class Renderer {
    private readonly canvas: HTMLCanvasElement
    private readonly renderer: THREE.WebGLRenderer
    private readonly scene = new THREE.Scene()
    private readonly camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 100)
    private readonly onResize = () => this.resize()

    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
        this.renderer.setClearColor(0x000000, 0)
        this.camera.position.z = 10

        window.addEventListener('resize', this.onResize)
        this.resize()
    }

    private resize(): void {
        const width = this.canvas.clientWidth
        const height = this.canvas.clientHeight

        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        this.renderer.setSize(width, height, false)

        this.camera.right = width
        this.camera.top = height
        this.camera.updateProjectionMatrix()

        this.renderer.render(this.scene, this.camera)
    }

    dispose(): void {
        window.removeEventListener('resize', this.onResize)
        this.renderer.dispose()
    }
}
