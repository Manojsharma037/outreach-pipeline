# 🚀 Outreach Pipeline

A fully automated cold-outreach pipeline built in Node.js. Give it one competitor's domain, and it finds lookalike companies, discovers decision-makers, resolves their verified emails, and sends personalized outreach — all in a single command, zero manual steps.

## Prerequisites

- **Node.js v18+** — [Download](https://nodejs.org/)
- **API Keys** for the following services (see "Getting API Keys" below):
  - [Ocean.io](https://ocean.io) — lookalike company search
  - [Prospeo](https://prospeo.io) — contact/decision-maker discovery
  - [Eazyreach](https://eazyreach.io) — LinkedIn-to-email resolution *(optional — Prospeo fallback available)*
  - [Brevo](https://brevo.com) — transactional email sending

## Setup

```bash
# 1. Clone or copy the project
cd outreach-pipeline

# 2. Install dependencies
npm install

# 3. Copy the env template and fill in your API keys
cp .env.example .env
# Then open .env and paste your real keys
```

## Usage

```bash
node index.js yourcompetitor.com
```

That's it. The pipeline runs all 4 stages, shows you a summary dashboard, and asks for confirmation before sending any emails.

## Pipeline Stages

| Stage | Service    | What It Does |
|-------|-----------|--------------|
| 1     | Ocean.io  | Finds ~20 companies similar to your seed domain |
| 2     | Prospeo   | Discovers C-suite/VP/Director decision-makers at each company |
| 3     | Eazyreach | Resolves LinkedIn profile URLs into verified work emails |
| 4     | Brevo     | Sends personalized outreach emails to every verified contact |

## Safety Checkpoint

Before any email is sent, the pipeline pauses and displays a dashboard:

```
╔══════════════════════════════════════════════╗
║         OUTREACH PIPELINE — READY TO SEND    ║
╠══════════════════════════════════════════════╣
║  Lookalike companies found:      20          ║
║  Decision-makers identified:     47          ║
║  Emails resolved:                31          ║
║  Emails about to be sent:        31          ║
╠══════════════════════════════════════════════╣
║  Sample recipients:                          ║
║  • John Smith (CEO) — acme.com               ║
║  • Jane Doe (VP Marketing) — beta.io         ║
║  • ...                                       ║
╚══════════════════════════════════════════════╝

? Proceed and send all 31 emails? (y/N)
```

Type **y** to send, or **n** (or just press Enter) to abort safely.

## Getting API Keys

### Ocean.io
1. Sign up at [ocean.io](https://ocean.io)
2. Go to **Account Settings → API Tokens**
3. Generate a new token and paste it as `OCEAN_API_KEY`

### Prospeo
1. Sign up at [prospeo.io](https://prospeo.io)
2. Go to **Settings → API** (or visit [prospeo.io/api-docs](https://prospeo.io/api-docs))
3. Copy your API key and paste it as `PROSPEO_API_KEY`

### Eazyreach *(optional)*
1. Visit [eazyreach.io](https://eazyreach.io) or contact their team
2. Request API access
3. Paste your key as `EAZYREACH_API_KEY`
4. **If you don't have an Eazyreach key**, the pipeline will automatically fall back to Prospeo's `enrich-person` endpoint

### Brevo (formerly Sendinblue)
1. Sign up at [brevo.com](https://brevo.com)
2. Go to **Settings → SMTP & API → API Keys**
3. Create a new API key and paste it as `BREVO_API_KEY`
4. Set `BREVO_SENDER_EMAIL` to a verified sender address in your Brevo account
5. Set `BREVO_SENDER_NAME` to the name you want emails sent from

## Output Files

Each stage saves its output to the `data/` folder for debugging:

| File | Contents |
|------|----------|
| `data/stage1_output.json` | Seed domain + lookalike company domains |
| `data/stage2_output.json` | Decision-maker contacts with LinkedIn URLs |
| `data/stage3_output.json` | Enriched contacts with verified emails |
| `data/stage4_output.json` | Send results (success/failure per email) |

## Project Structure

```
outreach-pipeline/
├── .env.example          ← Template (safe to commit)
├── .env                  ← Your real keys (gitignored)
├── .gitignore
├── package.json
├── README.md
├── index.js              ← Main entry point
├── config/
│   └── constants.js      ← API URLs, rate limits, defaults
├── stages/
│   ├── stage1_ocean.js   ← Ocean.io: lookalike companies
│   ├── stage2_prospeo.js ← Prospeo: decision-makers
│   ├── stage3_eazyreach.js ← Eazyreach: LinkedIn → emails
│   └── stage4_brevo.js   ← Brevo: send emails
├── utils/
│   ├── logger.js         ← Colored console output
│   ├── rateLimiter.js    ← Sleep + rate-limited loop
│   ├── deduplicator.js   ← Domain/contact/email dedup
│   └── checkpoint.js     ← Safety checkpoint prompt
└── data/
    └── .gitkeep          ← Runtime JSON outputs (gitignored)
```

## Troubleshooting

### `Error: OCEAN_API_KEY is not set in .env`
→ Make sure you copied `.env.example` to `.env` and filled in your Ocean.io API key.

### `Stage 1 failed — Ocean.io API error (401)`
→ Your Ocean.io API key is invalid or expired. Regenerate it in your Ocean.io dashboard.

### `Stage 2: Rate limited (429)`
→ You're hitting Prospeo's rate limit. The pipeline will auto-retry after 5 seconds. If it keeps happening, increase `RATE_LIMIT.PROSPEO` in `config/constants.js`.

### `BREVO_SENDER_EMAIL not set`
→ You must set a verified sender email in your `.env` file. This must be an email address that's been verified in your Brevo account.

### `Stage 4: API error (401)`
→ Your Brevo API key is invalid. Generate a new one at **Brevo → Settings → SMTP & API → API Keys**.

### No emails resolved in Stage 3
→ If you don't have an Eazyreach API key, the pipeline uses Prospeo's `enrich-person` as a fallback. Make sure your Prospeo plan includes enrichment credits.

### Pipeline hangs or times out
→ Check your internet connection. All API calls have a 30-second timeout. If a specific stage is slow, check the corresponding service's status page.

### Debug mode
→ Run with `DEBUG=1 node index.js seed.com` to see full stack traces on errors.

## License

ISC
