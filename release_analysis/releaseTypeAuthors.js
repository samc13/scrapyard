#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const os = require('os');

function stripBlockComments(str) {
  return str.replace(/\/\*[\s\S]*?\*\//g, '');
}

function parseJsonFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const cleaned = stripBlockComments(raw);
  return JSON.parse(cleaned);
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[",\n]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function analyze(releases) {
  const pairCounts = new Map();

  for (const release of releases) {
    if (!release || release.status !== 'RELEASED') continue;

    const releaseType = release.type || 'UNKNOWN_TYPE';
    const commits = Array.isArray(release.commits) ? release.commits : [];

    for (const commit of commits) {
      const authorName = commit && typeof commit.commitAuthorName === 'string'
        ? commit.commitAuthorName.trim()
        : '';

      if (!authorName) continue;
      const key = `${releaseType}||${authorName}`;
      pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
    }
  }

  return Array.from(pairCounts.entries())
    .map(([pair, commitCount]) => {
      const [releaseType, authorName] = pair.split('||');
      return { releaseType, authorName, commitCount };
    })
    .sort((a, b) => {
      if (a.releaseType !== b.releaseType) return a.releaseType.localeCompare(b.releaseType);
      return a.authorName.localeCompare(b.authorName);
    });
}

function toCsv(rows) {
  const lines = ['releaseType,authorName,commitCount'];
  for (const row of rows) {
    lines.push([
      csvEscape(row.releaseType),
      csvEscape(row.authorName),
      row.commitCount,
    ].join(','));
  }
  return lines.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('Usage: node scripts/releaseTypeAuthors.js <path-to-json> [--out=/path/to/output.csv]');
    process.exit(1);
  }

  const inputPath = path.resolve(args[0]);
  const outArg = args.find(arg => arg.startsWith('--out='));
  const outputPath = outArg
    ? path.resolve(outArg.split('=')[1])
    : path.join(os.homedir(), 'Downloads', 'ReleaseTypeAuthors.csv');

  const releases = parseJsonFile(inputPath);
  const rows = analyze(releases);
  const csv = toCsv(rows);

  fs.writeFileSync(outputPath, csv, 'utf8');
  console.log(`Saved ${rows.length} rows to ${outputPath}`);
}

main();
