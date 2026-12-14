import type { LivePlayerState, TeamTactics } from '../types/game';

// 전술은 각 공격권을 시작할 때 코트에 있는 선수들을 기준으로 적용한다.
// 기본 전술에는 역할 보너스가 없으며 전술 변경은 다음 공격부터 반영된다.
const neutral = {
  seconds: 0,
  turnover: 0,
  foul: 0,
  rim: 0,
  mid: 0,
  three: 0,
  assist: 0,
  threeFrequency: 0,
  rimFrequency: 0,
  attackLoad: 1,
  defendLoad: 1,
};
const fit = (score: number) => Math.max(-1, Math.min(1, (score - 69) / 15));
const average = (players: LivePlayerState[], key: 'pass' | 'pace' | 'perimeter' | 'paint' | 'motor') =>
  players.reduce((sum, p) => sum + (p.shotProfile?.[key] ?? 69), 0) / Math.max(1, players.length);
export function tacticalMatchup(
  att: TeamTactics,
  def: TeamTactics,
  attackers: LivePlayerState[],
  defenders: LivePlayerState[]
) {
  if (att.pace === 'normal' && att.offense === 'balanced' && def.defense === 'man') return neutral;
  const m = { ...neutral };
  if (att.pace === 'fast') {
    m.seconds -= 0.8;
    m.attackLoad += 0.18;
    const speed = fit(average(attackers, 'pace'));
    m.turnover += 0.004 - speed * 0.005;
    m.rim += 0.011 + speed * 0.009;
  } else if (att.pace === 'slow') {
    m.seconds += 0.8;
    m.attackLoad -= 0.12;
    m.turnover -= 0.003;
    m.rim -= 0.008;
    m.three -= 0.003;
  }
  if (att.offense === 'motion') {
    const passing = fit(average(attackers, 'pass'));
    m.assist += 0.075;
    m.attackLoad += 0.1;
    m.turnover += 0.009 - passing * 0.01;
    m.mid += 0.008 + passing * 0.007;
    m.rim += 0.007 + passing * 0.006;
    m.three += 0.004 + passing * 0.004;
  } else if (att.offense === 'pace_space') {
    m.seconds -= 0.41;
    m.attackLoad += 0.09;
    m.threeFrequency += 0.09;
    m.rimFrequency -= 0.03;
    m.turnover += 0.005;
    m.three -= 0.006;
  } else if (att.offense === 'paint_attack') {
    m.seconds += 0.31;
    m.foul += 0.025;
    m.rimFrequency += 0.11;
    m.threeFrequency -= 0.07;
    m.rim -= 0.017;
    m.turnover += 0.008;
  }

  if (def.defense === 'press') {
    const energy = fit(average(defenders, 'motor'));
    const fatigue =
      defenders.reduce((v, p) => v + Math.max(0, 70 - p.stamina), 0) / (50 * Math.max(defenders.length, 1));
    const passing = fit(average(attackers, 'pass'));
    // 1차 압박을 벗기면 후방 수비가 비고, 늦은 파울도 늘어난다.
    m.turnover += 0.021 + 0.005 * energy - 0.006 * passing - 0.014 * fatigue;
    m.defendLoad += 0.33;
    m.foul += 0.011;
    m.rim += 0.018 + 0.02 * fatigue;
    m.mid += 0.009;
    m.three += 0.007 + 0.008 * fatigue;
    m.seconds -= 0.2;
  } else if (def.defense === 'drop') {
    // 림을 맡을 수 있는 최선의 수비수와 나머지 협력 수비를 함께 본다.
    // 체력이 65 아래로 떨어지면 도움 수비를 반복하기 어렵다.
    let anchor = 0;
    for (const player of defenders) {
      const paint = player.shotProfile?.paint ?? 69;
      anchor = Math.max(anchor, paint - 0.35 * Math.max(0, 65 - player.stamina));
    }
    const inside = defenders.length ? (anchor + average(defenders, 'paint')) / 2 : 73;
    // 코트 위 다섯 명의 3점 성공 기대치가 높으면 외곽에 내준 공간이 더 위험하다.
    const outside = attackers.length
      ? attackers.reduce((sum, player) => sum + (player.shotProfile?.p3 ?? 0.36), 0) / attackers.length
      : 0.36;
    const shooting = Math.min(1, Math.max(-1, (outside - 0.36) / 0.04));
    m.rim -= 0.048 + 0.014 * fit(inside - 4);
    m.mid += 0.014;
    m.three += 0.008 + 0.007 * shooting;
  } else if (def.defense === 'switch_all') {
    m.three -= 0.02 + 0.007 * fit(average(defenders, 'perimeter'));
    m.rim += 0.028;
    m.mid += 0.009;
    m.foul += 0.006;
  }
  return m;
}
