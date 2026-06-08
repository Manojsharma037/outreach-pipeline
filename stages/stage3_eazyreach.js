/**
 * ═══════════════════════════════════════════════════
 *  Stage 3 — Prospeo Enrich Person: LinkedIn → Verified Emails
 * ═══════════════════════════════════════════════════
 *
 *  Input:  Array of contact objects (with linkedin_url / person_id) from Stage 2
 *  Output: Enriched contact array — each contact now has an `email` field
 *
 *  API:    POST https://api.prospeo.io/enrich-person
 *  Auth:   X-KEY header
 *
 *  NOTE:   Search Person (Stage 2) does not return emails by design — the email
 *          and mobile are only revealed through the Enrich Person endpoint.
 *          Prospeo's legacy /email-finder and /social-url-enrichment endpoints
 *          are deprecated; enrich-person is the current replacement.
 *
 *  Request body: identification params are nested under a `data` object, e.g.
 *          { "data": { "linkedin_url": "https://www.linkedin.com/in/..." } }
 *  Response:     { error, free_enrichment, person, company }
 *          email lives at person.email.email (with person.email.status).
 * ═══════════════════════════════════════════════════
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');
const { sleep, rateLimitedLoop } = require('../utils/rateLimiter');
const { deduplicateEmails } = require('../utils/deduplicator');
const { PROSPEO_BASE_URL, RATE_LIMIT, RETRY, OUTPUT_FILES } = require('../config/constants');

/**
 * Resolve a single contact's email via Prospeo's enrich-person endpoint.
 * Prefers the LinkedIn URL; falls back to the Prospeo person_id from Stage 2.
 *
 * @param {Object} contact   Contact object from Stage 2
 * @param {string} apiKey    Prospeo API key
 * @returns {Promise<Object>} Enriched contact with `email` (+ `email_status`)
 */
async function resolveEmail(contact, apiKey) {
  const label = `${contact.first_name} ${contact.last_name}`.trim() || contact.linkedin_url || 'unknown';

  if (!contact.linkedin_url && !contact.person_id) {
    logger.warn(`Stage 3: No LinkedIn URL or person_id for ${label} — skipping`);
    return { ...contact, email: null, email_status: null };
  }

  const url = `${PROSPEO_BASE_URL}/enrich-person`;
  // Identification params must be nested under `data`.
  const data = contact.linkedin_url
    ? { linkedin_url: contact.linkedin_url }
    : { person_id: contact.person_id };
  const payload = { data };

  let retries = 0;

  while (retries <= RETRY.MAX_RETRIES) {
    try {
      const response = await axios.post(url, payload, {
        headers: {
          'X-KEY': apiKey,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      });

      // Response shape: { error, free_enrichment, person, company }
      // Email object: person.email = { email, status, revealed, ... }
      const emailObj = response.data?.person?.email || null;
      const email = emailObj?.email || null;
      const emailStatus = emailObj?.status || null;

      if (email) {
        logger.info(`Stage 3: Resolved ${label} → ${email} [${emailStatus || 'unknown'}]`);
      } else {
        logger.warn(`Stage 3: No email found for ${label}`);
      }

      return { ...contact, email, email_status: emailStatus };
    } catch (err) {
      const status = err.response?.status;

      if (status === 429) {
        // A daily-quota 429 cannot be recovered by a short wait — abort the whole
        // stage with a clear message rather than retrying every contact.
        const dailyLeft = err.response?.headers?.['x-daily-request-left'];
        if (dailyLeft === '0' || dailyLeft === 0) {
          const resetSecs = Number(err.response?.headers?.['x-daily-reset-seconds']) || 0;
          const resetMsg = resetSecs
            ? ` Daily quota resets in ~${Math.ceil(resetSecs / 3600)}h (${resetSecs}s).`
            : '';
          const fatal = new Error(
            `Prospeo daily request quota exhausted (x-daily-request-left: 0).${resetMsg} ` +
            'Wait for the daily reset or upgrade your plan: https://prospeo.io/api-docs/rate-limits'
          );
          fatal.fatal = true;
          throw fatal;
        }

        logger.warn(`Stage 3 [${label}]: Rate limited (429). Waiting ${RETRY.RATE_LIMIT_WAIT / 1000}s...`);
        await sleep(RETRY.RATE_LIMIT_WAIT);
        retries++;
        continue;
      }

      if (status && status >= 500) {
        logger.warn(`Stage 3 [${label}]: Server error (${status}). Retrying in ${RETRY.SERVER_ERROR_WAIT / 1000}s...`);
        await sleep(RETRY.SERVER_ERROR_WAIT);
        retries++;
        continue;
      }

      // 4xx (non-429) or network error
      const detail = err.response?.data?.error || err.response?.data?.message || err.message;
      logger.error(`Stage 3 [${label}]: API error (${status || 'NETWORK'}) — ${detail}`);
      return { ...contact, email: null, email_status: null };
    }
  }

  logger.warn(`Stage 3 [${label}]: Exhausted retries — skipping`);
  return { ...contact, email: null, email_status: null };
}

/**
 * Run Stage 3 across all contacts.
 *
 * @param {Array} contacts  Array of contact objects from Stage 2
 * @returns {Promise<Array>} Enriched + deduplicated contacts with emails
 */
async function runStage3(contacts) {
  logger.stage(3, `Resolving emails for ${contacts.length} contacts via Prospeo enrich-person...`);

  const apiKey = process.env.PROSPEO_API_KEY;
  if (!apiKey) {
    throw new Error('PROSPEO_API_KEY is not set in .env');
  }

  let enriched = await rateLimitedLoop(
    contacts,
    (contact) => resolveEmail(contact, apiKey),
    RATE_LIMIT.PROSPEO,
    'contact'
  );

  // Deduplicate by email
  enriched = deduplicateEmails(enriched);

  // Filter out contacts with no email for stats
  const withEmail = enriched.filter((c) => c.email);
  logger.success(`Stage 3 complete — resolved ${withEmail.length} emails out of ${enriched.length} contacts`);

  // ── Save output ────────────────────────────────────
  const outputPath = path.resolve(OUTPUT_FILES.STAGE3);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(
    outputPath,
    JSON.stringify({ totalEnriched: enriched.length, withEmail: withEmail.length, contacts: enriched }, null, 2)
  );
  logger.info(`Stage 3 output saved → ${OUTPUT_FILES.STAGE3}`);

  return enriched;
}

module.exports = { runStage3 };
