/**
 * Steam identifier parsing and conversion. Pure, framework-free.
 * Every Steam identity reduces to a 32-bit account id (what deadlock-api calls "SteamID3").
 * See docs/research/02-steam-id-resolution.md.
 */

/** 32-bit Steam account id (a.k.a. friend code). */
export type AccountId = number;

export type ParsedSteamInput =
  | { kind: "account"; accountId: AccountId }
  | { kind: "vanity"; vanity: string }
  | { kind: "vanityOrSearch"; vanity: string; query: string }
  | { kind: "search"; query: string }
  | { kind: "invalid"; reason: "empty" | "out-of-range" };

const STEAM_ID64_BASE = 76561197960265728n;
const MAX_ACCOUNT_ID = 2 ** 32 - 1;
const INVITE_ALPHABET = "bcdfghjkmnpqrtvw";

export function isValidAccountId(n: number): n is AccountId {
  return Number.isInteger(n) && n >= 1 && n <= MAX_ACCOUNT_ID;
}

export function toSteamId64(accountId: AccountId): string {
  return (STEAM_ID64_BASE + BigInt(accountId)).toString();
}

export function accountIdFromSteamId64(id64: string): AccountId | null {
  if (!/^\d{17}$/.test(id64)) return null;
  const a = BigInt(id64) - STEAM_ID64_BASE;
  if (a < 1n || a > BigInt(MAX_ACCOUNT_ID)) return null;
  return Number(a);
}

export function toSteamId2(accountId: AccountId): string {
  return `STEAM_1:${accountId & 1}:${Math.floor(accountId / 2)}`;
}

export function toSteamId3(accountId: AccountId): string {
  return `[U:1:${accountId}]`;
}

export function encodeInviteCode(accountId: AccountId): string {
  const letters = [...accountId.toString(16)].map((d) => INVITE_ALPHABET[parseInt(d, 16)]).join("");
  const mid = Math.floor(letters.length / 2);
  return `${letters.slice(0, mid)}-${letters.slice(mid)}`;
}

export function decodeInviteCode(code: string): AccountId | null {
  const letters = code.toLowerCase().replace(/-/g, "");
  if (!letters || letters.length > 8) return null;
  let hex = "";
  for (const c of letters) {
    const i = INVITE_ALPHABET.indexOf(c);
    if (i < 0) return null;
    hex += i.toString(16);
  }
  const a = parseInt(hex, 16);
  return isValidAccountId(a) ? a : null;
}

const account = (accountId: AccountId): ParsedSteamInput => ({ kind: "account", accountId });
const outOfRange: ParsedSteamInput = { kind: "invalid", reason: "out-of-range" };

// Path patterns are matched anywhere in the input, so any host works:
// steamcommunity.com, lookalike/TLD-swap domains, or our own paste-path (<site>/steamcommunity.com/...).
const PROFILES_RE = /(?:^|\/)profiles\/(\d{17})(?:[/?#]|$)/i;
const VANITY_RE = /(?:^|\/)id\/([A-Za-z0-9_-]{2,32})(?:[/?#]|$)/i;
const INVITE_RE = /(?:s\.team\/p|(?:^|\/)user)\/([a-z]{0,4}-?[a-z]{1,4})(?:[/?#]|$)/i;
const PROTOCOL_RE = /^steam:\/\/(?:url\/SteamIDPage|friends\/add)\/(\d+)/i;
const STEAM2_RE = /^STEAM_[0-5]:([01]):(\d{1,10})$/i;
const STEAM3_RE = /^\[?U:1:(\d{1,10})\]?$/i;
const BARE_TOKEN_RE = /^[A-Za-z0-9_-]{2,32}$/;

function fromNumber(digits: string): ParsedSteamInput {
  if (digits.length === 17) {
    const a = accountIdFromSteamId64(digits);
    return a === null ? outOfRange : account(a);
  }
  const n = Number(digits);
  return digits.length <= 10 && isValidAccountId(n) ? account(n) : outOfRange;
}

export function parseSteamInput(raw: string): ParsedSteamInput {
  const input = raw.trim();
  if (!input) return { kind: "invalid", reason: "empty" };

  const protocol = PROTOCOL_RE.exec(input);
  if (protocol) return fromNumber(protocol[1]);

  if (/^\d+$/.test(input)) return fromNumber(input);

  const steam2 = STEAM2_RE.exec(input);
  if (steam2) {
    const a = Number(steam2[2]) * 2 + Number(steam2[1]);
    return isValidAccountId(a) ? account(a) : outOfRange;
  }

  const steam3 = STEAM3_RE.exec(input);
  if (steam3) {
    const a = Number(steam3[1]);
    return isValidAccountId(a) ? account(a) : outOfRange;
  }

  const profiles = PROFILES_RE.exec(input);
  if (profiles) return fromNumber(profiles[1]);

  const invite = INVITE_RE.exec(input);
  if (invite) {
    const a = decodeInviteCode(invite[1]);
    if (a !== null) return account(a);
  }

  const vanity = VANITY_RE.exec(input);
  if (vanity) return { kind: "vanity", vanity: vanity[1] };

  if (BARE_TOKEN_RE.test(input)) return { kind: "vanityOrSearch", vanity: input, query: input };

  return { kind: "search", query: input };
}
