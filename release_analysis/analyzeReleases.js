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

function getApproverByAction(auditEvents, action) {
  if (!Array.isArray(auditEvents) || auditEvents.length === 0) return null;
  let approver = null;
  let latest = null;
  for (const ev of auditEvents) {
    if (ev && ev.action === action) {
      const t = ev.eventTime ? new Date(ev.eventTime).getTime() : 0;
      if (latest === null || t > latest) {
        latest = t;
        approver = ev.engineerName || null;
      }
    }
  }
  return approver;
}

function analyzeFlat(releases) {
  const released = releases.filter(r => r && r.status === 'RELEASED');
  const rows = [];
  for (const r of released) {
    const businessApprover = getApproverByAction(r.auditEvents, 'Business - Approved') || 'Unknown';
    const technicalApprover = getApproverByAction(r.auditEvents, 'Technical - Approved') || 'Unknown';
    rows.push({
      type: r.type || 'UNKNOWN_TYPE',
      businessApprover,
      technicalApprover,
      uid: r.uid,
      repository: r.repository,
      createdAt: r.createdAt,
      commitCount: Array.isArray(r.commits) ? r.commits.length : 0,
    });
  }
  return rows;
}

// Deprecated table/json/summary functions retained for reference but unused.

function formatJson(byType) {
  const obj = {};
  for (const [type, approverMap] of byType.entries()) {
    obj[type] = {};
    for (const [approver, list] of approverMap.entries()) {
      obj[type][approver] = {
        count: list.length,
        releases: list,
      };
    }
  }
  return JSON.stringify(obj, null, 2);
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[",\n]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function formatRawCsv(rows) {
  const lines = [];
  lines.push('Type,Business Approver,Technical Approver,UID,Repository,CreatedAt,Total Commits');
  for (const r of rows) {
    lines.push([
      csvEscape(r.type),
      csvEscape(r.businessApprover),
      csvEscape(r.technicalApprover),
      csvEscape(r.uid),
      csvEscape(r.repository),
      csvEscape(formatDateDDMMYYYY(r.createdAt)),
      r.commitCount
    ].join(','));
  }
  return lines.join('\n');
}

function formatDateDDMMYYYY(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = String(d.getUTCFullYear());
  return `${day}-${month}-${year}`;
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('Usage: node scripts/analyzeReleases.js <path-to-json>');
    process.exit(1);
  }

  const fileArg = args[0];

  const filePath = path.resolve(fileArg);
  const releases = parseJsonFile(filePath);
  const rows = analyzeFlat(releases);
  const csv = formatRawCsv(rows);
  const outPath = path.join(os.homedir(), 'Downloads', 'RawReleaseData.csv');
  fs.writeFileSync(outPath, csv, 'utf8');
  console.log(`Saved ${rows.length} releases to ${outPath}`);
}

main();
