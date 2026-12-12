# NBA GM 통합판

전용 브랜치 `integration/nba-gm-unified`에서 개발한다. 기준 버전은 main의 ea71ee06과 Claude의 0c1eadbc다.

## 실행

저장소 전체를 내려받아 아래 명령을 실행한다. app에서 NBA_GM의 데이터와 로고를 읽으므로 두 폴더를 함께 유지한다.

```sh
cd app
npm ci
npm run dev
```

테스트는 `npm test`, 배포 빌드는 `npm run build`, 개인용 단일 HTML 빌드는 `npx vite build --config vite.singlefile.config.ts`로 실행한다. 단일 파일은 dist-single/index.html에 생성된다. 실제 데이터의 이용 범위와 출처는 [데이터 문서](NBA_GM/data/README.md)를 참고한다.

## 통합 범위

- app의 React 화면, 구단 운영, 라이브 지휘와 NBA_GM의 로고, 선수별 실제 슛 성향, 구역별 슛 성공률 및 자유투 시도 계산을 연결했다. 선수 카드에서 과거 기록을 확인할 수 있다.
- 빠른 진행과 라이브는 같은 포제션 엔진을 쓴다. 선수별 기록이 없으면 현재 능력치와 포지션을 사용한다. 저장소의 기존 단일 OVR과 능력치 체계는 유지한다.
- 통합판 세이브는 IndexedDB nba-gm-unified-db에 저장한다. 기존 슬롯은 자동으로 읽거나 덮어쓰지 않는다.
- NBA_GM 폴더는 원본 그대로 보존했다. Claude 전용 다회차 협상, 독립 AI 드래프트, 장기 성장, 기존 세이브 변환은 아직 통합판에 이식되지 않았다.

## 회귀 검증

app/src/engine/__tests__/unified.test.ts에서 같은 난수와 전술로 빠른 경기와 자동 라이브 결과가 같은지 확인한다. 쿼터별 점수, 매 연장 진입 시 동점 여부, 선수 득점과 출전 시간 합계도 검증한다.
