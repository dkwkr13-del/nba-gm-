"""커리어 집계와 실제 게임 화면을 독립형 한국어 보고서로 출력한다."""

from argparse import ArgumentParser
from base64 import b64encode
from hashlib import sha256
from collections import Counter
from math import isfinite
import csv
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
APP = ROOT.parents[1] / "app"
sys.path.insert(0, str(APP / "scripts"))
from experience import validate_periods  # noqa: E402
from protections import validate as verify_protections  # noqa: E402

GROUPS = {
    "before": (40, 11),
    "after": (40, 11),
    "holdout": (10, 11),
    "fresh": (20, 11),
    "long": (6, 50),
}
BANDS = [(1, 60), (1, 5), (6, 14), (15, 30), (31, 45), (46, 60)]
SHOTS = [
    (
        "8",
        "84-tracking",
        "두 시즌의 스카우트 노트",
        "같은 유망주를 다시 관찰하고 당시의 등급과 오차 범위를 비교합니다.",
    ),
    (
        "8",
        "83-college",
        "대학 리그 경기",
        "리그별 순위와 경기 기록, 연장 승부, 토너먼트 우승자를 봅니다.",
    ),
    (
        "8",
        "85-transfers",
        "편입과 해외 이적",
        "선수의 이동과 드래프트 참가 여부를 날짜순으로 확인합니다.",
    ),
    (
        "8",
        "178-withdrawal",
        "편입 뒤 드래프트 철회",
        "힐크레스트대로 옮긴 트레이 프라이스가 참가 선언을 철회했습니다. 관심 등록과 당시의 평가가 남습니다.",
    ),
    (
        "8",
        "179-return-prospect",
        "1년 뒤 다시 지명 대상이 된 선수",
        "사우스베이대에서 30경기에 출전한 프라이스를 다시 관찰했습니다. 전년도 평가와 새 보고서를 비교해 보세요.",
    ),
    (
        "8",
        "86-alumni",
        "지명 이후의 진로",
        "정규 계약과 투웨이, FA, 은퇴까지 프로 기록을 연도별로 따라갑니다.",
    ),
    (
        "8",
        "87-rights",
        "지명 뒤 해외 잔류",
        "NBA 보유 구단과 해외 소속팀을 구분하고 이적 전후 출전 기록을 비교합니다.",
    ),
    (
        "8",
        "88-arrivals",
        "정규 계약 합류 예약",
        "옵션을 결정하고 생긴 빈자리에 맞춰, 방출을 하지 않고 예약 순서대로 계약합니다.",
    ),
    (
        "8",
        "128-history",
        "재참가와 지명 이력",
        "보유 기간 3년 동안의 경기와 복귀한 드래프트를 같은 선수로 이어 봅니다.",
    ),
    (
        "8",
        "129-retired",
        "은퇴 선수의 통산 성적",
        "2076년 캠프에서 50개 시즌의 과거 후보를 기수별·거취별로 검색합니다.",
    ),
    (
        "8",
        "141-history",
        "지명 후 10시즌 비교",
        "2027년 지명자가 10년 차에 몇 명이나 출전했는지 실제 열 기수와 비교합니다.",
    ),
    (
        "9",
        "91-press",
        "기자와의 대화",
        "기자의 질문에 답할지 결정합니다. 답변이 공개되면 관계에 따라 반응이 달라집니다.",
    ),
    (
        "9",
        "92-correction",
        "소문과 정정",
        "취재한 내용과 이후 공식 결정을 구별하고 최초 보도의 경과를 봅니다.",
    ),
    (
        "9",
        "153-negotiation",
        "기사 속 선수와 협상",
        "대리인의 주장과 정정을 읽고 시장의 현재 희망 연봉을 대조합니다. 조건을 작성하기 전에 기사로 돌아갈 수 있습니다.",
    ),
    (
        "9",
        "93-contacts",
        "기자와 에이전트",
        "취재원의 전문 분야와 관계, 소식의 신뢰도를 참고합니다.",
    ),
    (
        "9",
        "94-followup",
        "공개 발언의 후속 질문",
        "과거에 한 말과 실제 구단의 결정이 엇갈리면 기자가 다시 질문합니다.",
    ),
    (
        "9",
        "170-briefs",
        "하나의 약속, 두 기자의 질문",
        "개막 회견 직후 테이텀을 휴스턴으로 보내고 마줄라 감독을 해임한 보스턴입니다. 기자마다 질문을 보낸 날짜와 답변 기한이 다릅니다.",
    ),
    (
        "9",
        "171-answers",
        "원문에서 두 답변 비교",
        "선수 이적은 역할 배분으로 설명했습니다. 두 번째 질문의 마감 전날에 진행을 멈추고 감독 교체의 책임을 인정했습니다.",
    ),
    (
        "9",
        "95-pause",
        "진행 중 날짜와 속보",
        "일시정지했다가 계속 진행하거나 이 날짜에서 마치고 자동 저장합니다.",
    ),
    (
        "9",
        "96-alert",
        "마감 전날 알림",
        "취재 회신일과 답변 마감 전날에 일괄 진행을 멈추고 기사를 엽니다. 처음에는 꺼져 있습니다.",
    ),
    (
        "9",
        "151-development",
        "육성 코치의 내부 보고",
        "소속팀의 시즌 결산에서 올라온 보고입니다. 코치의 제안과 선수가 실제로 뛴 기록을 확인합니다.",
    ),
    (
        "9",
        "152-progress",
        "선수의 성장 기록",
        "기사에서 선수 정보로 이동해 실전 경험, 세부 능력 변화와 시즌 결산 결과를 비교합니다.",
    ),
    (
        "9",
        "163-press",
        "미디어 데이의 첫 질문",
        "답변에서 다룰 주제를 확인합니다. 운영 방향을 밝힌 뒤 기자의 후속 질문과 라커룸의 반응을 살펴봅니다.",
    ),
    (
        "9",
        "160-counter",
        "지명권을 더 요구한 휴스턴",
        "소식함에서 제안한 선수들을 불러와 2030년 휴스턴의 1라운드 지명권을 요청합니다. 휴스턴은 보스턴의 같은 해 원픽을 추가로 요구합니다.",
    ),
    (
        "9",
        "161-trade",
        "최종 서명과 거래 공시",
        "계약을 확정하면 선수 두 명과 원픽 두 장이 이동합니다. 화이트가 포함된 샌안토니오의 제안은 종료되고 공식 기사는 한 건만 발행됩니다.",
    ),
    (
        "10",
        "101-coach",
        "감독 교체",
        "해지 비용과 후보의 경력, 공석 기간을 보고 다음 감독을 정합니다.",
    ),
    (
        "10",
        "162-owner",
        "구단주가 바라보는 단장",
        "운영 방향에 대한 메시지와 시즌 목표를 계약 기간, 직원 예산과 함께 봅니다. 관계 점수는 공개하지 않습니다.",
    ),
    (
        "10",
        "169-review",
        "구단주 평가일과 재임 성적",
        "시즌 중 감독을 교체한 보스턴입니다. 올 시즌 단장은 34경기, 새 감독은 25경기를 맡았습니다. 다음 정기 평가는 구단의 35번째 경기입니다.",
    ),
    (
        "10",
        "102-job",
        "단장 구직",
        "무직 기간에 지원할 구단과 영입 제안을 검토합니다. 이전 팀의 비공개 정보는 닫힙니다.",
    ),
    (
        "10",
        "143-compare",
        "이직 전 구단 비교",
        "새 구단과 예전에 떠난 구단을 비교합니다. 단장 제안과 재임, 감독과 구단주를 만난 기록을 확인합니다.",
    ),
    (
        "10",
        "144-return",
        "보스턴의 재영입 제안",
        "3시즌 뒤 친정팀이 다시 연락했습니다. 다른 팀의 제안과 비교한 뒤 이전과 별개의 임기를 시작합니다.",
    ),
    (
        "10",
        "103-rehired",
        "재취업 이후",
        "새 구단에서 권한을 넘겨받고 이전 임기와 만난 인물의 이력을 살펴봅니다.",
    ),
    (
        "10",
        "104-signers",
        "거래 당시의 단장",
        "다른 팀으로 옮긴 뒤에도 보스턴 단장으로 참여한 거래를 따로 찾아볼 수 있습니다.",
    ),
    (
        "10",
        "105-growth",
        "선수별 성장 기록",
        "시즌 결산 때 25세 이하로 OVR이 2 이상 오른 선수를 찾아 당시 단장을 확인합니다.",
    ),
    (
        "11",
        "111-contracts",
        "개막 계약 검증",
        "기본급과 캡 산입액, 인센티브를 구분하고 원자료와 비교합니다.",
    ),
    (
        "11",
        "167-ranking",
        "코비 화이트와 샬럿의 캡",
        "급여 순위와 연봉표를 다시 대조한 뒤 샬럿의 캡 여유가 초과로 바뀌었습니다. 연도별 증감과 구단 전체 영향을 확인합니다.",
    ),
    ("11", "112-extension", "연장 계약", "연장 시작 시즌과 보장액을 구분해 봅니다."),
    (
        "11",
        "118-stretch",
        "장기 방출 비용",
        "이미 떠난 선수의 급여가 여러 해에 걸쳐 남는 사례입니다.",
    ),
    (
        "11",
        "119-dead",
        "같은 선수의 두 계약",
        "과거 방출액과 현재 뛰는 계약의 금액을 별개로 계산합니다.",
    ),
    (
        "11",
        "121-tax",
        "사치세 이력",
        "이전 네 시즌의 납부 이력으로 반복 납부 여부를 판정합니다.",
    ),
    (
        "11",
        "122-frozen",
        "지명권 동결",
        "2차 에이프런 초과와 해제까지 남은 조건을 확인합니다.",
    ),
    (
        "11",
        "114-forfeit",
        "원구단과 박탈",
        "클리퍼스가 보유한 2029년 인디애나 원픽의 처리 근거를 봅니다.",
    ),
    (
        "11",
        "126-example",
        "다자 스왑 재생",
        "필라델피아 원픽의 수령 구단별로 최초 관측된 경로를 재생합니다.",
    ),
    (
        "11",
        "123-lottery",
        "3-2-1 로터리",
        "16개 원픽의 가중치와 연속 지명 제한을 추첨 전에 확인합니다.",
    ),
    (
        "11",
        "124-order",
        "1·2라운드 순서",
        "추첨된 원구단과 정산 이후 수령 구단, 역순이 된 두 번째 라운드를 대조합니다.",
    ),
    (
        "11",
        "115-swap",
        "연쇄 스왑과 순번 조건",
        "LA 클리퍼스의 2028년 원픽과 관련된 다른 원픽을 따라갑니다.",
    ),
    (
        "11",
        "125-memphis",
        "후속 거래 추적",
        "토론토 2031년 2라운드 권리의 양도 경로와 마지막 거래를 봅니다.",
    ),
    (
        "11",
        "113-cap",
        "샐러리캡과 에이프런",
        "2026–27시즌 리그 기준액과 근거 자료를 확인합니다.",
    ),
    (
        "11",
        "130-limit",
        "연장 첫해 상한",
        "돈치치의 직전 급여 105%와 확정 캡의 30%를 계산하고 공개 자료의 차이를 확인합니다.",
    ),
    (
        "11",
        "131-options",
        "4년차 팀 옵션",
        "10월 1일 뒤 발표된 거절 기록과 새 게임에서 선택할 수 있는 계약을 구별합니다.",
    ),
    (
        "11",
        "127-conflict",
        "자료가 엇갈리는 계약",
        "PJ 워싱턴의 급여 표 세 곳을 비교하고 게임에 적용한 금액의 근거를 확인합니다.",
    ),
    (
        "11",
        "133-contract",
        "2라운드 계약",
        "브래질의 첫 두 시즌 보장과 마지막 해 팀 옵션을 검증했습니다.",
    ),
    (
        "11",
        "134-mutual",
        "양측 옵션",
        "프리처드는 어느 쪽이든 행사하면 잔류합니다. 연장 구간만 합산했습니다.",
    ),
    (
        "11",
        "135-extension",
        "맥스 연장 전망",
        "웸반야마의 25% 계약에서 보도 전망과 게임의 미래 캡 가정을 나눕니다.",
    ),
    (
        "11",
        "137-apron",
        "구단별 에이프런",
        "덴버의 일반 캡 급여와 조건부 보너스를 포함한 에이프런 산입액을 구별합니다.",
    ),
    (
        "11",
        "138-scenario",
        "거래 전 모의 계산",
        "골든스테이트와 모지스 무디의 계약을 예로 들어 트레이드 전후 여유액을 비교합니다.",
    ),
    (
        "11",
        "139-max",
        "캡 상승률과 연장 계약",
        "데빈 부커의 연장 첫해 급여와 두 시즌 전망치를 캡 상승률에 따라 계산합니다.",
    ),
    (
        "11",
        "140-kicker",
        "과거 트레이드 보너스",
        "카일 쿠즈마의 기존 계약에 반영된 지급분을 다음 거래 때 중복해서 더하지 않습니다.",
    ),
    (
        "11",
        "136-gaps",
        "원픽 수령 후보 대조",
        "77장을 일곱 가지로 분류하고 공개 요약과 게임에만 나오는 구단을 구별합니다.",
    ),
    (
        "11",
        "116-finals",
        "파이널과 MVP",
        "경기별 결과, 우승팀과 파이널 MVP의 실제 시리즈 기록을 봅니다.",
    ),
    (
        "11",
        "117-defense",
        "플레이오프 맞춤 수비",
        "직전 경기에서 위협적이었던 선수를 파악하고 집중 수비를 조절합니다.",
    ),
    (
        "11",
        "142-bench",
        "벤치까지 나누는 240분",
        "코치가 이번 경기에서 쓸 11번째 선수와 예상 시간을 봅니다. 개인 지시를 추가하면 10명에 맞춰 다시 배분합니다.",
    ),
    (
        "11",
        "158-window",
        "신인 계약 연장과 거래",
        "웸반야마를 보내는 구단과 받는 구단의 매칭액이 왜 달라지는지 계약 시점과 시즌별 급여로 확인합니다.",
    ),
    (
        "11",
        "159-list",
        "거래 블록과 제한일",
        "계약 제한 사유를 확인하고 매물로 등록합니다. 프리처드의 6개월 제한이 풀리는 4월은 리그 거래 마감 이후입니다.",
    ),
    (
        "11",
        "156-limit",
        "6월에 걸리는 7월 한도",
        "보스턴이 하우저를 보내고 토핀을 받으면 남은 지명과 정원 보충을 포함해 1차 한도를 21,007,026달러 넘습니다.",
    ),
    (
        "11",
        "157-approval",
        "26순위와 30순위 교환",
        "토론토에 케이타와 26순위를 보내고 시드와 30순위를 받습니다. 토론토의 예상 여유액은 1,725,539달러입니다.",
    ),
    (
        "11",
        "168-offer",
        "첫해 연봉 직접 입력",
        "7월 1일 애틀랜타의 비납세 MLE 한도보다 1달러 낮춘 제안입니다. 구두 합의 전에도 마지막 제안과 대리인의 답변이 함께 저장됩니다.",
    ),
    (
        "11",
        "173-limit",
        "윌리엄스의 역제안과 MLE 한도",
        "첫해 18,028,730달러 요청에 1,931,650달러가 부족합니다. 연봉이나 기간을 임의로 깎지 않고 원래 제안을 유지합니다.",
    ),
    (
        "11",
        "174-revision",
        "클라우니와 4년 재협상",
        "7월 1일에 같은 팀에서 계약 기간과 첫해 금액, 마지막 해 선수 옵션을 제안서에 옮깁니다. 제출해 합의하면 6일에 계약이 발효됩니다.",
    ),
    (
        "11",
        "175-sheet",
        "오퍼시트 접수 시각",
        "7월 7일 미국 동부시간 정오 전에는 8일 밤, 정오 이후에는 9일 밤까지 클리블랜드가 결정합니다. 투웨이로는 제안할 수 없습니다.",
    ),
    (
        "11",
        "176-match",
        "헨더슨의 매칭 기한",
        "7월 3일 멤피스가 보낸 4년 제안입니다. 포틀랜드가 매칭하면 풀 버드권을 쓰고 1년 동안 멤피스로 이적시킬 수 없습니다.",
    ),
    (
        "11",
        "154-moratorium",
        "거래 조건 검토",
        "7월 1일에 연봉과 보상을 조정할 수 있습니다. 모라토리엄이 끝나기 전에는 계약이 발효되지 않습니다.",
    ),
    (
        "11",
        "172-review",
        "타 구단이 먼저 재계약한 경우",
        "애틀랜타가 7월 1일에 조건만 작성한 채 기다리면 샬럿이 먼저 영입합니다. 6일에 기존 선수의 제안은 닫히고 보상 선수와 지명권은 남습니다.",
    ),
    (
        "11",
        "177-agent",
        "윌리엄스의 4년 역제안",
        "샬럿의 승인이 필요한 사인앤트레이드입니다. 선수 옵션을 넣으려면 보장 3년에 1년을 더해야 합니다. 이전에 선택한 보상은 그대로 유지됩니다.",
    ),
    (
        "11",
        "155-terms",
        "사인앤트레이드 재협상",
        "윌리엄스의 실제 직전 소속 구단과 키스퍼트의 연봉 매칭, 클리블랜드 원픽과 트레이드 예외를 한 번에 검토합니다.",
    ),
    (
        "11",
        "145-affiliate",
        "한 선수의 두 차례 파견",
        "시즌 전체와 이번 파견에서 뛴 경기 수를 나란히 확인합니다.",
    ),
    (
        "11",
        "146-league",
        "리그 파견 규모",
        "정규 계약자와 투웨이 배정을 분리하고 실제 네 시즌의 인원과 건수를 비교합니다.",
    ),
    (
        "11",
        "147-consent",
        "부상 복귀전 검토",
        "선수와 선수협회가 동의한 단기 복귀전의 기간과 24분 제한을 확인합니다.",
    ),
    (
        "11",
        "148-rehab",
        "산하팀 실전 후 1군 복귀",
        "복귀전 한 경기의 출전 시간과 기록, 서면 동의일과 소집일을 대조합니다.",
    ),
    (
        "11",
        "149-care",
        "의료진의 복귀 관리",
        "남은 결장이 없는 선수를 복귀 관찰과 24분 제한 아래 기용합니다. 감독은 추가 휴식을 지시할 수 있습니다.",
    ),
    (
        "11",
        "150-diagnoses",
        "부위별 리그 결장표",
        "부위별 발생·재발·시즌 아웃 및 실제 결장을 나누어 봅니다. 열을 누르면 해당 수치로 다시 정렬합니다.",
    ),
    (
        "11",
        "120-foul",
        "파울과 재개",
        "파울 지시 뒤 팀 파울과 자유투 여부, 남은 공격 시간을 확인합니다.",
    ),
]


