import { beforeEach, describe, expect, it, vi } from "vitest";

const getSessionMock = vi.fn();
const signOutMock = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: getSessionMock,
      signOut: signOutMock,
    },
  }),
}));

import {
  ApiError,
  apiFetch,
  checkBackendHealth,
  createNotebook,
  deleteMyData,
  isBackendWakingError,
  listNotebooks,
} from "@/lib/api";

describe("apiFetch", () => {
  const assignMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    getSessionMock.mockResolvedValue({
      data: { session: { access_token: "test-jwt-token" } },
    });
    signOutMock.mockResolvedValue({});
    vi.stubGlobal("window", {
      location: {
        assign: assignMock,
      },
    });
  });

  it("attaches Bearer token from current Supabase session and JSON content-type", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [{ id: "nb-1", title: "Repo Notes" }],
    });
    vi.stubGlobal("fetch", fetchMock);

    const data = await listNotebooks();

    expect(data).toEqual([{ id: "nb-1", title: "Repo Notes" }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/notebooks$/);
    expect(init.headers.Authorization).toBe("Bearer test-jwt-token");
    expect(init.headers["Content-Type"]).toBe("application/json");
  });

  it("omits Content-Type header when body is FormData", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ uploaded: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const fd = new FormData();
    fd.append("file", "dummy");

    await apiFetch("/api/v1/upload", { method: "POST", body: fd });

    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers["Content-Type"]).toBeUndefined();
    expect(init.headers.Authorization).toBe("Bearer test-jwt-token");
  });

  it("signs out and redirects to /login on 401 responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ detail: "Invalid token" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(listNotebooks()).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
    });

    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(assignMock).toHaveBeenCalledWith("/login");
  });

  it("maps 404, 409, and 503 responses into friendly ApiError objects", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({ detail: "Not Found" }),
      })
    );
    await expect(apiFetch("/api/v1/notebooks/missing")).rejects.toMatchObject({
      status: 404,
      message: "The requested item was not found.",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({
          detail: "Notebook limit reached (maximum 10 notebooks per user).",
        }),
      })
    );
    await expect(createNotebook({ title: "Too many" })).rejects.toMatchObject({
      status: 409,
      message: "Notebook limit reached (maximum 10 notebooks per user).",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => null,
      })
    );
    await expect(listNotebooks()).rejects.toBeInstanceOf(ApiError);
    await expect(listNotebooks()).rejects.toMatchObject({
      status: 503,
      message: "The service is temporarily unavailable. Please try again in a moment.",
    });
  });

  it("calls DELETE /api/v1/me/data and probes /health cleanly", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ deleted: { notebooks: 2, sources: 3 } }),
      })
      .mockResolvedValueOnce({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);

    const res = await deleteMyData();
    expect(res.deleted.notebooks).toBe(2);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/v1\/me\/data$/);
    expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");

    const health = await checkBackendHealth();
    expect(health).toEqual({ ok: true, status: 200 });
    expect(isBackendWakingError(new ApiError("sleep", 503))).toBe(true);
    expect(isBackendWakingError(new ApiError("bad request", 400))).toBe(false);
  });
});
