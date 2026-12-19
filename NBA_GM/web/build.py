# 빌드: index.html의 <script> 목록 순서대로 JS를 이어 붙여 단일 파일(nba_gm.html)을 만들고,
# 화면 파일(UI_FILES)을 뺀 엔진 파일만으로 화면 없이 도는 묶음(nba_core.js — node·테스트·실행기 sim_node.js용)도 만든다.
# 실행: python3 NBA_GM/web/build.py   (또는 python3 build.py <web 폴더>)
import os, re, sys
d = (sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))).rstrip('/') + '/'
h = open(d + 'index.html').read(); css = open(d + 'style.css').read()
m = re.search(r'(?:<script src="[a-z_0-9]+\.js"></script>)+', h)
if not m: raise SystemExit('빌드 오류: index.html에서 스크립트 목록을 찾지 못했습니다.')
files = re.findall(r'src="([a-z_0-9]+\.js)"', m.group(0))
# 화면 쪽(브라우저 DOM·화면 상태 UI·그리기·보관). 나머지는 엔진 — 엔진은 화면 파일의 이름을 쓰지 않는다(tests/headless_test.js가 확인)
UI_FILES = ['realhist.js', 'logos.js', 'storage.js', 'views.js', 'live.js', 'ui.js', 'inbox.js', 'brief.js', 'timeline.js', 'overview.js', 'watch.js', 'awview.js', 'atview.js', 'cards.js', 'app.js']
miss = [f for f in UI_FILES if f not in files]
if miss: raise SystemExit('빌드 오류: index.html에 없는 화면 파일 ' + ', '.join(miss))
NOEXP = lambda s: s.replace("if (typeof module !== 'undefined') module.exports", "if (false) module.exports")
src = {f: open(d + f).read() for f in files}
js = NOEXP(''.join(src[f] + '\n' for f in files))
core = [f for f in files if f not in UI_FILES]
mt='<meta name="claude:search" content="NBA 단장(GM) 시뮬레이터. 구단을 골라 드래프트, 트레이드, FA 영입, 재계약, 스카우트 운영, 시즌 진행을 하며 우승을 노린다. 어두운 테마의 대시보드 UI에 홈 할 일 체크리스트, 소식함, 드래프트룸이 있다. 프런트 매니지먼트 게임, 농구 GM 게임과 비슷하다.">'
open(d + 'nba_gm.html', 'w').write(h.replace('<title>NBA GM</title>', '<title>NBA GM</title>' + mt).replace('<link rel="stylesheet" href="style.css">', '<style>' + css + '</style>').replace(m.group(0), '<script>' + js + '</script>'))
out = open(d + 'nba_gm.html').read()
if '<script src=' in out or 'function negTick' not in out: raise SystemExit('빌드 오류: 단일 파일에 JS가 인라인되지 않았습니다.')
hdr = '/* NBA 단장 게임 엔진 묶음(화면 없음) — build.py가 만든다. 직접 고치지 말 것. 파일: ' + ' '.join(core) + ' */\n'
open(d + 'nba_core.js', 'w').write(hdr + NOEXP(''.join(src[f] + '\n' for f in core)))
print('built', len(files), 'files ·', len(core), 'core')
