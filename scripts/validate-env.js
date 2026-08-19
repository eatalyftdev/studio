#!/usr/bin/env node
/**
 * Secret-safe environment validator for EataLyft.
 *
 * Usage:
 *   node scripts/validate-env.js
 *   node scripts/validate-env.js --file .env.local
 *
 * The validator reports variable names and validation reasons only. It never
 * prints environment values.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const schemaPath = path.join(root, '.env.schema.json');
const args = process.argv.slice(2);
const fileIndex = args.indexOf('--file');
const envFile = fileIndex >= 0 ? args[fileIndex + 1] : null;

function fail(message) {
  console.error(`ENV_VALIDATION_ERROR: ${message}`);
}

if (!fs.existsSync(schemaPath)) {
  fail(`missing schema: ${path.relative(root, schemaPath)}`);
  process.exit(1);
}

let schema;
try {
  schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
} catch (error) {
  fail(`invalid schema JSON: ${error.message}`);
  process.exit(1);
}

const definitions = new Map((schema.variables || []).map((item) => [item.name, item]));
const values = { ...process.env };
const fileNames = new Set();

if (envFile) {
  const absolute = path.resolve(root, envFile);
  if (!fs.existsSync(absolute)) {
    fail(`environment file not found: ${envFile}`);
    process.exit(1);
  }
  for (const line of fs.readFileSync(absolute, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (match) fileNames.add(match[1]);
  }
}

const errors = [];
const warnings = [];
for (const [name, definition] of definitions) {
  const present = envFile ? fileNames.has(name) : values[name] !== undefined && values[name] !== '';
  if (definition.required && !present) errors.push(`${name} is required but missing`);
  if (definition.exposure === 'browser' && definition.secret === true) {
    errors.push(`${name} is marked browser-exposed and secret; remove the public exposure or reclassify the value`);
  }
  for (const alias of definition.deprecated_aliases || []) {
    if ((envFile && fileNames.has(alias)) || (!envFile && values[alias] !== undefined && values[alias] !== '')) {
      warnings.push(`${alias} is deprecated; use ${name}`);
    }
  }
}

if (envFile) {
  for (const name of fileNames) {
    if (name.startsWith('NEXT_PUBLIC_') && /(SECRET|TOKEN|PASSWORD|PRIVATE|SERVICE_ROLE)/.test(name)) {
      errors.push(`${name} uses a public prefix for a secret-like variable`);
    }
  }
}

if (errors.length) {
  for (const error of errors) fail(error);
  for (const warning of warnings) console.warn(`ENV_VALIDATION_WARNING: ${warning}`);
  process.exit(1);
}

console.log(`Environment validation passed (${envFile || 'process environment'}); ${warnings.length} warning(s).`);
for (const warning of warnings) console.warn(`ENV_VALIDATION_WARNING: ${warning}`);
