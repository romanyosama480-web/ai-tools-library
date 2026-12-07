// Builds a throwaway rules file that denies writes to meta/theme, plus a firebase config that
// points at it, so the save-refusal path can be exercised for real. Written from the shipped
// rules rather than kept as a copy, so it cannot drift.
//   node tests/deny-rules.mjs   ->   /tmp/deny.rules and /tmp/fb-deny.json
import { readFileSync, writeFileSync } from 'node:fs';

const rules = readFileSync('firestore.rules', 'utf8');
const target = `    match /meta/theme {
      allow read: if true;
      allow write: if isFullOwner();
    }`;
if (!rules.includes(target)) {
  console.error('DENY-RULES-FAIL the meta/theme rule is not the shape this script edits');
  process.exit(1);
}
writeFileSync('/tmp/deny.rules', rules.replace(target, `    match /meta/theme {
      allow read: if true;
      allow write: if false;
    }`));

const cfg = JSON.parse(readFileSync('firebase.json', 'utf8'));
cfg.firestore.rules = 'deny.rules';
writeFileSync('/tmp/fb-deny.json', JSON.stringify(cfg, null, 2));
console.log('DENY-RULES-OK /tmp/deny.rules /tmp/fb-deny.json');
