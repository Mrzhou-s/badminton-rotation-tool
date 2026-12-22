from pathlib import Path
import hashlib, zipfile, json, shutil, io
from PIL import Image
root=Path(__file__).resolve().parent
out=root.parent/'outputs'
def digest(buf):return hashlib.sha256(buf).hexdigest().upper()
baseline_dir=root.parent.parent/'v1.0'
baseline=json.loads((root/'baseline.json').read_text(encoding='utf-8-sig'))
for f in baseline:
    original=baseline_dir/f['Path']
    assert digest(original.read_bytes())==f['Hash'],original
app=out/'羽毛球多人轮转助手-1.1.html'
html=app.read_bytes()
assert b'@@' not in html[:850] and b'@@LITE@@' not in html and b'/*BUNDLE*/' not in html
assert html.count(b'<script>')==2 and html.count(b'</script>')==2
assert b'http://127.0.0.1' not in html and 'xwechat_files' not in html.decode('utf8')
assert b'D:/workspace' not in html
for v in ['1.1 简易版','闪动评级','L0.5','L6.5','省队退役','国手级','存为模板','备份全部资料','混双＋男双','自由双打','4 人单打']:
    assert v in html.decode('utf8'), v
for file in out.rglob('*.png'):
    with Image.open(file) as im:im.verify()
def bundle(target,items):
    with zipfile.ZipFile(target,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for dest,file in items.items():
            buf=file.read_bytes()
            if dest.endswith('.txt') and b'\xef\xbb\xbf' not in buf[:3]:
                buf=b'\xef\xbb\xbf'+buf.replace(b'\r\n',b'\n').replace(b'\n',b'\r\n')
            z.writestr(dest,buf)
    with zipfile.ZipFile(target,'r') as zipin:
        assert set(zipin.namelist())==set(items)
        assert not zipin.testzip()
        for dest,origin in items.items():
            if not dest.endswith('.txt'):assert zipin.read(dest)==origin.read_bytes()
            else:assert zipin.read(dest).decode('utf-8-sig').splitlines()==origin.read_text(encoding='utf-8-sig').splitlines()
            assert not dest.startswith('/') and '..' not in dest and not dest.endswith('.jpg')
    print(target.name,target.stat().st_size,len(items))
winbase=root/'output'/'lan-build'
wifi=out/'同网扫码工具-Windows.zip'
phone=out/'羽球助手-1.1-手机分享包.zip'
bundle(wifi,{
 '使用前请读.txt':root/'lan'/'使用前请读.txt',
 'ShuttleLink.exe':winbase/'ShuttleLink.exe',
 'QRCoder.dll':winbase/'QRCoder.dll',
 'QRCoder-LICENSE.txt':winbase/'QRCoder-LICENSE.txt',
 'source/Serve.cs':root/'lan'/'Serve.cs',
 'source/Panel.cs':root/'lan'/'Panel.cs'
})
bundle(phone,{app.name:app,'微信打开指南.png':out/'微信打开指南.png','使用说明与排场规则.txt':out/'使用说明与排场规则.md'})
dest=root/'output'/'release-check'
dest.mkdir(exist_ok=True)
for file in [wifi,phone]:
    with zipfile.ZipFile(file) as z:z.extractall(dest)
assert (dest/app.name).read_bytes()==html
assert (dest/'ShuttleLink.exe').read_bytes().count(html)==1
for n in ['features-edge','features-webkit','features-edge-http']:
    v=json.loads((root/(n+'.json')).read_text(encoding='utf8'))
    assert len(v['success'])==(9 if n.endswith('-http') else 10) and len(v['failures'])==0,n
assert json.load(open('lan-check.json'))['contentBytes']==len(html)
print(len(baseline),'original files unchanged')
print('HTML',len(html),digest(html),'extracted HTML matches embedded program')
details={str(f.relative_to(out)):dict(bytes=f.stat().st_size,sha256=digest(f.read_bytes())) for f in out.rglob('*') if f.is_file()}
(root/'release-results.json').write_text(json.dumps(details,ensure_ascii=False,indent=2),encoding='utf8')

