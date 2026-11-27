// Loads engine modules into globalThis.NBAGM for Node (same files the browser build concatenates).
const path = require('path');
const files = require('../src/manifest.json');
for (const f of files) require(path.join(__dirname, '../src', f));
module.exports = globalThis.NBAGM;
