const start = document.querySelector('#start');
const progress = document.querySelector('#download');
const percentage = document.querySelector('#percentage');
const instruction = document.querySelector('#visitor-message');
const welcome = document.querySelector('#launch');
let downloadReady = false;
let artworkReady = false;
let failed = false;

function offerStart() {
  const ready = artworkReady && downloadReady && !failed;
  start.hidden = !ready;
  start.disabled = !ready;
}

export function downloadProgress(received, total, complete = false) {
  const percent = complete ? 100 : Math.min(99, Math.floor(received / total * 100));
  progress.value = percent;
  percentage.textContent = percent + '%';
  if (complete) {
    downloadReady = true;
    offerStart();
  }
}

export function sceneReady() {
  artworkReady = true;
  offerStart();
}

const messages = {
  loading: 'Bringing Fiery to life…',
  camera: 'Opening the camera…',
  'slow-camera': 'Still opening the camera. Check that camera access is allowed.',
  scan: 'Point your camera at the artwork',
  tracked: '',
  lost: 'Point your camera back at the artwork',
};

export function showVisitorState(state) {
  if (failed || document.body.dataset.state === state) return;
  document.body.dataset.state = state;
  welcome.inert = state === 'tracked' || state === 'lost';
  instruction.textContent = messages[state];
}

export function visitorError(error, camera) {
  if (failed) return;
  failed = true;
  document.body.dataset.state = 'error';
  start.hidden = true;
  start.disabled = true;
  const reason = String(error?.message || error || '');
  instruction.textContent = /denied|permission|NotAllowed/i.test(reason)
    ? 'Camera access is off. Allow access in your browser settings, then try again.'
    : /transparency/i.test(reason)
      ? 'This browser couldn’t play the animation. Try opening Fiery in another browser.'
      : camera
        ? 'The camera couldn’t start. Check that it’s available, then try again.'
        : 'Fiery couldn’t load. Check your connection, then try again.';
  document.querySelector('#try-again').hidden = false;
}

document.querySelector('#try-again').onclick = () => location.reload();
window.addEventListener('error', event => {
  if (event.error || event.target?.tagName === 'SCRIPT') visitorError(event.error, false);
}, true);
