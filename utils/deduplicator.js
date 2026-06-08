/**
 * ═══════════════════════════════════════════════════
 *  Deduplicator Utility
 * ═══════════════════════════════════════════════════
 */

const logger = require('./logger');

/**
 * Deduplicate an array of domain strings (case-insensitive).
 * @param {string[]} domains
 * @returns {string[]}
 */
function deduplicateDomains(domains) {
  const seen = new Set();
  const unique = [];

  for (const domain of domains) {
    const key = domain.toLowerCase().trim();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(key);
    }
  }

  const removed = domains.length - unique.length;
  if (removed > 0) {
    logger.info(`Deduplication: removed ${removed} duplicate domain(s)`);
  }

  return unique;
}

/**
 * Deduplicate contacts by their LinkedIn URL.
 * First occurrence wins.
 * @param {Array<{linkedin_url: string}>} contacts
 * @returns {Array}
 */
function deduplicateContacts(contacts) {
  const seen = new Set();
  const unique = [];

  for (const contact of contacts) {
    const key = (contact.linkedin_url || '').toLowerCase().trim();
    if (!key || !seen.has(key)) {
      if (key) seen.add(key);
      unique.push(contact);
    }
  }

  const removed = contacts.length - unique.length;
  if (removed > 0) {
    logger.info(`Deduplication: removed ${removed} duplicate contact(s) by LinkedIn URL`);
  }

  return unique;
}

/**
 * Deduplicate enriched contacts by their email address.
 * First occurrence wins.
 * @param {Array<{email: string}>} contacts
 * @returns {Array}
 */
function deduplicateEmails(contacts) {
  const seen = new Set();
  const unique = [];

  for (const contact of contacts) {
    const key = (contact.email || '').toLowerCase().trim();
    if (!key || !seen.has(key)) {
      if (key) seen.add(key);
      unique.push(contact);
    }
  }

  const removed = contacts.length - unique.length;
  if (removed > 0) {
    logger.info(`Deduplication: removed ${removed} duplicate email(s)`);
  }

  return unique;
}

module.exports = { deduplicateDomains, deduplicateContacts, deduplicateEmails };
