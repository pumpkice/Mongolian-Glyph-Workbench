"""Python standard-library oracle, no imports from the JS application.
Check the complete 4 by 4 binary input space against the Node build.
This is an implementation check, not an evaluation by a second researcher.
"""
import json
import subprocess
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
NI = ((0,-1),(1,-1),(1,0),(1,1),(0,1),(-1,1),(-1,0),(-1,-1))
CELLS = tuple((i % 4, i // 4) for i in range(16))
NEIGHBOURS = tuple(tuple(1 << (4*(y+j)+x+i) if 0 <= x+i < 4 and 0 <= y+j < 4 else 0
                         for i,j in NI) for x,y in CELLS)

@lru_cache(None)
def removable(pattern, second):
    if not 2 <= pattern.count("1") <= 6 or (pattern + pattern[0]).count("01") != 1:
        return False
    n,e,s,w = pattern[::2]
    if second:
        return "0" in n+e+w and "0" in n+s+w
    return "0" in n+e+s and "0" in e+s+w

@lru_cache(None)
def reference(bits):
    original = bits
    for second in (False,True):
        remove = 0
        remaining = bits
        while remaining:
            cell = remaining & -remaining
            remaining ^= cell
            pattern = "".join("1" if k & bits else "0" for k in NEIGHBOURS[cell.bit_length()-1])
            if removable(pattern,second):
                remove |= cell
        bits &= ~remove
    return bits if original == bits else reference(bits)

JS = """
const G=require('./src/core.js'),out=[];
for(let k=0;k<65536;k++){
 const p=Array.from({length:16},(_,j)=>(k>>j)&1);
 out.push(G.thin(p,4,4).reduce((v,b,i)=>v+(b<<i),0));
}
console.log(JSON.stringify(out));
"""
if __name__ == "__main__":
    outputs = json.loads(subprocess.check_output(["node","-e",JS],cwd=HERE))
    if len(outputs) != 65536:
        raise SystemExit("Missing masks")
    mismatches = [k for k,v in enumerate(outputs) if reference(k) != v]
    gone = sum(1 for i,v in enumerate(outputs) if i and not v)
    print(json.dumps({"binary_masks":len(outputs),"disagreements":len(mismatches),
                      "nonempty_reduced_to_empty":gone,"mismatch_examples":mismatches[:5]}))
    raise SystemExit(bool(mismatches))
