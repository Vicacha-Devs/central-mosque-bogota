import { createTestDom } from "@utils/test.helpers";
import { afterEach, describe, expect, it, vi } from "vitest";

import { initFooterNewsletter } from "./footer-newsletter.controller";

function markup(attrs: string): string {
  return `
    <form id="footer-newsletter-form" ${attrs}>
      <input name="email" value="a@b.co" />
      <input name="website" value="" />
      <button type="submit">Go</button>
    </form>
    <p id="footer-newsletter-status" class="hidden"></p>
  `;
}

const submit = (root: HTMLElement): void => {
  root
    .querySelector("#footer-newsletter-form")
    ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
};

const status = (root: HTMLElement): string =>
  root.querySelector("#footer-newsletter-status")?.textContent ?? "";

describe("footer newsletter fallbacks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should do nothing when the form or status are missing", () => {
    const { root, close } = createTestDom("<div></div>");
    expect(() => {
      initFooterNewsletter(root);
    }).not.toThrow();
    void close();
  });

  it("should not bind the same form twice when the newsletter form is submitted", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("{}"));
    const { root, close } = createTestDom(markup('data-locale="en"'));
    try {
      initFooterNewsletter(root);
      initFooterNewsletter(root);
      submit(root);
      await vi.waitFor(() => {
        expect(status(root)).toContain("Subscribed");
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      await close();
    }
  });

  it("should use localized fallback messages for every locale when the newsletter form is submitted", async () => {
    for (const [locale, expected] of [
      ["ar", "تم الاشتراك"],
      ["tr", "Abone olundu"],
      ["xx", "¡Suscrito!"],
    ]) {
      vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"));
      const { root, close } = createTestDom(markup(`data-locale="${locale}"`));
      initFooterNewsletter(root);
      submit(root);
      await vi.waitFor(() => {
        expect(status(root)).toContain(expected);
      });
      await close();
      vi.restoreAllMocks();
    }
  });

  it("should prefer data attribute messages and show the error on network failure when the newsletter form is submitted", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    const { root, close } = createTestDom(
      markup('data-error-msg="Custom error" data-success-msg="Yay"')
    );
    try {
      initFooterNewsletter(root);
      submit(root);
      await vi.waitFor(() => {
        expect(status(root)).toBe("Custom error");
      });
    } finally {
      await close();
    }
  });

  it("should ignore submits while a request is in flight when the newsletter form is submitted", async () => {
    let release: (r: Response) => void = () => undefined;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        })
    );
    const { root, close } = createTestDom(markup('data-locale="en"'));
    try {
      initFooterNewsletter(root);
      submit(root);
      submit(root);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      release(new Response("{}"));
      await vi.waitFor(() => {
        expect(status(root)).toContain("Subscribed");
      });
    } finally {
      await close();
    }
  });
});
