'use strict';

const config = require('../config/config');

/**
 * Randomized delay to mimic human browsing — avoids rate-limiting/blocking.
 */
function randomDelay(minMs = config.delayMin, maxMs = config.delayMax) {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Exponential backoff for retrying failed requests.
 */
async function withRetry(fn, maxAttempts = 3, baseDelayMs = 2000) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        const wait = baseDelayMs * Math.pow(2, attempt - 1);
        await new Promise(r => setTimeout(r, wait));
      }
    }
  }
  throw lastErr;
}

module.exports = { randomDelay, withRetry };