def payload(data):
    return json.dumps(
        data, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).replace("<", "\\u003c")


def load(file):
    return json.loads(file.read_text(encoding="utf-8"))


def validate(rows):
    expected = {k: n for k, (n, _) in GROUPS.items()}
    if Counter(row["group"] for row in rows) != expected:
        raise ValueError("비교할 경로 수가 맞지 않습니다.")
    seen = set()
    digests = set()
    for r in rows:
        key = (r["group"], r["seed"], r["mode"])
        count = GROUPS[r["group"]][1]
        digest = r["sha256"]
        if (
            key in seen
            or digest in digests
            or not re.fullmatch(r"[0-9a-f]{64}", digest)
            or r["years"] != count
            or r["n"] != 1230 * count
            or r["warnings"]
        ):
            raise ValueError(f"중복 또는 미완료 경로 {key}")
        seen.add(key)
        digests.add(digest)


def verify_ranges(rows, cohorts):
    """행 누락·백분위 역전과 기존 기수 통계와의 분모 차이를 공개 전에 검사한다."""
    cuts = (*BANDS, (61, 61))
    expected = {
        (name, mode, k, low, high)
        for name in GROUPS
        for mode in ("default", "generated")
        for k in (0, 1, 3, 5, 10)
        for low, high in cuts
    }

    def index(data):
        lookup = {
            (r["version"], r["mode"], r["after_years"], r["low"], r["high"]): r
            for r in data
        }
        if len(data) != len(lookup) or set(lookup) != expected:
            raise ValueError("지명 집단 또는 관찰 시점 누락·중복")
        return lookup

    reference = index(cohorts)
    keys = index(rows)
    totals = ("n", "active", "played", "tw", "rotation", "retired", "injured")
    for key, r in keys.items():
        label, mode, k, lo, hi = key
        c = reference[key]
        careers = GROUPS[label][0] // 2
        n = careers * ((41 if mode == "default" else 80) if lo == 61 else hi - lo + 1)
        if (
            r["n"] != n
            or r["careers"] != careers
            or any(r[field] != c[field] for field in ("n", "active", "tw", "careers"))
            or any(not isinstance(r[t], int) or not 0 <= r[t] <= n for t in totals)
            or r["tw"] > r["active"]
            or r["rotation"] > r["played"]
            or any(
                abs(100 * r[t] / n - c["pct_" + t]) > 0.00001
                for t in ("played", "rotation", "retired")
            )
        ):
            raise ValueError(f"기수의 해당 인원 불일치 {key}")
        if (lo, hi) == (1, 60):
            bands = [keys[label, mode, k, a, b] for a, b in BANDS if (a, b) != (1, 60)]
            if any(sum(g[t] for g in bands) != r[t] for t in totals):
                raise ValueError(f"순위별 합계와 전체가 다릅니다. {key}")
        for metric in ("min", "gp", "missed", "mpg", "pay", "share"):
            count = {"mpg": r["played"], "pay": r["active"], "share": r["active"]}.get(
                metric, n
            )
            points = [r[metric + "_p" + str(p)] for p in (10, 50, 90)]
            if not count:
                if points != [None, None, None]:
                    raise ValueError(f"해당 인원 없이 집계된 값 {key} {metric}")
            elif not all(
                isinstance(x, (int, float)) and isfinite(x) and x >= 0 for x in points
            ) or points != sorted(points):
                raise ValueError(f"백분위 누락·역전 {key} {metric}")
        for col, other in (
            ("min_p50", "median_minutes"),
            ("share_p10", "share_p10"),
            ("share_p50", "share_median"),
            ("share_p90", "share_p90"),
            ("pay_p50", "median_salary"),
        ):
            if r[col] != c[other]:
                raise ValueError(
                    f"출전 시간이나 급여가 기수 집계와 다릅니다. {key} {col}"
                )


