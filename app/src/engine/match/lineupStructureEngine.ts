/**
 * Phase 25 · 농구 구조 & 전술-로스터 정합성 엔진 (Lineup Structure & Tactic Fit)
 *
 * 단순 8인 OVR/능력치 가중합의 비현실성을 제거하고 실제 현대 NBA 농구 구조를 반영한다:
 *  1) 플로어 스페이싱: 3점 슈터 부족·논슈터 3인+ 동시 기용 시 페인트존 과밀화 감점
 *  2) 메인 볼핸들러 & 플레이메이킹: 정통 핸들러 부재 시 하프코트 정체/턴오버 감점
 *  3) 볼호그(RP-16) · 고사용률 중복 체감 수익 감소: 공은 하나뿐 — 볼호그 2인+ 동시 기용 감점
 *  4) 림 프로텍션 & 포지션 사이즈: 림 수비수 전무(5가드) 시 골밑 붕괴 · 순수 센터 3인+ 기용 시 외곽 붕괴
 *  5) 전술-로스터 정합성: Pace & Space / Motion / Paint Attack / Switch All / Drop / Press 가
 *     무조건 고정 보너스를 주지 않고 로스터 적합도(0~100)에 따라 보너스 또는 역효과로 작동
 */
import type { Player, TeamTactics } from '../../types/game';
import { resolvePlayerArchetypes } from './archetypeEngine';

export type FitGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface TacticFitDetail {
  id: string;
  fitScore: number; // 0..100
  grade: FitGrade;
  offDelta: number;
  defDelta: number;
  paceDelta: number;
  summary: string;
}

