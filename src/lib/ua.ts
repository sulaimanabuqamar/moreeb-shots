// Device, system and browser from a user-agent string. Shared by the browser and the server. No IP address is used.
export type Device = {
  deviceType: "mobile" | "tablet" | "desktop";
  os: string;
  osVersion: string;
  browser: string;
  browserVersion: string;
};

export function parseUA(ua: string, touchPoints = 0): Device {
  let deviceType: Device["deviceType"] = "desktop";
  let os = "Other";
  let osVersion = "";
  let m: RegExpMatchArray | null;
  if ((m = ua.match(/(?:iPhone|iPad|iPod).*? OS (\d+)[_.](\d+)/))) {
    os = "iOS";
    osVersion = `${m[1]}.${m[2]}`;
    deviceType = /iPad/.test(ua) ? "tablet" : "mobile";
  } else if ((m = ua.match(/Android (\d+(?:\.\d+)?)/))) {
    os = "Android";
    osVersion = m[1];
    deviceType = /Mobile/.test(ua) ? "mobile" : "tablet";
  } else if ((m = ua.match(/Mac OS X (\d+)[_.](\d+)/))) {
    // iPads since iPadOS 13 say they are Macs; a Mac has no touch screen.
    if (touchPoints > 1) {
      os = "iPadOS";
      deviceType = "tablet";
    } else {
      os = "macOS";
      osVersion = `${m[1]}.${m[2]}`;
    }
  } else if ((m = ua.match(/Windows NT (\d+\.\d+)/))) {
    os = "Windows";
    osVersion = ({ "10.0": "10/11", "6.3": "8.1", "6.2": "8", "6.1": "7" } as Record<string, string>)[m[1]] ?? m[1];
  } else if (/CrOS/.test(ua)) os = "ChromeOS";
  else if (/Linux/.test(ua)) os = "Linux";

  const tests: [string, RegExp][] = [
    ["Edge", /EdgA?\/(\d+)/],
    ["Edge iOS", /EdgiOS\/(\d+)/],
    ["Samsung Internet", /SamsungBrowser\/(\d+)/],
    ["Opera", /OPR\/(\d+)/],
    ["Instagram", /Instagram (\d+)/],
    ["Chrome iOS", /CriOS\/(\d+)/],
    ["Firefox iOS", /FxiOS\/(\d+)/],
    ["Firefox", /Firefox\/(\d+)/],
    ["Chrome", /Chrome\/(\d+)/],
    ["Safari", /Version\/(\d+(?:\.\d+)?).*Safari/],
  ];
  let browser = "Other";
  let browserVersion = "";
  for (const [name, re] of tests) {
    const b = ua.match(re);
    if (b) {
      browser = name;
      browserVersion = b[1];
      break;
    }
  }
  return { deviceType, os, osVersion, browser, browserVersion };
}

export const deviceLabel = (d: Device) =>
  `${d.os}${d.osVersion ? " " + d.osVersion : ""}, ${d.browser}${d.browserVersion ? " " + d.browserVersion : ""}, ${d.deviceType}`;