def verify_assignments(paths, records):
    def key(r):
        return (r["group"], r["seed"], r["mode"], r["club"])

    expected = {
        (key(p), year)
        for p in paths
        if p["group"] != "before"
        for year in range(2027, 2027 + p["years"])
    }
    if (
        len(records) != len(expected)
        or {(key(r), r["year"]) for r in records} != expected
    ):
        raise ValueError("경로별 파견 기록이 중복 또는 누락됐습니다.")
    for r in records:
        if any(
            type(v) is not int or v < 0
            for k, v in r.items()
            if k not in {"group", "mode", "club"}
        ):
            raise ValueError("잘못된 파견 기록")
        counts = sum(r[k] for k in ("rookies", "first", "second", "consent"))
        outcomes = sum(
            r[k]
            for k in (
                "shortage",
                "recall",
                "released",
                "traded",
                "ended",
                "treatment",
                "completed",
            )
        )
        if (
            not counts == outcomes == r["visits"]
            or r["completed"] + r["treatment"] > r["consent"]
            or r["shared"] > min(r["people"], r["twoPeople"])
            or r["twoPeople"] > r["twoVisits"]
            or r["converted"] > r["twoVisits"]
            or r["people"] > r["visits"]
            or r["repeat"] > min(r["people"], r["visits"] - r["people"])
            or r["multi"] > r["repeat"]
            or r["empty"] > r["visits"]
            or r["clubs"] > 30
            or r["games"] > 50 * r["people"]
            or r["twoGames"] > 50 * r["twoPeople"]
        ):
            raise ValueError("파견 사유와 선수 합계가 맞지 않습니다.")


