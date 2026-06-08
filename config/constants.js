/**
 * ═══════════════════════════════════════════════════
 *  OUTREACH PIPELINE — Configuration Constants
 * ═══════════════════════════════════════════════════
 */

module.exports = {
  // ── API Base URLs ──────────────────────────────────
  OCEAN_BASE_URL: 'https://api.ocean.io/v3',
  PROSPEO_BASE_URL: 'https://api.prospeo.io',
  EAZYREACH_BASE_URL: 'https://api.eazyreach.io/v1',
  BREVO_BASE_URL: 'https://api.brevo.com/v3',

  // ── Rate Limits (delay in ms between API calls) ───
  RATE_LIMIT: {
    OCEAN: 1500,      // 1.5s between Ocean.io calls
    PROSPEO: 1000,    // 1s between Prospeo calls
    EAZYREACH: 1200,  // 1.2s between Eazyreach calls
    BREVO: 500,       // 0.5s between Brevo sends
  },

  // ── Retry Configuration ───────────────────────────
  RETRY: {
    RATE_LIMIT_WAIT: 5000,  // Wait 5s on 429
    SERVER_ERROR_WAIT: 3000, // Wait 3s on 5xx
    MAX_RETRIES: 1,          // Retry once then skip
  },

  // ── Pipeline Defaults ─────────────────────────────
  DEFAULTS: {
    LOOKALIKE_COUNT: 2,     // Max companies from Ocean.io
    CONTACTS_PER_COMPANY: 2, // Max contacts per company from Prospeo
    // Must match Prospeo's seniority enum exactly: https://prospeo.io/api-docs/enum/seniorities
    TARGET_SENIORITIES: ['C-Suite', 'Vice President', 'Director', 'Head'],
    // Must match Prospeo's department enum exactly: https://prospeo.io/api-docs/enum/departments
    TARGET_DEPARTMENTS: ['C-Suite', 'Marketing', 'Sales', 'Operations'],
  },

  // ── Output File Paths ─────────────────────────────
  OUTPUT_FILES: {
    STAGE1: './data/stage1_output.json',
    STAGE2: './data/stage2_output.json',
    STAGE3: './data/stage3_output.json',
    STAGE4: './data/stage4_output.json',
  },
};
