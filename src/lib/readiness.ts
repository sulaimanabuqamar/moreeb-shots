// What the driver is told once the erase job has looked at their photos. Always the truth: when the job can't tell which car
// is the driver's, it erases nothing, and the driver gets the photo as it was taken (Rayan, 26 Dec 2026).
export function readyTitle(ready: number, held: number): string {
  if (ready > 0) return `${ready} ${ready === 1 ? "photo is" : "photos are"} ready`;
  if (held > 0) return "We couldn't find your car";
  return "Your photos are ready";
}

export function heldNote(ready: number, held: number): string {
  if (held <= 0) return "";
  return `We couldn't tell which car is yours in ${held} ${held === 1 ? "photo" : "photos"}, so you get ${held === 1 ? "it" : "them"} as taken, with every car still there.`;
}