def class_samples():
    return {
        "actual": 10,
        **{
            g + "-" + mode: n // 2
            for g, (n, _) in {**GROUPS, "tuning": (40, 11)}.items()
            for mode in ("default", "generated")
        },
    }


def class_coverage(rows):
    missing = {
        (key, a, b, t): n
        for key, n in class_samples().items()
        for a, b in BANDS
        for t in range(1, 11)
    }
    for r in rows:
        k = (r["version"], r["low"], r["high"], r["year"])
        size = missing.pop(k, None)
        if (
            not size
            or r["careers"] != size
            or r["n"] != (r["high"] - r["low"] + 1) * size
            or not 0 <= r["regular"] <= r["played"] <= r["n"]
        ):
            raise ValueError(f"첫 기수 구간 또는 출전 횟수 오류 {k}")
    if missing:
        raise ValueError("누락된 첫 기수 비교")


def peak_coverage(rows):
    missing = {
        (key, a, b): samples * (b - a + 1)
        for key, samples in class_samples().items()
        if key != "actual"
        for a, b in ((1, 3), (4, 14), (15, 30), (31, 60))
    }
    for r in rows:
        key = (r["version"] + "-" + r["mode"], r["low"], r["high"])
        expected = missing.pop(key, None)
        if (
            not expected
            or r["n"] != expected
            or not 0
            <= r["ovr90"]
            <= r["ovr84"]
            <= r["ovr78"]
            <= r["ovr73"]
            <= r["ovr71"]
            <= r["seen"]
            <= expected
        ):
            raise ValueError(f"캠프 종합 능력 관측 오류 {key}")
    if missing:
        raise ValueError("최고 종합 능력 표본 누락")


