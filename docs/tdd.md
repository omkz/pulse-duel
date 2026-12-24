# Pulse Duel — Technical Design Document

**Version 0.1 · MVP**

## 1. Technology Stack

| Component | Technology |
|---|---|
| Language | TypeScript (strict mode) |
| Build tool | Vite |
| Rendering | Three.js |
| Body tracking | MediaPipe Pose Landmarker |
| Camera | WebRTC getUserMedia API |
| UI | HTML & CSS |
| Testing | Vitest |
| IDE | WebStorm |

The application runs entirely in the browser without a backend, database, or internet dependency at runtime. All required models and assets are bundled locally.

## 2. System Architecture

```mermaid
flowchart TD
    A[Webcam] --> B[Pose Tracker]
    B --> C[Player Tracker]
    C --> D[Game Engine]
    E[CPU Controller] --> D
    D --> F[Physics Engine]
    F --> D
    D --> G[Three.js Renderer]
    D --> H[HUD]
    A --> I[Camera Background]
```

| Module | Responsibility |
|---|---|
| Camera | Capture webcam video |
| Pose Tracker | Detect body landmarks |
| Player Tracker | Maintain player identity and hand positions |
| Game Engine | Manage match state, timer and scoring |
| Physics Engine | Calculate ball movement and collisions |
| CPU Controller | Simulate an opponent in Solo mode |
| Renderer | Render energy ball and hand effects |
| HUD | Display scores, timer and match results |

## 3. Project Structure

```text
src/
├── game/
│   ├── Game.ts
│   ├── Ball.ts
│   ├── Player.ts
│   ├── Physics.ts
│   └── CpuController.ts
├── tracking/
│   ├── Camera.ts
│   ├── PoseTracker.ts
│   └── PlayerTracker.ts
├── rendering/
│   └── Renderer.ts
├── ui/
│   └── Hud.ts
├── config.ts
└── main.ts
```

## 4. Player Tracking

- Use MediaPipe Pose Landmarker Lite.
- Detect one player in Solo mode and two in Local Versus.
- Assign initial player identity using horizontal shoulder positions.
- Maintain identity using previous body positions.
- Track both wrists as hand collision points.
- Apply smoothing to reduce jitter.
- Mirror landmark coordinates consistently with the camera feed.
- Pause the match when tracking is lost beyond a short grace period.

## 5. Game Physics

Use a two-dimensional coordinate system for gameplay with Three.js rendering.

- Represent the ball and hand hitboxes as circles.
- Use swept collision detection to prevent missed collisions at high speeds.
- Redirect the ball toward a random reachable position within the opponent's area.
- Prevent repeated collisions with the same player until the opponent's turn.
- Reset the ball speed after each missed return.

### Initial Gameplay Parameters

| Parameter | Default |
|---|---:|
| Match duration | 60 seconds |
| Countdown | 3 seconds |
| Initial ball travel time | 1.5 seconds |
| Speed increase per hit | 8% |
| Minimum ball travel time | 0.6 seconds |
| Ball radius | 3% of screen height |
| Hand collision radius | 7% of screen height |
| Tracking loss grace period | 500 ms |
| Delay between rallies | 1 second |

All gameplay parameters must be configurable through `config.ts` for playtesting.

## 6. Game State

```mermaid
stateDiagram-v2
    [*] --> Menu
    Menu --> Calibration
    Calibration --> Countdown
    Countdown --> Playing
    Playing --> Paused: Tracking lost
    Paused --> Countdown: Tracking restored
    Playing --> GameOver: Time expired
    GameOver --> Calibration: Rematch
    GameOver --> Menu
```

Paused matches preserve scores and remaining time. Resuming starts a new rally without awarding a point.

## 7. CPU Opponent

- Use a virtual hand as the opponent.
- Follow the incoming ball with limited movement speed.
- Introduce reaction delay to simulate human limitations.
- Allow the CPU to miss naturally.
- Use the same collision and scoring rules as human players.

## 8. Performance Targets

| Metric | Target |
|---|---:|
| Rendering | 60 FPS |
| Minimum playable rendering | 30 FPS |
| Pose inference | ≥ 20 FPS |
| End-to-end input latency | < 100 ms |
| Camera resolution | 1280 × 720 |

Run pose inference independently from the rendering loop. Prefer a Web Worker where supported.

## 9. Testing

**Automated tests**

- Ball movement and acceleration.
- Collision detection.
- Scoring and timer.
- Game state transitions.
- Player identity assignment.

**Manual tests**

- Single and two-player detection.
- Different lighting conditions.
- Tracking loss and recovery.
- Camera permission handling.
- Offline operation.
- Performance on integrated graphics.

