# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `0.1.x` | Yes |

## Security Design

- SlabDesk binds to your local network for phone/tablet pairing and protects all interactive & macro endpoints with a per-session random pairing token and 6-digit PIN verified via `crypto.timingSafeEqual`.
- Macro execution is strictly allowlisted by `id` from the local `slabdesk.json` configuration — arbitrary commands are never accepted over HTTP.

## Reporting a Vulnerability

Please report security issues privately using **GitHub Private Vulnerability Reporting** under the Security tab of `musbabaff/slabdesk`, rather than opening a public issue. We will respond within 72 hours.
