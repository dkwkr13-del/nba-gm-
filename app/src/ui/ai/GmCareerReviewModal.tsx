import { Award, Briefcase, CheckCircle2, Flame, ShieldAlert, Trophy, X } from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import { formatMillions } from '../../utils/format';

export function GmCareerReviewModal() {
  const {
    gmCareer,
    careerReviewModalOpen,
    closeCareerReviewModal,
    resolveGmCareerDecision,
  } = useGameStore();

  const review = gmCareer.pendingReview;
  if (!careerReviewModalOpen || !review) return null;

  const gradeColor =
    review.overallGrade === 'S'
      ? '#fdb927'
      : review.overallGrade === 'A'
        ? '#4ade80'
        : review.overallGrade === 'B'
          ? '#38bdf8'
          : review.overallGrade === 'C'
            ? '#f59e0b'
            : '#e8174b';

  const isFired = review.verdict === 'fired';

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 1320 }}
      onClick={() => {
        if (!isFired) closeCareerReviewModal();
      }}
    >
      <div
        id="gm-career-review-modal"
        className="modal-card modal-card-wide"
        style={{
          width: 'min(1080px, 96vw)',
          maxWidth: 1080,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="panel-header"
          style={{
            background: isFired
              ? 'linear-gradient(135deg, rgba(232, 23, 75, 0.22), rgba(15, 23, 42, 0.92))'
              : 'linear-gradient(135deg, rgba(253, 185, 39, 0.16), rgba(14, 165, 233, 0.14))',
            borderBottom: '1px solid var(--border-subtle)',
            padding: '14px 18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {isFired ? <ShieldAlert size={18} color="#fb7185" /> : <Trophy size={18} color="#fdb927" />}
            <h2 className="panel-title" style={{ fontSize: 16 }}>
              {review.season} 시즌 결산 · 구단주 종합 평가 & GM 이적 오퍼
            </h2>
            <span className="badge badge-sky">{review.teamName} ({review.teamAbbr})</span>
          </div>
          {!isFired && (
            <button
              id="btn-close-career-review"
              className="btn btn-sm"
              onClick={closeCareerReviewModal}
            >
              <X size={14} /> 닫기
            </button>
          )}
        </div>

        {/* Body */}
        <div style={{ padding: '16px 18px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Top Scorecard Banner */}
          <div
            className="settings-card"
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              gap: 18,
              alignItems: 'center',
              borderColor: `${gradeColor}77`,
              background: 'linear-gradient(145deg, rgba(15, 23, 42, 0.92), rgba(17, 24, 39, 0.96))',
            }}
          >
            <div
              style={{
                width: 86,
                height: 86,
                borderRadius: 16,
                border: `2.5px solid ${gradeColor}`,
                background: `${gradeColor}1a`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }}>종합 등급</span>
              <span className="font-display" style={{ fontSize: 38, fontWeight: 900, color: gradeColor, lineHeight: 1 }}>
                {review.overallGrade}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 15.5, color: gradeColor }}>{review.verdictTitle}</strong>
                <span className="badge badge-muted font-mono">
                  {review.wins}승 {review.losses}패 · {review.playoffResultLabel}
                </span>
              </div>

              <div
                style={{
                  fontSize: 12.5,
                  color: 'var(--text-secondary)',
                  lineHeight: 1.55,
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: 'rgba(2, 6, 23, 0.5)',
                  borderLeft: `3px solid ${gradeColor}`,
                }}
              >
                &ldquo;{review.ownerQuote}&rdquo;
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
                <span className="badge badge-sky">
                  미션 달성: {review.goalsAchieved} / {review.goalsTotal}
                </span>
                <span className="badge badge-green">
                  구단 비즈니스 수익성 등급: {review.businessGrade} ({review.projectedNetProfit >= 0 ? '+' : '-'}{formatMillions(Math.abs(review.projectedNetProfit))})
                </span>
                <span className={`badge ${review.trustDelta >= 0 ? 'badge-amber' : 'badge-red'} font-mono`}>
                  신임도: {review.trustBefore} → {review.trustAfter} ({review.trustDelta >= 0 ? `+${review.trustDelta}` : review.trustDelta})
                </span>
              </div>
            </div>
          </div>

          {/* Current Team Decision Card */}
          {!isFired && (
            <div
              className="settings-card"
              style={{
                borderColor: 'rgba(74, 222, 128, 0.45)',
                background: 'rgba(74, 222, 128, 0.06)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: 14, color: '#4ade80' }}>
                  <CheckCircle2 size={16} />
                  현 구단({review.teamName}) {review.verdict === 'extended' ? '재계약 수락' : '지휘 계속'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                  조건: <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>{review.renewalYearsOffered}년 계약 · 연봉 {formatMillions(review.gmSalaryOffered)}</strong>
                  {review.gmSalaryOffered > review.gmSalaryBefore && (
                    <span className="badge badge-amber" style={{ marginLeft: 8, fontSize: 10 }}>
                      연봉 인상 +{formatMillions(review.gmSalaryOffered - review.gmSalaryBefore)}
                    </span>
                  )}
                </div>
              </div>
              <button
                id="btn-career-stay"
                className="btn btn-primary"
                style={{ background: '#16a34a', borderColor: '#22c55e' }}
                onClick={() => resolveGmCareerDecision({ action: 'stay' })}
              >
                <Award size={14} /> {review.teamAbbr} 잔류 / 재계약 확정
              </button>
            </div>
          )}

          {/* Rival Franchise GM Job Offers */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Briefcase size={15} color="#38bdf8" />
                리그 타 구단 단장(GM) 공식 영입 오퍼 ({review.jobOffers.length}개 구단)
              </strong>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                이적 수락 시 선택한 구단의 로스터·비즈니스·드래프트 자산을 즉시 인계받습니다.
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: 12,
              }}
            >
              {review.jobOffers.map((offer) => (
                <div
                  key={offer.id}
                  id={`gm-offer-card-${offer.teamId}`}
                  className="settings-card"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    borderColor: `${offer.colors.primary}88`,
                    background: `linear-gradient(155deg, ${offer.colors.primary}20, var(--bg-elevated))`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className="team-monogram"
                        style={{
                          width: 32,
                          height: 32,
                          fontSize: 11,
                          background: offer.colors.primary,
                          border: `1.5px solid ${offer.colors.secondary}`,
                        }}
                      >
                        {offer.teamAbbr}
                      </span>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 13.5 }}>{offer.teamName}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {offer.conference === 'East' ? '동부' : '서부'} · OVR {offer.teamOvr} · {offer.ownerTitle}
                        </div>
                      </div>
                    </div>
                    <span className="badge badge-amber" style={{ fontSize: 10 }}>
                      {offer.tierLabel}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11 }}>
                    <span className="badge badge-sky font-mono">
                      연 {formatMillions(offer.annualSalary)} × {offer.contractYears}년
                    </span>
                    <span className="badge badge-muted font-mono">
                      캡 스페이스 {offer.projectedCapSpace > 0 ? `+${formatMillions(offer.projectedCapSpace)}` : '$0M'}
                    </span>
                    <span className="badge badge-muted font-mono">
                      보유 1R 픽 {offer.firstRoundPicksCount}장
                    </span>
                  </div>

                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5, flex: 1 }}>
                    {offer.pitch}
                  </div>

                  <button
                    id={`btn-accept-gm-offer-${offer.teamId}`}
                    className="btn btn-sm btn-sky"
                    style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
                    onClick={() => resolveGmCareerDecision({ action: 'switch', offerId: offer.id })}
                  >
                    <Flame size={13} /> {offer.teamAbbr} 신임 단장으로 이적 수락
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
