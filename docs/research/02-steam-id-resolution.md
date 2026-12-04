# Steam identifier resolution ("paste anything")

Researched 2026-12-04. Labels: **PROVEN**, **INFERRED**, **UNKNOWN**.

## TLDR

- Every format reduces to one 32-bit **account ID `A`**. `id64 = 76561197960265728 + A`. This `A` is what deadlock-api calls "SteamID3". PROVEN
- **Invite codes decode offline.** An `s.team/p/hj-qp` code is `A` written in hex, with each hex digit swapped for a letter from the alphabet `bcdfghjkmnpqrtvw`. PROVEN (live test: A=22202 → `56ba` → `hj-qp`)
- **Vanity names need a network call.** Use `ResolveVanityURL` (needs a key), or the key-free fallback `steamcommunity.com/id/X/?xml=1`. PROVEN (live)
- **The "swap the domain" trick is a CS2 convention.** No Deadlock site does it yet. PROVEN for CS2; UNKNOWN for Deadlock.

## Formats

| Format | Example |
|---|---|
| SteamID64 | `76561197960287930` |
| SteamID2 | `STEAM_0:0:11101` / `STEAM_1:0:11101` |
| SteamID3 | `[U:1:22202]` |
| Account ID / friend code | `22202` (Steam → Friends → Add a Friend) |
| Invite code | `s.team/p/hj-qp`, `steamcommunity.com/user/hj-qp` |
| Vanity | `steamcommunity.com/id/gabelogannewell` |
| Profile URL | `steamcommunity.com/profiles/7656…` |
| Protocol link | `steam://url/SteamIDPage/7656…` |
| CS2 friend code (optional) | `SUCVS-FADA`. A different encoding; see xPaw/SteamID.php |
| Display name | Fuzzy search via deadlock-api `steam-search`. Show candidates |

## Formulas

```
BASE = 76561197960265728
id64 = BASE + A
SteamID2 "STEAM_X:Y:Z": A = Z*2 + Y      (X is 0 or 1, both valid)
SteamID3 "[U:1:A]"
Invite: hex(A) → map digits 0-f to "bcdfghjkmnpqrtvw" → dash inserted at len/2 (optional on input)
```

## Regexes (applied after trim and after stripping the scheme and `www.`)

```
id64      ^\d{17}$   + numeric range check (do NOT hardcode 7656119…)
steam2    ^STEAM_[0-5]:([01]):(\d{1,10})$         /i
steam3    ^\[?U:1:(\d{1,10})\]?$                  /i
accountId ^\d{1,10}$ and < 2^32
profiles  steamcommunity\.com/profiles/(\d{17})
vanity    steamcommunity\.com/id/([A-Za-z0-9_-]{2,32})
invite    (?:s\.team/p|steamcommunity\.com/user)/([bcdfghjkmnpqrtvw]{1,4}-?[bcdfghjkmnpqrtvw]{1,4})
protocol  steam://(?:url/SteamIDPage|friends/add)/(\d+)
fallback  try as vanity, then name search
```

Resolution order:
1. Parse locally.
2. Call ResolveVanityURL.
3. Fall back to the XML endpoint.
4. Run a deadlock-api name search and show the candidates.

Cache every result.

## The domain-swap trick

Live-verified redirects (2026-12-04), PROVEN:

| Lookalike domain | Redirects to |
|---|---|
| `steamcommunity.gg` | Leetify |
| `steamcommunity.rip` | csst.at |
| `steamcommunity.ai` | cs2tracker.gg |
| `steamcommunity.ch` | cswat.ch |
| `atsteamcommunity.com` | aimtracer |

`cs2.ac` used to advertise this and is now for sale, so these shortcuts can die.

**How it works (INFERRED):** register the lookalike domain, then add a catch-all route `/(id|profiles|user)/x` that sends a 301 to `yoursite/profile/x`.

**Risks:**
- Steam-lookalike domains are a major phishing vector (Netcraft, Zscaler, Malwarebytes 2026). PROVEN
- Under UDRP (the domain-dispute process), typo and TLD variants of a trademark are treated as "confusingly similar". Valve has used UDRP before. PROVEN
- No public Valve action against Leetify and similar sites. UNKNOWN whether that will continue.
- Likely practical problems (INFERRED):
  - Safe Browsing or antivirus flags
  - Discord and Steam chat link filters
  - Registrar takedowns

**Zero-risk alternative:** path-paste on our own domain, e.g. `deadlook.gg/steamcommunity.com/id/x` or `deadlook.gg/id/x`.

## In-game account ID

UNKNOWN where, or whether, Deadlock shows an account ID. A forum thread suggests the game's Panorama UI never gets the SteamID. Point users to the Steam friend code instead.
