# Security Policy

## Reporting a Vulnerability

If you discover a security issue in Marginalia (for example in client-side document import, authentication flows, CSP headers, or Firestore security rules), please report it privately before disclosing publicly:

- Open a private security advisory on GitHub: `https://github.com/sarawagh27/marginalia/security/advisories/new`
- Or contact the maintainer directly via email listed on the repository profile.

Please include steps to reproduce, affected URL or file path, and potential impact. Reports are acknowledged within 72 hours.

## Security Architecture

- **Local-first by default:** Reading progress, highlights, bookmarks, saved vocabulary, and imported `.epub`/`.pdf`/`.txt` files remain in browser storage unless you explicitly sign in.
- **Strict per-user cloud isolation:** All Cloud Firestore records live under `/users/{uid}/...`, gated by authenticated ownership and schema/size validation in `firestore.rules`.
- **Transport & browser defenses:** Production deployments enforce HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, strict `Referrer-Policy`, `Permissions-Policy`, and Content Security Policy headers in `vercel.json`.
- **Offline safety:** Client-side EPUB archive extraction enforces archive byte and entry caps, CSV exports neutralize spreadsheet formula prefixes, and backups reject prototype-pollution or non-`cr:` keys.
