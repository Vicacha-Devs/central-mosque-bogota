import { createTestDom } from "@utils/test.helpers";
import { afterEach, describe, expect, it, vi } from "vitest";

import { initContactAndVisitForms } from "./contact-and-visit-forms.controller";

function must<TEl extends Element>(el: TEl | null): TEl {
  if (!el) throw new Error("Expected element to exist");
  return el;
}

const VISIT_MARKUP = `
  <form id="visit-form" data-locale="en">
    <input id="visit-date" name="date" value="" />
    <input id="visit-size" name="size" value="3" />
    <select id="visit-slot" name="slot">
      <option value="default-1">Default 1</option>
      <option value="default-2">Default 2</option>
    </select>
  </form>
  <p id="visit-status" class="hidden"></p>
`;

function optionValues(root: HTMLElement): Array<string> {
  return Array.from(
    root.querySelectorAll<HTMLOptionElement>("#visit-slot option")
  ).map((o) => o.value);
}

function change(el: Element | null): void {
  el?.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("contact-and-visit-forms dynamic visit slots", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("should do nothing when forms are missing", () => {
    const { close } = createTestDom("<div></div>");
    expect(() => {
      initContactAndVisitForms();
    }).not.toThrow();
    void close();
  });

  it("should render fetched slots and request them with date, party size and locale when the visit form is used", async () => {
    const { root, close } = createTestDom(VISIT_MARKUP);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          slots: [
            { value: "s1", label: "10:00" },
            { value: "s2", label: "11:00" },
          ],
        }),
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      initContactAndVisitForms();
      initContactAndVisitForms();

      must(root.querySelector<HTMLInputElement>("#visit-date")).value =
        "2026-12-10";
      change(root.querySelector("#visit-date"));

      await vi.waitFor(() => {
        expect(optionValues(root)).toEqual(["s1", "s2"]);
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(
        "/api/bookings/available-slots?date=2026-12-10&partySize=3&locale=en"
      );

      must(root.querySelector<HTMLInputElement>("#visit-size")).value = "5";
      change(root.querySelector("#visit-size"));
      await vi.waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });
      expect(fetchMock.mock.calls[1][0]).toContain("partySize=5");
    } finally {
      await close();
    }
  });

  it("should restore default options for an invalid date and when slots are empty", async () => {
    const { root, close } = createTestDom(VISIT_MARKUP);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ slots: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      initContactAndVisitForms();
      const date = must(root.querySelector<HTMLInputElement>("#visit-date"));

      date.value = "not-a-date";
      change(date);
      expect(optionValues(root)).toEqual(["default-1", "default-2"]);
      expect(fetchMock).not.toHaveBeenCalled();

      date.value = "2026-12-11";
      change(date);
      await vi.waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(1);
      });
      await vi.waitFor(() => {
        expect(optionValues(root)).toEqual(["default-1", "default-2"]);
      });
    } finally {
      await close();
    }
  });

  it("should keep current options on non-ok responses and fall back on network errors when the visit form is used", async () => {
    const { root, close } = createTestDom(VISIT_MARKUP);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false })
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new DOMException("aborted", "AbortError"));
    vi.stubGlobal("fetch", fetchMock);
    try {
      initContactAndVisitForms();
      const date = must(root.querySelector<HTMLInputElement>("#visit-date"));

      date.value = "2026-12-12";
      change(date);
      await vi.waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(1);
      });
      expect(optionValues(root)).toEqual(["default-1", "default-2"]);

      change(date);
      await vi.waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });
      expect(optionValues(root)).toEqual(["default-1", "default-2"]);

      change(date);
      await vi.waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(3);
      });
    } finally {
      await close();
    }
  });

  it("should use Spanish default messages when data attributes are absent", async () => {
    const { root, close } = createTestDom(`
      <form id="contact-form"><input name="email" value="a@b.co" /></form>
      <p id="contact-status" class="hidden"></p>
    `);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) })
    );
    try {
      initContactAndVisitForms();
      root
        .querySelector("#contact-form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );
      await vi.waitFor(() => {
        expect(root.querySelector("#contact-status")?.textContent).toContain(
          "¡Gracias!"
        );
      });
    } finally {
      await close();
    }
  });
});
