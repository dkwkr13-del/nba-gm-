# NBA GM 2026-27 · 프로젝트 공통 아키텍처 가드레일 (Master Roadmap Fixed Rules)

본 문서는 `NBA_GM_시뮬레이션_개발_통합_마스터_로드맵.md`의 4대 공통 아키텍처 가드레일과 7계층 단방향 의존성 규약을 프로젝트 루트에 고정합니다. 모든 향후 개발 단계는 아래 규약을 위반하지 않아야 하며, `app/src/core/__tests__/architectureDecoupling.test.ts`가 CI/테스트 시 이를 자동 검증합니다.

## 1. 7계층 단방향 의존성 엄수 (Strict Unidirectional Dependency)

```text
src/types  ←  src/data · src/db · src/utils  ←  src/core  ←  src/workers  ←  src/state  ←  src/ui
```

| 계층 | 경로 | 허용되는 내부 참조 | 금지 사항 |
| --- | --- | --- | --- |
| **전역 타입** | `app/src/types/` | 없음 (Leaf) | 상위 계층·React·DOM 참조 0건 |
| **초기 데이터** | `app/src/data/` | `types/` + 정적 JSON | `core/`, `workers/`, `state/`, `ui/` 참조 금지 |
| **저장소(DB)** | `app/src/db/` | `types/` | `core/`, `workers/`, `state/`, `ui/` 참조 금지 (`nba-gm-2026-db` v1 호환 유지) |
| **시뮬레이션 코어** | `app/src/core/{match,cba,ai,schedule-draft,analytics}/` | `types/`, `utils/`, `core/*` | DOM(`window.`/`document.`/`localStorage`/`HTMLElement`), `fetch(`, React, Zustand, `data/`, `db/`, `workers/`, `state/`, `ui/`, 순환 의존성 0건 |
| **백그라운드 워커** | `app/src/workers/` | `types/`, `data/`, `db/`, `core/` | `state/`, `ui/`, React, DOM 참조 금지 |
| **상태 브리지** | `app/src/state/` (`gameStore.ts`, `facades/*`) | `types/`, `data/`, `db/`, `core/`, `workers/`, `zustand` | `ui/`, React 참조 금지 |
| **화면 렌더링** | `app/src/ui/{match,cba,ai,schedule-draft,analytics,shared}/` | `types/`, `state/`, `utils/`, React, Lucide | `core/`, `db/`, `data/`, `workers/` 직접 참조 0건 |

## 2. Worker 단일 진실 공급원(SSOT) 지향
- 대용량 시뮬레이션 및 IndexedDB 쓰기 파이프라인은 `src/workers/` 계층을 통해 비동기 처리하며, 메인 UI 스레드에는 화면에 필요한 요약 `WorkerViewSlice` 또는 변경분(Diff)만 전달하는 프로토콜(`src/types/worker.ts`)을 준수합니다.

## 3. 비율 기반 CBA 상수 및 정수 달러 연산 원칙
- 신규 CBA·샐러리캡·맥스·예외조항 확장은 당해 `salaryCap` 대비 비율(%) 기반으로 산출하고, 화폐 단위는 정수 달러(Integer Dollar) 연산을 기본으로 합니다.

## 4. 시뮬레이션 상세도(LOD) 3단계 분리
- 매치엔진 및 워커 호출 규격은 `FAST_SIM`(고속 스킵/몬테카를로), `FULL_LOG`(문자 중계 포함), `LIVE_2D`(문자 중계 + 2D 키프레임 좌표 스트림) 3단계 `SimLodMode`를 지원합니다.
