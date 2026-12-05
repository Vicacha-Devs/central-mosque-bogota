import { createTestDom } from "@utils/test.helpers";
import { afterEach, describe, expect, it, vi } from "vitest";

import { initServiceDeskIntake } from "./service-desk-intake.controller";

function must<TEl extends Element>(el: TEl | null): TEl {
  if (!el) throw new Error("Expected element to exist");
  return el;
}

function markup(checklists: string, formAttrs = ""): string {
  return `
    <form id="service-desk-form" ${formAttrs}>
      <select id="sd-service-type" name="serviceType">
        <option value="nikah">Nikah</option>
        <option value="halal">Halal</option>
        <option value="none">None</option>
      </select>
      <input name="applicantName" value="Omar" />
      <button type="submit">Send</button>
    </form>
    <div id="service-desk-checklist-card" data-checklists='${checklists}'></div>
    <ul id="service-desk-checklist-items"><li>stale</li></ul>
    <p id="service-desk-status"></p>
  `;
}

describe("service-desk-intake controller details", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should do nothing when markup is missing", () => {
    const { close } = createTestDom("<div></div>");
    expect(() => {
      initServiceDeskIntake();
    }).not.toThrow();
    void close();
  });

  it("should render checklist items for the selected service and clear unknown ones when the intake form is used", async () => {
    const { root, close } = createTestDom(
      markup(JSON.stringify({ nikah: ["ID", "Witnesses"] }))
    );
    try {
      initServiceDeskIntake();
      initServiceDeskIntake();
      const select = must(
        root.querySelector<HTMLSelectElement>("#sd-service-type")
      );

      select.value = "nikah";
      select.dispatchEvent(new Event("change", { bubbles: true }));
      const items = root.querySelectorAll("#service-desk-checklist-items li");
      expect(items).toHaveLength(2);
      expect(items[0].textContent).toContain("ID");

      select.value = "none";
      select.dispatchEvent(new Event("change", { bubbles: true }));
      expect(
        root.querySelectorAll("#service-desk-checklist-items li")
      ).toHaveLength(0);
    } finally {
      await close();
    }
  });

  it("should tolerate invalid checklist JSON when the intake form is used", async () => {
    const { root, close } = createTestDom(markup("{bad"));
    try {
      initServiceDeskIntake();
      const select = must(
        root.querySelector<HTMLSelectElement>("#sd-service-type")
      );
      select.dispatchEvent(new Event("change", { bubbles: true }));
      expect(
        root.querySelectorAll("#service-desk-checklist-items li")
      ).toHaveLength(0);
    } finally {
      await close();
    }
  });

  it("should submit with localized messages and default fallbacks when the intake form is used", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: true, referenceCode: "INB-7" }))
      );
    const { root, close } = createTestDom(
      markup(
        "{}",
        'data-locale="en" data-sending="Sending" data-error="Bad" data-success-prefix="Ref:"'
      )
    );
    try {
      initServiceDeskIntake();
      root
        .querySelector("#service-desk-form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );
      await vi.waitFor(() => {
        expect(root.querySelector("#service-desk-status")?.textContent).toBe(
          "Ref: INB-7"
        );
      });
      expect(
        JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body)
      ).toMatchObject({ formType: "service_desk", locale: "en" });
    } finally {
      await close();
    }
  });

  it("should use Spanish defaults when attributes are absent", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("{}", { status: 500 })
    );
    const { root, close } = createTestDom(markup("{}"));
    try {
      initServiceDeskIntake();
      root
        .querySelector("#service-desk-form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );
      await vi.waitFor(() => {
        expect(root.querySelector("#service-desk-status")?.textContent).toBe(
          "Error"
        );
      });
    } finally {
      await close();
    }
  });
});
