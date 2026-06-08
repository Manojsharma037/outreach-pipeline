/**
 * ═══════════════════════════════════════════════════
 *  Logger Utility — Colored console output
 * ═══════════════════════════════════════════════════
 */

const chalk = require('chalk');

/**
 * Returns a formatted ISO timestamp string.
 */
function timestamp() {
  return chalk.gray(`[${new Date().toISOString()}]`);
}

const logger = {
  /**
   * Informational message (blue).
   * @param {string} msg
   */
  info(msg) {
    console.log(`${timestamp()} ${chalk.blue('ℹ')}  ${chalk.blue(msg)}`);
  },

  /**
   * Success message (green).
   * @param {string} msg
   */
  success(msg) {
    console.log(`${timestamp()} ${chalk.green('✔')}  ${chalk.green(msg)}`);
  },

  /**
   * Warning message (yellow).
   * @param {string} msg
   */
  warn(msg) {
    console.log(`${timestamp()} ${chalk.yellow('⚠')}  ${chalk.yellow(msg)}`);
  },

  /**
   * Error message (red).
   * @param {string} msg
   */
  error(msg) {
    console.log(`${timestamp()} ${chalk.red('✖')}  ${chalk.red(msg)}`);
  },

  /**
   * Stage header message (bold magenta prefix).
   * @param {number} n   Stage number (1-4)
   * @param {string} msg Description of what the stage is doing
   */
  stage(n, msg) {
    console.log(
      `${timestamp()} ${chalk.bold.magenta(`[Stage ${n}]`)} ${chalk.white(msg)}`
    );
  },
};

module.exports = logger;
