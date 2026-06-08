/**
 * ═══════════════════════════════════════════════════
 *  Stage 4 — Brevo: Send Personalized Outreach Emails
 * ═══════════════════════════════════════════════════
 *
 *  Input:  Enriched contacts array (with email) from Stage 3
 *  Output: Send results — which emails succeeded / failed
 *
 *  API:    POST https://api.brevo.com/v3/smtp/email
 *  Auth:   api-key header
 * ═══════════════════════════════════════════════════
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');
const { sleep, rateLimitedLoop } = require('../utils/rateLimiter');
const { BREVO_BASE_URL, RATE_LIMIT, RETRY, OUTPUT_FILES } = require('../config/constants');

/**
 * Generate personalized email HTML for a contact.
 *
 * @param {Object} contact
 * @returns {{ subject: string, htmlContent: string }}
 */
function composeEmail(contact) {
  const firstName = contact.first_name || 'there';
  const companyName = contact.company_name || contact.company_domain || 'your company';
  const title = contact.title || '';
  const senderName = process.env.BREVO_SENDER_NAME || 'The Team';

  // Curiosity-driven subject that names their company — no generic "quick question".
  const subject = `${firstName}, is ${companyName} still prospecting by hand?`;

  // Anchor the opening to their role when we know it; fall back cleanly when we don't,
  // so the line never reads "As your role at ...".
  const roleAnchor = title
    ? `As ${title} at ${companyName}, you've probably felt`
    : `At ${companyName}, you've probably felt`;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; font-size: 15px; line-height: 1.5;">
      <p>Hi ${firstName},</p>

      <p>${roleAnchor} how much manual work it takes to keep the pipeline full —
      researching accounts, hunting down the right contacts, chasing verified emails.</p>

      <p>We turn that into one step: drop in a competitor's domain and get back decision-maker
      emails with personalized outreach already sent. Most teams we onboard cut prospecting
      from days to minutes.</p>

      <p>Worth a look for ${companyName}? Just reply <strong>"yes"</strong> and I'll send a
      90-second demo video — no call, no pitch.</p>

      <p>Best,<br/>
      <strong>${senderName}</strong></p>
    </div>
  `.trim();

  return { subject, htmlContent };
}

/**
 * Send a single email through Brevo.
 *
 * @param {Object} contact
 * @param {string} apiKey
 * @returns {Promise<Object>} Result object
 */
async function sendEmail(contact, apiKey) {
  if (!contact.email) {
    return { contact, status: 'skipped', reason: 'no email' };
  }

  const { subject, htmlContent } = composeEmail(contact);

  const url = `${BREVO_BASE_URL}/smtp/email`;
  const payload = {
    sender: {
      name: process.env.BREVO_SENDER_NAME || 'Outreach Pipeline',
      email: process.env.BREVO_SENDER_EMAIL,
    },
    to: [
      {
        email: contact.email,
        name: `${contact.first_name} ${contact.last_name}`.trim(),
      },
    ],
    subject,
    htmlContent,
    tags: ['outreach-pipeline'],
  };

  if (!process.env.BREVO_SENDER_EMAIL) {
    logger.error('BREVO_SENDER_EMAIL is not set — cannot send');
    return { contact, status: 'failed', reason: 'BREVO_SENDER_EMAIL not set' };
  }

  let retries = 0;

  while (retries <= RETRY.MAX_RETRIES) {
    try {
      const response = await axios.post(url, payload, {
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        timeout: 30000,
      });

      const messageId = response.data?.messageId || response.data?.message_id || 'unknown';
      logger.success(`Sent to ${contact.email} (${contact.first_name} ${contact.last_name}) — messageId: ${messageId}`);

      return {
        contact,
        status: 'sent',
        messageId,
      };
    } catch (err) {
      const status = err.response?.status;

      if (status === 429) {
        logger.warn(`Stage 4 [${contact.email}]: Rate limited (429). Waiting ${RETRY.RATE_LIMIT_WAIT / 1000}s...`);
        await sleep(RETRY.RATE_LIMIT_WAIT);
        retries++;
        continue;
      }

      if (status && status >= 500) {
        logger.warn(`Stage 4 [${contact.email}]: Server error (${status}). Retrying in ${RETRY.SERVER_ERROR_WAIT / 1000}s...`);
        await sleep(RETRY.SERVER_ERROR_WAIT);
        retries++;
        continue;
      }

      // 4xx or network error
      const detail = err.response?.data?.message || err.message;
      logger.error(`Stage 4 [${contact.email}]: API error (${status || 'NETWORK'}) — ${detail}`);

      return {
        contact,
        status: 'failed',
        error: `${status || 'NETWORK'}: ${detail}`,
      };
    }
  }

  logger.warn(`Stage 4 [${contact.email}]: Exhausted retries — marking as failed`);
  return { contact, status: 'failed', error: 'exhausted retries' };
}

/**
 * Run Stage 4 across all enriched contacts.
 *
 * @param {Array} enrichedContacts  Contacts with email from Stage 3
 * @returns {Promise<void>}
 */
async function runStage4(enrichedContacts) {
  logger.stage(4, `Sending personalized emails to ${enrichedContacts.length} contacts via Brevo...`);

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    throw new Error('BREVO_API_KEY is not set in .env');
  }

  // Only send to contacts that have an email
  const sendable = enrichedContacts.filter((c) => c.email);

  if (sendable.length === 0) {
    logger.warn('Stage 4: No contacts with emails to send to.');
    return;
  }

  const results = await rateLimitedLoop(
    sendable,
    (contact) => sendEmail(contact, apiKey),
    RATE_LIMIT.BREVO,
    'email'
  );

  // Summarise
  const sent = results.filter((r) => r.status === 'sent').length;
  const failed = results.filter((r) => r.status === 'failed').length;
  const skipped = results.filter((r) => r.status === 'skipped').length;

  logger.success(`Stage 4 complete — Sent: ${sent} | Failed: ${failed} | Skipped: ${skipped}`);

  // ── Save output ────────────────────────────────────
  const outputPath = path.resolve(OUTPUT_FILES.STAGE4);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(
    outputPath,
    JSON.stringify({ summary: { sent, failed, skipped }, results }, null, 2)
  );
  logger.info(`Stage 4 output saved → ${OUTPUT_FILES.STAGE4}`);
}

module.exports = { runStage4 };











// Thankyou 
