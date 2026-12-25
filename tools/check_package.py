"""Compare local extracted files to SHA256SUMS. Integrity, not a digital signature."""
from pathlib import Path
import hashlib
import sys
base=Path(__file__).resolve().parents[1]
manifest=(base/'SHA256SUMS').read_text(encoding='utf-8').splitlines()
expected={line[66:]:line[:64] for line in manifest}
actual={p.relative_to(base).as_posix():hashlib.sha256(p.read_bytes()).hexdigest()
        for p in base.rglob('*') if p.is_file() and ".git" not in p.relative_to(base).parts and p!=base/'SHA256SUMS'
        and '__pycache__' not in p.parts and p.name not in ('.DS_Store','Thumbs.db','desktop.ini')}
issues=[n for n in sorted(actual.keys()|expected.keys()) if actual.get(n)!=expected.get(n)]
if issues:
    print('Missing, changed or extra files:', *issues,sep='\n')
    sys.exit(1)
print('OK',len(expected),'files match SHA256SUMS')
