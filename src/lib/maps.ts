// Browser only. Directions by car: Apple Maps on Apple devices, Google Maps elsewhere.
// Both are given the pin on the road, so nothing leads into the sand.
export function mapsLink([lat, lon]: [number, number]) {
  return /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=d` : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
}