def minute_coverage(rows):
    """연도별 인원과 경기 수를 검산한다. 과거 단축 시즌에는 해당 시즌의 경기 수를 쓴다."""
    real = load(APP / "audit/historical.json")["samples"]
    expected = {
        (label, year): (n, 1230)
        for label, (n, seasons) in {**GROUPS, "tuning": (40, 11)}.items()
        for year in range(1, seasons + 1)
    }
    for year in range(2008, 2027):
        expected[("actual", year)] = (1, real[str(year)]["games"])
    for r in rows:
        k = (r["version"], r["year"])
        count, games = expected.pop(k, (0, 0))
        if (
            not count
            or count != r["careers"]
            or not r["people"] > 0
            or abs(r["court"] - r["totalGP"] / (2 * games)) > 0.00001
            or not 5 <= r["court"] <= 20
            or min(r["short"], r["bench"]) < 0
            or r["short"] + r["bench"] + r["regular"] > r["people"] + 0.00002
            or not 0 <= r["core"] <= r["regular"]
            or not 0 <= r["extended"] <= r["heavy"] <= r["regular"]
        ):
            raise ValueError(f"연도별 기용 인원 또는 경기 수 불일치 {k}")
    if expected:
        raise ValueError("연도별 출전 시간 표본 누락")


def verify_history(info):
    minute_coverage(info["minutes"])
    class_coverage(info["appearances"])
    peak_coverage(info["peaks"])
    history = info["history"]
    if sha256((APP / "audit/historical.json").read_bytes()).hexdigest() != history.get(
        "digest"
    ):
        raise ValueError("장기 보고서와 실제 지명 자료의 버전이 다릅니다.")
    checks = history["longChecks"]
    paths = {(p["seed"], p["mode"], p["club"]) for p in checks}
    if (
        len(checks) != GROUPS["long"][0]
        or len(paths) != len(checks)
        or any(p["matched"] != 600 or p["complete"] != 445 for p in checks)
    ):
        raise ValueError("50시즌 저장의 연간 기록 대조가 누락됐습니다.")
    expected = {
        (*path, y, a, b, t)
        for path in paths
        for y in range(2028, 2067)
        for a, b in BANDS
        for t in range(1, 11)
    }
    for r in info["later"]:
        k = tuple(
            r[x] for x in ("seed", "mode", "club", "draft", "low", "high", "year")
        )
        if (
            k not in expected
            or not 18 * r["n"] <= r["age_sum"] <= 30 * r["n"]
            or not 0 <= r["regular"] <= r["played"] <= r["n"]
        ):
            raise ValueError(f"후속 기수 구간 오류 {k}")
        expected.remove(k)
    if expected:
        raise ValueError("후속 기수 자료 누락")


