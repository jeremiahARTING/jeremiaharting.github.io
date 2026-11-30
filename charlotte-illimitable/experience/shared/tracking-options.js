// MindAR 1.2.5 uses millisecond timestamps; do not substitute Hz-scale values.
export const trackingPresets = {
  baseline: { filterMinCF: 0.001, filterBeta: 1000, warmupTolerance: 5, missTolerance: 5 },
  smooth: { filterMinCF: 0.0005, filterBeta: 100, warmupTolerance: 5, missTolerance: 5 },
};
export function trackingOptions(search = '') {
  const params = new URLSearchParams(search);
  const preset = params.get('tracking') === 'smooth' ? 'smooth' : 'baseline';
  const options = { ...trackingPresets[preset] };
  for (const [key, min, max] of [['filterMinCF', 0.00001, 0.01], ['filterBeta', 0, 10000]]) {
    const value = params.get(key);
    if (value !== null && value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max) options[key] = Number(value);
  }
  const requestedCamera = params.get('camera');
  const camera = ['720', '1080'].includes(requestedCamera) ? requestedCamera : 'auto';
  return { preset, camera, lossMode: params.get('loss') === 'hold' ? 'hold' : 'baseline', diagnostic: params.get('diagnostic') === '1', options };
}
