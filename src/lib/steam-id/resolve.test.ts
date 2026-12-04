import { describe, expect, it, vi } from "vitest";
import { resolveVanity } from "./resolve";

const ID64 = "76561197960287930";

function fakeFetch(routes: Record<string, () => Response>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const key = Object.keys(routes).find((k) => url.includes(k));
    return key ? routes[key]() : new Response("not found", { status: 404 });
  }) as unknown as typeof fetch;
}

describe("resolveVanity", () => {
  it("uses the Steam Web API when a key is set", async () => {
    const fetchImpl = fakeFetch({
      ResolveVanityURL: () => Response.json({ response: { success: 1, steamid: ID64 } }),
    });
    expect(await resolveVanity("gabelogannewell", { steamWebApiKey: "k", fetchImpl })).toBe(22202);
  });

  it("returns null on Steam API NoMatch without hitting XML", async () => {
    const fetchImpl = fakeFetch({
      ResolveVanityURL: () => Response.json({ response: { success: 42, message: "No match" } }),
    });
    expect(await resolveVanity("nobody", { steamWebApiKey: "k", fetchImpl })).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("falls back to XML keyless", async () => {
    const fetchImpl = fakeFetch({
      "steamcommunity.com/id/gabelogannewell": () =>
        new Response(`<?xml version="1.0"?><profile><steamID64>${ID64}</steamID64></profile>`),
    });
    expect(await resolveVanity("gabelogannewell", { fetchImpl })).toBe(22202);
  });

  it("falls back to XML when the Steam API errors", async () => {
    const fetchImpl = fakeFetch({
      ResolveVanityURL: () => new Response("forbidden", { status: 403 }),
      "steamcommunity.com/id/": () => new Response(`<profile><steamID64>${ID64}</steamID64></profile>`),
    });
    expect(await resolveVanity("gabelogannewell", { steamWebApiKey: "bad", fetchImpl })).toBe(22202);
  });

  it("throws on rate limiting instead of reporting not-found", async () => {
    const fetchImpl = fakeFetch({ "steamcommunity.com/id/": () => new Response("slow down", { status: 429 }) });
    await expect(resolveVanity("realuser", { fetchImpl })).rejects.toThrow(/429/);
  });

  it("returns null for an unknown profile via XML", async () => {
    const fetchImpl = fakeFetch({
      "steamcommunity.com/id/": () =>
        new Response("<response><error>The specified profile could not be found.</error></response>"),
    });
    expect(await resolveVanity("nobody", { fetchImpl })).toBeNull();
  });
});