def check_followup(alignment):
    """서로 다른 첫 계약일 이후 5시즌의 교차표가 모두 같은 표본인지 검사한다."""
    sample = alignment.get("n") if isinstance(alignment, dict) else None
    years = alignment.get("years") if isinstance(alignment, dict) else None
    if (
        type(sample) is not int
        or sample < 0
        or not isinstance(years, list)
        or len(years) != 5
    ):
        raise ValueError(
            "첫 계약 후 5개 시즌 비교 누락. audit_report.py에서 집계를 갱신하세요."
        )
    counts = ("both", "beforeOnly", "afterOnly", "neither")
    for year, entry in enumerate(years, 1):
        if (
            not isinstance(entry, dict)
            or entry.get("year") != year
            or any(type(entry.get(k)) is not int or entry[k] < 0 for k in counts)
            or sum(entry[k] for k in counts) != sample
            or entry.get("before") != entry["both"] + entry["beforeOnly"]
            or entry.get("after") != entry["both"] + entry["afterOnly"]
        ):
            raise ValueError(f"계약 후 {year}년 비교 인원이 일치하지 않습니다.")


def apron_rows(contracts, cba):
    """개별 게임 값에서 2026년 팀 급여와 하드캡까지의 거리를 독립 합산한다."""
    charges = load(APP / "src/data/openingReview.json")["charges"]
    teams = load(APP / "src/data/leagueData.json")["teams"]
    limits = {"1st": cba["firstApron"], "2nd": cba["secondApron"], None: None}
    output = []
    for team in teams:
        club = team["abbr"]
        hard = team["hardCap"]
        limit = limits[hard]
        rows = [
            p["rows"][0]
            for p in contracts
            if p["team"] == club and not p["tw"] and p["start"] is not None
        ]
        if not rows or any(r["year"] != 2026 for r in rows):
            raise ValueError(f"{club} 개막 자료의 시즌 불일치")
        dead = sum(c["amounts"][0] for c in charges.get(club, []) if c["start"] == 2026)
        gross = dead + sum(r["amount"] for r in rows)
        extra = sum(r.get("unlikely", 0) for r in rows)
        included = sum(r.get("incentive", 0) for r in rows)
        apron = gross + extra
        if apron != dead + sum(r["apron"] for r in rows):
            raise ValueError(f"{club} 연봉표와 에이프런 차액 불일치")
        output.append(
            dict(
                club=club,
                dead=dead,
                gross=gross,
                extra=extra,
                included=included,
                apron=apron,
                hard=hard,
                space=limit - apron if limit is not None else None,
            )
        )
    return output


def verify_salaries(contracts, aprons, cba):
    """행 중복과 구단 이동을 제외한 선수 단위 비교 및 순위 반영 전후의 개막 팀 급여를 다시 계산한다."""
    raw = load(APP / "audit/salary-ranks.json")["rows"]
    identifiers = {r[2] for r in raw}
    used = set()
    states = Counter()
    adjustments = {}
    for p in contracts:
        if not p.get("espn"):
            continue
        e = p["espn"]
        rows = [
            dict(rank=r, page=page, team=team, amount=amount)
            for page, r, pid, team, amount, name in raw
            if (pid, team, name) == (e["id"], p["team"], e["name"])
        ]
        detail = p.get("ranking", {})
        if rows != detail.get("rows", []) or not all(
            f"salary-espn-{v['page']}" in p["sources"] for v in rows
        ):
            raise ValueError(f"{p['key']} 급여 순위 원문 대조 실패")
        if rows:
            if e["id"] in used:
                raise ValueError("급여 순위에 중복 인물")
            used.add(e["id"])
        if p["tw"]:
            if detail and (detail["status"] != "twoWay" or detail.get("impact")):
                raise ValueError("투웨이 급여 반영 여부 오류")
            continue
        if not rows:
            states["missing"] += 1
            continue
        values = {r["amount"] for r in rows}
        value = next(iter(values)) if len(values) == 1 else None
        if value is None:
            status = "ambiguous"
        elif value == p["start"]:
            status = "match"
        elif value == p["rows"][0]["base"]:
            status = "base"
        elif value == p["rows"][0]["cap"]:
            status = "public"
        else:
            status = "different"
        if detail["status"] != status or detail["amount"] != value:
            raise ValueError(f"{p['key']} 급여 순위 분류 불일치")
        states[status] += 1
        if impact := detail.get("impact"):
            if status != "match" or len(impact["before"]) != len(p["rows"]):
                raise ValueError("개막 급여 대조 누락")
            adjustments.setdefault(p["team"], []).append(p)
    total = 0
    for team, players in adjustments.items():
        [gross] = [t["gross"] for t in aprons if t["club"] == team]
        shift = sum(p["start"] - p["ranking"]["impact"]["before"][0] for p in players)
        total += shift
        for p in players:
            m = p["ranking"]["impact"]
            if (
                m["adjusted"],
                m["gross"],
                m["previous"],
                m["space"],
                m["previousSpace"],
            ) != (
                len(players),
                gross,
                gross - shift,
                cba["salaryCap"] - gross,
                cba["salaryCap"] - gross + shift,
            ):
                raise ValueError(f"{team} 급여 순위 적용 전후 구단 합계 오류")
    return dict(
        n=len(raw),
        unique=len(identifiers),
        outside=len(identifiers - used),
        statuses=dict(states),
        shift=total,
        clubs=len(adjustments),
        players=sum(len(group) for group in adjustments.values()),
    )


