# 7단계 집계 자료 사전

[분석과 실행 명령](../../BALANCE.md) · [표로 보기](../../BALANCE_TABLES.md) · [집계기](../../app/scripts/balance_report.py)

CSV는 UTF-8 BOM, 소수점은 마침표다. 표시 수치는 소수점 다섯 자리까지 반올림했다. 빈 칸은 이전 버전에서 측정하지 않았거나 해당 표본이 없다는 뜻이다. 원본 커리어 JSON에서 재집계할 때에는 반올림 전 값을 사용한다.

## 공통 기준

- `before`는 5B 시점, `after`는 7단계 본 표본, `holdout`은 추가 시드, `long`은 50시즌 세 경로다. `default`와 `generated`는 첫해 2027년 후보군의 종류다.
- `season`은 첫 시즌을 1로 센 번호, `year`는 해당 시즌의 종료 연도다. `after_years`는 지명 뒤 경과한 시즌 수다. 0이면 첫 캠프, 10이면 2037년 캠프다.
- `low`와 `high` 양 끝값을 포함한다. 지명 표의 61은 미지명 전체이며 1~60 합계에서 제외한다. `P10`, `P50`, `P90`은 정렬한 관측치의 선형 보간 백분위다.
- 급여 비율은 해당 시즌 캡으로 나눈 백분율이다. 선수별 급여와 팀의 데드캡 포함 지출은 분모와 시점이 다르다. `_m`, `_M`은 백만 달러다. 비교판에 원액이 없으면 금액을 역산하지 않는다.

| 파일 | 행과 주요 열 |
|---|---|
| [summary.json](summary.json) | 각 버전의 경로 수·시즌 수·검사 경고·연도별 경보 목록. opening은 첫 시즌, next10은 2~11시즌, tail은 장기 31~50시즌, all은 전체다. |
| [seasons.csv](seasons.csv) | 버전·시즌별로 30팀을 묶은 평균. payroll은 시즌 종료 급여, aboveApron은 2차 초과 팀 수, floor는 하한 미달 팀 수, missed는 팀당 선수 결장이다. superstars·starters는 개막 OVR 90·80 이상 인원이다. traded82는 이적 전후 합산 82경기 초과 건수다. |
| [cohorts.csv](cohorts.csv) | 후보군·지명 구간·경과 기간별 결과. n은 전체 선수 관측 수, active는 계약자 수, mean_active는 경로별 계약자 수 평균이다. pct_는 %다. gp·minutes·missed는 선수당 누적 평균, median_salary는 계약자 연봉 중앙값(달러)이다. share는 계약자별 캡 대비 급여 %다. |
| [paired.csv](paired.csv) | 동일 시드·구단·후보군·기간의 60명 중 계약자 수. delta는 통합판에서 비교판을 뺀 차이다. |
| [matched.csv](matched.csv) | 첫 캠프 계약자 중 양쪽에 존재하는 집단으로 한정한 10년 성과. match는 공통 조건, cells는 공통 집단 수, weight는 양쪽 중 작은 집단 크기의 합, 모드별 n은 공통 집단에 들어간 원래 관측 수다. active·rotation·allstar는 %, difference_pp는 기본에서 생성을 뺀 %p다. |
| [games.csv](games.csv) | 팀 경기당 기준·허용 폭·독립 경기 및 커리어 결과. 성공률의 허용 폭은 %p다. first는 40경로 첫 시즌, later는 이후 400시즌이다. |
| [teams.csv](teams.csv) | 구단별 440시즌. early_titles는 2027~31년, later_titles는 2032~37년 우승 횟수다. net_pct는 순손익 / 캡, playoffs는 16팀 본선 진출률이다. |
| [ages.csv](ages.csv) | 2~11시즌의 연령별 선수·시즌. return_n은 다음 캠프에서도 관찰된 인원, change는 이들의 OVR 변화 평균이다. |
| [positions.csv](positions.csv) | 같은 구간의 주 포지션별 인원·시간·급여 비중. n도 %다. |
| [salary.csv](salary.csv) | 2~11시즌 개막 정규 계약자. scale은 RS·2R-Exc 계약, 나머지는 경력 4년 미만·4~9년·10년 이상으로 나눈다. under5~25plus 구분은 캡 대비 연봉에 따른 별도 분류다. 두 분류를 합산하지 않는다. |
| [tactic-control.json](tactic-control.json) · [tactic-adjusted.json](tactic-adjusted.json) · [tactic-fresh.json](tactic-fresh.json) | 조정 전, 같은 시드 조정 후, 새 시드 검증. 각 파일에서 control은 기본 전술, delta는 같은 매치업의 홈팀 득실 차 변화, lo·hi는 평균 차이에 대한 1.96 표준오차 구간이다. vet와 young은 정규 명단 OVR 1·10위의 평균 출전 분이다. |

게임의 개별 저장을 이 표에 합산하지 않는다. 경기·경제 수치는 게임 내부 검증용이며 공식 NBA 예측 자료로 사용할 수 없다.
## 오프라인 보고서

저장소 루트에서 아래 명령을 실행한다. Python 표준 라이브러리만 쓴다. 화면을 추가하려면 [목록](render.py)의 파일명으로 캡처한 뒤 `--shots`에 폴더를 지정한다.

```sh
python reports/phase7/render.py --out /tmp/NBA-GM-review.html
```

저장소에는 실제 브라우저 캡처 6장을 넣었다. 별도 배포한 보고서에는 모바일과 산하팀·전술을 포함한 34장, 별도로 표시한 차기 기능 시안 1장이 있다. 템플릿은 이 버전의 관찰 결과와 한계를 포함한다. 새 실험에 적용할 때는 분석 문구도 함께 갱신한다.

[초청 경쟁](screens/51-invite.png) · [4구단 배분](screens/59-swap.png) · [연장 협상](screens/5b-talk.png) · [약속 결산](screens/63-results.png) · [지명자 회고](screens/71-review.png) · [2076년 리그 추이](screens/79-league50.png)
