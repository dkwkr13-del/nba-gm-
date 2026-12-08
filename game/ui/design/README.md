# UI 디자인 시스템 (v0.80)

화면은 **토큰 → CSS 레이어 → 컴포넌트 → 화면(views)** 순서로 쌓입니다. 아래 규칙은 `tests/run.js`의 "Design system lint" 테스트가 강제합니다.

## 1. 토큰: `ui/design/tokens.js`
색, 간격, 모서리, 글자 크기, 쌓임 순서는 모두 여기 한 곳에서 정합니다. `tools/build.js`가 이 파일로 CSS 변수를 만듭니다. 다크 테마는 시스템 설정용과 토글용 두 블록이 같은 값으로 생성됩니다(v0.79까지는 손으로 두 번 썼음).

| 종류 | 변수 | 값 |
|---|---|---|
| 테마 색 | `--bg --surface --surface2 --sunken --line --line2 --fg --muted --dim --accent(-ink/-soft) --go(-ink) --good/bad/warn/info(-soft) --o-hi/mid/lo/min --shadow` | light / dark 두 세트. 키 목록이 같아야 함 |
| 고정 색 | `--team`(실행 중 구단색으로 바뀜) `--team-shade --on-team --notify --notify-ink --stop --cat-0…7` | 테마와 무관 |
| 간격 | `--sp-1…12` | 2 4 6 8 10 12 14 16 18 20 · 24px |
| 글자 (v0.81) | `--fs-xs sm base md lg xl 2xl 3xl 4xl` | 11 12 13.5 15 · 18 22 26 34 46px (본문 4단계 + 제목·숫자 5단계) |
| 모서리 | `--r-xs --r-sm --r --r-md --r-lg --r-badge --r-pill` | 2 6 8 10 12 9 999px |
| 쌓임 | `--z-sticky --z-top --z-pop --z-scrim --z-drawer` | 1 30 40 49 50 |

규칙:
- `ui/css`에 16진수 색을 쓰지 않습니다.
- 간격·모서리·글자 크기에 raw px를 새로 늘리지 않습니다. 현재 97개가 상한이고, 줄이는 것만 허용합니다.
- 정의되지 않은 `var(--x)`를 쓰지 않습니다.

v0.81에서 글자 크기를 23단계에서 9단계로 줄였습니다. 스타일시트에서는 이 9개 토큰 말고 다른 글자 크기를 쓰지 않습니다(시작 화면 제목의 `clamp()` 하나만 예외).

## 2. CSS 레이어: `ui/css/*.css`
빌드는 아래 순서로 이어 붙입니다. 순서가 곧 cascade 순서입니다.

1. `base`: 요소 기본값
2. `shell`: 상단 바, 사이드바, 메인 틀
3. `components`: 버튼, 입력, 패널, KPI, 표, 칩, 대화상자, 피드
4. `start`: 시작 화면
5. `responsive`: 미디어 쿼리
6. `views`: 화면별 블록
7. `utilities`: 한 가지 일만 하는 클래스. 맨 끝이라 같은 우선순위의 컴포넌트 규칙을 이깁니다.

## 3. 컴포넌트: `ui/components.js` (`UI.c`, 화면 파일에서는 `C`)
| 함수 | 만드는 것 |
|---|---|
| `C.kpi(k, v, s?, {cls, v})` | KPI 타일. `v` 옵션은 값 클래스(예: `'err'`) |
| `C.kpis(items, cls?)` | KPI 줄 |
| `C.panel(title, body, {note, tools, cls})` | 패널. 헤더에 제목, 회색 설명, 버튼 |
| `C.seg(items, on, act, data?)` | 세그먼트 탭 |
| `C.iconBtn(icon, act, data, {title, label, badge, cls})` | 상단 바 아이콘 버튼(알림 숫자 포함) (v0.82) |
| `C.facts(items)` · `C.tags(items)` · `C.timeline(items, empty?)` · `C.srcMark(src)` | 선수 프로필용: 출처 표시가 붙은 정보 칸, 칩 줄, 세로 타임라인 (v0.85). 출처 키는 `G.PlayerProfile.SRC` |
| `C.chip(text, tone?)` · `C.btn(label, act, data, {variant, size})` · `C.bar(pct, tone?)` · `C.callout(body, tone?)` · `C.table(head, rows)` | 칩, 버튼, 막대, 안내 상자, 표 |

- tone은 `good bad warn info acc`, 버튼 variant는 `pri danger ghost`, size는 `sm big`입니다.
- 인자는 이미 escape된 HTML입니다. 사용자 입력은 `UI.esc`를 먼저 거칩니다.
- 화면 파일에 정적 `style="…"`를 쓰지 않습니다. 데이터로 정해지는 폭과 위치(`style="width:${v}%"`)만 허용합니다.
- 손으로 쓴 KPI(5개), 패널(21개), 버튼(20개), 칩(13개)은 늘리지 않습니다. 이 숫자들은 상한이고, 줄이는 것만 허용합니다.

컴포넌트 파일은 상단 바(`app.js`)보다 먼저 불러옵니다(v0.82). 그래서 상단 바도 `C`를 씁니다.

## 4. 회귀 확인: `tools/ui-snapshot.js`
같은 시드의 리그로 화면 67개를 그립니다: 모든 메뉴와 탭, 선수 카드, 박스스코어, 장면·대화·요약 모달, 감독 면담·구단주 보고 모달과 그 뒤 화면(v0.82), 선수 면담 모달(v0.83), 진행 전 확인·결재 오버레이, 다크 테마 4개, 모바일 2개. 화면마다 마크업과 스크린샷을 저장합니다.

```
git show HEAD:game/dist/nba-gm.html > /tmp/head.html
SNAP_HTML=/tmp/head.html node tools/ui-snapshot.js save /tmp/base   # 바꾸기 전
node tools/build.js && node tools/ui-snapshot.js compare /tmp/base /tmp/diff
```

모양을 바꾸지 않는 리팩터링이면 "pixels identical N/N"이 나와야 합니다. 마크업 차이는 이유를 설명할 수 있어야 합니다.