def public_data():
    obs = load(APP / "audit/observations.json")
    test = load(APP / "audit/allocations.json")
    boundaries = load(APP / "audit/protections.json")
    verify_protections(boundaries, test["checks"])
    links = load(APP / "src/data/sourceBook.json")
    obs["sources"].update(links["additionalSources"])
    cutoff = next(key[9:19] for key in links["digests"] if key.startswith("seed_bbr_"))
    index = load(ROOT / "source-index.json")
    contracts = index["contracts"]
    notes = {row["id"]: row for row in index["picks"]}
    if (
        {r["key"] for r in contracts} != set(links["contracts"])
        or len(contracts) != len(links["contracts"])
        or set(notes) != set(obs["picks"])
        or len(index["picks"]) != len(notes)
    ):
        raise ValueError("계약 또는 원픽 설명과 입력 자료가 다릅니다.")
    for row in [*contracts, *notes.values()]:
        if not row["sources"] or set(row["sources"]) - set(obs["sources"]):
            raise ValueError("근거가 없는 설명입니다.")
    paths = []
    for key, (teams, status, date) in obs["picks"].items():
        orig, year, round_no = key.split(":")
        official = [] if status == "lost" else sorted(teams)
        candidates = sorted(test["examples"][key])
        paths.append(
            dict(
                key=key,
                orig=orig,
                year=int(year),
                rd=int(round_no),
                status=status,
                listed=official,
                candidates=candidates,
                **notes[key],
                witnesses=test["examples"][key],
                gap=test["review"]["gaps"].get(key),
                diff=official != candidates,
                changed=test["owners"][key] != candidates,
                later=date if date and date > cutoff else None,
            )
        )
    sources = obs["sources"]
    if not all(r["url"].startswith("https://") for r in sources.values()):
        raise ValueError("출처 주소를 확인하세요")
    aprons = apron_rows(contracts, obs["cba"])
    return dict(
        paths=paths,
        groups=test["review"]["groups"],
        checks=test["checks"],
        boundaries=boundaries["cases"],
        sources=sources,
        players=len(links["contracts"]),
        contracts=contracts,
        aprons=aprons,
        salaryRanks=verify_salaries(contracts, aprons, obs["cba"]),
        unmatchedEspn=links["unmatchedEspn"],
        baseline=cutoff,
        actions=dict(Counter(row["action"] for row in links["contracts"].values())),
        draws=test["draws"],
        cba=obs["cba"],
        checked=obs["checked"],
    )


def typed(value):
    if value == "":
        return None
    if value in ("True", "False"):
        return value == "True"
    if re.fullmatch(r"-?\d{1,12}", value):
        return int(value)
    if re.fullmatch(r"-?\d+\.\d+", value):
        return float(value)
    return value


def read_csv(root, name):
    with (root / (name + ".csv")).open(encoding="utf-8-sig", newline="") as stream:
        return [{k: typed(v) for k, v in row.items()} for row in csv.DictReader(stream)]


def screenshots(folder):
    def image(path):
        return "data:image/png;base64," + b64encode(path.read_bytes()).decode()

    result = []
    for group, stem, title, caption in SHOTS:
        phone = folder / (stem + "-mobile.png")
        result.append(
            dict(
                group=group,
                id=stem,
                title=title,
                caption=caption,
                wide=image(folder / (stem + ".png")),
                mobile=image(phone),
            )
        )
    return result


def check_scouts(report):
    """전체·기본·생성에서 떨어져 나간 기수나 중복 합산을 거부한다."""
    methods = {"public", "hill", "park", "novak", "pair", "late"}
    groups = {"after": 20, "fresh": 10, "all": 30}
    sizes = {"both": 241, "default": 101, "generated": 140}

    def counts(data):
        values = [
            data[k] for k in ("boards", "candidates", "drafted", "rotation", "never")
        ]
        for key in sorted(methods):
            m = data["methods"][key]
            values.extend(
                [
                    m[k]
                    for k in (
                        "games",
                        "split",
                        "zero",
                        "topHit",
                        "lowerHit",
                        "topDnp",
                        "lowerDnp",
                    )
                ]
                + m["paired"]
            )
        return values

    def check(ok):
        if not ok:
            raise ValueError("파견별 표본, 예측 범위와 정착 인원을 점검하세요.")

    try:
        check(set(report) == set(groups))
        for group, pairs in groups.items():
            check(set(report[group]) == set(sizes))
            for mode, size in sizes.items():
                row = report[group][mode]
                total = pairs * size
                boards = pairs * (2 if mode == "both" else 1)
                check(
                    row["candidates"] == total
                    and row["boards"] == boards
                    and row["drafted"] == 60 * boards
                )
                check(
                    0 <= row["rotation"] + row["never"] <= row["drafted"]
                    and row["minutes"] >= 0
                )
                check(
                    set(row["methods"]) == methods
                    and all(isinstance(n, int) and n >= 0 for n in counts(row))
                )
                for key, m in row["methods"].items():
                    check(
                        0 <= m["mae"] <= 99
                        and 0 <= m["cover"] <= 100
                        and 0 <= m["width"] <= 99
                    )
                    check(len(m["paired"]) == 3 and sum(m["paired"]) == boards)
                    check(m["split"] <= total and m["zero"] <= total)
                    if key == "public":
                        check(
                            m["games"] == 0
                            and m["zero"] == total
                            and m["paired"] == [0, boards, 0]
                        )
                    for label, n in (("top", 15), ("lower", 30)):
                        check(
                            m[label + "N"] == n * boards
                            and m[label + "MeanMinutes"] >= 0
                        )
                        check(m[label + "Dnp"] + m[label + "Hit"] <= n * boards)
                    check(m["topHit"] + m["lowerHit"] <= row["rotation"])
                    check(m["topDnp"] + m["lowerDnp"] <= row["never"])

        def same(total, a, b):
            check(
                counts(total)
                == [x + y for x, y in zip(counts(a), counts(b), strict=True)]
            )

        for data in report.values():
            same(data["both"], data["default"], data["generated"])
        for mode in sizes:
            same(*(report[k][mode] for k in ("all", "after", "fresh")))
    except (TypeError, KeyError, AttributeError) as exc:
        raise ValueError("관찰 검증의 필수 열을 찾을 수 없습니다.") from exc


