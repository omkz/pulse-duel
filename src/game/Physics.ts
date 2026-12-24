import type { Point } from '../tracking/Camera'

/** Returns the first contact time along the relative motion, in the range [0, 1]. */
export function sweptCircleHit(start: Point, motion: Point, center: Point, radius: number): number | null {
    const offsetX = start.x - center.x
    const offsetY = start.y - center.y
    const distanceSquared = offsetX * offsetX + offsetY * offsetY
    const radiusSquared = radius * radius
    if (distanceSquared <= radiusSquared) return 0

    const motionSquared = motion.x * motion.x + motion.y * motion.y
    if (motionSquared === 0) return null

    const projection = offsetX * motion.x + offsetY * motion.y
    const discriminant = projection * projection - motionSquared * (distanceSquared - radiusSquared)
    if (discriminant < 0) return null

    const time = (-projection - Math.sqrt(discriminant)) / motionSquared
    return time >= 0 && time <= 1 ? time : null
}