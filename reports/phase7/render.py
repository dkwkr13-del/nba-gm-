"""집계 CSV와 실제 화면을 하나의 오프라인 검토용 HTML로 묶는다."""

from argparse import ArgumentParser
from base64 import b64encode
from pathlib import Path
import csv
import json

ROOT = Path(__file__).resolve().parent

SHOTS = [
    (
        "서머리그",
        "51-invite",
        "24시간 초청 경쟁",
        "초청 명단과 경쟁 구단을 확인한다. 이 단계에서 계약은 체결되지 않는다.",
    ),
    ("서머리그", "52-options", "신인 팀 옵션", "다음 해 급여를 보며 행사와 거절을 결정한다."),
    ("서머리그", "53-roster", "출전 명단과 역할", "육성할 선수와 선발 구성을 정한다."),
    ("서머리그", "54-live", "서머리그 직접 지휘", "중계 도중 저장하거나 경기를 위임할 수 있다."),
    ("서머리그", "55-three", "시리즈 중간 점검", "1~5차전은 7월 FA와 따로 진행한다."),
    (
        "서머리그",
        "56-review",
        "개인 슛 차트와 평가",
        "출전 기록과 코치의 평가가 관심 구단과 성장 기회에 반영된다.",
    ),
    (
        "서머리그",
        "57-deal",
        "48시간 우선 협상",
        "투웨이·정규·캠프 중 제안한다. 기한이 지나면 공개 시장으로 이동한다.",
    ),
    ("서머리그", "58-archive", "시리즈 기록", "경기별 성적은 정규시즌 기록과 구분해 보존한다."),
    ("픽과 재정", "59-swap", "4구단 스왑 설계", "배분 순서를 정하고, 보호된 원픽을 제외한 결과를 확인한다."),
    ("픽과 재정", "59-ledger", "7년치 지명권 원장", "원구단, 보호·이월과 후속 예약된 픽을 추적한다."),
    ("픽과 재정", "5b-salary", "5개 시즌 연봉표", "옵션과 비보장액이 향후 여력에 끼치는 영향을 비교한다."),
    ("픽과 재정", "5b-talk", "연장 협상과 수정 제안", "서명 전에 금액·기한·연장 자격을 다시 확인한다."),
    ("픽과 재정", "5b-signed", "계약 체결", "구두 합의와 발효를 구분한다."),
    ("픽과 재정", "5b-rules", "계약과 거래 한도", "에이프런 단계와 발동된 하드캡을 구별한다."),
    ("픽과 재정", "5b-budget", "구단 운영 계획", "입장권과 의료·육성 예산을 선택하고 손익을 살핀다."),
    ("사람과 약속", "61-room", "인물 면담", "구단주·직원·선수·대리인의 관심사와 대화 이력을 확인한다."),
    ("사람과 약속", "62-promises", "약속 진행 상황", "수락한 조건과 경기별 달성 여부를 본다."),
    (
        "사람과 약속",
        "63-results",
        "8경기 뒤 약속 평가",
        "약속 이행과 실패가 신뢰·예산·후속 협상에 영향을 준다.",
    ),
    ("사람과 약속", "64-history", "최근 사건과 기록", "인물 사이 관계가 바뀐 원인을 되짚어 본다."),
    ("시즌 운영", "75-camp", "개막 정원 관리", "선택한 팀에 따라 투웨이 전환이나 정규 선수 방출을 결정한다."),
    ("시즌 운영", "74-tw", "투웨이 관리", "남은 출장 가능 경기와 정규 전환 시 비용을 확인한다."),
    ("시즌 운영", "76-minutes", "개인 출전 시간", "희망 시간과 실제 출전 기록을 보고 다음 지시를 조정한다."),
    ("시즌 운영", "77-affiliate", "산하팀 경기 기록", "G리그 경기와 NBA 복귀 후 적응을 연결한다."),
    ("시즌 운영", "78-tactics", "팀 전술", "공격·수비와 경기 속도를 선택한다."),
    (
        "장기 기록",
        "71-review",
        "2027년 지명자 재평가",
        "한 커리어에서 같은 신인의 데뷔·계약·로테이션·올스타 여부를 확인한다.",
    ),
    ("장기 기록", "71-generated", "자동 생성 후보 결과", "기본 후보군과 별도로 시작한 커리어다."),
    (
        "장기 기록",
        "79-league50",
        "2076년 리그 추이",
        "이 보스턴 커리어의 50번째 시즌 평균은 115.6점이다. 실험의 세 경로 평균은 115.9점이다.",
    ),
    (
        "장기 기록",
        "79-health50",
        "50번째 시즌 건강·은퇴",
        "부상·질병에 따른 결장과 은퇴 내역을 구단별로 살핀다.",
    ),
    ("모바일", "51-mobile", "휴대폰 · 초청", "폭 390px에서 확인한 초청 화면이다."),
    ("모바일", "59-swap-mobile", "휴대폰 · 다자 스왑", "픽별 보호와 수령 순서를 좁은 화면에서 편집한다."),
    ("모바일", "5b-talk-mobile", "휴대폰 · 재계약", "합의 전 금액과 옵션을 검토한다."),
    ("모바일", "63-results-mobile", "휴대폰 · 약속 평가", "약속의 조건과 남은 경기를 확인한다."),
    ("모바일", "76-minutes-mobile", "휴대폰 · 출전 시간", "선수와 목표 분을 지정한다."),
    ("모바일", "79-league50-mobile", "휴대폰 · 리그 기록", "기록할 수 있는 모든 연도에서 선택한다."),
]


def rows(name):
    with (ROOT / (name + ".csv")).open(encoding="utf-8-sig") as stream:
        return list(csv.DictReader(stream))


def image(path):
    return "data:image/png;base64," + b64encode(path.read_bytes()).decode("ascii")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--shots", type=Path, default=ROOT / "screens")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    shots = []
    for group, name, caption, detail in SHOTS:
        path = args.shots / (name + ".png")
        if path.is_file():
            shots.append(dict(group=group, caption=caption, detail=detail, src=image(path)))
    if not shots:
        parser.error("실제 화면이 담긴 폴더를 지정하세요")
    concept = args.shots / "80-prospect-concept.png"
    data = {
        "cohorts": [r for r in rows("cohorts") if r["version"] in ("before", "after")],
        "matched": [r for r in rows("matched") if (r["low"], r["high"]) == ("15", "30")],
        "seasons": [r for r in rows("seasons") if r["version"] == "long"],
        "games": rows("games"),
        "shots": shots,
        "concept": image(concept) if concept.is_file() else "",
    }
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    text = (ROOT / "review.template.html").read_text().replace("/*REPORT_DATA*/null", payload)
    args.out.write_text(text)
    print(args.out, len(shots), "개 화면", args.out.stat().st_size, "바이트")


if __name__ == "__main__":
    main()
