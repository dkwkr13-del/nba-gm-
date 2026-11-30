// First-season guide: a checklist that completes itself from what the player actually does, an assistant-GM
// letter with the basic loop, and short per-screen help texts (used by the UI's "?" button).
(function (G) {
  'use strict';
  const STEPS = [
    { k: 'mail', t: '수신함에서 구단주의 환영 편지 읽기', v: 'mail', done: w => (w.mail && w.mail.items || []).some(m => m.subject === '부임을 환영합니다' && m.read) },
    { k: 'owner', t: '구단주·목표 화면에서 시즌 목표와 예산 확인', v: 'owner', done: w => !!(w.guide.visited.owner) },
    { k: 'roster', t: '로스터를 정규 계약 13~15명으로 맞추기', v: 'roster', done: w => { const rc = G.CBA.rosterCounts(w, w.userTid); return !!w.guide.visited.roster && rc.standard >= 13 && rc.standard <= 15; } },
    { k: 'dev', t: '로스터 화면 아래 육성 프로그램에서 유망주 1명 지정', v: 'roster', done: w => G.DevProgram && (G.DevProgram.plans(w, w.userTid).length > 0 || !!G.DevProgram.mentor(w, w.userTid)) },
    { k: 'trade', t: '트레이드 센터 둘러보기 (다른 구단 선수 문의)', v: 'trade', done: w => !!w.guide.visited.trade },
    { k: 'start', t: '정규시즌 개막 (상단 오른쪽 버튼)', v: 'home', done: w => w.phase !== 'preseason' || w.season > w.guide.season },
    { k: 'reply', t: '답장이 필요한 편지에 첫 답장 보내기', v: 'mail', done: w => (w.mail && w.mail.items || []).some(m => m.replied && !m.replied.auto) },
    { k: 'block', t: '트레이드 마감 전에 블록 등록 또는 제안 1건', v: 'trade', done: w => ((w.teams[w.userTid].tradeBlock || []).length > 0) || Object.values(w.trades || {}).some(t => t.initiator === w.userTid && t.status !== 'draft') },
    { k: 'card', t: '시즌 종료 후 GM 성적표 확인', v: 'mail', done: w => (w.mail && w.mail.items || []).some(m => m.card && m.read) },
  ];
  function ensure(world) {
    if (!world.guide) world.guide = { on: true, season: world.season, visited: {} };
    return world.guide;
  }
  function status(world) {
    const g = ensure(world);
    const steps = STEPS.map(s => ({ k: s.k, t: s.t, v: s.v, done: !!s.done(world) }));
    const next = steps.find(s => !s.done) || null;
    return { on: g.on && !!next, steps, next, done: steps.filter(s => s.done).length, total: steps.length };
  }
  function visit(world, view) { const g = ensure(world); g.visited[view] = 1; }
  function welcomeLetter(world) {
    if (!G.Mail) return;
    G.Mail.send(world, { cat: 'staff', from: { name: '어시스턴트 GM', role: '프런트 오피스' }, subject: '첫 시즌 업무 안내', body: [
      '단장님, 업무를 시작하시기 전에 한 시즌의 흐름을 정리했습니다.',
      '1) 프리시즌: 구단주 목표를 확인하고, 로스터를 13~15명으로 맞추고, 육성 프로그램(유망주 훈련 계획·멘토)을 정합니다.',
      '2) 정규시즌: 상단 버튼으로 하루·일주일·다음 이벤트 단위로 진행합니다. 답장이 필요한 편지가 오면 진행이 멈춥니다.',
      '3) 트레이드 마감 전: 트레이드 센터에서 제안하거나 블록에 올립니다. 선수 가치는 우리 스카우팅 관측치라 실제와 다를 수 있습니다.',
      '4) 시즌 종료: 결산 편지와 GM 성적표가 오고, 구단주가 오프시즌 방향을 묻습니다.',
      '5) 드래프트 → FA: 지명 차례에 멈추고, FA 시장에서 오퍼를 냅니다. 캡과 예외 규정은 계약·샐러리캡 화면에서 확인합니다.',
      'GM 홈의 "첫 시즌 가이드" 체크리스트가 진행 상황을 자동으로 표시합니다. 각 화면 제목 옆 "?" 버튼에는 짧은 도움말이 있습니다.'],
      action: { a: 'nav', v: 'home', label: 'GM 홈(가이드)' } });
  }
  const HELP = {
    home: '구단 현황, 최근·다음 경기, 결정이 필요한 알림을 모아 봅니다. 첫 시즌에는 가이드 체크리스트가 표시됩니다.',
    mail: '구단주·선수·에이전트·리그·언론의 편지입니다. "답장" 표시가 있는 편지는 기한 안에 답하지 않으면 기본 답으로 처리되고, 답에 따라 신뢰·관계·기분이 바뀝니다.',
    owner: '구단주 성향, 시즌 목표(승수·플레이오프·예산), 구단 운영 방향, 홈 구장 상태를 봅니다. 시즌 말 평가로 구단주 신뢰가 오르내리고, 너무 낮아지면 경질됩니다.',
    roster: '선수 계약·기록·기분과 육성 프로그램(훈련 계획·멘토)을 관리합니다. OVR은 우리 스카우팅 관측치이며 ± 범위만큼 불확실합니다.',
    coach: '감독의 철학과 전술 성향, 로테이션 방침을 봅니다.',
    staff: '스카우팅·의료·육성 스태프 수준을 정합니다. 수준이 높을수록 비용이 들고, 정보 정확도·부상 관리·성장이 좋아집니다.',
    health: '부상자와 의료 리포트입니다. 예상 복귀일은 추정치입니다.',
    trade: '자산을 골라 제안하면 상대가 평가해 수락·거절·역제안합니다. 오른쪽 CBA 패널이 연봉 매칭·에이프런·Stepien 규정을 실시간으로 검사합니다.',
    inbox: '진행 중인 트레이드 협상, FA 오퍼, 지난 협상을 봅니다.',
    fa: 'FA 선수에게 오퍼를 냅니다. 선수는 돈·역할·우승 가능성·시장·에이전시 관계·GM 평판을 따져 결정합니다. 관심 전달 → 미팅(설득 방향) → 구두 합의 → 서명 순서이고, 첫 6일(모라토리엄)의 합의는 6일차에 서명됩니다. 시즌 중에는 웨이버 와이어(2일)와 마감 후 바이아웃 영입전이 열립니다.',
    cap: '페이롤, 캡·사치세·에이프런, 사용 가능한 예외(MLE·BAE·TPE), 데드머니를 봅니다.',
    draft: '유망주 보드, 드래프트 진행, 보유 픽을 봅니다. 확장·분산 드래프트도 여기서 직접 지명합니다.',
    season: '순위, 일정, 박스스코어, 리그 기록과 시뮬레이션 사실성 지표를 봅니다.',
    players: '리그 전체 선수를 검색·정렬합니다.',
    compare: '선수 두 명 이상을 나란히 비교합니다.',
    world: '29개 구단의 전력·재정·단장 성향과 관계, 사무국 규정·노사·확장 현황을 봅니다.',
    news: '리그 뉴스입니다. "소식통" 표시는 확인되지 않은 루머일 수 있습니다.',
    history: '리그 연표, 우승, 수상, 시즌 요약, 드래프트, 명예의 전당입니다.',
    career: 'GM 평판, 시즌 성적표, 경력과 드래프트 기록입니다. 평판은 경질 뒤 받는 제안과 새 구단주의 첫 신뢰에 영향을 줍니다.',
    log: '내가 내린 결정과 확정 원장(모든 거래·계약 기록)입니다.',
    settings: '저장·불러오기, 알림 정지 조건, 난이도 등을 설정합니다.',
  };
  G.Guide = { STEPS, ensure, status, visit, welcomeLetter, HELP };
})(globalThis.NBAGM = globalThis.NBAGM || {});
