import { expect, it } from "vitest";
import { installWay } from "../../src/lib/installed";

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";

it.each([
  ["Safari", `${IOS} Version/26.1 Mobile/15E148 Safari/604.1`, 5, "iosSafari"],
  ["Chrome auf dem iPhone", `${IOS} CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1`, 5, "iosOther"],
  ["Firefox auf dem iPhone", `${IOS} FxiOS/146.0 Mobile/15E148 Safari/605.1.15`, 5, "iosOther"],
  ["Safari auf dem iPad", `${MAC} Version/26.1 Safari/605.1.15`, 5, "iosSafari"],
  ["Chrome auf dem iPad", `${MAC} CriOS/143 Version/26.1 Safari/605.1.15`, 5, "iosOther"],
  ["Safari auf dem Mac", `${MAC} Version/26.1 Safari/605.1.15`, 0, null],
  ["Chrome auf Android", "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36", 5, "android"],
  ["Windows mit Touch", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36", 10, null],
])("erkennt %s", (_, userAgent, maxTouchPoints, way) => {
  expect(installWay({ userAgent, maxTouchPoints })).toBe(way);
});
