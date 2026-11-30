// Wall time avoids accumulated drift and keeps phase while the target is hidden.
export function frameAt(elapsedMilliseconds, fps = 5, count = 2, startFrame = 0) {
  return (Math.floor(Math.max(0, elapsedMilliseconds) * fps / 1000) + startFrame) % count;
}
