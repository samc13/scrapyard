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

function toMonthKey(createdAt) {
  if (!createdAt) return 'Unknown';
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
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
  const groups = new Map();

  for (const release of releases) {
    if (!release || release.status !== 'RELEASED') continue;

    const releaseType = release.type || 'UNKNOWN_TYPE';
    const repository = release.repository || 'UNKNOWN_REPOSITORY';
    const month = toMonthKey(release.createdAt);
    const key = `${releaseType}||${repository}||${month}`;

    if (!groups.has(key)) {
      groups.set(key, {
        releaseType,
        repository,
        month,
        numberOfReleases: 0,
        authorSet: new Set(),
      });
    }

    const group = groups.get(key);
    group.numberOfReleases += 1;

    const commits = Array.isArray(release.commits) ? release.commits : [];
    for (const commit of commits) {
      const name = commit && typeof commit.commitAuthorName === 'string'
        ? commit.commitAuthorName.trim()
        : '';
      if (name) group.authorSet.add(name);
    }
  }

  return Array.from(groups.values())
    .sort((a, b) => {
      if (a.releaseType !== b.releaseType) return a.releaseType.localeCompare(b.releaseType);
      if (a.repository !== b.repository) return a.repository.localeCompare(b.repository);
      return a.month.localeCompare(b.month);
    })
    .map(group => ({
      releaseType: group.releaseType,
      repository: group.repository,
      month: group.month,
      numberOfReleases: group.numberOfReleases,
      uniqueCommitAuthors: group.authorSet.size,
    }));
}

function toCsv(rows) {
  const lines = [];
  lines.push('ReleaseType,Repository,Month,NumberOfReleases,UniqueCommitAuthors');

  for (const row of rows) {
    lines.push([
      csvEscape(row.releaseType),
      csvEscape(row.repository),
      csvEscape(row.month),
      row.numberOfReleases,
      row.uniqueCommitAuthors,
    ].join(','));
  }

  return lines.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('Usage: node scripts/releaseAuthorsByMonth.js <path-to-json> [--out=/path/to/output.csv]');
    process.exit(1);
  }

  const inputPath = path.resolve(args[0]);
  const outArg = args.find(arg => arg.startsWith('--out='));
  const outputPath = outArg
    ? path.resolve(outArg.split('=')[1])
    : path.join(os.homedir(), 'Downloads', 'ReleaseAuthorsByMonth.csv');

  const releases = parseJsonFile(inputPath);
  const rows = analyze(releases);
  const csv = toCsv(rows);

  fs.writeFileSync(outputPath, csv, 'utf8');
  console.log(`Saved ${rows.length} rows to ${outputPath}`);
}

main();
