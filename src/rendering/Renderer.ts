import * as THREE from 'three'
import { MARKERS, VFX } from '../config'
import type { BallState } from '../game/Game'
import type { MatchEvent } from '../game/Match'
import type { Size } from '../tracking/Camera'
import { KEYPOINT_NAMES, type Player } from '../tracking/PlayerTracker'

interface PlayerMarkers {
    material: THREE.ShaderMaterial
    meshes: THREE.Mesh[]
}

interface Shockwave {
    mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
    age: number
    active: boolean
}

function createAuraMaterial(color: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
        uniforms: {
            uColor: { value: new THREE.Color(color) },
            uTime: { value: 0 },
            uOpacity: { value: 1 },
            uIntensity: { value: 1 },
        },
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            varying vec2 vUv;
            uniform vec3 uColor;
            uniform float uTime;
            uniform float uOpacity;
            uniform float uIntensity;
            void main() {
                vec2 p = (vUv - 0.5) * 2.0;
                float radius = length(p);
                float angle = atan(p.y, p.x);
                float orbit = 0.56 + 0.045 * sin(angle * 3.0 - uTime * 2.4);
                float ring = exp(-pow((radius - orbit) * 13.0, 2.0));
                float inner = exp(-pow(radius * 4.0, 2.0)) * 0.45;
                float filaments = 0.62 + 0.38 * sin(angle * 7.0 + uTime * 3.0);
                float edge = 1.0 - smoothstep(0.68, 1.0, radius);
                float alpha = (ring * filaments + inner) * edge * uOpacity * uIntensity;
                gl_FragColor = vec4(uColor, alpha);
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    })
}

function createOrbMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
        uniforms: {
            uColor: { value: new THREE.Color(VFX.playerColors[0]) },
            uTime: { value: 0 },
            uIntensity: { value: 1 },
        },
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            varying vec2 vUv;
            uniform vec3 uColor;
            uniform float uTime;
            uniform float uIntensity;
            void main() {
                vec2 p = (vUv - 0.5) * 2.0;
                float radius = length(p);
                float angle = atan(p.y, p.x);
                float core = exp(-radius * 5.2);
                float rim = exp(-pow((radius - 0.74) * 16.0, 2.0));
                float bands = 0.72 + 0.28 * sin(angle * 5.0 + radius * 22.0 - uTime * 4.5);
                float alpha = (core * 0.95 + rim * bands * 0.8) * uIntensity;
                vec3 color = mix(uColor, vec3(0.82, 1.0, 1.0), core * 0.82);
                gl_FragColor = vec4(color, alpha);
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    })
}

function createPointsMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
        uniforms: { uIntensity: { value: 1 } },
        vertexShader: `
            attribute float aAlpha;
            attribute vec3 aColor;
            uniform float uIntensity;
            varying float vAlpha;
            varying vec3 vColor;
            void main() {
                vAlpha = aAlpha * uIntensity;
                vColor = aColor;
                gl_PointSize = 4.0 + 13.0 * aAlpha;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            varying float vAlpha;
            varying vec3 vColor;
            void main() {
                float edge = 1.0 - smoothstep(0.18, 0.5, length(gl_PointCoord - 0.5));
                gl_FragColor = vec4(vColor, edge * vAlpha);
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
    private readonly shockwaveGeometry = new THREE.RingGeometry(0.86, 1, 48)
    private readonly ballGlow: THREE.Mesh
    private readonly ballCore: THREE.Mesh
    private readonly ballGlowMaterial: THREE.ShaderMaterial
    private readonly ballCoreMaterial: THREE.MeshBasicMaterial
    private readonly trail: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
    private readonly trailGeometry = new THREE.BufferGeometry()
    private readonly trailMaterial: THREE.ShaderMaterial
    private readonly trailPositions = new Float32Array(VFX.trailPoints * 3)
    private readonly trailAlphas = new Float32Array(VFX.trailPoints)
    private readonly trailX = new Float32Array(VFX.trailPoints)
    private readonly trailY = new Float32Array(VFX.trailPoints)
    private readonly particlePoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
    private readonly particleGeometry = new THREE.BufferGeometry()
    private readonly particleMaterial: THREE.ShaderMaterial
    private readonly particlePositions = new Float32Array(VFX.particleCount * 3)
    private readonly particleColors = new Float32Array(VFX.particleCount * 3)
    private readonly particleAlphas = new Float32Array(VFX.particleCount)
    private readonly particleVelocityX = new Float32Array(VFX.particleCount)
    private readonly particleVelocityY = new Float32Array(VFX.particleCount)
    private readonly particleLife = new Float32Array(VFX.particleCount)
    private readonly particleLifetime = new Float32Array(VFX.particleCount)
    private readonly shockwaves: Shockwave[] = []
    private readonly markers: PlayerMarkers[]
    private readonly onResize = () => this.resize()
    private trailNext = 0
    private trailCount = 0
    private particleNext = 0
    private shockwaveNext = 0
    private readonly pulseRemaining = [0, 0]
    private elapsed = 0
    private debug = false
    readonly size: Size = { width: 0, height: 0 }

    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
        this.renderer.setClearColor(0x000000, 0)
        this.camera.position.z = 10

        this.ballGlowMaterial = createOrbMaterial()
        this.ballGlow = new THREE.Mesh(this.ballGeometry, this.ballGlowMaterial)
        this.ballGlow.visible = false
        this.ballGlow.position.z = 1
        this.scene.add(this.ballGlow)

        this.ballCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xcaffff, depthTest: false })
        this.ballCore = new THREE.Mesh(this.ballGeometry, this.ballCoreMaterial)
        this.ballCore.visible = false
        this.ballCore.position.z = 1.1
        this.scene.add(this.ballCore)

        const trailColors = new Float32Array(VFX.trailPoints * 3)
        for (let index = 0; index < VFX.trailPoints; index++) {
            trailColors.set([0.0, 0.9, 1.0], index * 3)
        }
        this.trailGeometry.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3).setUsage(THREE.DynamicDrawUsage))
        this.trailGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.trailAlphas, 1).setUsage(THREE.DynamicDrawUsage))
        this.trailGeometry.setAttribute('aColor', new THREE.BufferAttribute(trailColors, 3))
        this.trailMaterial = createPointsMaterial()
        this.trail = new THREE.Points(this.trailGeometry, this.trailMaterial)
        this.trail.visible = false
        this.trail.frustumCulled = false
        this.trail.position.z = 0.8
        this.scene.add(this.trail)

        this.particleGeometry.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3).setUsage(THREE.DynamicDrawUsage))
        this.particleGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.particleAlphas, 1).setUsage(THREE.DynamicDrawUsage))
        this.particleGeometry.setAttribute('aColor', new THREE.BufferAttribute(this.particleColors, 3).setUsage(THREE.DynamicDrawUsage))
        this.trailGeometry.setDrawRange(0, VFX.trailPoints)
        this.particleGeometry.setDrawRange(0, VFX.particleCount)
        this.particleMaterial = createPointsMaterial()
        this.particlePoints = new THREE.Points(this.particleGeometry, this.particleMaterial)
        this.particlePoints.frustumCulled = false
        this.particlePoints.position.z = 1.5
        this.scene.add(this.particlePoints)

        for (let index = 0; index < VFX.shockwaveCount; index++) {
            const material = new THREE.MeshBasicMaterial({
                color: VFX.playerColors[0],
                transparent: true,
                opacity: 0,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
            })
            const mesh = new THREE.Mesh(this.shockwaveGeometry, material)
            mesh.visible = false
            mesh.position.z = 0.7
            this.scene.add(mesh)
            this.shockwaves.push({ mesh, age: 0, active: false })
        }

        this.markers = MARKERS.playerColors.map((color) => {
            const material = createAuraMaterial(color)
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

        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, VFX.maxPixelRatio))
        this.renderer.setSize(this.size.width, this.size.height, false)

        this.camera.right = this.size.width
        this.camera.top = this.size.height
        this.camera.updateProjectionMatrix()
    }

    setDebug(enabled: boolean): void {
        this.debug = enabled
    }

    handle(events: MatchEvent[]): void {
        for (const event of events) {
            if (event.type !== 'hit') continue
            const color = VFX.playerColors[event.player]
            this.spawnBurst(event.position.x, event.position.y, color)
            this.spawnShockwave(event.position.x, event.position.y, color)
            this.pulseRemaining[event.player] = 0.24
        }
    }

    /** Renders players and effects; input positions are viewport pixels with y pointing down. */
    render(players: (Player | null)[], ball: BallState | null, deltaTime: number, rally: number): void {
        const dt = Number.isFinite(deltaTime) ? Math.max(0, Math.min(deltaTime, 0.1)) : 0
        this.elapsed += dt
        const intensity = 1 + Math.min(rally / VFX.maxRallyIntensity, 1) * 0.85
        this.pulseRemaining[0] = Math.max(0, this.pulseRemaining[0] - dt)
        this.pulseRemaining[1] = Math.max(0, this.pulseRemaining[1] - dt)

        for (let index = 0; index < this.markers.length; index++) {
            const { material, meshes } = this.markers[index]
            const player = players[index]
            material.uniforms.uTime.value = this.elapsed
            material.uniforms.uOpacity.value = player?.visible ? 1 : MARKERS.lostOpacity
            material.uniforms.uIntensity.value = intensity + (this.pulseRemaining[index] > 0 ? 0.35 : 0)

            for (let keypointIndex = 0; keypointIndex < KEYPOINT_NAMES.length; keypointIndex++) {
                const name = KEYPOINT_NAMES[keypointIndex]
                const mesh = meshes[keypointIndex]
                const point = player?.keypoints[name]
                const wrist = name.endsWith('Wrist')
                mesh.visible = !!point && (wrist || this.debug)
                if (!point) continue

                const radius = wrist ? MARKERS.wristRadius * 1.55 : MARKERS.shoulderRadius
                const pulse = this.pulseRemaining[index] > 0 && wrist ? 1.12 : 1
                mesh.position.set(point.x, this.size.height - point.y, 0.5)
                mesh.scale.setScalar(radius * this.size.height * pulse * (1 + Math.sin(this.elapsed * 5 + keypointIndex) * 0.045))
            }
        }

        if (ball) {
            this.pushTrail(ball.position.x, ball.position.y)
            const x = ball.position.x
            const y = this.size.height - ball.position.y
            this.ballGlow.visible = true
            this.ballCore.visible = true
            this.ballGlowMaterial.uniforms.uTime.value = this.elapsed
            this.ballGlowMaterial.uniforms.uIntensity.value = intensity
            this.ballGlow.position.set(x, y, 1)
            this.ballGlow.scale.setScalar(ball.radius * (2.4 + intensity * 0.45))
            this.ballCore.position.set(x, y, 1.1)
            this.ballCore.scale.setScalar(ball.radius * 0.66)
            this.trail.visible = this.trailCount > 1
        } else {
            this.ballGlow.visible = false
            this.ballCore.visible = false
            this.clearTrail()
        }

        this.trailMaterial.uniforms.uIntensity.value = intensity
        this.particleMaterial.uniforms.uIntensity.value = intensity
        this.updateTrail()
        this.updateParticles(dt)
        this.updateShockwaves(dt)
        this.renderer.render(this.scene, this.camera)
    }

    private pushTrail(x: number, y: number): void {
        this.trailX[this.trailNext] = x
        this.trailY[this.trailNext] = y
        this.trailNext = (this.trailNext + 1) % VFX.trailPoints
        this.trailCount = Math.min(this.trailCount + 1, VFX.trailPoints)
    }

    private clearTrail(): void {
        this.trailCount = 0
        this.trailNext = 0
        this.trail.visible = false
        this.trailAlphas.fill(0)
    }

    private updateTrail(): void {
        for (let index = 0; index < VFX.trailPoints; index++) {
            const positionIndex = index * 3
            if (index >= this.trailCount) {
                this.trailPositions[positionIndex + 2] = 0
                this.trailAlphas[index] = 0
                continue
            }
            const historyIndex = (this.trailNext - this.trailCount + index + VFX.trailPoints) % VFX.trailPoints
            this.trailPositions[positionIndex] = this.trailX[historyIndex]
            this.trailPositions[positionIndex + 1] = this.size.height - this.trailY[historyIndex]
            this.trailPositions[positionIndex + 2] = 0
            this.trailAlphas[index] = (index / this.trailCount) * 0.5
        }
        this.trailGeometry.attributes.position.needsUpdate = true
        this.trailGeometry.attributes.aAlpha.needsUpdate = true
    }

    private spawnBurst(x: number, y: number, colorValue: number): void {
        const color = new THREE.Color(colorValue)
        for (let count = 0; count < VFX.burstParticleCount; count++) {
            const index = this.particleNext
            this.particleNext = (this.particleNext + 1) % VFX.particleCount
            const angle = Math.random() * Math.PI * 2
            const speed = this.size.height * (0.18 + Math.random() * 0.36)
            const lifetime = 0.35 + Math.random() * 0.35
            const offset = index * 3
            this.particlePositions[offset] = x
            this.particlePositions[offset + 1] = this.size.height - y
            this.particlePositions[offset + 2] = 1.4
            this.particleColors[offset] = color.r
            this.particleColors[offset + 1] = color.g
            this.particleColors[offset + 2] = color.b
            this.particleVelocityX[index] = Math.cos(angle) * speed
            this.particleVelocityY[index] = Math.sin(angle) * speed
            this.particleLife[index] = lifetime
            this.particleLifetime[index] = lifetime
            this.particleAlphas[index] = 1
        }
    }

    private updateParticles(deltaTime: number): void {
        for (let index = 0; index < VFX.particleCount; index++) {
            const life = this.particleLife[index]
            if (life <= 0) {
                this.particleAlphas[index] = 0
                continue
            }
            const offset = index * 3
            this.particleLife[index] = Math.max(0, life - deltaTime)
            this.particlePositions[offset] += this.particleVelocityX[index] * deltaTime
            this.particlePositions[offset + 1] += this.particleVelocityY[index] * deltaTime
            this.particlePositions[offset + 2] = 1.4
            this.particleAlphas[index] = this.particleLife[index] / this.particleLifetime[index]
        }
        this.particleGeometry.attributes.position.needsUpdate = true
        this.particleGeometry.attributes.aAlpha.needsUpdate = true
        this.particleGeometry.attributes.aColor.needsUpdate = true
    }

    private spawnShockwave(x: number, y: number, color: number): void {
        const wave = this.shockwaves[this.shockwaveNext]
        this.shockwaveNext = (this.shockwaveNext + 1) % this.shockwaves.length
        wave.age = 0
        wave.active = true
        wave.mesh.visible = true
        wave.mesh.material.color.setHex(color)
        wave.mesh.material.opacity = 0.8
        wave.mesh.position.set(x, this.size.height - y, 0.7)
        wave.mesh.scale.setScalar(this.size.height * 0.025)
    }

    private updateShockwaves(deltaTime: number): void {
        for (const wave of this.shockwaves) {
            if (!wave.active) continue
            wave.age += deltaTime
            const progress = wave.age / 0.58
            if (progress >= 1) {
                wave.active = false
                wave.mesh.visible = false
                continue
            }
            wave.mesh.scale.setScalar(this.size.height * (0.025 + progress * 0.24))
            wave.mesh.material.opacity = (1 - progress) * 0.8
        }
    }

    dispose(): void {
        window.removeEventListener('resize', this.onResize)
        this.markerGeometry.dispose()
        this.ballGeometry.dispose()
        this.shockwaveGeometry.dispose()
        this.ballGlowMaterial.dispose()
        this.ballCoreMaterial.dispose()
        this.trailGeometry.dispose()
        this.trailMaterial.dispose()
        this.particleGeometry.dispose()
        this.particleMaterial.dispose()
        for (const wave of this.shockwaves) wave.mesh.material.dispose()
        this.markers.forEach(({ material }) => material.dispose())
        this.renderer.dispose()
    }
}
