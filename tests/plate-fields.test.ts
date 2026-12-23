// Three plate fields, one line in the old format.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PLACES, cleanCode, cleanNumber, joinPlate } from "../src/lib/plate";

test("the fields join into the format the erase job already reads", () => {
  assert.equal(joinPlate("DUBAI", "g", "47213"), "DUBAI G 47213");
  assert.equal(joinPlate("ABU DHABI", "16", "47213"), "ABU DHABI 16 47213");
  assert.equal(joinPlate("SHARJAH", "3", "47213"), "SHARJAH 3 47213");
  assert.equal(joinPlate("SHARJAH", "", "47213"), "SHARJAH 47213");
  assert.equal(joinPlate("OTHER", "ab", "1234"), "AB 1234");
});
test("Arabic digits, spaces and dashes are read as 0-9", () => {
  assert.equal(cleanNumber("٤٧ ٢١٣"), "47213");
  assert.equal(cleanNumber("47-213 "), "47213");
  assert.equal(cleanCode(" aa "), "AA");
});
test("the seven emirates come first, Other last, and every plate fits the server's 20 characters", () => {
  assert.deepEqual(PLACES.slice(0, 7).map((p) => p[1]), ["Abu Dhabi", "Dubai", "Sharjah", "Ajman", "Umm Al Quwain", "Ras Al Khaimah", "Fujairah"]);
  assert.equal(PLACES.at(-1)![0], "OTHER");
  for (const [v] of PLACES) assert.ok(joinPlate(v, "ABC", "123456").length <= 20, v);
});
