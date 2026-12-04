import { describe, expect, it } from "vitest";
import {
  accountIdFromSteamId64,
  decodeInviteCode,
  encodeInviteCode,
  parseSteamInput,
  toSteamId2,
  toSteamId3,
  toSteamId64,
} from "./index";

// Gabe Newell: verified live during research (docs/research/02).
const GABE_ACCOUNT_ID = 22202;
const GABE_ID64 = "76561197960287930";

describe("conversions", () => {
  it("converts account id to SteamID64 and back", () => {
    expect(toSteamId64(GABE_ACCOUNT_ID)).toBe(GABE_ID64);
    expect(accountIdFromSteamId64(GABE_ID64)).toBe(GABE_ACCOUNT_ID);
  });

  it("formats SteamID2 and SteamID3", () => {
    expect(toSteamId2(GABE_ACCOUNT_ID)).toBe("STEAM_1:0:11101");
    expect(toSteamId3(GABE_ACCOUNT_ID)).toBe("[U:1:22202]");
  });

  it("rejects SteamID64 outside the individual-account range", () => {
    expect(accountIdFromSteamId64("76561197960265728")).toBeNull(); // A = 0
    expect(accountIdFromSteamId64("12345678901234567")).toBeNull();
  });

  it("accepts SteamID64 beyond the 7656119 prefix", () => {
    expect(accountIdFromSteamId64("76561200000000000")).toBe(2039734272);
  });

  it("encodes and decodes invite codes", () => {
    expect(encodeInviteCode(GABE_ACCOUNT_ID)).toBe("hj-qp");
    expect(decodeInviteCode("hj-qp")).toBe(GABE_ACCOUNT_ID);
    expect(decodeInviteCode("hjqp")).toBe(GABE_ACCOUNT_ID);
    expect(decodeInviteCode("HJ-QP")).toBe(GABE_ACCOUNT_ID);
    expect(decodeInviteCode("xx-yy")).toBeNull();
  });

  it("round-trips invite codes for small account ids", () => {
    for (const a of [1, 15, 16, 255, 22202, 2 ** 32 - 1]) {
      expect(parseSteamInput(`s.team/p/${encodeInviteCode(a)}`)).toEqual({ kind: "account", accountId: a });
    }
  });
});

describe("parseSteamInput", () => {
  const account = { kind: "account", accountId: GABE_ACCOUNT_ID };

  it.each([
    ["SteamID64", GABE_ID64],
    ["SteamID64 with whitespace", `  ${GABE_ID64}\n`],
    ["account id / friend code", "22202"],
    ["SteamID2 universe 0", "STEAM_0:0:11101"],
    ["SteamID2 universe 1", "steam_1:0:11101"],
    ["SteamID3", "[U:1:22202]"],
    ["SteamID3 without brackets", "U:1:22202"],
    ["profiles URL", `https://steamcommunity.com/profiles/${GABE_ID64}/`],
    ["profiles URL without scheme", `steamcommunity.com/profiles/${GABE_ID64}`],
    ["profiles URL with www and query", `http://www.steamcommunity.com/profiles/${GABE_ID64}?l=en`],
    ["invite short link", "https://s.team/p/hj-qp"],
    ["invite short link with token", "s.team/p/hj-qp/ABCDEF"],
    ["community user link", "https://steamcommunity.com/user/hj-qp/"],
    ["steam protocol link", `steam://url/SteamIDPage/${GABE_ID64}`],
  ])("parses %s", (_label, input) => {
    expect(parseSteamInput(input)).toEqual(account);
  });

  it.each([
    ["vanity URL", "https://steamcommunity.com/id/gabelogannewell/"],
    ["vanity URL without scheme", "steamcommunity.com/id/gabelogannewell"],
    ["vanity URL with subpath", "https://steamcommunity.com/id/gabelogannewell/games/?tab=all"],
  ])("parses %s as vanity", (_label, input) => {
    expect(parseSteamInput(input)).toEqual({ kind: "vanity", vanity: "gabelogannewell" });
  });

  describe("lookalike / paste-path hosts", () => {
    it.each([
      `https://steamcommunity.gg/profiles/${GABE_ID64}`,
      `https://vsteamcommunity.com/profiles/${GABE_ID64}`,
      `https://steamcommunlty.com/profiles/${GABE_ID64}`,
      `deadlook.example/steamcommunity.com/profiles/${GABE_ID64}`,
      `/profiles/${GABE_ID64}`,
      "/user/hj-qp",
    ])("accepts %s", (input) => {
      expect(parseSteamInput(input)).toEqual(account);
    });

    it("accepts vanity on any host", () => {
      expect(parseSteamInput("https://steamcommunity.gg/id/gabelogannewell")).toEqual({
        kind: "vanity",
        vanity: "gabelogannewell",
      });
    });
  });

  it("treats other free text as a name search", () => {
    expect(parseSteamInput("Some Player Name")).toEqual({ kind: "search", query: "Some Player Name" });
  });

  it("treats a bare single token as vanity-or-search", () => {
    expect(parseSteamInput("gabelogannewell")).toEqual({
      kind: "vanityOrSearch",
      vanity: "gabelogannewell",
      query: "gabelogannewell",
    });
  });

  it("rejects empty input", () => {
    expect(parseSteamInput("   ")).toEqual({ kind: "invalid", reason: "empty" });
  });

  it("rejects out-of-range numbers", () => {
    expect(parseSteamInput("99999999999")).toEqual({ kind: "invalid", reason: "out-of-range" });
    expect(parseSteamInput("0")).toEqual({ kind: "invalid", reason: "out-of-range" });
  });
});
