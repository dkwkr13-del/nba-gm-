"""드래프트 신체 프로필(DP) — 룰_선수시스템 §86-A 버스트/스틸율 + 드래프트_자동생성 매핑표."""
# code: (name, bust, steal, pos, [플레이 아키타입 1/2/3순위])
DP = {
 'DP-SS-01': ('Franchise Star Forward', .12, .10, 'SF', ['SS-08', 'SS-07', 'AS-08']),
 'DP-SS-02': ('Power Wing', .15, .08, 'SF', ['SS-08', 'SS-11', 'AS-04']),
 'DP-SS-03': ('Two-Way Wing Scorer', .10, .12, 'SG', ['SS-07', 'AS-01', 'SS-05']),
 'DP-SS-04': ('Length-First Forward', .20, .18, 'PF', ['SS-04', 'AS-09', 'SS-15']),
 'DP-SS-05': ('Versatile Big', .08, .06, 'PF', ['SS-04', 'SS-12', 'AS-03']),
 'DP-SS-06': ('Mobile Big', .14, .09, 'C', ['SS-06', 'AS-09', 'SS-03']),
 'DP-SS-07': ('Franchise PG', .09, .11, 'PG', ['SS-02', 'SS-07', 'SS-10']),
 'DP-SS-08': ('Athletic Scoring PG', .11, .10, 'PG', ['SS-05', 'AS-02', 'AS-04']),
 'DP-SS-09': ('Gravity Shooter', .07, .14, 'SG', ['SS-09', 'AS-15', 'AS-12']),
 'DP-SS-10': ('Iso Maestro', .13, .08, 'SG', ['SS-10', 'AS-11', 'SS-05']),
 'DP-SS-11': ('Physical Rim Terrorizer', .16, .07, 'C', ['SS-11', 'SS-06', 'AS-13']),
 'DP-SS-12': ('Passing Big', .08, .12, 'C', ['SS-12', 'AS-08', 'AS-03']),
 'DP-SS-13': ('Triple-Double Machine', .12, .10, 'SF', ['SS-13', 'AS-08', 'SS-02']),
 'DP-AS-01': ('Athletic Big', .18, .15, 'C', ['AS-09', 'AS-13', 'RP-10']),
 'DP-AS-02': ('Power Big', .15, .12, 'PF', ['AS-13', 'RP-05', 'RP-09']),
 'DP-AS-03': ('Stretch Big/Rim Prot.', .14, .16, 'C', ['AS-03', 'AS-09', 'RP-12']),
 'DP-AS-04': ('Two-Way Wing', .16, .18, 'SF', ['AS-01', 'AS-10', 'RP-01']),
 'DP-AS-05': ('European Wing', .09, .22, 'SF', ['AS-08', 'AS-14', 'AS-12']),
 'DP-AS-06': ('European Big', .10, .20, 'C', ['SS-12', 'AS-03', 'AS-06']),
 'DP-AS-07': ('Scoring Wing', .17, .12, 'SG', ['AS-11', 'AS-06', 'SS-14']),
 'DP-AS-08': ('Athletic Wing', .20, .10, 'SG', ['AS-04', 'RP-08', 'RP-10']),
 'DP-AS-09': ('Athletic Forward', .18, .13, 'SF', ['AS-10', 'AS-04', 'RP-15']),
 'DP-AS-10': ('Physical Wing', .16, .12, 'SF', ['AS-05', 'AS-10', 'RP-04']),
 'DP-AS-11': ('Scoring Guard', .15, .14, 'SG', ['AS-02', 'AS-11', 'RP-07']),
 'DP-AS-12': ('Combo Guard', .13, .15, 'PG', ['AS-14', 'AS-02', 'RP-02']),
 'DP-AS-13': ('Playmaking Guard', .11, .17, 'PG', ['AS-14', 'AS-07', 'RP-02']),
 'DP-AS-14': ('Pass-First PG', .12, .18, 'PG', ['AS-07', 'AS-14', 'RP-02']),
 'DP-AS-15': ('Catch-and-Shoot Sniper', .10, .16, 'SG', ['AS-15', 'AS-12', 'RP-06']),
 'DP-RP-01': ('Traditional Center', .22, .08, 'C', ['AS-09', 'RP-03', 'RP-09']),
 'DP-RP-02': ('Athletic Big', .25, .12, 'C', ['RP-10', 'RP-05', 'RP-15']),
 'DP-RP-03': ('Versatile Wing', .20, .14, 'SF', ['AS-10', 'RP-13', 'RP-01']),
 'DP-RP-04': ('3-and-D Wing', .14, .20, 'SF', ['RP-01', 'AS-01', 'RP-06']),
 'DP-RP-05': ('Athletic Wing', .24, .10, 'SG', ['RP-15', 'RP-08', 'RP-11']),
 'DP-RP-06': ('Two-Way Wing', .18, .16, 'SF', ['RP-01', 'RP-04', 'AS-10']),
 'DP-RP-07': ('European Guard', .12, .22, 'PG', ['AS-14', 'RP-02', 'RP-14']),
 'DP-RP-08': ('Scoring Guard', .20, .12, 'SG', ['RP-07', 'AS-11', 'RP-16']),
 'DP-RP-09': ('Dynamic PG', .22, .14, 'PG', ['RP-02', 'AS-04', 'RP-08']),
 'DP-RP-10': ('Pass-First PG', .16, .15, 'PG', ['RP-02', 'AS-14', 'RP-14']),
 'DP-RP-11': ('Spot-Up Shooter', .18, .13, 'SG', ['RP-06', 'AS-15', 'AS-12']),
 'DP-RP-12': ('Spark Plug PG', .25, .12, 'PG', ['RP-07', 'RP-11', 'RP-02']),
 'DP-RP-13': ('Combo Guard', .22, .11, 'SG', ['RP-02', 'RP-07', 'RP-01']),
 'DP-RP-14': ('Micro Ball Playmaker', .30, .10, 'PG', ['RP-02', 'RP-11', 'RP-07']),
 'DP-RP-15': ('Stretch Big', .20, .15, 'PF', ['RP-12', 'AS-03', 'RP-05']),
 'DP-RP-16': ('Ball Hog', .35, .03, 'SG', ['RP-16', 'RP-07', 'AS-11']),
}
TIER = {t: [k for k in DP if k.startswith('DP-' + t)] for t in ('SS', 'AS', 'RP')}
MEAN_BUST = sum(v[1] for v in DP.values()) / len(DP)
MEAN_STEAL = sum(v[2] for v in DP.values()) / len(DP)

# 공격 성향 → USG 상한 보정 (%p). 득점형 +, 수비/허슬형 −
SCORER = {'SS-01', 'SS-05', 'SS-07', 'SS-10', 'SS-14', 'AS-02', 'AS-06', 'AS-11', 'RP-07', 'RP-16', 'SS-09', 'SS-11'}
LOW_USG = {'SS-15', 'AS-05', 'AS-09', 'AS-13', 'RP-01', 'RP-03', 'RP-04', 'RP-05', 'RP-06', 'RP-09',
           'RP-10', 'RP-11', 'RP-12', 'RP-13', 'RP-14', 'AS-15', 'AS-12', 'AS-01'}
def usg_bonus(arch):
    return 0.04 if arch in SCORER else -0.03 if arch in LOW_USG else 0.0
