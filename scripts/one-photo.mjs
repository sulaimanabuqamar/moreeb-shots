// One or more photos through the live app and the real photo job, for one car (a team test): how long it takes and what the driver sees.
// Usage: PLATE="A 47" CAR="Blue Toy car" node scripts/one-photo.mjs docs/demo-assets/toys/t08.jpg [more photos]
// PLATE is typed as on the car form ("DUBAI G 47213"; without an emirate, as on the toy cars, it goes under Other). DRONE=1 sends
// them as drone photos, sorted by plate. The screens are saved in out/.
import { accept, book, bookingNow, close, driver, log, openJob, photographer, processed, send, sleep } from "./phones.mjs";

const files = process.argv.slice(2), [colour, ...model] = (process.env.CAR || "White Patrol").split(" "), plate = process.env.PLATE || "DUBAI G 47213";
if (!files.length) throw new Error("Give at least one photo.");
const D = await driver(), P = await photographer(), car = { colour, model: model.join(" "), plate };
const id = await book(D, { car });
if (process.env.DRONE) await P.btn(/^Add drone photos$/).waitFor(); // on the Jobs page, which is open
else {
  await accept(P, `${colour} ${car.model}`);
  await openJob(P, `${colour} ${car.model}`);
  await P.vis(".mono-code").waitFor();
}
const t0 = Date.now(), sent = await send(P, files);
log(`sent in ${((sent - t0) / 1000).toFixed(1)} s`);
try {
  await processed(D, id, process.env.DRONE ? 1 : files.length, 10);
} catch (e) {
  log(e.message);
}
const b = await bookingNow(D, id);
log(`${((Date.now() - sent) / 1000).toFixed(0)} s after sending: ${b.ready} shown, ${b.held} held because the car wasn't found, ${b.waiting} still waiting`);
await sleep(5000);
await D.shot("booking");
if (b.ready) {
  await D.btn(/^See my photos$/).click();
  await D.vis("article img").first().waitFor();
  await sleep(2000);
  await D.shot("photos");
}
await close();
