export function withCameraResolution(MindARThree, preset) {
  if (preset === 'auto') return MindARThree;
  const shortSide = Number(preset);
  return class extends MindARThree {
    // MindAR 1.2.5 reads video dimensions immediately after this hook.
    async _startVideo() {
      const video = document.createElement('video');
      this.video = video;
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      Object.assign(video.style, { position: 'absolute', top: '0', left: '0', zIndex: '-2' });
      this.container.append(video);
      // Match the baseline's 4:3 framing and let the browser negotiate.
      video.srcObject = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'environment', width: { ideal: shortSide * 4 / 3 }, height: { ideal: shortSide } },
      });
      await video.play();
      video.width = video.videoWidth;
      video.height = video.videoHeight;
    }
  };
}

// MindAR's stop() assumes startup completed. Handle partial failures too.
export function stopCameraSession(mindar) {
  mindar.renderer?.setAnimationLoop(null);
  mindar.controller?.stopProcessVideo();
  mindar.video?.srcObject?.getTracks().forEach(track => track.stop());
  mindar.video?.remove();
  for (const anchor of mindar.anchors || []) anchor.group.visible = false;
}

export function cameraErrorMessage(error) {
  if (!window.isSecureContext) return 'Camera access needs localhost or HTTPS. For Android USB testing, use Chrome port forwarding and open localhost:8080 on your phone.';
  if (error?.name === 'NotAllowedError') return 'Camera permission was denied. Allow camera access in browser site settings, then try again.';
  if (error?.name === 'NotFoundError') return 'No camera was found. Connect a camera or use the preview.';
  return 'The camera or tracking engine could not start. Check camera permissions, close other camera apps, and try again. ' + (error?.message || '');
}
