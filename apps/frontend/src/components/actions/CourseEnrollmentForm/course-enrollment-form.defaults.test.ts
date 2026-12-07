import { createTestDom } from "@utils/test.helpers";
import { afterEach, describe, expect, it, vi } from "vitest";

import { initCourseEnrollmentForm } from "./course-enrollment-form.controller";

const FORM_ATTRS =
  'data-course-title="Árabe 1" data-locale="en" data-success-msg="Enrolled" data-error-msg="Oops" data-submit-label="Enroll" data-submitting-label="Working"';

function markup(attrs: string, message = "Hello"): string {
  return `
    <form id="course-enrollment-form" ${attrs}>
      <input name="fullName" value="Amina" />
      <input name="email" value="a@b.co" />
      <input name="phone" value="" />
      <input name="website" value="" />
      <textarea name="message">${message}</textarea>
      <button id="course-enrollment-submit" type="submit"><span id="course-enrollment-submit-label">Enroll</span></button>
    </form>
    <p id="course-enrollment-feedback"></p>
  `;
}

const submit = (root: HTMLElement): void => {
  root
    .querySelector("#course-enrollment-form")
    ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
};

describe("course-enrollment-form controller details", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should do nothing when required elements are missing", () => {
    const { close } = createTestDom(
      "<form id='course-enrollment-form'></form>"
    );
    expect(() => {
      initCourseEnrollmentForm();
    }).not.toThrow();
    void close();
  });

  it("should post the composed message and append the reference code to the success text when the enrollment form is submitted", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: true, referenceCode: "INB-1" }))
      );
    const { root, close } = createTestDom(markup(FORM_ATTRS));
    try {
      initCourseEnrollmentForm();
      submit(root);
      await vi.waitFor(() => {
        expect(
          root.querySelector("#course-enrollment-feedback")?.textContent
        ).toBe("Enrolled (INB-1)");
      });
      const body = JSON.parse(
        (fetchMock.mock.calls[0][1] as { body: string }).body
      ) as Record<string, string>;
      expect(body.message).toBe("[Academy: Árabe 1] (in-person) Hello");
      expect(body.locale).toBe("en");
    } finally {
      await close();
    }
  });

  it("should use fallback labels and messages when attributes are missing", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true }))
    );
    const { root, close } = createTestDom(markup("", ""));
    try {
      initCourseEnrollmentForm();
      submit(root);
      await vi.waitFor(() => {
        expect(
          root.querySelector("#course-enrollment-feedback")?.textContent
        ).toBe("OK");
      });
      expect(
        root.querySelector("#course-enrollment-submit-label")?.textContent
      ).toBe("Submit");
    } finally {
      await close();
    }
  });

  it("should show the error message when the API rejects", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("{}", { status: 400 })
    );
    const { root, close } = createTestDom(markup(""));
    try {
      initCourseEnrollmentForm();
      submit(root);
      await vi.waitFor(() => {
        expect(
          root.querySelector("#course-enrollment-feedback")?.textContent
        ).toBe("Error");
      });
    } finally {
      await close();
    }
  });
});
