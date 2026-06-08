/**
 * ═══════════════════════════════════════════════════
 *  Stage 2 — Prospeo: Find Decision-Makers
 * ═══════════════════════════════════════════════════
 *
 *  Input:  Array of company domains from Stage 1
 *  Output: Array of contact objects with names, titles,
 *          company info, and LinkedIn URLs
 *
 *  API:    POST https://api.prospeo.io/search-person
 *  Auth:   X-KEY header
 * ═══════════════════════════════════════════════════
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');
const { sleep, rateLimitedLoop } = require('../utils/rateLimiter');
const { deduplicateContacts } = require('../utils/deduplicator');
const { PROSPEO_BASE_URL, RATE_LIMIT, RETRY, DEFAULTS, OUTPUT_FILES } = require('../config/constants');

/**
 * Search Prospeo for decision-makers at a single domain.
 *
 * @param {string} domain
 * @param {string} apiKey
 * @returns {Promise<Array>} Array of contact objects
 */
async function fetchContactsForDomain(domain, apiKey) {
  // Prospeo's /domain-search is deprecated/removed; /search-person is its
  // replacement for finding people by company domain. Auth header is unchanged (X-KEY).
  const url = `${PROSPEO_BASE_URL}/search-person`;
  // Schema per https://prospeo.io/api-docs/search-person — filters are objects
  // with include/exclude arrays, and the company domain goes under company.websites.
  const payload = {
    page: 1,
    filters: {
      company: {
        websites: { include: [domain] },
      },
      person_seniority: { include: DEFAULTS.TARGET_SENIORITIES },
      person_department: { include: DEFAULTS.TARGET_DEPARTMENTS },
    },
  };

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

      // Prospeo wraps results as { error, results: [{ person, company }], pagination }
      const results = response.data?.results || response.data?.data?.results || [];

      // Normalise each result. Each entry is { person, company }, but be tolerant
      // of a flat shape where the person fields live on the entry itself.
      return results.slice(0, DEFAULTS.CONTACTS_PER_COMPANY).map((entry) => {
        const person = entry.person || entry;
        const company = entry.company || person.company || {};
        // Company name often only lives on the current job in job_history.
        const currentJob =
          (person.job_history || []).find((j) => j.current) ||
          (person.job_history || [])[0] ||
          {};
        return {
          first_name: person.first_name || person.firstName || '',
          last_name: person.last_name || person.lastName || '',
          title: person.current_job_title || person.title || person.job_title || '',
          company_name: company.company_name || company.name || currentJob.company_name || '',
          company_domain: domain,
          linkedin_url: person.linkedin_url || person.linkedin || '',
          person_id: person.person_id || person.id || null,
        };
      });
    } catch (err) {
      const status = err.response?.status;

      if (status === 429) {
        // A daily-quota 429 can't be recovered by waiting a few seconds — bail
        // out of the whole stage with a clear message instead of retrying every
        // domain twice. Prospeo reports remaining daily requests in a header.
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

        logger.warn(`Stage 2 [${domain}]: Rate limited (429). Waiting ${RETRY.RATE_LIMIT_WAIT / 1000}s...`);
        await sleep(RETRY.RATE_LIMIT_WAIT);
        retries++;
        continue;
      }

      if (status && status >= 500) {
        logger.warn(`Stage 2 [${domain}]: Server error (${status}). Retrying in ${RETRY.SERVER_ERROR_WAIT / 1000}s...`);
        await sleep(RETRY.SERVER_ERROR_WAIT);
        retries++;
        continue;
      }

      // 4xx (non-429) or network errors
      const detail = err.response?.data?.message || err.message;
      logger.error(`Stage 2 [${domain}]: API error (${status || 'NETWORK'}) — ${detail}`);
      return [];
    }
  }

  logger.warn(`Stage 2 [${domain}]: Exhausted retries — skipping`);
  return [];
}

/**
 * Run Stage 2 across all domains.
 *
 * @param {string[]} domains  Array of company domains from Stage 1
 * @returns {Promise<Array>}  Deduplicated array of contact objects
 */
async function runStage2(domains) {
  logger.stage(2, `Finding decision-makers across ${domains.length} companies via Prospeo...`);

  const apiKey = process.env.PROSPEO_API_KEY;
  if (!apiKey) {
    throw new Error('PROSPEO_API_KEY is not set in .env');
  }

  const allContacts = await rateLimitedLoop(
    domains,
    (domain) => fetchContactsForDomain(domain, apiKey),
    RATE_LIMIT.PROSPEO,
    'domain'
  );

  // Flatten (each handler returns an array)
  let contacts = allContacts.flat();

  // Deduplicate by LinkedIn URL
  contacts = deduplicateContacts(contacts);

  logger.success(`Stage 2 complete — identified ${contacts.length} unique decision-makers`);

  // ── Save output ────────────────────────────────────
  const outputPath = path.resolve(OUTPUT_FILES.STAGE2);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify({ total: contacts.length, contacts }, null, 2));
  logger.info(`Stage 2 output saved → ${OUTPUT_FILES.STAGE2}`);

  return contacts;
}

module.exports = { runStage2 };
