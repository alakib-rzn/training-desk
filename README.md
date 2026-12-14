# Training Desk

GitHub Pages frontend for the Training Desk PWA.

- Public Calendar: `/`
- Editor sign-in: `/editor/`
- Admin Panel: `/admin/`
- Deployment: GitHub Actions (`.github/workflows/deploy-pages.yml`)

**Hosting/security boundary:** GitHub Pages serves the HTML, CSS, and JavaScript as public static files. The Editor/Admin screens are not server-hidden or confidential source code. Main State and Photo Log data are stored in the private Google Sheet and privileged API actions require the Main Database password. Use a trusted browser/device: downloaded/local browser cache is not encrypted.

The initial-state seed, original workbooks, reference files, tests, and Apps Script project are intentionally outside this public repository. Follow `START_HERE_BN.txt` in the private release package for the account-side setup. Production GitHub Actions deployment is deliberately blocked until the `TRAINING_DESK_PUBLIC_API_URL` repository variable contains the deployed Apps Script `/exec` URL.
