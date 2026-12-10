import type { NarrativeEvent, Team } from '../types/game';

/**
 * Generates contextual interactive NBA narrative events (CAT-01 ~ CAT-12)
 * tailored to the user's current roster, coach, and record.
 */
export function maybeTriggerNarrativeEvent(team: Team, date: string): NarrativeEvent | null {
  // ~22% chance on simulation steps
  if (Math.random() > 0.22) return null;

  const std = team.players.filter((p) => !p.isTwoWay);
  if (std.length < 5) return null;

  const sortedByOvr = [...std].sort((a, b) => b.ovr - a.ovr);
  const star = sortedByOvr[0];
  const young = [...std].filter((p) => p.age <= 23).sort((a, b) => b.ovr - a.ovr)[0] ?? sortedByOvr[2];
  const vet = [...std].filter((p) => p.age >= 29).sort((a, b) => b.ovr - a.ovr)[0] ?? sortedByOvr[1];

  const pool: NarrativeEvent[] = [
    {
      id: `evt-breakout-${date}`,
      category: 'CAT-05 · 선수 성장',
      title: `${young.name}의 특별 슈팅 훈련 성과`,
      description: `훈련 스태프에 따르면 ${young.name}(${young.age}세, OVR ${young.ovr})이 최근 3점 슛과 볼핸들링 훈련에서 눈에 띄는 발전을 보이고 있습니다. 주전급 비중을 늘려줄까요?`,
      targetPlayerId: young.id,
      targetPlayerName: young.name,
      choices: [
        {
          id: 'c1',
          label: '공격 롤 확대 & 전폭 지원',
          effectHint: `${young.name} OVR +2, 감독 신뢰 유지`,
          ovrDelta: 2,
          hotSeatDelta: -3,
          logText: `[성장] ${young.name}에게 공격 롤을 부여해 OVR +2 상승했습니다!`,
        },
        {
          id: 'c2',
          label: '체계적 로테이션 내에서 점진적 육성',
          effectHint: `${young.name} OVR +1, 리스크 없음`,
          ovrDelta: 1,
          hotSeatDelta: 0,
          logText: `[성장] ${young.name}이 안정적으로 성장해 OVR +1 상승했습니다.`,
        },
      ],
    },
    {
      id: `evt-media-${date}`,
      category: 'CAT-11 · 미디어 & 여론',
      title: `현지 기자회견: ${team.coach.name} 감독 전술 논쟁`,
      description: `현지 비트 라이터가 최근 경기 운영과 관련해 ${team.coach.name} 감독의 로테이션 전략에 의문을 제기했습니다. 단장으로서 어떤 공식 입장을 낼까요?`,
      choices: [
        {
          id: 'c1',
          label: '감독을 공개적으로 전폭 지지한다',
          effectHint: '감독 핫시트 -10 (라커룸 안정)',
          hotSeatDelta: -10,
          logText: `[미디어] 단장이 ${team.coach.name} 감독을 공개 지지하며 라커룸이 안정되었습니다.`,
        },
        {
          id: 'c2',
          label: '성적으로 증명해야 한다며 압박한다',
          effectHint: `감독 핫시트 +12, ${star.name} OVR +1 (동기부여)`,
          hotSeatDelta: 12,
          ovrDelta: 1,
          logText: `[미디어] 단장의 강경 발언 이후 선수단 긴장감이 높아졌습니다 (${star.name} OVR +1).`,
        },
      ],
    },
    {
      id: `evt-locker-${date}`,
      category: 'CAT-07 · 라커룸 다이나믹',
      title: `라커룸 긴장: ${vet.name}의 볼 점유율 불만`,
      description: `${vet.name} 선수가 최근 공격 전술에서 자신의 역할이 줄어들었다며 면담을 요청했습니다. 어떻게 중재할까요?`,
      targetPlayerId: vet.id,
      targetPlayerName: vet.name,
      choices: [
        {
          id: 'c1',
          label: '베테랑 리더십을 존중하며 클러치 롤 약속',
          effectHint: `${vet.name} OVR +1, 감독 핫시트 -4`,
          ovrDelta: 1,
          hotSeatDelta: -4,
          logText: `[라커룸] ${vet.name}과의 면담이 성공적으로 끝나 팀 사기가 올랐습니다.`,
        },
        {
          id: 'c2',
          label: '팀 우선 원칙 강조 (단호한 대응)',
          effectHint: `${vet.name} OVR -1, 장기 기강 확립`,
          ovrDelta: -1,
          hotSeatDelta: 3,
          logText: `[라커룸] ${vet.name}에게 팀 규율을 강조했으나 일시적인 불만이 남았습니다.`,
        },
      ],
    },
    {
      id: `evt-load-${date}`,
      category: 'CAT-02 · 부상 & 메디컬',
      title: `메디컬 경고: ${star.name} 피로 누적`,
      description: `메디컬 팀이 핵심 에이스 ${star.name}(OVR ${star.ovr})의 무릎·발목 피로도가 높다고 보고했습니다. 2경기 예방적 휴식(Load Management)을 줄까요?`,
      targetPlayerId: star.id,
      targetPlayerName: star.name,
      choices: [
        {
          id: 'c1',
          label: '2경기 휴식 부여 (부상 예방 최우선)',
          effectHint: `${star.name} 2경기 결장, 복귀 후 OVR +1`,
          injuryGamesDelta: 2,
          ovrDelta: 1,
          logText: `[메디컬] ${star.name}에게 2경기 예방 휴식을 부여했습니다.`,
        },
        {
          id: 'c2',
          label: '출전 강행 (승리 우선)',
          effectHint: '결장 없음, 감독 핫시트 -2',
          hotSeatDelta: -2,
          logText: `[메디컬] ${star.name}이 휴식 없이 계속 출전합니다.`,
        },
      ],
    },
    {
      id: `evt-owner-${date}`,
      category: 'CAT-08 · 구단주 & 프런트',
      title: `구단주 정기 미팅 (${team.gm.direction})`,
      description: `구단주가 현재 성적(${team.wins}승 ${team.losses}패)과 샐러리 구조를 점검하며 이번 시즌 방향성에 대한 단장의 보고를 요청했습니다.`,
      choices: [
        {
          id: 'c1',
          label: '플레이오프 승부수 및 전력 보강 약속',
          effectHint: '감독 핫시트 -5, 팀 사기 상승',
          hotSeatDelta: -5,
          logText: `[프런트] 구단주에게 공격적인 시즌 운영 계획을 보고했습니다.`,
        },
        {
          id: 'c2',
          label: '미래 드래프트 픽과 캡 유연성 우선 보고',
          effectHint: `${young.name} OVR +1, 리빌딩 신뢰 확보`,
          ovrDelta: 1,
          hotSeatDelta: -3,
          logText: `[프런트] 구단주가 장기 플랜에 동의하며 ${young.name} 중심 육성을 승인했습니다.`,
        },
      ],
    },
  ];

  const picked = pool[Math.floor(Math.random() * pool.length)];
  return picked;
}
