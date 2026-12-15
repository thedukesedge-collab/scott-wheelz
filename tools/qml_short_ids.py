#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Part of Refloat Glow, 2026. See FORK_NOTES.md.
# rf252: build step after rjsmin: gives QML ids short names (qab, qac...) to
# save room in the controller's 120 KB screen area. Only ids that are safe
# to rename: defined once, never written as a property (x:), never read as a
# member (.x), never declared as a property / function / signal, never used
# in a string and without an onX handler. Reads stdin, writes stdout.
import collections, re, sys
s=sys.stdin.read()
# split into code and string segments
seg=re.split(r'("(?:[^"\\\n]|\\.)*"|\'(?:[^\'\\\n]|\\.)*\')',s)
code=''.join(seg[0::2]); strs=''.join(seg[1::2])
ids=re.findall(r'\bid:([A-Za-z_]\w*)',code)
cnt=collections.Counter(ids)
words=collections.Counter(re.findall(r'(?<![\w.])[A-Za-z_]\w*',code))
bad=set()
for x in cnt:
    if cnt[x]>1: bad.add(x)  # same id in different components: leave alone
    if re.search(r'\.'+x+r'\b',code): bad.add(x)          # member access .x
    if re.search(r'(?<![\w.])'+x+r'\s*:(?!:)',code.replace('id:'+x,'')) : bad.add(x)  # property assignment x:
    if re.search(r'\b(property|function|signal)\s+(\w+\s+)?'+x+r'\b',code): bad.add(x)
    if re.search(r'\b'+x+r'\b',strs): bad.add(x)
    if re.search(r'\bon'+x[0].upper()+x[1:]+r'\b',code): bad.add(x)
keep={'mainItem','root','state','commands','lights'}  # extra caution
cand=[x for x in cnt if x not in bad and x not in keep and len(x)>3]
# short names
alpha='abcdefghijklmnopqrstuvwxyz'
def gen():
    for a in alpha:
        for b in alpha+'0123456789':
            yield 'q'+a+b  # ids must start lowercase
used=set(re.findall(r'\w+',s))
g=gen();m={}
for x in sorted(cand):  # by name: the same map for every build of the same ids
    n=next(g)
    while n in used: n=next(g)
    m[x]=n
pat=re.compile(r'(?<![\w.])('+'|'.join(map(re.escape,sorted(m,key=len,reverse=True)))+r')\b') if m else None
out=[]
for i,p in enumerate(seg):
    out.append(p if i%2 or not pat else pat.sub(lambda mm:m[mm.group(1)],p))
sys.stdout.write(''.join(out))
import os
if os.environ.get('QML_IDS_MAP'):
    open(os.environ['QML_IDS_MAP'], 'w').write(''.join('%s %s\n' % (v, k) for k, v in m.items()))
sys.stderr.write('renamed %d of %d ids\n'%(len(m),len(cnt)))
