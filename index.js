#!/usr/bin/env node

/**
 * ═══════════════════════════════════════════════════════════════
 *  OUTREACH PIPELINE — Main Entry Point
 * ═══════════════════════════════════════════════════════════════
 *
 *  Usage:  node index.js <company.domain>
 *
 *  Runs all 4 stages automatically:
 *    Stage 1  →  Ocean.io       →  Find lookalike companies
 *    Stage 2  →  Prospeo        →  Find decision-makers + LinkedIn
 *    Stage 3  →  Eazyreach      →  Resolve LinkedIn → verified emails
 *    Stage 4  →  Brevo          →  Send personalized outreach emails
 *
 *  A safety checkpoint is shown between Stage 3 and Stage 4.
 * ═══════════════════════════════════════════════════════════════
 */

// Load environment variables FIRST
require('dotenv').config();

const chalk = require('chalk');
const logger = require('./utils/logger');
const { runStage1 } = require('./stages/stage1_ocean');
const { runStage2 } = require('./stages/stage2_prospeo');
const { runStage3 } = require('./stages/stage3_eazyreach');
const { runStage4 } = require('./stages/stage4_brevo');
const { runCheckpoint } = require('./utils/checkpoint');

/**
 * Print a stylised banner.
 */
function printBanner() {
  console.log('');
  console.log(chalk.bold.cyan('  ╔═══════════════════════════════════════════════════╗'));
  console.log(chalk.bold.cyan('  ║') + chalk.bold.white('   🚀  OUTREACH PIPELINE  v1.0.0                  ') + chalk.bold.cyan('║'));
  console.log(chalk.bold.cyan('  ║') + chalk.gray('   Domain → Lookalikes → Contacts → Emails → Sent ') + chalk.bold.cyan('║'));
  console.log(chalk.bold.cyan('  ╚═══════════════════════════════════════════════════╝'));
  console.log('');
}

/**
 * Main pipeline orchestrator.
 */
async function main() {
  const seedDomain = process.argv[2];

  if (!seedDomain) {
    console.error(chalk.red('\n  ✖  Usage: node index.js <company.domain>\n'));
    console.error(chalk.gray('  Example: node index.js acme.com\n'));
    process.exit(1);
  }

  printBanner();
  logger.info(`Starting outreach pipeline for: ${chalk.bold(seedDomain)}`);
  console.log('');

  const startTime = Date.now();

  // ── Stage 1: Find lookalike companies ──────────────
  const domains = await runStage1(seedDomain);
  console.log('');

  // ── Stage 2: Find decision-makers ─────────────────
  const contacts = await runStage2(domains);
  console.log('');

  // ── Stage 3: Resolve emails ────────────────────────
  const enriched = await runStage3(contacts);
  console.log('');

  // ── Safety Checkpoint ─────────────────────────────
  await runCheckpoint({ domains, contacts, enriched });
  console.log('');

  // ── Stage 4: Send emails ──────────────────────────
  await runStage4(enriched);

  // ── Done ──────────────────────────────────────────
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log('');
  console.log(chalk.bold.green('  ✅  Pipeline complete!'));
  console.log(chalk.gray(`  Total time: ${elapsed}s`));
  console.log('');
}

// ── Run ──────────────────────────────────────────────
main().catch((err) => {
  logger.error(`Pipeline failed: ${err.message}`);
  if (process.env.DEBUG) {
    console.error(err);
  }
  process.exit(1);
});
