/**
 * ═══════════════════════════════════════════════════
 *  Stage 1 — Ocean.io: Find Lookalike Companies
 * ═══════════════════════════════════════════════════
 *
 *  Input:  A single seed domain (e.g. "acme.com")
 *  Output: Array of lookalike company domain strings
 *
 *  Strategy:
 *    1. Search broadly with an empty keyword filter to find companies
 *       (this returns companies ordered by relevance/size)
 *    2. Optionally filter by industry if we can look up the seed first
 *
 *  API:    POST https://api.ocean.io/v3/search/companies
 *  Auth:   X-Api-Token header
 * ═══════════════════════════════════════════════════
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');
const { sleep } = require('../utils/rateLimiter');
const { deduplicateDomains } = require('../utils/deduplicator');
const { OCEAN_BASE_URL, RATE_LIMIT, RETRY, DEFAULTS, OUTPUT_FILES } = require('../config/constants');

/**
 * Make an Ocean.io API request with retry logic.
 */
async function oceanRequest(url, payload, apiKey, label) {
  let retries = 0;

  while (retries <= RETRY.MAX_RETRIES) {
    try {
      const response = await axios.post(url, payload, {
        headers: {
          'X-Api-Token': apiKey,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      });
      return response.data;
    } catch (err) {
      const status = err.response?.status;

      if (status === 429) {
        logger.warn(`${label}: Rate limited (429). Waiting ${RETRY.RATE_LIMIT_WAIT / 1000}s...`);
        await sleep(RETRY.RATE_LIMIT_WAIT);
        retries++;
        continue;
      }

      if (status && status >= 500) {
        logger.warn(`${label}: Server error (${status}). Retrying in ${RETRY.SERVER_ERROR_WAIT / 1000}s...`);
        await sleep(RETRY.SERVER_ERROR_WAIT);
        retries++;
        continue;
      }

      const detail = err.response?.data?.detail || err.response?.data?.message || err.message;
      throw new Error(`${label} — API error (${status || 'NETWORK'}): ${JSON.stringify(detail)}`);
    }
  }

  throw new Error(`${label} — exhausted retries`);
}

/**
 * Step 1: Look up the seed domain to discover its industries.
 * Searches with a broad filter, then finds the seed company in results.
 */
async function discoverSeedIndustries(seedDomain, apiKey) {
  logger.info(`Discovering industries for seed domain: ${seedDomain}`);

  const url = `${OCEAN_BASE_URL}/search/companies`;

  // Broad search — Ocean.io returns companies by relevance
  // We search for all companies, then post-filter for our seed
  try {
    const data = await oceanRequest(
      url,
      { size: 50, companiesFilters: { keywords: {} } },
      apiKey,
      'Stage 1 (broad search)'
    );

    const companies = data.companies || [];
    // Try to find our seed domain in the results
    const seedCompany = companies.find((entry) => {
      const domain = (entry.company || entry).domain || '';
      return domain.toLowerCase() === seedDomain.toLowerCase();
    });

    if (seedCompany) {
      const company = seedCompany.company || seedCompany;
      const industries = company.industries || [];
      if (industries.length > 0) {
        logger.success(`Found seed domain industries: ${industries.slice(0, 5).join(', ')}`);
        return industries.slice(0, 5);
      }
    }
  } catch (err) {
    logger.warn(`Could not look up seed domain: ${err.message}`);
  }

  // Fallback: use the first result's industries as a proxy
  logger.warn('Seed domain not found in initial results — using broad SaaS/Software/B2B filter');
  return ['SaaS', 'Software', 'B2B'];
}

/**
 * Run Stage 1: Find lookalike companies for a seed domain.
 *
 * @param {string} seedDomain  The competitor / seed domain
 * @returns {Promise<string[]>} Array of unique lookalike company domains
 */
async function runStage1(seedDomain) {
  logger.stage(1, `Finding lookalike companies for "${seedDomain}" via Ocean.io...`);

  const apiKey = process.env.OCEAN_API_KEY;
  if (!apiKey) {
    throw new Error('OCEAN_API_KEY is not set in .env');
  }

  // Step 1: Discover seed industries
  const seedIndustries = await discoverSeedIndustries(seedDomain, apiKey);

  // Step 2: Search for similar companies by industry
  const url = `${OCEAN_BASE_URL}/search/companies`;
  const payload = {
    size: DEFAULTS.LOOKALIKE_COUNT,
    companiesFilters: {
      industries: seedIndustries,
    },
  };

  logger.info(`Searching for companies in industries: ${seedIndustries.join(', ')}`);

  const data = await oceanRequest(url, payload, apiKey, 'Stage 1 (industry search)');

  // ── Parse response ─────────────────────────────────
  const companies = data.companies || [];
  logger.info(`Ocean.io returned ${companies.length} companies (total available: ${data.total || 'N/A'})`);

  let domains = companies
    .map((entry) => {
      const company = entry.company || entry;
      return company.domain || company.website || '';
    })
    .filter(Boolean);

  // Always include the seed domain
  domains.unshift(seedDomain);

  // Deduplicate
  domains = deduplicateDomains(domains);

  logger.success(`Stage 1 complete — found ${domains.length} unique companies`);

  // ── Save output ────────────────────────────────────
  const outputPath = path.resolve(OUTPUT_FILES.STAGE1);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(
    outputPath,
    JSON.stringify({ seedDomain, seedIndustries, domains, raw: companies }, null, 2)
  );
  logger.info(`Stage 1 output saved → ${OUTPUT_FILES.STAGE1}`);

  return domains;
}

module.exports = { runStage1 };
