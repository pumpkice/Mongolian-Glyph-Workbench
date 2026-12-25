"""Optional offline UI integration checks on synthetic data only.
Install playwright and Chromium as described in docs/TESTING.md.
"""
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright,expect

ROOT=Path(__file__).resolve().parents[1]
EX=ROOT/'examples'
def run(engine, tmp):
    opt={'headless':True}
    if os.environ.get("MGW_CHROMIUM"):
        opt.update(executable_path=os.environ['MGW_CHROMIUM'],args=['--disable-gpu'])
    browser=engine.chromium.launch(**opt)
    context=browser.new_context(offline=True, viewport={'width':1360,'height':960},accept_downloads=True)
    page=context.new_page()
    page.set_default_timeout(8000)
    errors=[];outbound=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda r: outbound.append(r.url) if r.url.startswith(('http:','https:')) else None)
    def by(name):return page.locator('#'+name)
    def click(name):by(name).click()
    def get(name,filename):
        with page.expect_download() as result: click(name)
        path=tmp/filename
        result.value.save_as(path)
        return path
    def verify(path,success=True):
        cmd=[sys.executable,'-B',str(ROOT/'tools'/'verify_trace.py'),str(path),str(EX)]
        val=subprocess.run(cmd,capture_output=True,text=True,encoding='utf-8',errors='replace')
        if (val.returncode==0)!=success:raise AssertionError(val.stderr+val.stdout)
    def expect_true(ok,info):
        if not ok:raise AssertionError(info)
    tally=[]
    def passed(name):
        tally.append(name)
        print("PASS",len(tally),name)
    page.goto((ROOT/'index.html').as_uri())
    expect(by('hits')).to_have_text('4 个部件')
    expect(by('selected')).to_contain_text('2 / 4')
    expect(by('measures')).to_contain_text('10338')
    passed('Cold start and reference ink count')
    for v in ['182a','ᠪ','b','U+182A']:
        by('query').fill(v)
        expect(by('hits')).to_have_text('4 个部件')
    by('page').select_option('B')
    expect(by('hits')).to_have_text('2 个部件')
    by('page').select_option('')
    by('query').fill('U+183D')
    expect(by('hits')).to_have_text('0 个部件')
    by('query').fill('b')
    passed('Exact search, page and empty result')
    for item in ['A02','B02']:page.locator('.card[data-id="'+item+'"]').click()
    expect(by('selected')).to_contain_text('4 / 4')
    expect(by('trace')).to_contain_text('未关联 / 未关联')
    click('reset')
    page.locator('.card[data-id="A03"]').click()
    expect(by('feedback')).to_contain_text('已选满')
    click('clear');by('query').fill('182A');click('sample')
    passed('Four-slot cap and unknown parents')
    for m in ['原图','轮廓','墨迹','负形','骨架','叠加']:
        by('modes').get_by_text(m,exact=True).click()
        expect(by('panels').locator('canvas')).to_have_count(1 if m=='叠加' else 2)
    by('scale').check()
    f=get('png','overlay.png')
    expect_true(f.read_bytes()[:8]==b'\x89PNG\r\n\x1a\n','bad PNG')
    passed('Layers, scale and PNG export')
    by('threshold').focus();by('threshold').press('Home')
    expect(by('panels')).to_contain_text('未检测到墨迹')
    click('default')
    expect(by('measures')).to_contain_text('406')
    passed('Empty ink is explicit and reversible')
    by('decision').select_option('边界待查');by('memo').fill('fixture-check');click('save')
    f=get('export','notes.json');verify(f)
    click('demo');expect(by('memo')).to_have_value('')
    by('sidecar').set_input_files(f)
    expect(by('memo')).to_have_value('fixture-check')
    by('threshold').press('ArrowRight')
    expect(by('memo')).to_have_value('')
    click('default');expect(by('memo')).to_have_value('fixture-check')
    passed('Review round trip and threshold isolation')
    for kind in ['hash','metric']:
        payload=json.loads(f.read_text('utf-8'))
        if kind=='hash':payload['entries'][0]['source']['sha256']='0'*64
        else:payload['entries'][0]['measurements']['skeleton']+=1
        bad=tmp/(kind+'.json');bad.write_text(json.dumps(payload),encoding='utf-8')
        by('sidecar').set_input_files(bad)
        expect(by('feedback')).to_contain_text('未载入')
        if kind=='hash':verify(bad,False)
    passed('Modified source digest or measurement rejected')
    click('demo');expect(by('feedback')).to_be_hidden()
    f=get('evidence','selected.json');verify(f)
    expect_true(json.loads(f.read_text('utf-8'))['entries'][0]['source']['word']['id']=='A-W1','wrong parent')
    passed('Independent source and relation verification')
    page.locator('summary').first.click()
    sw=get('sweep','sweep.json');verify(sw)
    obj=json.loads(sw.read_text('utf-8'))
    expect_true(len(obj['entries'])==12,'expected 4 x 3 entries')
    print('A01:',[(x['threshold'],x['measurements']['skeleton']) for x in obj['entries'][:3]])
    passed('Batch threshold sweep')
    by('files').set_input_files(EX/'demo.json')
    expect(by('dataset')).to_contain_text('本地导入')
    expect(by('save')).to_be_disabled()
    expect(by('trace')).to_contain_text('缺少同名图像')
    passed('Metadata-only trace without invented pixels')
    by('files').set_input_files([EX/f for f in ['C.txt','C.png','classes.txt']])
    expect(by('trace')).to_contain_text('YOLO-L0001')
    verify(get('evidence','yolo.json'))
    passed('YOLO row and class-map verification')
    by('files').set_input_files([EX/f for f in ['demo.json','A.png','B.png','atlas.json','shape0.json']])
    expect(by('auditNote')).to_contain_text('骨架 2 px')
    by('modes').get_by_text('存档骨架',exact=True).click()
    by('modes').get_by_text('骨架差异',exact=True).click()
    f=get('evidence','archive.json');verify(f)
    ar=json.loads(f.read_text('utf-8'))['entries'][0]
    expect_true(ar['measurements']['skeleton']==ar['archive']['skeleton']==406 and ar['archive']['skeleton_xor']==2,'displacement')
    passed('Matched counts, unequal pixel locations')
    by('files').set_input_files([EX/'C.txt'])
    expect(by('feedback')).to_contain_text('classes.txt')
    expect(by('auditNote')).to_contain_text('骨架 2 px')
    passed('Failed import preserves previous study')
    page.set_viewport_size({'width':390,'height':860})
    expect_true(page.evaluate('document.documentElement.scrollWidth <= 390'),'horizontal overflow')
    passed('Narrow viewport')
    page.goto((ROOT/'tests/index.html').as_uri())
    expect(by('summary')).to_contain_text('40 / 40')
    expect_true(not errors and not outbound,str((errors,outbound)))
    passed('In-browser core suite and offline network observation')
    print('OK',len(tally),'scenarios. Browser',browser.version)
    browser.close()
if __name__=='__main__':
    with sync_playwright() as pw, TemporaryDirectory() as td:run(pw,Path(td))
