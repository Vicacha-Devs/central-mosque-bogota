import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "../../pages/api/submissions";

const { fetchStrapiDataMock } = vi.hoisted(() => ({
  fetchStrapiDataMock: vi.fn(),
}));

vi.mock("@services/strapi", () => ({ fetchStrapiData: fetchStrapiDataMock }));

type TJson = {
  ok?: boolean;
  error?: string;
  referenceCode?: string;
  status?: string;
};

let addrCounter = 0;

async function post(
  payload: unknown,
  options: {
    headers?: Record<string, string>;
    rawBody?: string;
    url?: string;
    clientAddress?: string | undefined;
  } = {}
): Promise<{ status: number; json: TJson }> {
  addrCounter += 1;
  const request = new Request("http://localhost:4321/api/submissions", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...options.headers },
    body: options.rawBody ?? JSON.stringify(payload),
  });
  const res = await POST({
    request,
    url: new URL(options.url ?? "http://localhost:4321/api/submissions"),
    clientAddress:
      "clientAddress" in options
        ? options.clientAddress
        : `10.0.0.${String(addrCounter)}`,
  } as never);
  return { status: res.status, json: (await res.json()) as TJson };
}

const upstreamError = (status: number): Error =>
  Object.assign(new Error(`Strapi API request failed (${String(status)})`), {
    status,
  });

