// New-game options (v0.31): the user's GM personality and career background, and the owner's type for the user's club.
// Each choice has concrete mechanical effects (listed in the start screen); none of them touches game results directly.
(function (G) {
  'use strict';
  const { clamp } = G.util;
  const PERSONALITY = {
    balanced: { label: '균형형', desc: '특별한 보정 없음.' },
    analytics: { label: '분석형', desc: '우리 관측 오차 −12%. 분석형 AI 단장은 우리 제안을 더 의심합니다(기존 규칙).', sigma: 0.88 },
    relationship: { label: '관계형', desc: '모든 단장과의 관계 +0.5, 에이전시 관계 +0.5로 시작. 관측 오차 +5%.', rel: 0.5, agency: 0.5, sigma: 1.05 },
    developer: { label: '육성형', desc: '육성 프로그램 슬롯 +1. 구단주 인내심 +0.05.', devSlot: 1, patience: 0.05 },
    dealmaker: { label: '딜메이커', desc: 'AI 구단의 트레이드 제안 전화 ×1.6, AI가 요구하는 마진 −0.5%p. 구단주 인내심 −0.05.', calls: 1.6, margin: -0.005, patience: -0.05 },
  };
  const CAREER = {
    rookie: { label: '신인 GM', desc: '평판 보통. 구단주는 일단 지켜보는 입장에서 시작합니다(기본 설정).', trust: 55 },
    veteran: { label: '경력직 GM', desc: '다른 두 구단을 거친 경력. 업계 평판과 다른 단장들과의 안면이 앞서고, 구단주의 첫인상도 좋은 편입니다.', trust: 60, rep: 8, rel: 0.3, pastJobs: 2 },
    formerPlayer: { label: '선수 출신', desc: '언론이 호의적이고 선수·에이전시와 가깝습니다. 구단주의 첫인상은 보통 이상.', trust: 57, media: 10, agency: 0.5 },
    scout: { label: '스카우트 출신', desc: '유망주를 보는 눈이 조금 더 정확합니다. 구단주는 지켜보는 입장에서 시작합니다.', trust: 55, prospectSigma: 0.9 },
  };
  const OWNER = {
    random: { label: '무작위', desc: '시장 규모에 따른 무작위 성향.' },
    winNow: { label: '우승 지상주의', desc: '승리 욕구·사치세 감수 높음, 인내심 낮음.', set: { winDesire: 0.92, taxTolerance: 0.8, patience: 0.32, meddling: 0.5, wealth: 0.8 } },
    frugal: { label: '절약형', desc: '사치세를 싫어하고 예산이 빠듯하지만 재건에는 관대.', set: { winDesire: 0.5, taxTolerance: 0.08, patience: 0.62, meddling: 0.4, wealth: 0.3 } },
    patient: { label: '장기 계획형', desc: '인내심이 높고 간섭이 적음.', set: { winDesire: 0.55, taxTolerance: 0.45, patience: 0.9, meddling: 0.15 } },
    meddler: { label: '간섭형', desc: '자주 지시하고 인내심이 낮음.', set: { winDesire: 0.7, taxTolerance: 0.5, patience: 0.35, meddling: 0.9 } },
  };
  function of(world) { const g = world.gm || {}; return { p: PERSONALITY[g.personality] || PERSONALITY.balanced, c: CAREER[g.career] || CAREER.rookie }; }
  // modifiers used around the code base (all default to neutral)
  function sigmaMult(world, observerTid, prospect) {
    if (observerTid !== world.userTid) return 1;
    const { p, c } = of(world);
    return (p.sigma || 1) * (prospect ? (c.prospectSigma || 1) : 1);
  }
  function relBase(world) { const { p, c } = of(world); return (p.rel || 0) + (c.rel || 0); }
  function agencyBase(world, tid) { if (tid !== world.userTid) return 0; const { p, c } = of(world); return (p.agency || 0) + (c.agency || 0); }
  function devSlots(world, tid) { return tid === world.userTid ? (of(world).p.devSlot || 0) : 0; }
  function callMult(world) { return of(world).p.calls || 1; }
  function marginAdj(world, initiator) { return initiator === world.userTid ? (of(world).p.margin || 0) : 0; }
  function repBonus(world) { return of(world).c.rep || 0; }
  // apply at new game: owner preset, trust, media, a short past career for veterans
  function apply(world, opts = {}) {
    const g = world.gm;
    g.personality = PERSONALITY[opts.gmPersonality] ? opts.gmPersonality : 'balanced';
    g.career = CAREER[opts.gmCareer] ? opts.gmCareer : 'rookie';
    const { p, c } = of(world);
    g.ownerTrust = clamp(c.trust || g.ownerTrust, 0, 100);
    if (c.media) g.media = clamp((g.media == null ? 50 : g.media) + c.media, 0, 100);
    const t = world.teams[world.userTid];
    const preset = OWNER[opts.ownerStyle];
    if (t && t.owner && preset && preset.set) Object.assign(t.owner, preset.set);
    if (t && t.owner) { t.owner.style = preset && preset.set ? opts.ownerStyle : 'random'; t.owner.patience = clamp(t.owner.patience + (p.patience || 0), 0.1, 0.95); }
    if (c.pastJobs && !g.pastCareer) {
      const others = Object.keys(world.teams).filter(x => x !== world.userTid);
      g.pastCareer = Array.from({ length: c.pastJobs }, (_, i) => ({ tid: others[Math.floor(G.hash01('pastjob', world.seed, i) * others.length)], seasons: 3 + Math.floor(G.hash01('pastlen', world.seed, i) * 3), note: i === 0 ? '플레이오프 2회' : '리빌딩 완수' }));
    }
    return { personality: g.personality, career: g.career, owner: t && t.owner ? t.owner.style : 'random' };
  }
  G.Profile = { PERSONALITY, CAREER, OWNER, of, sigmaMult, relBase, agencyBase, devSlots, callMult, marginAdj, repBonus, apply };
})(globalThis.NBAGM = globalThis.NBAGM || {});