export interface LineupStructureDiagnostics {
  /** 스타팅 5(상위 5인) 기준 지표 */
  shooterCount5: number;
  nonShooterCount5: number;
  primaryHandlerCount5: number;
  rimProtectorCount5: number;
  pureBigCount5: number;
  ballHogCount5: number;
  ballHogCount8: number;
  avgThree5: number;
  avgPassIq5: number;
  avgRimFin5: number;
  avgPerimDef5: number;
  avgAgility5: number;
  avgStamina8: number;
  avgHustle8: number;
  maxRimDef5: number;
  /** 구조 보정치 (리그 평균 ~0 기준, 깨진 로스터일수록 큰 음수) */
  structureOffDelta: number;
  structureDefDelta: number;
  /** 전술 적합도 보정치 (선택된 팀 전술 반영) */
  offenseFit: TacticFitDetail;
  defenseFit: TacticFitDetail;
  paceDelta: number;
  /** 합산 순효과 (경기 엔진 computeTeamStrength 에 직접 반영) */
  totalOffDelta: number;
  totalDefDelta: number;
  /** UI 표시용 한국어 경고/강점 태그 */
  warnings: string[];
  strengths: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const r2 = (v: number) => Math.round(v * 100) / 100;

function gradeOf(score: number): FitGrade {
  if (score >= 82) return 'S';
  if (score >= 68) return 'A';
  if (score >= 52) return 'B';
  if (score >= 38) return 'C';
  return 'D';
}

function getThreeRating(p: Player): number {
  if (p.subRatings) {
    return p.subRatings.threePoint * 0.78 + p.subRatings.shotIQ * 0.12 + p.subRatings.midRange * 0.1;
  }
  return p.ratings.sht;
}

function isCredibleShooter(p: Player): boolean {
  const three = p.subRatings ? p.subRatings.threePoint : p.ratings.sht;
  const shotThreeTend = p.hiddenProfile?.tendencies?.shotThree ?? 45;
  return three >= 75 && shotThreeTend >= 28;
}

function isNonShooter(p: Player): boolean {
  const three = p.subRatings ? p.subRatings.threePoint : p.ratings.sht;
  const shotThreeTend = p.hiddenProfile?.tendencies?.shotThree ?? 45;
  return three < 66 || shotThreeTend < 18;
}

function isPrimaryHandler(p: Player): boolean {
  if (p.subRatings) {
    const handle = p.subRatings.ballHandle;
    const vision = p.subRatings.passVision;
    const acc = p.subRatings.passAccuracy;
    return (handle >= 76 && (vision >= 72 || acc >= 74)) || (vision >= 82 && acc >= 80);
  }
  return p.ratings.ply >= 76;
}

function isRimProtector(p: Player): boolean {
  const isBigPos = p.pos.includes('C') || p.pos.includes('PF');
  if (p.subRatings) {
    const rimScore = p.subRatings.block * 0.55 + p.subRatings.interiorDef * 0.45;
    return (isBigPos && rimScore >= 73) || rimScore >= 80;
  }
  return isBigPos && p.ratings.def >= 76;
}

function isPureBig(p: Player): boolean {
  const pos = p.pos.toUpperCase();
  if (pos === 'C') return true;
  if (pos === 'PF/C' || pos === 'C/PF') {
    const agi = p.subRatings?.agility ?? p.ratings.ath;
    const perim = p.subRatings?.perimeterDef ?? p.ratings.def;
    return agi < 74 && perim < 72;
  }
  return false;
}

function isBallHogPlayer(p: Player): boolean {
  // 2K 세부 능력치가 없는 최소 목(mock) 선수는 과민 판정 방지
  if (p.subRatings || p.archetypeState) {
    const arch = resolvePlayerArchetypes(p);
    if (arch.primary.code === 'RP-16') return true;
  }
  const tend = p.hiddenProfile?.tendencies;
  if (tend && tend.touches >= 68 && tend.passOut <= 34) return true;
  return false;
}

function isLowOffBallIso(p: Player): boolean {
  const tend = p.hiddenProfile?.tendencies;
  if (!tend) return false;
  return tend.touches >= 68 && tend.passOut <= 42 && tend.catchAndShoot <= 38;
}

/** 특정 공격 전술의 현재 로스터 적합도와 실제 OFF/DEF/PACE 보정치를 산출 */
export function evaluateOffenseTacticFit(
  rotation: Player[],
  offense: TeamTactics['offense']
): TacticFitDetail {
  const top5 = rotation.slice(0, 5);
  const n5 = Math.max(1, top5.length);
  const shooters5 = top5.filter(isCredibleShooter).length;
  const nonShooters5 = top5.filter(isNonShooter).length;
  const ballHogs5 = top5.filter(isBallHogPlayer).length;
  const avgThree5 = top5.reduce((s, p) => s + getThreeRating(p), 0) / n5;
  const avgPassIq5 =
    top5.reduce(
      (s, p) =>
        s +
        (p.subRatings
          ? p.subRatings.passIQ * 0.4 + p.subRatings.passVision * 0.35 + p.subRatings.shotIQ * 0.25
          : (p.ratings.ply + p.ratings.iq) / 2),
      0
    ) / n5;
  const avgRimFin5 =
    top5.reduce(
      (s, p) =>
        s +
        (p.subRatings
          ? p.subRatings.drivingLayup * 0.3 +
            p.subRatings.closeShot * 0.28 +
            p.subRatings.drivingDunk * 0.22 +
            p.subRatings.postControl * 0.2
          : (p.ratings.off + p.ratings.ath) / 2),
      0
    ) / n5;
  const avgSpeed5 =
    top5.reduce((s, p) => s + (p.subRatings ? (p.subRatings.speed + p.subRatings.speedWithBall) / 2 : p.ratings.ath), 0) / n5;

  if (offense === 'balanced') {
    const score = clamp(Math.round(62 + (shooters5 >= 2 ? 8 : -6) - ballHogs5 * 6), 35, 86);
    return {
      id: 'balanced',
      fitScore: score,
      grade: gradeOf(score),
      offDelta: 0,
      defDelta: 0,
      paceDelta: 0,
      summary: '로스터 편차에 가장 안정적인 표준 하프코트 밸런스',
    };
  }

  if (offense === 'pace_space') {
    // 3점 슈터 3인+, 논슈터 1인 이하, 빠른 템포 기동력이 핵심
    const raw =
      28 +
      shooters5 * 14 -
      nonShooters5 * 13 +
      (avgThree5 - 73) * 1.4 +
      (avgSpeed5 - 74) * 0.6;
    const score = clamp(Math.round(raw), 10, 98);
    // 적합도 55 기준: 높으면 최대 +1.5 OFF, 낮으면 최대 -1.5 OFF (역효과)
    const offDelta = r2(clamp((score - 54) * 0.042, -1.5, 1.55));
    const defDelta = r2(score >= 68 ? -0.45 : -0.8);
    const paceDelta = r2(score >= 55 ? 2.2 : 1.4);
    const summary =
      score >= 70
        ? `스페이싱 우수(슈터 ${shooters5}인) — 외곽 3점·전환 공격 극대화`
        : score >= 50
          ? `스페이싱 보통(슈터 ${shooters5}인) — 부분적 템포 효과`
          : `슈터 부족(논슈터 ${nonShooters5}인) — 스페이싱 없이 템포만 올려 야투 효율 저하`;
    return { id: 'pace_space', fitScore: score, grade: gradeOf(score), offDelta, defDelta, paceDelta, summary };
  }

  if (offense === 'motion') {
    // 패스 IQ·시야·오프볼 슈팅 높고 볼호그 없을 때 극대화
    const raw =
      36 +
      (avgPassIq5 - 72) * 2.1 +
      shooters5 * 6 -
      ballHogs5 * 18 -
      Math.max(0, nonShooters5 - 2) * 10;
    const score = clamp(Math.round(raw), 10, 98);
    const offDelta = r2(clamp((score - 52) * 0.036, -1.2, 1.35));
    const defDelta = r2(score >= 60 ? 0.25 : 0);
    const summary =
      score >= 70
        ? `높은 패스 IQ(${Math.round(avgPassIq5)})·볼 무브먼트 — 모션 오펜스 최적`
        : ballHogs5 > 0
          ? `볼호그 ${ballHogs5}인 포함 — 볼 정체로 모션 패턴 효율 저하`
          : score >= 50
            ? `표준 패스 전개 — 소폭 공격 효율 상승`
            : `패스 IQ/시야 부족(${Math.round(avgPassIq5)}) — 턴오버·오프볼 정체 발생`;
    return { id: 'motion', fitScore: score, grade: gradeOf(score), offDelta, defDelta, paceDelta: 0, summary };
  }

  if (offense === 'pick_and_roll') {
    const handlers5 = top5.filter(isPrimaryHandler).length;
    const maxHandle5 = top5.reduce(
      (m, p) => Math.max(m, p.subRatings ? (p.subRatings.ballHandle * 0.6 + p.subRatings.passVision * 0.4) : p.ratings.ply),
      0
    );
    const rollBigs5 = top5.filter((p) => {
      const isBig = p.pos.includes('C') || p.pos.includes('PF');
      const fin = p.subRatings ? (p.subRatings.standingDunk + p.subRatings.closeShot) / 2 : p.ratings.off;
      return isBig && fin >= 75;
    }).length;
    const raw =
      26 +
      Math.min(2, handlers5) * 14 +
      Math.min(2, rollBigs5) * 14 +
      (maxHandle5 - 76) * 1.4 +
      Math.min(3, shooters5) * 5 -
      Math.max(0, nonShooters5 - 2) * 10;
    const score = clamp(Math.round(raw), 12, 98);
    const offDelta = r2(clamp((score - 53) * 0.038, -1.25, 1.45));
    const summary =
      handlers5 === 0
        ? '메인 볼핸들러 부재 — 픽앤롤 1차 전개 불가'
        : rollBigs5 === 0
          ? '롤맨 피니셔 부족 — 2대2 림 압박 위력 저하'
          : score >= 70
            ? `엘리트 핸들러(${Math.round(maxHandle5)}) + 롤맨(${rollBigs5}인) — 픽앤롤 시너지 극대화`
            : '표준 2대2 픽앤롤 전개 — 무난한 공격 효율';
    return { id: 'pick_and_roll', fitScore: score, grade: gradeOf(score), offDelta, defDelta: 0, paceDelta: 0.3, summary };
  }

  if (offense === 'iso_ball') {
    const sortedOff = [...top5].sort((a, b) => b.ratings.off - a.ratings.off);
    const ace = sortedOff[0];
    const aceScore = ace
      ? ace.subRatings
        ? ace.subRatings.ballHandle * 0.35 + ace.subRatings.midRange * 0.25 + ace.subRatings.drivingLayup * 0.2 + ace.subRatings.threePoint * 0.2
        : ace.ratings.off
      : 72;
    const aceOvr = ace?.ovr ?? 75;
    const raw =
      22 +
      (aceOvr - 78) * 3.2 +
      (aceScore - 76) * 1.5 +
      shooters5 * 6 -
      Math.max(0, nonShooters5 - 2) * 10 -
      Math.max(0, ballHogs5 - 1) * 14;
    const score = clamp(Math.round(raw), 10, 98);
    const offDelta = r2(clamp((score - 54) * 0.04, -1.4, 1.5));
    const summary =
      aceOvr >= 88
        ? `슈퍼스타 에이스(${ace?.name} OVR ${aceOvr}) 중심 1:1 미스매치 사냥 최적`
        : aceOvr >= 82
          ? `1옵션(${ace?.name}) 중심 아이솔레이션 가능 — 스페이싱 확보 시 유효`
          : `확실한 엘리트 1옵션 부재(최고 OVR ${aceOvr}) — 아이솔레이션 비효율`;
    return { id: 'iso_ball', fitScore: score, grade: gradeOf(score), offDelta, defDelta: 0.1, paceDelta: -1.4, summary };
  }

  if (offense === 'triangle') {
    const avgIq5 = top5.reduce((s, p) => s + (p.subRatings ? (p.subRatings.shotIQ + p.subRatings.passIQ) / 2 : p.ratings.iq), 0) / n5;
    const postPassBig = top5.some(
      (p) => (p.pos.includes('C') || p.pos.includes('PF')) && (p.subRatings ? (p.subRatings.postControl + p.subRatings.passVision) / 2 >= 72 : p.ratings.ply >= 72)
    );
    const raw =
      30 +
      (avgIq5 - 73) * 2.2 +
      (avgPassIq5 - 72) * 1.3 +
      (postPassBig ? 14 : -6) -
      ballHogs5 * 16;
    const score = clamp(Math.round(raw), 10, 98);
    const offDelta = r2(clamp((score - 53) * 0.036, -1.2, 1.35));
    const defDelta = r2(score >= 65 ? 0.35 : 0);
    const summary =
      score >= 70
        ? `전 포지션 고IQ(${Math.round(avgIq5)})${postPassBig ? '·포스트 허브' : ''} — 트라이앵글 턴오버 억제·안정 전개`
        : ballHogs5 > 0
          ? `볼호그 ${ballHogs5}인 포함 — 트라이앵글 리드앤리액트 전개 정체`
          : `팀 BQ(${Math.round(avgIq5)}) 부족 — 복잡한 트라이앵글 스페이싱 소화 미흡`;
    return { id: 'triangle', fitScore: score, grade: gradeOf(score), offDelta, defDelta, paceDelta: -0.9, summary };
  }

  // paint_attack (포스트업 & 페인트 어택)
  // 림 피니시 능력 + 최소 2인의 외곽 스페이서가 있어야 페인트 공략이 통함
  const spacingPenalty = nonShooters5 >= 3 ? (nonShooters5 - 2) * 18 : 0;
  const raw = 38 + (avgRimFin5 - 74) * 2.2 + Math.min(3, shooters5) * 6 - spacingPenalty;
  const score = clamp(Math.round(raw), 10, 98);
  const offDelta = r2(clamp((score - 52) * 0.036, -1.3, 1.35));
  const summary =
    nonShooters5 >= 3
      ? `논슈터 ${nonShooters5}인으로 골밑 밀집 — 상대 헬프 수비에 페인트 어택 봉쇄`
      : score >= 70
        ? `림 피니시(${Math.round(avgRimFin5)}) + 적정 스페이싱 — 골밑 집중 공략 유효`
        : `림 마무리 화력 부족(${Math.round(avgRimFin5)}) — 페인트 어택 효율 미흡`;
  return { id: 'paint_attack', fitScore: score, grade: gradeOf(score), offDelta, defDelta: 0, paceDelta: -1.1, summary };
}

/** 특정 수비 전술의 현재 로스터 적합도와 실제 OFF/DEF/PACE 보정치를 산출 */
export function evaluateDefenseTacticFit(
  rotation: Player[],
  defense: TeamTactics['defense']
): TacticFitDetail {
  const top5 = rotation.slice(0, 5);
  const top8 = rotation.slice(0, 8);
  const n5 = Math.max(1, top5.length);
  const n8 = Math.max(1, top8.length);

  const rimProtectors5 = top5.filter(isRimProtector).length;
  const pureBigs5 = top5.filter(isPureBig).length;
  const maxRimDef5 = top5.reduce(
    (m, p) => Math.max(m, p.subRatings ? p.subRatings.block * 0.55 + p.subRatings.interiorDef * 0.45 : p.ratings.def),
    0
  );
  const avgPerimDef5 =
    top5.reduce((s, p) => s + (p.subRatings ? p.subRatings.perimeterDef * 0.65 + p.subRatings.helpDefIQ * 0.35 : p.ratings.def), 0) / n5;
  const avgAgility5 =
    top5.reduce((s, p) => s + (p.subRatings ? (p.subRatings.agility + p.subRatings.speed) / 2 : p.ratings.ath), 0) / n5;
  const switchableWings5 = top5.filter((p) => {
    const perim = p.subRatings?.perimeterDef ?? p.ratings.def;
    const agi = p.subRatings?.agility ?? p.ratings.ath;
    return perim >= 74 && agi >= 73 && !isPureBig(p);
  }).length;
  const avgStamina8 =
    top8.reduce((s, p) => s + (p.subRatings ? p.subRatings.stamina * 0.55 + p.subRatings.hustle * 0.45 : p.ratings.ath), 0) / n8;
  const avgSteal8 =
    top8.reduce((s, p) => s + (p.subRatings ? p.subRatings.steal * 0.5 + p.subRatings.perimeterDef * 0.5 : p.ratings.def), 0) / n8;
  const avgAge8 = top8.reduce((s, p) => s + p.age, 0) / n8;

  if (defense === 'man') {
    const score = clamp(Math.round(58 + (avgPerimDef5 - 73) * 1.1), 35, 85);
    return {
      id: 'man',
      fitScore: score,
      grade: gradeOf(score),
      offDelta: 0,
      defDelta: 0,
      paceDelta: 0,
      summary: '선수 개인 대인 수비력을 그대로 반영하는 표준 맨투맨',
    };
  }

  if (defense === 'switch_all') {
    // 스위치 가능한 윙/포워드 3인+, 순수 둔중 빅맨 최소화, 민첩성/외곽수비 핵심
    const raw =
      26 +
      switchableWings5 * 12 +
      (avgPerimDef5 - 73) * 1.4 +
      (avgAgility5 - 74) * 1.1 -
      pureBigs5 * 14;
    const score = clamp(Math.round(raw), 10, 98);
    const defDelta = r2(clamp((score - 54) * 0.04, -1.4, 1.5));
    const summary =
      score >= 70
        ? `스위치 자원 ${switchableWings5}인·외곽수비(${Math.round(avgPerimDef5)}) 우수 — 미스매치 봉쇄`
        : pureBigs5 >= 2
          ? `둔중한 빅맨 ${pureBigs5}인 노출 — 스위치 시 외곽 미스매치 대량 헌납`
          : score >= 50
            ? `스위치 기동력 보통 — 제한적 수비 이점`
            : `외곽 기동력·대인 수비 부족 — 스위치 올 역효과`;
    return { id: 'switch_all', fitScore: score, grade: gradeOf(score), offDelta: 0, defDelta, paceDelta: 0, summary };
  }

  if (defense === 'drop') {
    // 확실한 림 프로텍터(블록/인테리어) + 외곽 스크린 돌파 수비 필수
    const raw =
      (rimProtectors5 === 0 ? 12 : 42 + Math.min(2, rimProtectors5) * 10) +
      (maxRimDef5 - 76) * 1.8 +
      (avgPerimDef5 - 73) * 0.8;
    const score = clamp(Math.round(raw), 10, 98);
    const defDelta = r2(clamp((score - 52) * 0.036, -1.5, 1.35));
    const summary =
      rimProtectors5 === 0
        ? `림 프로텍터 부재(최고 림수비 ${Math.round(maxRimDef5)}) — 드롭 커버리지 시 페인트존 무방비`
        : score >= 70
          ? `확실한 림 앵커(림수비 ${Math.round(maxRimDef5)}) — 페인트존 억제 극대화`
          : `림 수비/스크린 대처 보통 — 중거리 풀업 허용 주의`;
    return { id: 'drop', fitScore: score, grade: gradeOf(score), offDelta: 0, defDelta, paceDelta: -1.0, summary };
  }

  if (defense === 'zone_23') {
    const avgHelpIq5 =
      top5.reduce((s, p) => s + (p.subRatings ? p.subRatings.helpDefIQ : p.ratings.iq), 0) / n5;
    const raw =
      28 +
      Math.min(2, rimProtectors5) * 14 +
      (avgHelpIq5 - 73) * 1.8 +
      (maxRimDef5 - 75) * 1.1;
    const score = clamp(Math.round(raw), 12, 98);
    const defDelta = r2(clamp((score - 52) * 0.036, -1.3, 1.35));
    const summary =
      score >= 70
        ? `헬프 수비 IQ(${Math.round(avgHelpIq5)})·림 수비(${Math.round(maxRimDef5)}) 우수 — 2-3 지역방어로 페인트 봉쇄`
        : rimProtectors5 === 0
          ? '중앙 림 앵커 부재 — 2-3 지역방어 하이포스트·골밑 동시 붕괴 위험'
          : '헬프 로테이션 보통 — 외곽 3점 코너 클로즈아웃 주의';
    return { id: 'zone_23', fitScore: score, grade: gradeOf(score), offDelta: 0, defDelta, paceDelta: -0.8, summary };
  }

  if (defense === 'blitz_pnr') {
    const raw =
      28 +
      (avgPerimDef5 - 74) * 1.7 +
      (avgSteal8 - 73) * 1.5 +
      (avgAgility5 - 74) * 1.1 -
      pureBigs5 * 10;
    const score = clamp(Math.round(raw), 10, 98);
    const defDelta = r2(clamp((score - 54) * 0.04, -1.35, 1.5));
    const offDelta = r2(score >= 68 ? -0.15 : -0.45);
    const summary =
      score >= 70
        ? `외곽 압박(${Math.round(avgPerimDef5)})·스틸(${Math.round(avgSteal8)}) 우수 — 상대 볼핸들러 블리츠 봉쇄`
        : pureBigs5 >= 2
          ? '둔중한 빅맨 다수 — 블리츠 후 로테이션 복귀 지연으로 4대3 실점'
          : '외곽 압박력·회복 속도 부족 — 블리츠 시 오픈 패스 헌납 주의';
    return { id: 'blitz_pnr', fitScore: score, grade: gradeOf(score), offDelta, defDelta, paceDelta: 1.1, summary };
  }

  // press (풀코트 프레스)
  const agePenalty = Math.max(0, avgAge8 - 28.5) * 6;
  const raw =
    32 +
    (avgStamina8 - 75) * 1.8 +
    (avgSteal8 - 73) * 1.6 -
    agePenalty -
    pureBigs5 * 8;
  const score = clamp(Math.round(raw), 10, 98);
  const defDelta = r2(clamp((score - 54) * 0.042, -1.2, 1.55));
  const offDelta = r2(score >= 66 ? -0.35 : -0.85);
  const summary =
    score >= 70
      ? `높은 체력·허슬(${Math.round(avgStamina8)})·압박 수비 — 턴오버 유도 극대화`
      : `체력·기동력 부족(평균 ${avgAge8.toFixed(1)}세) — 프레스 돌파 시 속공 실점·공격 체력 고갈`;
  return { id: 'press', fitScore: score, grade: gradeOf(score), offDelta, defDelta, paceDelta: 2.3, summary };
}

/**
 * 로스터(주전 5인 + 벤치 3인)의 농구 구조와 선택된 전술의 정합성을 종합 평가한다.
 * - 현대 NBA 정상 로스터는 구조 보정치가 대략 -0.3 ~ +0.8 범위로 균형 유지
 * - 센터 5인 / 논슈터 4인 / 핸들러 0인 / 볼호그 다중 중복 / 림수비 전무는 뚜렷한 감점
 */
export function evaluateLineupStructureAndTactics(
  rotation: Player[],
  tactics?: TeamTactics
): LineupStructureDiagnostics {
  const top5 = rotation.slice(0, 5);
  const top8 = rotation.slice(0, 8);
  const n5 = Math.max(1, top5.length);
  const n8 = Math.max(1, top8.length);

  const shooterCount5 = top5.filter(isCredibleShooter).length;
  const nonShooterCount5 = top5.filter(isNonShooter).length;
  const primaryHandlerCount5 = top5.filter(isPrimaryHandler).length;
  const primaryHandlerCount8 = top8.filter(isPrimaryHandler).length;
  const rimProtectorCount5 = top5.filter(isRimProtector).length;
  const rimProtectorCount8 = top8.filter(isRimProtector).length;
  const pureBigCount5 = top5.filter(isPureBig).length;
  const ballHogCount5 = top5.filter(isBallHogPlayer).length;
  const ballHogCount8 = top8.filter(isBallHogPlayer).length;
  const isoLowOffBall5 = top5.filter(isLowOffBallIso).length;

  const avgThree5 = top5.reduce((s, p) => s + getThreeRating(p), 0) / n5;
  const avgPassIq5 =
    top5.reduce(
      (s, p) =>
        s +
        (p.subRatings
          ? p.subRatings.passIQ * 0.4 + p.subRatings.passVision * 0.35 + p.subRatings.shotIQ * 0.25
          : (p.ratings.ply + p.ratings.iq) / 2),
      0
    ) / n5;
  const avgRimFin5 =
    top5.reduce(
      (s, p) =>
        s +
        (p.subRatings
          ? p.subRatings.drivingLayup * 0.3 +
            p.subRatings.closeShot * 0.28 +
            p.subRatings.drivingDunk * 0.22 +
            p.subRatings.postControl * 0.2
          : (p.ratings.off + p.ratings.ath) / 2),
      0
    ) / n5;
  const avgPerimDef5 =
    top5.reduce((s, p) => s + (p.subRatings ? p.subRatings.perimeterDef * 0.65 + p.subRatings.helpDefIQ * 0.35 : p.ratings.def), 0) / n5;
  const avgAgility5 =
    top5.reduce((s, p) => s + (p.subRatings ? (p.subRatings.agility + p.subRatings.speed) / 2 : p.ratings.ath), 0) / n5;
  const avgStamina8 =
    top8.reduce((s, p) => s + (p.subRatings ? p.subRatings.stamina : p.ratings.ath), 0) / n8;
  const avgHustle8 =
    top8.reduce((s, p) => s + (p.subRatings ? p.subRatings.hustle : p.ratings.ath), 0) / n8;
  const maxRimDef5 = top5.reduce(
    (m, p) => Math.max(m, p.subRatings ? p.subRatings.block * 0.55 + p.subRatings.interiorDef * 0.45 : p.ratings.def),
    0
  );

  let structureOffDelta = 0;
  let structureDefDelta = 0;
  const warnings: string[] = [];
  const strengths: string[] = [];

  // 1) 플로어 스페이싱
  if (nonShooterCount5 >= 4) {
    structureOffDelta -= 3.6;
    warnings.push(`주전 논슈터 ${nonShooterCount5}명 — 페인트존 극심한 과밀화로 공격 효율 붕괴 (-3.6 OFF)`);
  } else if (nonShooterCount5 === 3) {
    structureOffDelta -= 2.1;
    warnings.push(`주전 논슈터 3명 — 상대 새깅 수비로 스페이싱 저하 (-2.1 OFF)`);
  } else if (nonShooterCount5 === 2 && shooterCount5 < 3) {
    structureOffDelta -= 0.65;
  } else if (shooterCount5 >= 4 && nonShooterCount5 <= 1) {
    structureOffDelta += 0.75;
    strengths.push(`5-Out/4-Out 엘리트 스페이싱 (주전 슈터 ${shooterCount5}명 · +0.75 OFF)`);
  } else if (shooterCount5 >= 3 && nonShooterCount5 <= 1) {
    structureOffDelta += 0.35;
  }

  // 2) 메인 볼핸들러 / 공격 전개
  if (primaryHandlerCount5 === 0) {
    const pen = primaryHandlerCount8 === 0 ? -2.4 : -1.5;
    structureOffDelta += pen;
    warnings.push(`주전 메인 볼핸들러 부재 — 하프코트 전개 정체·턴오버 증가 (${pen.toFixed(1)} OFF)`);
  } else if (primaryHandlerCount5 >= 2 && avgPassIq5 >= 77) {
    structureOffDelta += 0.35;
    strengths.push(`복수 플레이메이커 전개 (${primaryHandlerCount5}명 · 패스 IQ ${Math.round(avgPassIq5)})`);
  }

  // 3) 볼호그(RP-16) · 고사용률 중복 체감 수익 감소 ("공은 하나뿐")
  if (ballHogCount5 >= 3) {
    structureOffDelta -= 3.0;
    warnings.push(`주전 볼호그 ${ballHogCount5}명 중복 — 공 소유 충돌로 심각한 팀 오펜스 붕괴 (-3.0 OFF)`);
  } else if (ballHogCount5 === 2) {
    structureOffDelta -= 1.65;
    warnings.push(`주전 볼호그 2명 동시 기용 — 사용률 중복 체감 수익 감소 (-1.65 OFF)`);
  } else if (ballHogCount8 >= 2) {
    structureOffDelta -= 0.75;
    warnings.push(`로테이션 내 볼호그 ${ballHogCount8}명 중복 — 세컨드 유닛 볼 흐름 저하 (-0.75 OFF)`);
  } else if (ballHogCount5 === 1) {
    structureOffDelta -= 0.2;
  }

  if (isoLowOffBall5 >= 3) {
    structureOffDelta -= 0.9;
    warnings.push(`오프볼 기여 낮은 고사용률 아이솔레이션 자원 ${isoLowOffBall5}명 중복 (-0.9 OFF)`);
  }

  // 4) 림 프로텍션 & 포지션 사이즈 균형
  if (rimProtectorCount5 === 0) {
    const defPen = rimProtectorCount8 === 0 ? -2.8 : -1.45;
    structureDefDelta += defPen;
    structureOffDelta -= rimProtectorCount8 === 0 ? 0.5 : 0.2; // 공격 리바운드·스크린 부재
    warnings.push(`주전 림 프로텍터 부재 — 페인트존 실점 급증 (${defPen.toFixed(1)} DEF)`);
  } else if (rimProtectorCount5 >= 2 && shooterCount5 >= 3) {
    structureDefDelta += 0.55;
    strengths.push(`트윈 림 앵커 + 스페이싱 조화 (+0.55 DEF)`);
  } else if (rimProtectorCount5 >= 1 && maxRimDef5 >= 82) {
    structureDefDelta += 0.35;
    strengths.push(`엘리트 림 프로텍터 중심 수비 구조 (+0.35 DEF)`);
  }

  if (pureBigCount5 >= 3) {
    const bigDefPen = pureBigCount5 >= 4 ? -3.4 : -2.1;
    const bigOffPen = pureBigCount5 >= 4 ? -1.8 : -0.9;
    structureDefDelta += bigDefPen;
    structureOffDelta += bigOffPen;
    warnings.push(`주전 순수 빅맨 ${pureBigCount5}명 과다 — 외곽 로테이션·트랜지션 붕괴 (${bigDefPen.toFixed(1)} DEF)`);
  }

  // 5) 전술-로스터 정합성
  const activeTac: TeamTactics = tactics ?? { offense: 'balanced', defense: 'man', pace: 'normal' };
  const offenseFit = evaluateOffenseTacticFit(rotation, activeTac.offense);
  const defenseFit = evaluateDefenseTacticFit(rotation, activeTac.defense);
  if (activeTac.offense !== 'balanced' && offenseFit.fitScore < 45) {
    warnings.push(`공격 전술 부적합(${offenseFit.grade}급): ${offenseFit.summary}`);
  }
  if (activeTac.defense !== 'man' && defenseFit.fitScore < 45) {
    warnings.push(`수비 전술 부적합(${defenseFit.grade}급): ${defenseFit.summary}`);
  }

  let paceDelta = offenseFit.paceDelta + defenseFit.paceDelta;
  if (activeTac.pace === 'fast') paceDelta += 3.0;
  else if (activeTac.pace === 'slow') paceDelta -= 3.0;

  structureOffDelta = r2(structureOffDelta);
  structureDefDelta = r2(structureDefDelta);

  return {
    shooterCount5,
    nonShooterCount5,
    primaryHandlerCount5,
    rimProtectorCount5,
    pureBigCount5,
    ballHogCount5,
    ballHogCount8,
    avgThree5: Math.round(avgThree5),
    avgPassIq5: Math.round(avgPassIq5),
    avgRimFin5: Math.round(avgRimFin5),
    avgPerimDef5: Math.round(avgPerimDef5),
    avgAgility5: Math.round(avgAgility5),
    avgStamina8: Math.round(avgStamina8),
    avgHustle8: Math.round(avgHustle8),
    maxRimDef5: Math.round(maxRimDef5),
    structureOffDelta,
    structureDefDelta,
    offenseFit,
    defenseFit,
    paceDelta: r2(paceDelta),
    totalOffDelta: r2(structureOffDelta + offenseFit.offDelta + defenseFit.offDelta),
    totalDefDelta: r2(structureDefDelta + offenseFit.defDelta + defenseFit.defDelta),
    warnings,
    strengths,
  };
}
