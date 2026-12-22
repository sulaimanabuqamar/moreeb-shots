// What the driver is told once the erase job has looked at their photos. Always the truth: a photo where the job
// couldn't find the driver's car is never shown, and the driver is told how many that was.
export function readyTitle(ready: number, held: number): string {
  if (ready > 0) return `${ready} ${ready === 1 ? "photo is" : "photos are"} ready`;
  if (held > 0) return "We couldn't find your car";
  return "Your photos are ready";
}

export function heldNote(ready: number, held: number): string {
  if (held <= 0) return "";
  const n = `${held} ${held === 1 ? "photo" : "photos"}`;
  if (ready > 0) return `We couldn't find your car in ${n}, so ${held === 1 ? "it isn't" : "they aren't"} shown.`;
  return `We couldn't find your car in ${n}, so none are shown. Ask the photographer for another shot with your number plate in view.`;
}
