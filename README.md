# VEYDRIS GLOBAL VENTURES — Demo Banking Website

An interactive **demo** banking website for a fictional UK-headquartered bank whose
accounts are denominated in **US Dollars (USD)**.

> ⚠️ **Demonstration only.** VEYDRIS GLOBAL VENTURES is not a real bank. This project is a
> UI/UX demo for testing purposes: all balances, transactions and statistics are simulated,
> and no real money is handled. Do not use it to process real payments or collect real
> credentials.

---

## What's included

| Piece | File | Description |
|---|---|---|
| Landing website | `index.html` | Public marketing site (hero, services, about, account-opening steps) |
| Administrator portal | `admin.html` | Dashboard, client management, USD credits, invite links, announcements, settings |
| Client portal | `portal.html` | Balance, deposits/withdrawals, statements (CSV), announcements, profile |
| Data layer | `assets/js/store.js` | Shared "database" simulated with browser `localStorage` |
| Styling | `assets/css/style.css` | Navy & gold design system, fully responsive |
| Branding | `assets/img/logo.svg`, `hero.jpg`, `globe.jpg` | Logo + imagery |

### Demo credentials (pre-seeded)

- **Administrator:** `admin@veydris.co.uk` / `admin123`
- **Sample client:** `demo@client.com` / `demo123`

You can change the admin email/password in **Settings**, and reset everything to the
original sample data at any time with **Settings → Reset demo data**.

---

## How the multi-user flow works

1. **Admin adds a client** (Clients → *Add Client*): name, email, phone, country,
   optional password, optional opening credit in USD.
2. The bank is given a **single-use invite link** (copy button in the modal).
   The admin sends it to the client (email in a real deployment).
3. The client opens the link → `portal.html#invite=<token>` → **sets their own password**
   → their portal is activated and they are signed in automatically.
4. The client can then view their **USD balance**, make demo **deposits/withdrawals**,
   read **announcements** posted by the admin, and **download a CSV statement**.
5. The admin can **credit** any client account in USD, suspend/reactivate clients,
   reset passwords, regenerate invite links, and delete clients.

Invite links expire after **7 days** and are single-use.

---

## ⚠️ Important limitation of static hosting (GitHub Pages)

GitHub Pages hosts **static files only** — there is no server or shared database.
This demo therefore stores its data in the browser's **`localStorage`**, which means:

- Data is saved **per browser, per device**.
- An admin on one device and a client on another device **will not see the same data**.
- The invite-link flow works perfectly when the link is opened **in the same browser**
  (e.g., the admin adds a client, copies the link, and opens it in the same browser or
  a colleague tests on that device).

This makes it ideal for **demos, testing, interviews and UI showcases on one machine**.

### Want real multi-device multi-user?

Swap `assets/js/store.js` for a backend — no other code changes needed (the whole app
talks to that one file's API). Recommended free-tier options:

- **Supabase** (Postgres + auth + realtime) — closest to a real bank stack
- **Firebase** (Firestore + Auth)

Just ask and it can be wired up next.

---

## Deploying to GitHub Pages

1. Create a new repository on GitHub, e.g. `veydris-bank`.
2. Upload **all files in this folder** (keep the `assets/` structure), or push via git:
   ```bash
   cd veydris-bank
   git init
   git add .
   git commit -m "VEYDRIS GLOBAL VENTURES demo bank website"
   git branch -M main
   git remote add origin https://github.com/<your-username>/veydris-bank.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   choose branch `main` / folder `/(root)`, then **Save**.
4. After ~1 minute the site is live at:
   `https://<your-username>.github.io/veydris-bank/`

The site uses only relative paths, so it works from any sub-path. No build step needed.

---

## Local testing

Any static file server works:

```bash
cd veydris-bank
python3 -m http.server 8080
# open http://localhost:8080
```

---

## Security notes (read before reusing any code)

- This is a **demo**: passwords use a trivial hash and live in `localStorage`.
  There is no real authentication, encryption, or server-side validation.
- Do **not** reuse the auth/storage code for a real financial product.
  A real system needs hashed passwords (bcrypt/argon2) server-side, TLS,
  proper session handling, audited databases, and regulatory compliance.