def verify_defenses(info):
    if info["games"] != 55680 or info["cycles"] != 4 or info["seed"] != 85847:
        raise ValueError("수비 비교의 경기 수와 시드 확인")
    prior = info["calibration"]
    if (prior["games"], prior["seed"], prior["unchanged"]) != (
        111360,
        29017,
        41760,
    ) or len({prior["before"], prior["adjusted"], info["sha256"]}) != 3:
        raise ValueError("수비 조정 전후와 재검증 자료 구분")
    clubs = info["clubs"]
    if len({c["id"] for c in clubs}) != 30 or len(clubs) != 30:
        raise ValueError("수비 비교 구단 중복")
    for key in ("home", "away"):
        if sorted(c[key] for c in clubs) != [1] * 10 + [2] * 10 + [3] * 10:
            raise ValueError("수비 비교의 구단 분류 확인")
    expected = {
        (off, h, a)
        for off in ("balanced", "motion", "paint_attack", "pace_space")
        for h in range(4)
        for a in range(4)
    }
    for cell in info["cells"]:
        h, a = cell["home"], cell["away"]
        k = (cell["offense"], h, a)
        if k not in expected:
            raise ValueError("수비 비교의 조건 중복")
        expected.remove(k)
        pairs = sum(
            (not h or team["home"] == h) and (not a or opp["away"] == a) and team != opp
            for team in clubs
            for opp in clubs
        )
        if (
            cell["pairs"] != pairs
            or cell["n"] != pairs * 4
            or [r["defense"] for r in cell["rows"]]
            != ["man", "press", "drop", "switch_all"]
        ):
            raise ValueError("수비 비교의 대진 또는 수비 순서")
        pair = cell["drop"]
        before, adjusted = pair["before"], pair["adjusted"]
        if (
            before["defense"] != "drop"
            or adjusted["defense"] != "drop"
            or abs(adjusted["change"] - before["change"] - pair["effect"]) > 0.002
            or abs(adjusted["pts"] - before["pts"] - pair["effect"]) > 0.002
            or not pair["interval"][0] <= pair["effect"] <= pair["interval"][1]
        ):
            raise ValueError("드롭 수비 조정 전후의 실점 변화")
        base = cell["rows"][0]["pts"]
        for row in cell["rows"]:
            if (
                abs(sum(row[s] for s in ("rim", "mid", "three", "ft")) - row["pts"])
                > 0.003
                or abs(row["pts"] - base - row["change"]) > 0.002
                or not row["interval"][0] <= row["change"] <= row["interval"][1]
            ):
                raise ValueError("구역별 실점과 대인 대비 차이 확인")
    if expected:
        raise ValueError("수비별 비교 조건 누락")


def render(data, shots, output):
    paths = read_csv(data, "paths")
    validate(paths)
    info = {
        x: read_csv(data, x)
        for x in [
            "cohorts",
            "ranges",
            "teams",
            "seasons",
            "world",
            "games",
            "matched",
            "salary",
            "ages",
            "positions",
            "appearances",
            "later",
            "minutes",
            "peaks",
            "assignments",
            "usage",
            "sites",
        ]
    }
    info.update(
        summary=load(data / "summary.json"),
        verification=load(data / "verification.json"),
        matchups=load(data / "matchups.json"),
        fresh=load(data / "tactic-fresh.json"),
        adjusted=load(data / "tactic-adjusted.json"),
        history=load(data / "history.json"),
        scouts=load(data / "scout-check.json"),
        evidence=public_data(),
        officialLoans=load(APP / "audit/assignments.json"),
        images=screenshots(shots),
    )
    verify_ranges(info["ranges"], info["cohorts"])
    verify_defenses(info["matchups"])
    verify_history(info)
    check_scouts(info["scouts"])
    verify_assignments(paths, info["assignments"])
    validate_periods(paths, info["usage"], info["sites"])
    verify = info["verification"]
    check_followup(verify.get("slots", {}).get("people", {}).get("matched"))
    if not all(
        k in verify.get("credit", {}) for k in ("opening", "all", "tail", "last")
    ):
        raise ValueError("평판 변경 전후의 장기 추적 자료가 없습니다.")
    for key, (n, y) in GROUPS.items():
        if key != "before":
            metrics = verify[key]
            for table_name in ("trading", "development", "apron"):
                if not metrics.get(table_name):
                    raise ValueError(f"{key}에 {table_name} 결과가 없습니다.")
            if not metrics["development"]["all"].get("coverage"):
                raise ValueError(
                    key + "에는 도약 보고와 내부 정보 검증 결과가 없습니다."
                )
            if not metrics["development"]["all"].get("leaps"):
                raise ValueError(key + "에는 성장 이벤트 검증 결과가 없습니다.")
            annual = metrics["apron"].get("byYear", {})
            if any(
                annual.get(str(year), {}).get("seasons") != n
                for year in range(2027, 2034)
            ):
                raise ValueError(key + " 에이프런 비교 표본 수가 다릅니다.")
            if (
                metrics["apron"]["all"]["seasons"] != n * y
                or metrics["periods"]["all"]["games"] != n * y * 1230
            ):
                raise ValueError(key + " 경로별 경기·결산 수가 맞지 않습니다.")
        group = info["summary"][key]
        if group["warnings"] or group["seasons"] != n * y or group["careers"] != n:
            raise ValueError(key + " 요약과 경로가 일치하지 않습니다.")
    bundle(info, output)


def bundle(info, output):
    html = (ROOT / "review.template.html").read_text()
    for name, content in [
        ("/*BODY_CSS*/", (ROOT / "review.css").read_text()),
        ("/*BODY_JS*/", (ROOT / "review.js").read_text()),
        ("/*DATA*/null", payload(info)),
    ]:
        if html.count(name) != 1:
            raise ValueError(name + " 자리 누락")
        html = html.replace(name, content)
    output.write_text(html, encoding="utf-8")
    print(
        f"{output} · 실제 화면 {len(info['images'])}개 · {output.stat().st_size:,} 바이트"
    )


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("--shots", type=Path, default=ROOT / "screens")
    p.add_argument("--out", type=Path, required=True)
    opts = p.parse_args()
    render(ROOT, opts.shots, opts.out)
