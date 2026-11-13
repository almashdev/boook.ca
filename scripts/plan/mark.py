#!/usr/bin/env python3
"""Writes the build state of each row into docs/handoff/BUILD_PLAN.md (the Status column), from scripts/plan/<release>-status.txt.
Use: python3 scripts/plan/mark.py r1 'Rows in R1'    Prints the counts. Running it again replaces the earlier marks."""
import re, sys
rel, heading = sys.argv[1], sys.argv[2]
WORD = {'DONE': 'Built', 'PART': 'Built in part', 'SERVER': 'Built, runs on the live server', 'OPEN': 'Open', 'NA': 'Does not apply'}
rules = [l.rstrip('\n').split('|') for l in open(f'scripts/plan/{rel}-status.txt') if l.strip() and not l.startswith('#')]
lines = open('docs/handoff/BUILD_PLAN.md').read().split('\n')
start = next(i for i, l in enumerate(lines) if l.strip() == f'### {heading}')
end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith('### ') or lines[i].startswith('## ')), len(lines))
counts, used = {}, set()
for i in range(start, end):
    c = lines[i].split('|')
    if len(c) < 6 or c[1].strip().startswith('Inventory row') or set(c[1].strip()) <= {'-'}: continue
    name = c[1].strip()
    hit = max((r for r in rules if name.startswith(r[1])), key=lambda r: len(r[1]), default=None)
    state, note = (hit[0], hit[2] if len(hit) > 2 else '') if hit else ('OPEN', '')
    if hit: used.add(hit[1])
    counts[state] = counts.get(state, 0) + 1
    status = re.sub(r'^ ?\*\*\[[^\]]*\]\*\* ?', ' ', c[2])
    c[2] = f' **[{WORD[state]}{": " + note if note else ""}]** {status.strip()} '
    lines[i] = '|'.join(c)
open('docs/handoff/BUILD_PLAN.md', 'w').write('\n'.join(lines))
unused = [r[1] for r in rules if r[1] not in used]
print(rel, counts, 'total', sum(counts.values()), 'unused rules:', unused[:8])
