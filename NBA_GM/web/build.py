d='/home/user/nba-gm-/NBA_GM/web/'
h=open(d+'index.html').read();css=open(d+'style.css').read()
js=''.join(open(d+f).read()+'\n' for f in('engine.js','realdata.js','real.js','game.js','talk.js','trade_talk.js','logos.js','app.js')).replace("if (typeof module !== 'undefined') module.exports","if (false) module.exports")
mt='<meta name="claude:search" content="NBA 단장(GM) 시뮬레이터. 구단을 골라 드래프트, 트레이드, FA 영입, 재계약, 스카우트 운영, 시즌 진행을 하며 우승을 노린다. 어두운 테마의 대시보드 UI에 홈 할 일 체크리스트, 소식함, 드래프트룸이 있다. 프런트 매니지먼트 게임, 농구 GM 게임과 비슷하다.">'
open(d+'nba_gm.html','w').write(h.replace('<title>NBA GM</title>','<title>NBA GM</title>'+mt).replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>').replace('<script src="engine.js"></script><script src="realdata.js"></script><script src="real.js"></script><script src="game.js"></script><script src="talk.js"></script><script src="trade_talk.js"></script><script src="logos.js"></script><script src="app.js"></script>','<script>'+js+'</script>'))
