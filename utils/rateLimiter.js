/**
 * ═══════════════════════════════════════════════════
 *  Rate Limiter Utility
 * ═══════════════════════════════════════════════════
 */

const logger = require('./logger');

/**
 * Sleep for a given number of milliseconds.
 * @param {number} ms
 * @returns {Promise<void>}
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Process an array of items with a delay between each,
 * calling the async `handler` for every item.
 *
 * If an item throws, it is logged and skipped — the loop continues.
 *
 * @template T, R
 * @param {T[]}             items      Items to iterate over
 * @param {(item: T, index: number) => Promise<R>} handler Async callback
 * @param {number}          delayMs    Milliseconds to wait between items
 * @param {string}          [label]    Optional label for logging
 * @returns {Promise<R[]>}  Results (may be shorter than items if some failed)
 */
async function rateLimitedLoop(items, handler, delayMs, label = 'item') {
  const results = [];

  for (let i = 0; i < items.length; i++) {
    try {
      const result = await handler(items[i], i);
      if (result !== undefined && result !== null) {
        results.push(result);
      }
    } catch (err) {
      // A handler may flag an error as fatal (e.g. quota exhausted) to abort
      // the whole loop rather than uselessly iterating the remaining items.
      if (err && err.fatal) {
        throw err;
      }
      logger.warn(
        `Skipping ${label} ${i + 1}/${items.length}: ${err.message}`
      );
    }

    // Delay between calls (skip delay after last item)
    if (i < items.length - 1) {
      await sleep(delayMs);
    }
  }

  return results;
}

module.exports = { sleep, rateLimitedLoop };
