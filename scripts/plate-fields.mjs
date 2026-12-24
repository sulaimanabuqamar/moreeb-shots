// Types a plate like "DUBAI G 47213" into the app's three fields (Plate from, Letter, Number), the way a driver does.
const PLACES = ["ABU DHABI", "DUBAI", "SHARJAH", "AJMAN", "UAQ", "RAK", "FUJAIRAH", "KSA", "OMAN", "QATAR", "KUWAIT", "BAHRAIN"];
export async function typePlate(page, plate) {
  const place = PLACES.find((x) => plate.startsWith(x + " ")) || "OTHER";
  const rest = (place === "OTHER" ? plate : plate.slice(place.length)).trim().split(/\s+/);
  await page.selectOption("#plate-place:visible", place);
  if (rest.length > 1) await page.fill("#plate-letter:visible", rest[0]);
  await page.fill("#plate-number:visible", rest[rest.length - 1]);
}
