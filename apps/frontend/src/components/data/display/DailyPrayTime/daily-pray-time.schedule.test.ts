import { createTestDom } from "@utils/test.helpers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initDailyPrayerTimes } from "./daily-pray-time.controller";

const PRAYERS: Array<[string, string]> = [
  ["fajr", "05:00"],
  ["dhuhr", "12:00"],
  ["asr", "15:00"],
  ["maghrib", "18:00"],
  ["isha", "19:30"],
];

function markup(
  options: { countdown?: boolean; labels?: boolean } = {}
): string {
  const { countdown = true, labels = true } = options;
  const items = PRAYERS.map(
    ([key, time]) => `
      <li data-prayer-item data-prayer="${key}" data-time="${time}">
        ${labels ? "<span data-prayer-label>x</span>" : ""}
        <span data-prayer-status></span>
      </li>`
  ).join("");
  return `
    <section data-prayer-schedule data-timezone="UTC" data-sunrise="06:00"
      data-status-passed="Passed" data-status-now="Now" data-status-next="Next">
      <ul>${items}
        <li data-prayer-item data-prayer="bogus" data-time="01:00"></li>
        <li data-prayer-item><span data-prayer-status></span></li>
        <li data-prayer-item data-prayer="fajr-extra"></li>
      </ul>
      ${countdown ? '<div data-prayer-countdown class="hidden"><span data-prayer-countdown-value></span></div>' : ""}
    </section>
  `;
}

function statusOf(root: HTMLElement, key: string): string {
  return (
    root.querySelector(`[data-prayer="${key}"] [data-prayer-status]`)
      ?.textContent ?? ""
  );
}

describe("daily pray time schedule", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("should mark the active, next and passed prayers when midday", async () => {
    vi.setSystemTime(new Date("2026-12-04T13:00:00Z"));
    const { root, close } = createTestDom(markup());
    try {
      initDailyPrayerTimes();
      expect(statusOf(root, "dhuhr")).toBe("Now");
      expect(statusOf(root, "asr")).toBe("Next");
      expect(statusOf(root, "fajr")).toBe("Passed");
      expect(statusOf(root, "isha")).toBe("");
      expect(
        root.querySelector("[data-prayer=dhuhr]")?.getAttribute("aria-current")
      ).toBe("time");
      expect(
        root.querySelector("[data-prayer=asr]")?.hasAttribute("aria-current")
      ).toBe(false);
      expect(
        root.querySelector("[data-prayer-countdown-value]")?.textContent
      ).toBe("02h 00m");
    } finally {
      await close();
    }
  });

  it("should wrap the countdown to the next day's fajr when after isha", async () => {
    vi.setSystemTime(new Date("2026-12-04T23:00:00Z"));
    const { root, close } = createTestDom(markup());
    try {
      initDailyPrayerTimes();
      expect(
        root.querySelector("[data-prayer-countdown-value]")?.textContent
      ).toBe("06h 00m");
      expect(
        root
          .querySelector("[data-prayer-countdown]")
          ?.classList.contains("inline-flex")
      ).toBe(true);
    } finally {
      await close();
    }
  });

  it("should handle the pre-dawn period and layouts without labels or countdown when prayer times are rendered", async () => {
    vi.setSystemTime(new Date("2026-12-04T03:00:00Z"));
    const { root, close } = createTestDom(
      markup({ countdown: false, labels: false })
    );
    try {
      initDailyPrayerTimes();
      expect(statusOf(root, "fajr")).toBe("Next");
    } finally {
      await close();
    }
  });

  it("should refresh on the interval and stop when the schedule is removed", async () => {
    vi.setSystemTime(new Date("2026-12-04T13:00:00Z"));
    const { window, root, close } = createTestDom(markup());
    const ticks: Array<() => void> = [];
    vi.spyOn(window, "setInterval").mockImplementation(((cb: () => void) => {
      ticks.push(cb);
      return ticks.length;
    }) as never);
    const clearSpy = vi
      .spyOn(window, "clearInterval")
      .mockImplementation(() => undefined);
    try {
      initDailyPrayerTimes();
      expect(statusOf(root, "dhuhr")).toBe("Now");

      vi.setSystemTime(new Date("2026-12-04T15:30:00Z"));
      ticks[0]();
      expect(statusOf(root, "asr")).toBe("Now");

      root.querySelector("[data-prayer-schedule]")?.remove();
      ticks[0]();
      expect(clearSpy).toHaveBeenCalled();

      // re-initialising tolerates a missing schedule
      initDailyPrayerTimes();
    } finally {
      await close();
    }
  });
});
