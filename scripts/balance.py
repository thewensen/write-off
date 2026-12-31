# Runs balance.test.ts for every rule at the same time and sums it up. Usage: N=1 python3 scripts/balance.py
import collections, os, subprocess
R = ['light', 'loud', 'static', 'day', 'magnet', 'echo']
P = [subprocess.Popen(['npx', 'vitest', 'run', '--dir', 'scripts', 'balance', '--disable-console-intercept'], env={**os.environ, 'RULE': r}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for r in R]
rows = [l.strip().split(',') for p in P for l in p.communicate()[0].split('\n') if l.startswith('RUN,')]
def table(name, key):
    d = collections.defaultdict(list)
    for r in rows: d[key(r)].append((float(r[4]), int(r[5])))
    print(name); [print('  %-34s %5.1f s  downs %.2f' % (k if isinstance(k, str) else ' '.join(k), sum(x for x, _ in v) / len(v), sum(x for _, x in v) / len(v))) for k, v in sorted(d.items(), key=lambda kv: sum(x for x, _ in kv[1]) / len(kv[1]))]
    return {k: sum(x for x, _ in v) / len(v) for k, v in d.items()}
print(len(rows), 'fights')
table('Rules', lambda r: r[1]); table('Makers', lambda r: r[2]); table('Types', lambda r: r[3]); table('Guns', lambda r: (r[2], r[3]))
for i, what in ((2, 'maker'), (3, 'type')):
    d = table('', lambda r: (r[1], r[i])) if False else {}
    for r in rows: d.setdefault((r[1], r[i]), []).append(float(r[4]))
    print('Best', what, 'per rule:', {q: min((sum(v) / len(v), k[1]) for k, v in d.items() if k[0] == q)[1] for q in R})
