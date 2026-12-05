import { beforeEach, describe, expect, it, vi } from "vitest";

import { fetchBookingResourceConfig, fetchInboxFormConfig } from "./forms";

const { fetchStrapiDataMock } = vi.hoisted(() => ({
  fetchStrapiDataMock: vi.fn(),
}));

vi.mock("./api", () => ({ fetchStrapiData: fetchStrapiDataMock }));

describe("fetchInboxFormConfig", () => {
  beforeEach(() => {
    fetchStrapiDataMock.mockReset();
  });

  it("should return null when the form payload has no data", async () => {
    fetchStrapiDataMock.mockResolvedValue({});
    expect(await fetchInboxFormConfig("contact", "en")).toBeNull();
    expect(fetchStrapiDataMock).toHaveBeenCalledWith("inbox/forms/contact", {
      locale: "en",
    });
  });

  it("should return null when the request throws", async () => {
    fetchStrapiDataMock.mockRejectedValue(new Error("offline"));
    expect(await fetchInboxFormConfig("contact", "en")).toBeNull();
  });

  it("should map translation texts and localized option labels when the inbox form is fetched", async () => {
    fetchStrapiDataMock.mockResolvedValue({
      data: {
        title: "Fallback title",
        description: "Fallback description",
        translations: {
          en: {
            title: "  Contact us ",
            description: "Write to us",
            submitButtonLabel: "Send",
            successMessage: "Thanks",
          },
        },
        fields: [
          {
            name: "topic",
            options: [
              { value: "a", localizedLabels: { en: "Alpha" }, label: "x" },
              { value: "b", localizedLabels: { es: "Beta ES" } },
              { value: "c", label: "Gamma" },
              { value: "d" },
              { value: "  " },
            ],
          },
          { name: "", options: [{ value: "z" }] },
          { name: "no-options" },
          { name: "empty", options: [{ value: "" }] },
        ],
      },
    });

    const config = await fetchInboxFormConfig("contact", "en");

    expect(config).toEqual({
      title: "Contact us",
      description: "Write to us",
      submitButtonLabel: "Send",
      successMessage: "Thanks",
      fieldOptions: {
        topic: [
          { value: "a", label: "Alpha" },
          { value: "b", label: "Beta ES" },
          { value: "c", label: "Gamma" },
          { value: "d", label: "d" },
        ],
      },
    });
  });

  it("should fall back to the Spanish translation and form-level texts when the inbox form is fetched", async () => {
    fetchStrapiDataMock.mockResolvedValue({
      data: {
        title: "Form title",
        translations: { es: { description: "Descripción" } },
      },
    });

    const config = await fetchInboxFormConfig("visit", "tr");

    expect(config).toEqual({
      title: "Form title",
      description: "Descripción",
      submitButtonLabel: undefined,
      successMessage: undefined,
      fieldOptions: {},
    });
  });
});

describe("fetchBookingResourceConfig", () => {
  beforeEach(() => {
    fetchStrapiDataMock.mockReset();
  });

  it("should return null when no resources exist", async () => {
    fetchStrapiDataMock.mockResolvedValue({ data: [] });
    expect(await fetchBookingResourceConfig("visit")).toBeNull();
  });

  it("should return null when data is not an array", async () => {
    fetchStrapiDataMock.mockResolvedValue({});
    expect(await fetchBookingResourceConfig("visit")).toBeNull();
  });

  it("should pick the matching slug and expose a valid maxPartySize when booking resources are fetched", async () => {
    fetchStrapiDataMock.mockResolvedValue({
      data: [
        { slug: "other", maxPartySize: 5 },
        { slug: "visit", maxPartySize: 12 },
      ],
    });
    expect(await fetchBookingResourceConfig("visit")).toEqual({
      maxPartySize: 12,
    });
  });

  it("should fall back to the first resource and drop invalid sizes when booking resources are fetched", async () => {
    fetchStrapiDataMock.mockResolvedValue({
      data: [{ slug: "other", maxPartySize: -3 }],
    });
    expect(await fetchBookingResourceConfig("visit")).toEqual({
      maxPartySize: undefined,
    });

    fetchStrapiDataMock.mockResolvedValue({
      data: [{ slug: "other", maxPartySize: Number.NaN }],
    });
    expect(await fetchBookingResourceConfig("visit")).toEqual({
      maxPartySize: undefined,
    });
  });

  it("should return null when the request throws", async () => {
    fetchStrapiDataMock.mockRejectedValue(new Error("offline"));
    expect(await fetchBookingResourceConfig("visit")).toBeNull();
  });
});
