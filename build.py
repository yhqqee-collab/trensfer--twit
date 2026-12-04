#!/usr/bin/env python3
"""src/Main.dc.html → public/ (Cloudflare Pages에 그대로 올릴 정적 파일)

사용법: python3 build.py
- src/Main.dc.html : 디자인 캔버스와 같은 게임 원본
- src/images.json  : 캔버스 이미지 주소(/_blob/…) → public/img/ 파일 이름
"""
import json, re, shutil, pathlib

ROOT = pathlib.Path(__file__).parent
SRC = ROOT / 'src'
OUT = ROOT / 'public'

html = (SRC / 'Main.dc.html').read_text(encoding='utf-8')
images = json.loads((SRC / 'images.json').read_text(encoding='utf-8'))

tpl = re.search(r'<x-dc>[\s\S]*?</x-dc>', html).group(0)
m = re.search(r"<script type=\"text/x-dc\" data-dc-script data-props='([^']*)'>([\s\S]*?)</script>", html)
props_spec, code = json.loads(m.group(1)), m.group(2)

for blob, name in images.items():
    code = code.replace(blob, 'img/' + name)
assert '/_blob/' not in code, '이미지 주소가 images.json에 없음'

props = {k: v.get('default') for k, v in props_spec.items() if not k.startswith('$')}
props.update(json.loads((SRC / 'deploy-props.json').read_text(encoding='utf-8')))

OUT.mkdir(exist_ok=True)
(OUT / 'game.js').write_text(code + '\nwindow.__Component = Component;\n', encoding='utf-8')
(OUT / 'template.js').write_text('window.__TEMPLATE = ' + json.dumps(tpl, ensure_ascii=False) + ';\n', encoding='utf-8')
shutil.copy(SRC / 'runtime.js', OUT / 'runtime.js')
(OUT / 'img').mkdir(exist_ok=True)
for name in set(images.values()):
    shutil.copy(SRC / 'img' / name, OUT / 'img' / name)

(OUT / 'index.html').write_text(f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=auto">
<title>환승연애</title>
<style>
html,body{{margin:0;width:100%;height:100%;background:#0e0d10;overflow:hidden;overscroll-behavior:none;touch-action:pan-y;-webkit-text-size-adjust:100%}}
#stage{{position:fixed;left:50%;top:50%;width:450px;height:800px;transform-origin:center center;overflow:hidden;touch-action:pan-y}}
#stage>div{{width:100%!important;height:100%!important}}
#stage input,#stage textarea{{font-size:max(16px,1em)!important;touch-action:manipulation}}
#stage button,#stage a{{touch-action:manipulation}}
</style>
</head>
<body>
<div id="stage"></div>
<script src="runtime.js?v=20261204-trial2f"></script>
<script src="template.js?v=20261204-trial2f"></script>
<script src="game.js?v=20261204-trial2f"></script>
<script>
(function () {{
  var stage = document.getElementById('stage');
  function fit() {{
    var w = document.documentElement.clientWidth || window.innerWidth;
    var h = window.innerHeight;
    var portrait = h >= w;
    var s = portrait ? Math.min(w / 450, h / 680) : Math.min(w / 450, h / 800);
    stage.style.width = '450px';
    stage.style.height = (portrait ? h / s : 800) + 'px';
    stage.style.transform = 'translate(-50%,-50%) scale(' + s + ')';
  }}
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  function stopZoom(e) {{ if (e.cancelable) e.preventDefault(); }}
  ['gesturestart','gesturechange','gestureend'].forEach(function(type) {{
    document.addEventListener(type, stopZoom, {{passive:false}});
  }});
  ['touchstart','touchmove'].forEach(function(type) {{
    document.addEventListener(type, function(e) {{
      if (e.touches.length > 1) stopZoom(e);
    }}, {{passive:false}});
  }});
  document.addEventListener('dblclick', function(e) {{
    if (!e.target.closest('input,textarea')) stopZoom(e);
  }}, {{passive:false}});
  document.addEventListener('wheel', function(e) {{
    if (e.ctrlKey || e.metaKey) stopZoom(e);
  }}, {{passive:false}});
  document.addEventListener('keydown', function(e) {{
    if ((e.ctrlKey || e.metaKey) && ['+','-','=','0'].indexOf(e.key) !== -1) stopZoom(e);
  }});
  fit();
  window.__game = mountDC({{ html: window.__TEMPLATE, Component: window.__Component, root: stage, props: {json.dumps(props, ensure_ascii=False)} }});
}})();
</script>
</body>
</html>
''', encoding='utf-8')
print('built', OUT)
