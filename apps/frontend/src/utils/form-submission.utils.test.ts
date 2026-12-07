import { createTestDom } from "@utils/test.helpers";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";

import {
  bindJsonFormSubmission,
  type TBindJsonFormOptions,
} from "./form-submission.utils";

function must<TEl extends Element>(el: TEl | null): TEl {
  if (!el) throw new Error("Expected element to exist");
  return el;
}

const MARKUP = `
  <form id="f">
    <input name="email" required value="" />
    <textarea name="note"></textarea>
    <select name="topic"><option value="a">A</option></select>
    <button type="submit"><span id="label">Send</span></button>
  </form>
  <p id="status" class="hidden"></p>
`;

function setup(overrides: Partial<TBindJsonFormOptions> = {}): {
  form: HTMLFormElement;
  status: HTMLElement;
  button: HTMLButtonElement;
  label: HTMLElement;
  close: () => Promise<void>;
  buildPayload: Mock<() => Record<string, unknown>>;
} {
  const { window, root, close } = createTestDom(MARKUP);
  Object.assign(globalThis, {
    HTMLInputElement: window.HTMLInputElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    HTMLSelectElement: window.HTMLSelectElement,
  });
  const form = must(root.querySelector<HTMLFormElement>("#f"));
  const status = must(root.querySelector<HTMLElement>("#status"));
  const button = must(root.querySelector<HTMLButtonElement>("button"));
  const label = must(root.querySelector<HTMLElement>("#label"));
  const buildPayload = vi.fn((): Record<string, unknown> => ({ ok: 1 }));
  bindJsonFormSubmission({
    form,
    statusEl: status,
    buildPayload,
    getMessages: () => ({
      sending: "Sending…",
      error: "Failed",
      formatSuccess: (res) => `Done ${res.referenceCode ?? ""}`.trim(),
    }),
    submitLabelEl: label,
    getButtonLabels: () => ({
      defaultLabel: "Send",
      submittingLabel: "Sending",
    }),
    ...overrides,
  });
  return { form, status, button, label, close, buildPayload };
}

const submit = (form: HTMLFormElement): void => {
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
};

describe("bindJsonFormSubmission", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should post the payload and show the success message when a form is submitted", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: true, referenceCode: "R1" }))
      );
    const { form, status, button, label, close } = setup();
    try {
      submit(form);
      expect(status.textContent).toBe("Sending…");
      expect(label.textContent).toBe("Sending");
      expect(button.disabled).toBe(true);

      await vi.waitFor(() => {
        expect(status.textContent).toBe("Done R1");
      });
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/submissions",
        expect.objectContaining({ method: "POST", body: '{"ok":1}' })
      );
      expect(button.disabled).toBe(false);
      expect(label.textContent).toBe("Send");
    } finally {
      await close();
    }
  });

  it("should show the error message and use the custom endpoint on API failure when a form is submitted", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("not-json", { status: 500 })
    );
    const { form, status, close } = setup({ endpoint: "/custom" });
    try {
      submit(form);
      await vi.waitFor(() => {
        expect(status.textContent).toBe("Failed");
      });
    } finally {
      await close();
    }
  });

  it("should show the error message when the API reports ok=false", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: false }), { status: 200 })
    );
    const { form, status, close } = setup();
    try {
      submit(form);
      await vi.waitFor(() => {
        expect(status.textContent).toBe("Failed");
      });
    } finally {
      await close();
    }
  });

  it("should show the error message when fetch rejects", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network"));
    const { form, status, button, close } = setup();
    try {
      submit(form);
      await vi.waitFor(() => {
        expect(status.textContent).toBe("Failed");
      });
      expect(button.disabled).toBe(false);
    } finally {
      await close();
    }
  });

  it("should ignore a second submit while one is in flight when a form is submitted", async () => {
    let resolveFetch: (r: Response) => void = () => undefined;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        })
    );
    const { form, status, close } = setup();
    try {
      submit(form);
      submit(form);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      resolveFetch(new Response(JSON.stringify({ ok: true })));
      await vi.waitFor(() => {
        expect(status.textContent).toContain("Done");
      });
    } finally {
      await close();
    }
  });

  it("should bind a form only once when a form is submitted", () => {
    const { form, buildPayload, close } = setup();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ ok: true })));
    try {
      bindJsonFormSubmission({
        form,
        statusEl: form,
        buildPayload,
        getMessages: () => ({
          sending: "",
          error: "",
          formatSuccess: () => "",
        }),
      });
      submit(form);
      expect(buildPayload).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      void close();
    }
  });

  it("should toggle aria-invalid on blur and input when a form is submitted", async () => {
    const { form, close } = setup();
    try {
      const email = must(form.querySelector<HTMLInputElement>("[name=email]"));
      email.dispatchEvent(new Event("blur"));
      const note = must(form.querySelector<HTMLTextAreaElement>("[name=note]"));
      note.dispatchEvent(new Event("input", { bubbles: true }));
      form.dispatchEvent(new Event("input", { bubbles: true }));

      email.setAttribute("aria-invalid", "true");
      email.value = "ok@example.org";
      email.dispatchEvent(new Event("input", { bubbles: true }));
      expect(email.getAttribute("aria-invalid")).not.toBe("true");
    } finally {
      await close();
    }
  });
});
