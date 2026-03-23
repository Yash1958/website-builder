'use strict';

const fs   = require('fs');
const path = require('path');
const config = require('../config/config');

const OUTPUT_DIR = config.outputDir;
if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });

function saveJSON(filename, data) {
  const filePath = path.join(OUTPUT_DIR, filename);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  return filePath;
}

function loadJSON(filename) {
  const filePath = path.join(OUTPUT_DIR, filename);
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function appendJSON(filename, records) {
  const existing = loadJSON(filename) || [];
  const merged = [...existing, ...records];
  return saveJSON(filename, merged);
}

module.exports = { saveJSON, loadJSON, appendJSON, OUTPUT_DIR };
