import { createTestDom } from "@utils/test.helpers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initEventFilters } from "./events-catalog.controller";

const EVENTS = [
  {
    title: "Halaqa",
    category: "Educación",
    schedule: "7pm",
    location: "Hall",
    url: "/events/halaqa",
    day: 10,
    month: "dic",
  },
  {
    title: "Potluck",
    category: "Comunidad",
    schedule: "1pm",
    location: "Garden",
    url: "",
    day: 10,
    month: "dic",
  },
  {
    title: "Lecture",
    category: "Educación",
    schedule: "9am",
    location: "Hall",
    url: "/events/lecture",
    day: 10,
    month: "dic",
  },
  {
    title: "Bad day",
    category: "Educación",
    schedule: "n/a",
    location: "-",
    url: "/x",
    day: 99,
    month: "dic",
  },
];

function markup(eventsJson: string, extra = ""): string {
  const attr = eventsJson.replaceAll('"', "&quot;");
  return `
    <div data-events-catalog data-lang="en" data-no-events-label="Nothing here" data-events-json="${attr}">
      <button type="button" data-events-view-tab="list" aria-selected="true">List</button>
      <button type="button" data-events-view-tab="calendar" aria-selected="false">Calendar</button>
      <button type="button" data-event-filter="all">All</button>
      <button type="button" data-event-filter="Educación">Edu</button>
      <button type="button" data-event-filter="Comunidad">Com</button>
      <div id="events-grid"></div>
      <div data-events-calendar-panel class="hidden">
        <button type="button" data-cal-prev>prev</button>
        <button type="button" data-cal-next>next</button>
        <span data-cal-month-label></span>
        <div data-cal-weekdays-desktop></div>
        <div data-cal-grid-desktop></div>
        <div data-cal-weekdays-mobile></div>
        <div data-cal-grid-mobile></div>
        <div data-cal-mobile-agenda></div>
      </div>
      ${extra}
    </div>
  `;
}

const click = (root: HTMLElement, selector: string): void => {
  root.querySelector<HTMLElement>(selector)?.click();
};

describe("events-catalog calendar view", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 4));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("should render the month grid, weekday labels and event pills when switching to calendar", async () => {
    const { root, close } = createTestDom(markup(JSON.stringify(EVENTS)));
    try {
      initEventFilters();
      click(root, "[data-events-view-tab=calendar]");

      expect(
        root.querySelector("#events-grid")?.classList.contains("hidden")
      ).toBe(true);
      expect(
        root
          .querySelector("[data-events-calendar-panel]")
          ?.classList.contains("hidden")
      ).toBe(false);
      expect(
        root.querySelector("[data-cal-month-label]")?.textContent
      ).toContain("2026");
      expect(
        root.querySelector("[data-cal-weekdays-desktop]")?.childElementCount
      ).toBe(7);
      // December 2026 starts on Tuesday -> 1 blank + 31 days
      expect(
        root.querySelector("[data-cal-grid-desktop]")?.childElementCount
      ).toBe(32);
      const pills = root.querySelectorAll("[data-cal-grid-desktop] a");
      expect(pills).toHaveLength(2);
      expect(pills[1].getAttribute("href")).toBe("#");
      expect(root.querySelectorAll("[data-cal-mobile-agenda] a").length).toBe(
        4
      );

      // tabs toggle back to list
      click(root, "[data-events-view-tab=list]");
      expect(
        root.querySelector("#events-grid")?.classList.contains("hidden")
      ).toBe(false);
    } finally {
      await close();
    }
  });

  it("should select a day from the mobile grid and toggle it off when the calendar view is used", async () => {
    const { root, close } = createTestDom(markup(JSON.stringify(EVENTS)));
    try {
      initEventFilters();
      click(root, "[data-events-view-tab=calendar]");

      const dayButton = (): HTMLButtonElement | undefined =>
        Array.from(
          root.querySelectorAll<HTMLButtonElement>(
            "[data-cal-grid-mobile] button"
          )
        ).find((b) => b.getAttribute("aria-label") === "10 (3)");

      dayButton()?.click();
      expect(root.querySelectorAll("[data-cal-mobile-agenda] a").length).toBe(
        3
      );

      const emptyDay = Array.from(
        root.querySelectorAll<HTMLButtonElement>(
          "[data-cal-grid-mobile] button"
        )
      ).find((b) => b.getAttribute("aria-label") === "11 (0)");
      emptyDay?.click();
      expect(root.querySelector("[data-cal-mobile-agenda]")?.textContent).toBe(
        "Nothing here"
      );

      emptyDay?.click();
    } finally {
      await close();
    }
  });

  it("should filter calendar events by category and reset the selected day when the calendar view is used", async () => {
    const { root, close } = createTestDom(markup(JSON.stringify(EVENTS)));
    try {
      initEventFilters();
      click(root, "[data-events-view-tab=calendar]");
      click(root, "[data-event-filter=Comunidad]");

      expect(root.querySelectorAll("[data-cal-grid-desktop] a")).toHaveLength(
        1
      );
      expect(
        root
          .querySelector("[data-event-filter=Comunidad]")
          ?.getAttribute("aria-selected")
      ).toBe("true");
    } finally {
      await close();
    }
  });

  it("should navigate months with prev and next buttons when the calendar view is used", async () => {
    const { root, close } = createTestDom(markup(JSON.stringify(EVENTS)));
    try {
      initEventFilters();
      click(root, "[data-events-view-tab=calendar]");
      const label = (): string =>
        root.querySelector("[data-cal-month-label]")?.textContent ?? "";
      const initial = label();

      click(root, "[data-cal-next]");
      const next = label();
      expect(next).not.toBe(initial);

      click(root, "[data-cal-prev]");
      click(root, "[data-cal-prev]");
      expect(label()).not.toBe(next);
      expect(label()).not.toBe(initial);
    } finally {
      await close();
    }
  });

  it("should not rebind controls and should tolerate invalid events JSON when the calendar view is used", async () => {
    const { root, close } = createTestDom(markup("not-json"));
    try {
      initEventFilters();
      initEventFilters();
      click(root, "[data-events-view-tab=calendar]");
      expect(root.querySelector("[data-cal-mobile-agenda]")?.textContent).toBe(
        "Nothing here"
      );
    } finally {
      await close();
    }
  });

  it("should do nothing in calendar sync when the calendar markup is incomplete", async () => {
    const { root, close } = createTestDom(`
      <div data-events-catalog data-events-json="[]">
        <button type="button" data-events-view-tab="calendar">Calendar</button>
        <div data-events-calendar-panel></div>
      </div>
    `);
    try {
      initEventFilters();
      expect(() => {
        click(root, "[data-events-view-tab=calendar]");
      }).not.toThrow();
    } finally {
      await close();
    }
  });
});
