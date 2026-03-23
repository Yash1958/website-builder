'use strict';

const fs = require('fs');
const path = require('path');

const LOG_DIR = './logs';
if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });

const logFile = path.join(LOG_DIR, `run_${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
const stream = fs.createWriteStream(logFile, { flags: 'a' });

const LEVELS = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 };
const COLORS = { DEBUG: '\x1b[36m', INFO: '\x1b[32m', WARN: '\x1b[33m', ERROR: '\x1b[31m', RESET: '\x1b[0m' };

function log(level, agent, message, data = null) {
  const ts = new Date().toISOString();
  const prefix = `[${ts}] [${level}] [${agent}]`;
  const line = data ? `${prefix} ${message} ${JSON.stringify(data)}` : `${prefix} ${message}`;

  // Console with color
  const color = COLORS[level] || COLORS.RESET;
  console.log(`${color}${prefix}${COLORS.RESET} ${message}${data ? ' ' + JSON.stringify(data, null, 0) : ''}`);

  // File without color
  stream.write(line + '\n');
}

const logger = {
  debug: (agent, msg, data) => log('DEBUG', agent, msg, data),
  info:  (agent, msg, data) => log('INFO',  agent, msg, data),
  warn:  (agent, msg, data) => log('WARN',  agent, msg, data),
  error: (agent, msg, data) => log('ERROR', agent, msg, data),
  separator: (label) => {
    const line = `${'═'.repeat(60)}`;
    console.log(`\x1b[35m${line}\x1b[0m`);
    if (label) console.log(`\x1b[35m  ${label}\x1b[0m`);
    stream.write(`${line}\n${label ? label + '\n' : ''}`);
  }
};

module.exports = logger;
