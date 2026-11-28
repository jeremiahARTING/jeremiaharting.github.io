/* No HTTP 301/308 or service worker: resolve the current configuration each visit. */
async function resolveArtwork() {
  const status = document.getElementById('status');
  try {
    const response = await fetch('/artworks.json', {cache: 'no-store'});
    if (!response.ok) throw new Error('Configuration unavailable');
    const config = await response.json();
    const id = location.pathname.split('/').filter(Boolean)[0];
    const artwork = config.artworks.find(item => item.id === id);
    if (!artwork) throw new Error('Artwork unavailable');
    document.getElementById('name').textContent = artwork.name;
    if (!artwork.enabled || !artwork.destination) {
      status.textContent = artwork.message || 'This experience is temporarily unavailable. Please visit again soon.';
      return;
    }
    const destination = new URL(artwork.destination);
    const hostedExperience = destination.pathname === '/'+id+'/experience/' && !destination.search && !destination.hash;
    if (destination.protocol !== 'https:' || destination.username || destination.password || (destination.origin === location.origin && !hostedExperience)) throw new Error('Invalid destination');
    const link = document.getElementById('open');
    link.href = destination.href;
    link.hidden = false;
    status.textContent = 'Opening the experience… If it does not open, use the link below.';
    if (new URLSearchParams(location.search).get('preview') !== '1') location.replace(destination.href);
    else status.textContent = 'Preview: automatic opening is paused. Use the link below to visit the current experience.';
  } catch {
    status.textContent = 'This experience is temporarily unavailable. Please visit again soon.';
  }
}
resolveArtwork();