describe("POST /api/submissions branches", () => {
  beforeEach(() => {
    fetchStrapiDataMock.mockReset();
    fetchStrapiDataMock.mockResolvedValue({ data: {} });
    vi.unstubAllEnvs();
  });

  describe("request guards", () => {
    it("should reject unsupported media types when the request is processed", async () => {
      const res = await post({}, { headers: { "Content-Type": "text/plain" } });
      expect(res.status).toBe(415);
    });

    it("should reject cross-origin requests by origin, referer and fetch-site when the request is processed", async () => {
      expect(
        (await post({}, { headers: { origin: "https://evil.example" } })).status
      ).toBe(403);
      expect(
        (await post({}, { headers: { referer: "https://evil.example/page" } }))
          .status
      ).toBe(403);
      expect(
        (await post({}, { headers: { referer: "not a url" } })).status
      ).toBe(403);
      expect(
        (await post({}, { headers: { "sec-fetch-site": "cross-site" } })).status
      ).toBe(403);
    });

    it("should accept same-origin origin, referer and fetch-site headers when the request is processed", async () => {
      const body = { formType: "unknown" };
      const sameOriginHeaders: Array<Record<string, string>> = [
        { origin: "http://localhost:4321" },
        { referer: "http://localhost:4321/es" },
        { "sec-fetch-site": "same-origin" },
        { "sec-fetch-site": "none" },
      ];
      for (const headers of sameOriginHeaders) {
        const res = await post(body, { headers });
        expect(res.status).toBe(400);
        expect(res.json.error).toBe("Unsupported form type");
      }
    });

    it("should rate limit a single client key when the request is processed", async () => {
      let last = 0;
      for (let i = 0; i < 31; i++) {
        last = (await post({ formType: "x" }, { clientAddress: "203.0.113.9" }))
          .status;
      }
      expect(last).toBe(429);
    });

    it("should fall back to the forwarded IP only when TRUST_PROXY is enabled", async () => {
      vi.stubEnv("TRUST_PROXY", "true");
      const res = await post(
        { formType: "x" },
        {
          clientAddress: undefined,
          headers: { "x-forwarded-for": "198.51.100.7, 10.0.0.1" },
        }
      );
      expect(res.status).toBe(400);
      vi.stubEnv("TRUST_PROXY", "false");
      const res2 = await post({ formType: "x" }, { clientAddress: undefined });
      expect(res2.status).toBe(400);
    });

    it("should evict stale rate-limit buckets when many keys are tracked", async () => {
      for (let i = 0; i < 1005; i++) {
        await post({ formType: "x" }, { clientAddress: `bulk-${String(i)}` });
      }
      const res = await post({ formType: "x" });
      expect(res.status).toBe(400);
    });

    it("should reject invalid JSON, non-object bodies and unknown form types when the request is processed", async () => {
      expect((await post(null, { rawBody: "{oops" })).json.error).toBe(
        "Invalid JSON payload"
      );
      expect((await post(null, { rawBody: "[1]" })).json.error).toBe(
        "Invalid JSON object"
      );
      expect((await post(null, { rawBody: "null" })).json.error).toBe(
        "Invalid JSON object"
      );
      expect((await post({ formType: "__proto__" })).json.error).toBe(
        "Unsupported form type"
      );
      expect((await post({ type: "contact" })).status).toBe(400);
    });

    it("should reject honeypot values from _hp when the request is processed", async () => {
      const res = await post({ formType: "contact", _hp: "bot" });
      expect(res.json.error).toBe("Invalid form submission");
    });

    it("should return 500 when request processing throws unexpectedly", async () => {
      const res = await POST({
        request: {
          headers: {
            get: () => {
              throw new Error("boom");
            },
          },
        },
      } as never);
      expect(res.status).toBe(500);
    });
  });

  describe("contact", () => {
    it("should validate required fields when a contact form is submitted", async () => {
      const res = await post({ formType: "contact", email: "bad" });
      expect(res.status).toBe(400);
    });

    it("should normalize unknown subject and locale and forward the token when a contact form is submitted", async () => {
      const res = await post({
        formType: "contact",
        locale: "xx",
        subject: "weird",
        fullName: "Amina",
        email: "a@b.co",
        message: "Hola",
        turnstileToken: "tok",
      });
      expect(res.status).toBe(200);
      const body = JSON.parse(
        (fetchStrapiDataMock.mock.calls[0][2] as { body: string }).body
      ) as Record<string, unknown>;
      expect(body).toMatchObject({
        subject: "general",
        locale: "es",
        turnstileToken: "tok",
      });
    });

    it("should map upstream rejections to 502 when a contact form is submitted", async () => {
      fetchStrapiDataMock.mockRejectedValue(upstreamError(422));
      const res = await post({
        formType: "contact",
        fullName: "A",
        email: "a@b.co",
        message: "m",
      });
      expect(res.status).toBe(502);
    });

    it("should detect upstream rejections by message when no status exists", async () => {
      fetchStrapiDataMock.mockRejectedValue(
        new Error("Strapi API request failed (500)")
      );
      const res = await post({
        formType: "contact",
        fullName: "A",
        email: "a@b.co",
        message: "m",
      });
      expect(res.status).toBe(502);
    });

    it("should fall back offline outside production and return 503 in production when a contact form is submitted", async () => {
      fetchStrapiDataMock.mockRejectedValue(new Error("ECONNREFUSED"));
      const payload = {
        formType: "contact",
        fullName: "A",
        email: "a@b.co",
        message: "m",
      };
      expect((await post(payload)).status).toBe(200);

      fetchStrapiDataMock.mockRejectedValue("not-an-error");
      expect((await post(payload)).status).toBe(200);

      vi.stubEnv("PROD", true);
      expect((await post(payload)).status).toBe(503);
      vi.stubEnv("ALLOW_OFFLINE_MOCK_SUBMISSIONS", "true");
      expect((await post(payload)).status).toBe(200);
    });
  });

  describe("visit", () => {
    const valid = {
      formType: "visit",
      visitorName: "Dr G",
      email: "g@uni.edu",
      phone: "300",
      preferredDate: "2026-12-10",
    };

    it("should validate required fields when a visit is booked", async () => {
      expect(
        (await post({ ...valid, preferredDate: "10/12/2026" })).status
      ).toBe(400);
    });

    it("should clamp group size, default the slot and use the upstream reference when a visit is booked", async () => {
      fetchStrapiDataMock.mockResolvedValue({
        data: { referenceCode: " BKG-UP " },
      });
      const res = await post({
        ...valid,
        groupSize: 9999,
        preferredTimeSlot: "night",
      });
      expect(res.json.referenceCode).toBe("BKG-UP");
      const sent = JSON.parse(
        (fetchStrapiDataMock.mock.calls[0][2] as { body: string }).body
      ) as Record<string, unknown>;
      expect(sent).toMatchObject({
        groupSize: 150,
        preferredTimeSlot: "morning",
      });
    });

    it("should handle non-numeric group sizes and top-level references when a visit is booked", async () => {
      fetchStrapiDataMock.mockResolvedValue({ referenceCode: "TOP" });
      const res = await post({
        ...valid,
        groupSize: "abc",
        preferredTimeSlot: "afternoon",
      });
      expect(res.json.referenceCode).toBe("TOP");
      const sent = JSON.parse(
        (fetchStrapiDataMock.mock.calls[0][2] as { body: string }).body
      ) as Record<string, unknown>;
      expect(sent.groupSize).toBe(1);
      expect(sent.preferredTimeSlot).toBe("afternoon");
    });

    it("should keep the generated reference when upstream reference is blank", async () => {
      fetchStrapiDataMock.mockResolvedValue({ data: { referenceCode: " " } });
      const res = await post(valid);
      expect(res.json.referenceCode).toMatch(/^BKG-\d{8}-[0-9A-F]{6}$/);
    });

    it("should map upstream failures when a visit is booked", async () => {
      fetchStrapiDataMock.mockRejectedValue(upstreamError(409));
      expect((await post(valid)).status).toBe(502);
    });
  });

  describe("donation", () => {
    const valid = {
      formType: "donation",
      donorName: "Yusuf",
      donorEmail: "y@x.co",
      amount: 50000,
    };

    it("should validate required fields when a donation is submitted", async () => {
      expect((await post({ ...valid, amount: 0 })).status).toBe(400);
      expect((await post({ ...valid, amount: "abc" })).status).toBe(400);
    });

    it("should derive defaults for unknown enums and boolean flags when a donation is submitted", async () => {
      const res = await post({
        ...valid,
        documentType: "??",
        currency: "XXX",
        donationType: "utility_bills",
        paymentMethodUsed: "??",
        campaignKind: "??",
        coversRemainingBalance: "on",
        requestsTaxCertificate: true,
        campaignSlug: "water",
      });
      expect(res.json.referenceCode).toMatch(/^INV-/);
      const sent = JSON.parse(
        (fetchStrapiDataMock.mock.calls[0][2] as { body: string }).body
      ) as Record<string, unknown>;
      expect(sent).toMatchObject({
        documentType: "CC",
        currency: "COP",
        donationType: "utility_bills",
        paymentMethodUsed: "bancolombia",
        campaignKind: "utility_invoice",
        coversRemainingBalance: true,
        requestsTaxCertificate: true,
        campaignSlug: "water",
      });
    });

    it("should default to a major campaign and accept string booleans when a donation is submitted", async () => {
      const res = await post({
        ...valid,
        coversRemainingBalance: "true",
        requestsTaxCertificate: "true",
      });
      expect(res.json.referenceCode).toMatch(/^DON-/);
      const sent = JSON.parse(
        (fetchStrapiDataMock.mock.calls[0][2] as { body: string }).body
      ) as Record<string, unknown>;
      expect(sent).toMatchObject({ campaignKind: "major_campaign" });
      expect(sent.campaignSlug).toBeUndefined();
    });

    it("should use upstream references and map failures when a donation is submitted", async () => {
      fetchStrapiDataMock.mockResolvedValue({ referenceCode: "PLEDGE-1" });
      expect((await post(valid)).json.referenceCode).toBe("PLEDGE-1");
      fetchStrapiDataMock.mockRejectedValue(upstreamError(400));
      expect((await post(valid)).status).toBe(502);
    });
  });

  describe("service desk", () => {
    const valid = {
      formType: "service_desk",
      serviceType: "shahada",
      applicantName: "Omar",
      applicantEmail: "o@x.co",
      details: "Please",
    };

    it("should validate required fields when a service-desk application is submitted", async () => {
      expect((await post({ ...valid, details: "" })).status).toBe(400);
    });

    it("should apply for a certificate and reuse its serial number when a service-desk application is submitted", async () => {
      fetchStrapiDataMock.mockImplementation((path: string) =>
        Promise.resolve(
          path === "certificates/apply" ? { data: { serialNumber: "S-1" } } : {}
        )
      );
      const res = await post(valid);
      expect(res.json.referenceCode).toBe("S-1");
      expect(fetchStrapiDataMock).toHaveBeenCalledTimes(2);
    });

    it("should read other certificate reference shapes when a service-desk application is submitted", async () => {
      for (const [shape, expected] of [
        [{ data: { referenceCode: "R-1" } }, "R-1"],
        [{ referenceCode: "R-2" }, "R-2"],
        [{ serialNumber: "R-3" }, "R-3"],
      ] as const) {
        fetchStrapiDataMock.mockImplementation((path: string) =>
          Promise.resolve(path === "certificates/apply" ? shape : {})
        );
        expect((await post(valid)).json.referenceCode).toBe(expected);
      }
    });

    it("should continue to the inbox when the certificate endpoint fails", async () => {
      fetchStrapiDataMock.mockImplementation((path: string) =>
        path === "certificates/apply"
          ? Promise.reject(new Error("down"))
          : Promise.resolve({})
      );
      const res = await post(valid);
      expect(res.status).toBe(200);
      expect(res.json.referenceCode).toMatch(/^INB-/);
    });

    it("should skip certificates for services without templates and default the type when a service-desk application is submitted", async () => {
      const res = await post({ ...valid, serviceType: "janazah" });
      expect(res.status).toBe(200);
      expect(fetchStrapiDataMock).toHaveBeenCalledTimes(1);
      await post({ ...valid, serviceType: "unknown" });
      expect(fetchStrapiDataMock.mock.calls[1][0]).toBe("certificates/apply");
    });

    it("should map inbox upstream failures when a service-desk application is submitted", async () => {
      fetchStrapiDataMock.mockRejectedValue(upstreamError(500));
      expect((await post({ ...valid, serviceType: "janazah" })).status).toBe(
        502
      );
    });
  });

  describe("newsletter", () => {
    it("should validate the email when a newsletter signup is submitted", async () => {
      expect((await post({ formType: "newsletter", email: "x" })).status).toBe(
        400
      );
    });

    it("should default topics and slug, and drop empty optional fields when a newsletter signup is submitted", async () => {
      const res = await post({ formType: "newsletter", email: "a@b.co" });
      expect(res.json.status).toBe("pending");
      const sent = JSON.parse(
        (fetchStrapiDataMock.mock.calls[0][2] as { body: string }).body
      ) as Record<string, unknown>;
      expect(sent).toMatchObject({
        topics: ["announcements", "events"],
        sourceFormSlug: "footer-newsletter",
      });
      expect(sent.fullName).toBeUndefined();
    });

    it("should sanitize custom topics and keep optional fields when a newsletter signup is submitted", async () => {
      await post({
        formType: "newsletter",
        email: "a@b.co",
        fullName: "Aisha",
        phone: "300",
        topics: ["news", "", 5],
        sourceFormSlug: "page",
      });
      const sent = JSON.parse(
        (fetchStrapiDataMock.mock.calls[0][2] as { body: string }).body
      ) as Record<string, unknown>;
      expect(sent).toMatchObject({
        fullName: "Aisha",
        phone: "300",
        topics: ["news"],
        sourceFormSlug: "page",
      });
    });

    it("should map upstream failures when a newsletter signup is submitted", async () => {
      fetchStrapiDataMock.mockRejectedValue(upstreamError(400));
      expect(
        (await post({ formType: "newsletter", email: "a@b.co" })).status
      ).toBe(502);
    });
  });
});
