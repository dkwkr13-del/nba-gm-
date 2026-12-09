# NBA GM — 작업 원칙 (요약)

- 먼저 읽기: `NBA_GM/docs/통합개발프롬프트.md`(통합 개발 프롬프트, 우선순위·배치 N0~N6·보고 형식 §9), `NBA_GM/설계_정리.txt`, `NBA_GM/룰/`, `NBA_GM/드래프트/`, `NBA_GM/data/README.md`.
- 숫자놀이 금지: 숨은 값(실제 OVR·잠재·AI 가치·수락 확률)은 일반 화면에 노출하지 않는다. 관측값은 출처·기준일·범위와 함께.
- 실존 데이터는 출처·기준일을 남기고, 확인 못 한 값은 추정치로 표시한다. 더미·가짜 기능 금지.
- 세이브·기존 기능 보존. 실행하지 않은 테스트는 NOT RUN. 커밋은 `claude/repository-contents-wnoypv` 브랜치.
- 개인용(비배포): 실제 구단 로고 사용(`NBA_GM/web/logos/`).

## 구조
- `NBA_GM/sim/` Python 검증 시뮬, `NBA_GM/web/` 브라우저 게임(engine.js → realdata.js → real.js → game.js → picks.js → talk.js → trade_talk.js → market.js → twoway.js → scouting.js → owner.js → finance.js → deadcap.js → summer.js → dtrade.js → camp.js → logos.js → app.js, `python3 web/build.py`로 `nba_gm.html` 단일 파일 생성).
- `NBA_GM/data/` 실제 로스터·기록 원본과 변환 도구.

## 현재 배치
실제 로스터 리그(2026-27, B-Ref 2026-12-05) 도입 완료. N4 1단계(대화 엔진: 선수 면담·연장 협상, `web/talk.js`)·2단계(트레이드 협상실, `web/trade_talk.js`)·지명권 원장(`web/picks.js`, 보호·스왑·묶음·스텝이언, 트레이드 자산)·AI 트레이드 시장(`web/market.js`, AI 간 거래·데드라인 입찰·경쟁 제안·AI→사용자 제안, 지명권 가치표 보정)·투웨이(`web/twoway.js`, 50경기 한도·G리그 기록·성장·정식 전환·영입/방출·AI 슬롯 관리)·스카우트 전문분야·성향(`web/scouting.js`, 스카우트별 보고서·평가 엇갈림·추가 관찰 파견·지역 경력)·AI 구단 자체 드래프트 보드(스카우팅 투자 등급·팀 상황별 BPA/니즈·빅보드 괴리 REACH/STEAL) 완료. 구단주 예산 협상(`web/owner.js`, 성향·페이롤 상한 게이트·면담 협상·근거 검증·성과 약속·택스 정산·스카우트 운영 예산) 완료. 구단 재정·시설(`web/finance.js`, 수입·지출 원장·럭셔리 택스·재정 등급·시설 3종 승격/노후화·투자 예산 협상) 완료. AI 구단 재정(29개 구단 정산·등급·페이롤 한도·트레이드 평가 보정·시설 승격/축소·재정 위기 연봉 정리) 완료. 데드캡·스트레치·바이아웃(`web/deadcap.js`, 방출 비용 원장·스트레치·바이아웃 협상·바이아웃 시장 에이프런 제한·20% 경고) 완료. 서머리그·미지명 신인 시장(`web/summer.js`, 초청·30팀 5경기 해시 시뮬·등급·독점 협상·경쟁 입찰·Exhibit 10 캠프 평가·개막 정리) 완료. 드래프트 데이 트레이드업/다운(`web/dtrade.js`, AI↔AI 1라운드 거래·우리에게 온 전화·트레이드다운 문의·트레이드업 제안·스텝이언) 완료. 프리시즌 캠프 경쟁(`web/camp.js`, 몸 상태·로스터 경쟁·캠프 이벤트·프리시즌 5경기·캠프 평가·AI 15번째 자리 경쟁) 완료. 테스트 `web/tests/*.js`(Playwright, 빌드 후 실행). 다음 후보: 드래프트 당일 선수 포함 트레이드·지명 직후 권리 트레이드.
