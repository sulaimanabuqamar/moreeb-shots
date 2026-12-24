// The driver's number plate, typed in three fields and joined into the one line the app has always used ("DUBAI G 47213"),
// so the erase job reads it exactly as before. The names on the left are the ones the erase job knows.
export const PLACES: [value: string, label: string][] = [
  ["ABU DHABI", "Abu Dhabi"],
  ["DUBAI", "Dubai"],
  ["SHARJAH", "Sharjah"],
  ["AJMAN", "Ajman"],
  ["UAQ", "Umm Al Quwain"],
  ["RAK", "Ras Al Khaimah"],
  ["FUJAIRAH", "Fujairah"],
  ["KSA", "Saudi Arabia"],
  ["OMAN", "Oman"],
  ["QATAR", "Qatar"],
  ["KUWAIT", "Kuwait"],
  ["BAHRAIN", "Bahrain"],
  ["OTHER", "Other"],
];

/** Here the plate starts with a small number, not a letter: Abu Dhabi 16 47213. */
export const startsWithNumber = (place: string) => ["ABU DHABI", "SHARJAH", "KUWAIT"].includes(place);

/** Digits typed on an Arabic or Persian keyboard, as 0-9. */
const latinDigits = (s: string) => s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

export const cleanCode = (s: string) => latinDigits(s).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
export const cleanNumber = (s: string) => latinDigits(s).replace(/[^0-9]/g, "").slice(0, 6);

export function joinPlate(place: string, code: string, number: string) {
  return [place === "OTHER" ? "" : place, cleanCode(code), cleanNumber(number)].filter(Boolean).join(" ");
}
