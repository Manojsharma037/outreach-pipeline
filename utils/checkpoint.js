/**
 * ═══════════════════════════════════════════════════
 *  Safety Checkpoint — Confirm before sending emails
 * ═══════════════════════════════════════════════════
 */

const inquirer = require('inquirer');
const chalk = require('chalk');
const logger = require('./logger');

/**
 * Display a summary dashboard and prompt the user
 * to confirm before emails are fired.
 *
 * @param {Object} data
 * @param {string[]} data.domains         Lookalike domains from Stage 1
 * @param {Array}    data.contacts        Decision-makers from Stage 2
 * @param {Array}    data.enriched        Enriched contacts with emails from Stage 3
 * @returns {Promise<void>}  Resolves if user confirms, exits process if not.
 */
async function runCheckpoint({ domains, contacts, enriched }) {
  // Filter to contacts that actually have an email
  const sendable = enriched.filter((c) => c.email);
  const sampleSize = Math.min(3, sendable.length);
  const samples = sendable.slice(0, sampleSize);

  // Build the sample lines
  const sampleLines = samples
    .map(
      (c) =>
        `║  • ${c.first_name || 'N/A'} ${c.last_name || ''} (${c.title || 'N/A'}) — ${c.company_domain || 'N/A'}`
    )
    .map((line) => line.padEnd(46) + '║');

  console.log('');
  console.log(chalk.cyan('╔══════════════════════════════════════════════╗'));
  console.log(chalk.cyan('║') + chalk.bold.white('         OUTREACH PIPELINE — READY TO SEND    ') + chalk.cyan('║'));
  console.log(chalk.cyan('╠══════════════════════════════════════════════╣'));
  console.log(chalk.cyan('║') + `  Lookalike companies found:    ${chalk.bold.white(String(domains.length).padStart(4))}           ` + chalk.cyan('║'));
  console.log(chalk.cyan('║') + `  Decision-makers identified:   ${chalk.bold.white(String(contacts.length).padStart(4))}           ` + chalk.cyan('║'));
  console.log(chalk.cyan('║') + `  Emails resolved:              ${chalk.bold.white(String(sendable.length).padStart(4))}           ` + chalk.cyan('║'));
  console.log(chalk.cyan('║') + `  Emails about to be sent:      ${chalk.bold.white(String(sendable.length).padStart(4))}           ` + chalk.cyan('║'));
  console.log(chalk.cyan('╠══════════════════════════════════════════════╣'));
  console.log(chalk.cyan('║') + '  Sample recipients:                          ' + chalk.cyan('║'));

  for (const line of sampleLines) {
    console.log(chalk.cyan(line));
  }

  if (sendable.length > sampleSize) {
    const moreMsg = `║  • ... and ${sendable.length - sampleSize} more`;
    console.log(chalk.cyan(moreMsg.padEnd(47) + '║'));
  }

  console.log(chalk.cyan('╚══════════════════════════════════════════════╝'));
  console.log('');

  if (sendable.length === 0) {
    logger.warn('No sendable emails found — nothing to send. Exiting.');
    process.exit(0);
  }

  const { proceed } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'proceed',
      message: `Proceed and send all ${sendable.length} emails?`,
      default: false,
    },
  ]);

  if (!proceed) {
    logger.info('Aborted by user. No emails were sent.');
    process.exit(0);
  }

  logger.success('User confirmed — proceeding to send emails...');
}

module.exports = { runCheckpoint };
