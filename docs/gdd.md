# Pulse Duel — Game Design Document

**Version 0.2 · MVP**

## 1. Overview

Pulse Duel is an augmented reality arcade game where players use their hands to deflect an energy ball toward their opponent. Each successful deflection increases the ball's speed, challenging players' reflexes and hand-eye coordination.

| Attribute | Description |
|---|---|
| Genre | AR Sports / Arcade |
| Platform | Desktop Web Browser |
| Players | 1–2 local players |
| Controller | Webcam |
| Match duration | 60 seconds |
| Connectivity | Offline |

## 2. Gameplay

1. Players stand in front of the webcam.
2. The game detects players and displays a mirrored camera feed.
3. A three-second countdown begins.
4. An energy ball launches toward a player.
5. Players use either hand to deflect the ball.
6. The ball travels toward the opponent at an increased speed.
7. A missed ball awards one point to the opponent.
8. A new rally begins at the initial speed.
9. The match ends after 60 seconds.

## 3. Game Mechanics

- **Deflection** — Hand contact automatically reflects the ball.
- **Trajectory** — The ball travels toward a random reachable position within the opponent's playing area.
- **Acceleration** — Each successful deflection increases ball speed up to a predefined maximum.
- **Tracking loss** — The match pauses when a player loses tracking and resumes after detection is restored.

## 4. Game Modes

| Mode | Description |
|---|---|
| Solo | One player against a computer-controlled opponent. |
| Local Versus | Two players standing side by side in front of a single webcam. |

## 5. Scoring & Win Conditions

- Each missed ball awards the opponent one point.
- The player with the highest score wins.
- Equal scores result in a draw.
- Players can immediately start a rematch.

## 6. Visual Direction

- Mirrored live camera feed.
- Cyan hand aura for Player 1.
- Red hand aura for Player 2.
- Glowing energy ball.
- Minimal HUD displaying scores and remaining time.

## 7. Success Criteria

- New players understand the game within five seconds.
- Players can complete a match without external assistance.
- At least 70% of playtesters voluntarily choose to play again.