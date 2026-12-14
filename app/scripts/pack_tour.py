"""공용 빌드를 바꾸지 않고 체험 전용 빌드에 실제 경기 저장과 공개용 화면을 묶는다."""

import argparse
import base64
import gzip
import json
from dataclasses import dataclass, asdict
from pathlib import Path
import re

APP = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class Stop:
    key: str
    team: str
    year: int
    tab: str
    panel: str | None
    photo: str
    title: str
    summary: str
    actions: tuple[str, str]


CHECKPOINTS = (
    Stop(
        "08-world",
        "BOS",
        2028,
        "draft",
        "world",
        "84-tracking",
        "다시 만난 유망주",
        "지난봄에 적어 둔 평가가 아직 맞을까요? 대학과 해외 무대에서 보낸 한 시즌을 비교해 보세요.",
        (
            "관심 선수의 기록과 예전 평가를 비교하세요.",
            "편입한 선수를 관심 명단과 빅보드에 올려 보세요. 5월 27일에 참가를 철회해도 관심 명단에는 남습니다.",
        ),
    ),
    Stop(
        "08-arrivals",
        "OKC",
        2028,
        "draft",
        None,
        "88-arrivals",
        "해외 유망주 세 명의 자리",
        "팀 옵션 세 개를 모두 행사하면 정규 15명이 찹니다. 누구의 옵션을 거절하고 어떤 유망주를 부를까요?",
        (
            "세 선수의 소속 리그 기록을 확인하고 합류를 예약하세요.",
            "합류 순서를 바꾸고 옵션 선택 후 예상 연봉과 정원을 확인하세요.",
        ),
    ),
    Stop(
        "09-question",
        "BOS",
        2026,
        "news",
        "question",
        "94-followup",
        "감독 해임 직후의 질문",
        "기자가 해임 이유를 묻습니다. 구단의 공식 답변은 기사로 남고 다음 만남에 영향을 줍니다.",
        (
            "서면 질문을 열어 답변 대상과 마감일을 확인하세요.",
            "답변을 고르고 후속 보도와 구단주의 반응을 살펴보세요.",
        ),
    ),
    Stop(
        "09-briefs",
        "BOS",
        2026,
        "news",
        "question",
        "170-briefs",
        "한 회견에 돌아온 두 질문",
        "전폭 신뢰를 약속한 직후 테이텀을 휴스턴으로 보내고 마줄라 감독을 해임했습니다. 두 기자에게 어떤 설명을 하시겠어요?",
        (
            "선수 이적은 10월 4일, 감독 해임은 5일이 마감입니다. 먼저 답할 질문을 고르세요.",
            "뉴스에서 멈춤을 켜고 한 건에 답한 뒤 7일 진행을 눌러 남은 질문과 두 답변을 비교하세요.",
        ),
    ),
    Stop(
        "09-wire",
        "BOS",
        2026,
        "news",
        "correction",
        "92-correction",
        "소문의 출처를 찾아서",
        "교차 취재 끝에 정정 기사가 나왔습니다. 누가 어떤 정보를 제공했는지 따라가 보세요.",
        (
            "정정 기사에서 원문을 읽고, FA 협상에서 지금의 희망 연봉을 확인하세요.",
            "취재원 목록에서 기자의 신뢰와 대리인의 고객을 비교하세요.",
        ),
    ),
    Stop(
        "09-pause",
        "BOS",
        2026,
        "schedule",
        None,
        "95-pause",
        "시즌 진행 중 속보",
        "개막 초반에 멈춰 둔 시즌입니다. 직접 정지 시점을 고르고 주요 사건을 읽어 보세요.",
        (
            "정규시즌 끝까지 진행을 선택하고 일시정지를 누르세요.",
            "기사를 읽고 계속 진행하거나 그날까지만 저장하세요.",
        ),
    ),
    Stop(
        "09-development",
        "DET",
        2035,
        "news",
        None,
        "151-development",
        "코치가 추천한 다음 시즌의 주역",
        "다음 시즌의 역할에 대해 육성 코치의 평가를 들어 보세요.",
        (
            "뉴스에서 유형은 내부 보고, 분야는 유망주로 고르세요.",
            "육성 코치의 기사에서 선수 정보를 열고 성장 기록과 실제 출전을 비교하세요.",
        ),
    ),
    Stop(
        "09-counter",
        "BOS",
        2026,
        "inbox",
        None,
        "160-counter",
        "화이트를 원하는 두 구단",
        "휴스턴과 샌안토니오가 데릭 화이트를 원합니다. 한 팀과 협상을 마치고 나머지 제안과 공식 기사를 확인하세요.",
        (
            "휴스턴의 오퍼에서 역제안을 열고 휴스턴의 2030년 1라운드 픽을 추가한 뒤 제안하세요.",
            "보스턴의 2030년 1라운드 픽을 요구하는 역제안을 불러와 다시 제안하세요. 합의 후 확정하고 소식함과 뉴스를 비교하세요.",
        ),
    ),
    Stop(
        "10-career",
        "BOS",
        2026,
        "office",
        None,
        "102-job",
        "다음 구단을 찾아서",
        "보스턴과의 첫 임기가 끝났습니다. 다음 직장에서 만날 사람들과 계약 조건을 살펴보세요.",
        (
            "채용 탭에서 구단 비교를 눌러 이전 팀과 새 제안을 비교하세요.",
            "새 구단에 부임한 뒤 단장 경력과 이전 인연을 확인하세요.",
        ),
    ),
    Stop(
        "10-return",
        "BKN",
        2029,
        "office",
        None,
        "144-return",
        "보스턴에서 다시 온 제안",
        "두 번의 단장 임기와 한 시즌의 공백을 거쳤습니다. 첫 구단으로 돌아갈까요, 다른 구단에서 시작할까요?",
        (
            "채용 탭에서 BOS 제안의 구단 비교를 누르고 최근 세 시즌 성적과 첫 임기를 살펴보세요.",
            "연봉과 계약 기간, 구단주와의 인연을 비교하고 새로 맡을 팀을 고르세요.",
        ),
    ),
    Stop(
        "11-audit",
        "BOS",
        2026,
        "finance",
        "audit",
        "130-limit",
        "돈치치의 연장 계약",
        "게임 급여와 공개 표가 다른 이유를 찾으세요. 직전 연봉과 확정 샐러리캡이 단서입니다.",
        (
            "돈치치의 연장 첫해 상한과 3년차 선수 옵션을 확인하세요.",
            "필터를 바꿔 복원한 팀 옵션과 판단을 보류한 계약을 비교하세요.",
        ),
    ),
    Stop(
        "11-lottery",
        "BOS",
        2027,
        "draft",
        "lottery",
        "124-order",
        "누가 지명권을 받았나",
        "첫 3-2-1 추첨이 끝났습니다. 16개 구단의 순번과 보호 조건을 정산한 뒤의 결과를 대조하세요.",
        (
            "1순위 원구단의 2라운드 순번을 확인하세요.",
            "1순위 협상에서 상대를 TOR로 바꿔 보세요. 26순위와 케이타를 보내고 30순위와 시드를 받으면 토론토의 7월 한도는 얼마나 남을까요?",
        ),
    ),
    Stop(
        "11-market",
        "ATL",
        2027,
        "fa",
        None,
        "172-review",
        "7월 1일, 붙잡을까 기다릴까",
        "애틀랜타는 샬럿의 그랜트 윌리엄스를 원합니다. 모라토리엄 중에 영입 의사를 전달할지, 사인앤트레이드를 기다릴지 결정하세요.",
        (
            "Grant Williams를 검색해 사인앤트레이드를 검토한 뒤 7월 6일까지 진행하세요. 협상이 끝나면 어느 팀과 계약했는지 확인하세요.",
            "같은 날 Noah Clowney에게 기본 3년 조건을 제안하세요. 역제안을 반영한 뒤 다시 제출하면 6일에 계약을 확인할 수 있습니다.",
        ),
    ),
    Stop(
        "11-match",
        "POR",
        2027,
        "fa",
        None,
        "176-match",
        "헨더슨을 붙잡을까",
        "멤피스가 스쿳 헨더슨에게 4년 1억 8,975만 달러를 제안했습니다. 마지막 해는 선수 옵션입니다. 포틀랜드는 7월 7일 밤까지 결정해야 합니다.",
        (
            "매칭하면 7월 6일에 계약이 발효됩니다. 첫해 급여와 에이프런 여유, 향후 1년의 이적 제한을 살펴보세요.",
            "처음부터 다시 열어 5일 진행을 누르면 마감일에 멈춥니다. 당일 매칭한 경우와 하루를 더 넘긴 경우의 소속팀을 비교하세요.",
        ),
    ),
    Stop(
        "11-sign-trade",
        "ATL",
        2027,
        "fa",
        None,
        "155-terms",
        "사인앤트레이드 재협상",
        "애틀랜타의 제안을 선수와 원소속팀 샬럿이 따로 검토합니다. 첫해 급여를 바꾸면 송출 인정액도 달라집니다.",
        (
            "Grant Williams를 검색해 사인앤트레이드를 선택하세요.",
            "코리 키스퍼트와 2029 2R CLE를 넣어 3년을 제안하세요. 4년과 선수 옵션을 요청하는 회신을 반영한 뒤, 첫해 연봉을 18,350,000달러로 올려 BYC를 확인하세요.",
        ),
    ),
    Stop(
        "11-affiliate",
        "BOS",
        2026,
        "dev",
        None,
        "145-affiliate",
        "두 번째 G리그 파견",
        "한 선수가 산하팀을 두 차례 오갔습니다. 파견별 경기 수와 이번 시즌 전체 성적을 확인하세요.",
        (
            "G리그 파견 이력에서 첫 파견과 현재 기록을 비교하세요.",
            "리그 전체를 고르고 정규 계약과 투웨이 기록을 나눠 보세요.",
        ),
    ),
    Stop(
        "11-rehab",
        "GSW",
        2026,
        "dev",
        None,
        "147-consent",
        "복귀전 한 경기",
        "선수와 선수협회의 동의가 도착했습니다. 1군에 바로 투입할지 산하팀에서 한 경기를 뛸지 결정하세요.",
        (
            "복귀전 제안에서 결장 기간과 시간 제한을 확인하세요.",
            "한 경기를 배정하고 7일 뒤 도착한 의료진 소식을 열어 보세요.",
        ),
    ),
    Stop(
        "11-defense",
        "OKC",
        2027,
        "standings",
        None,
        "117-defense",
        "시리즈 2차전 지휘",
        "상대의 1차전 득점 분포가 나왔습니다. 누구에게 수비를 집중할지 선택해 보세요.",
        (
            "우리 팀 시리즈의 직접 지휘를 열고 수비 대상을 고르세요.",
            "쿼터를 진행하며 파울과 체력, 다른 득점원의 변화를 확인하세요.",
        ),
    ),
    Stop(
        "11-finals",
        "BOS",
        2027,
        "standings",
        None,
        "116-finals",
        "파이널 복기",
        "파이널 마지막 경기까지 끝났습니다. 시리즈 흐름과 개인 기록을 보고 우승의 이유를 찾아보세요.",
        (
            "파이널 MVP와 각 경기의 스코어를 비교하세요.",
            "경기 결과를 열어 출전 시간과 슛 기록을 확인하세요.",
        ),
    ),
    Stop(
        "08-archive",
        "BOS",
        2076,
        "draft",
        "archive",
        "128-history",
        "50시즌 후의 동창들",
        "2027년 후보 101명이 어떤 길을 걸었을까요? 지명, 재참가, NBA 출전과 은퇴까지 검색할 수 있습니다.",
        (
            "2027년 기수에서 1라운드와 미지명 선수를 나눠 보세요.",
            "다른 기수도 고르고 재참가한 선수의 과거 소속을 따라가세요.",
        ),
    ),
)


def b64(data):
    return base64.b64encode(data).decode("ascii")


def require_reunion(state):
    jobs = state["jobs"]
    me = jobs["people"][jobs["user"]]
    posts = jobs["posts"]
    offers = jobs["offers"]
    teams = {o["team"] for o in offers}
    if (
        jobs["mode"] != "career"
        or me["club"]
        or me.get("retired")
        or jobs.get("pendingClub")
        or len(me["terms"]) != 2
        or me["terms"][0]["club"] != "BOS"
        or me["terms"][-1]["club"] != state["userTeamId"]
        or len(state["seasonHistory"]) != 3
        or len(offers) != len(teams)
        or len(teams) < 2
        or "BOS" not in teams
        or not teams - {t["club"] for t in me["terms"]}
        or any(
            o["until"] < state["currentDate"]
            or o["person"] != jobs["user"]
            or o["incumbent"] != posts[o["team"]]["gm"]
            for o in offers
        )
    ):
        raise ValueError("이전 임기와 보스턴의 유효한 재영입 제안을 확인하세요.")


def development_report(state):
    """우리 팀의 최신 코치 보고와 결산 및 선수 기록이 일치해야 한다."""
    club, today = state["userTeamId"], state["currentDate"]
    players = next(t["players"] for t in state["teams"] if t["id"] == club)
    people = {p["id"]: p for p in players}
    steps = {v["id"]: v for v in state["seasonHistory"][0].get("growth", [])}
    cards = [
        c
        for c in state["wire"]["cards"]
        if c["id"].startswith("leap/")
        and c["date"] == today
        and c.get("scope") == club
        and c["kind"] == "internal"
        and c["topic"] == "prospect"
        and c["subject"] in people
    ]
    if not cards:
        raise ValueError("오늘 날짜와 현 소속이 일치하는 내부 성장 보고가 없습니다.")
    card = next((c for c in cards if "서머리그" in c["body"]), cards[0])
    pid = card["subject"]
    row = steps.get(pid)
    if row and row["club"] == club and row.get("leap"):
        for line in people[pid]["developmentProfile"]["history"]:
            if (
                line.get("leap") == row["leap"]
                and line["event"] == "시즌 결산"
                and line["date"] == today
                and line["to"] - line["from"] >= 2
            ):
                return card, line
    raise ValueError("선수별 도약 이력과 단장 실적의 근거가 다릅니다.")


def development_line(card, line):
    """선택한 시즌의 코치 기사와 선수 성장 기록이 일치할 때만 표시한다."""
    work = line["leap"]
    gp = work["played"]
    if gp > 0:
        # 화면에서 사용하는 소수 첫째 자리 반올림 문구를 보존한다.
        match = re.search(r"NBA (\d+)경기 · 평균 (\d+\.\d)분", card["body"])
        if (
            match
            and int(match[1]) == gp
            and abs(float(match[2]) - work["minutes"] / gp) <= 0.05000001
        ):
            return f"{card['person']} · {match[0]}"
    elif gp == 0 and work.get("games", 0) > 0:
        label = f"G리그 {work['games']}경기"
        if label in card["body"]:
            return f"{card['person']} · {label}"
    raise ValueError("선수의 출전 기록과 내부 기사가 다릅니다.")


def require_briefs(state):
    """두 비공개 질문이 실제 같은 회견과 각각의 인사·거래에 연결되는지 확인한다."""
    wire, jobs = state.get("wire", {}), state.get("jobs", {})
    cards = wire.get("cards", [])
    questions = [c for c in cards if c.get("question")]
    by_issue = {c["question"]: c for c in questions}
    if (
        state.get("currentDate") != "2026-10-02"
        or state.get("userTeamId") != "BOS"
        or len(questions) != 2
        or set(by_issue) != {"dismiss", "trade"}
        or len({c.get("id") for c in questions}) != 2
        or any(
            not c.get("id")
            or c.get("scope") != "BOS"
            or c["id"] in wire.get("handled", [])
            for c in questions
        )
    ):
        raise ValueError("보스턴의 미답변 서면 질문 두 건을 확인하세요.")
    player, coach = by_issue["trade"], by_issue["dismiss"]
    original = next(
        (
            c
            for c in cards
            if c.get("id") == player.get("parent") and c.get("statement")
        ),
        None,
    )
    if (
        not original
        or original["id"] != coach.get("parent")
        or original.get("scope")
        or original.get("teams") != ["BOS"]
        or original["statement"].get("gm") != jobs.get("user")
        or not jobs.get("user")
    ):
        raise ValueError("구단과 단장의 공개 회견을 확인하세요.")
    subject, person = original.get("subject"), original["statement"].get("coach")
    if (
        subject != "bos-jayson-tatum"
        or not person
        or subject != player.get("subject")
        or person != coach.get("subject")
        or (player.get("date"), player.get("deadline")) != ("2026-10-01", "2026-10-04")
        or (coach.get("date"), coach.get("deadline")) != ("2026-10-02", "2026-10-05")
        or any(
            c.get("parent") == original["id"] and c.get("verdict") == "답변"
            for c in cards
        )
    ):
        raise ValueError("질문 대상, 기한과 이미 발표한 답변을 확인하세요.")
    moved = any(
        t.get("date") == player["date"]
        and "BOS" in t.get("teams", [])
        and any(
            r.get("teamId") == "HOU" and subject in r.get("receivedPlayerIds", [])
            for r in t.get("summary", [])
        )
        for t in state.get("leagueTrades", [])
    )
    gone = any(
        e.get("club") == "BOS"
        and e.get("role") == "coach"
        and e.get("person") == person
        and e.get("kind") == "해임"
        and e.get("date") == coach["date"]
        for e in jobs.get("events", [])
    )
    if not moved or not gone:
        raise ValueError("휴스턴행 거래와 감독 인사 발령을 확인하세요.")


def require_counter(state):
    """두 구단의 요청과 2차 협상에 필요한 두 팀의 원픽을 확인한다."""
    messages = [m for m in state.get("inbox", []) if m.get("tradeOffer")]
    if (
        state.get("userTeamId") != "BOS"
        or state.get("currentDate") != "2026-10-01"
        or len(messages) != 2
        or state.get("leagueTrades")
    ):
        raise ValueError("화이트에 대한 오퍼 두 건이 온 시점을 확인하세요.")
    for m, partner, player in zip(
        messages, ("HOU", "SAS"), ("hou-jabari-smith-jr", "sas-julian-champagnie")
    ):
        offer = m["tradeOffer"]
        proposal = offer.get("proposal", {})
        players = proposal.get("playerTransfers", [])
        if (
            not m.get("requiresAction")
            or not m.get("id")
            or offer.get("inboxMessageId") != m["id"]
            or offer.get("proposingTeamId") != partner
            or offer.get("expiresDate") != "2026-10-08"
            or offer.get("status") != "pending"
            or set(proposal.get("teamIds", ())) != {"BOS", partner}
            or proposal.get("pickTransfers")
            or {
                "playerId": "bos-derrick-white",
                "fromTeamId": "BOS",
                "toTeamId": partner,
            }
            not in players
            or {"playerId": player, "fromTeamId": partner, "toTeamId": "BOS"}
            not in players
        ):
            raise ValueError(f"{partner}의 제안 순서, 자산과 유효기간을 확인하세요.")
    for club in ("HOU", "BOS"):
        team = next((t for t in state["teams"] if t["id"] == club), {})
        assets = team.get("picks", {}).get("ledger", {}).get("assets", [])
        if not any(
            p.get("id") == club + ":2030:1"
            and not (p.get("lock") or p.get("forfeit") or p.get("frozen"))
            for p in assets
        ):
            raise ValueError(f"{club}의 2030년 원픽을 확인하세요.")


def require_draft_exchange(state):
    """추첨 결과를 보는 장면에서 6월 거래까지 직접 재현할 수 있어야 한다."""
    off = state.get("offseason") or {}
    picks = {p["pickNumber"]: p["ownerTeamId"] for p in off.get("pickSlots", [])}
    players = {
        (t["id"], p["name"])
        for t in state.get("teams", [])
        for p in t.get("players", [])
        if not p.get("isTwoWay")
    }
    if not (
        state.get("userTeamId") == "BOS"
        and state.get("currentDate") == "2027-06-25"
        and off.get("stage") == "draft"
        and off.get("currentPickIdx") == 0
        and picks.get(1) == "CHI"
        and picks.get(26) == "BOS"
        and picks.get(30) == "TOR"
        and ("BOS", "Neemias Queta") in players
        and ("TOR", "Jamal Shead") in players
    ):
        raise ValueError("첫 지명 전 26·30순위와 교환 선수를 확인하세요.")


def require_rfa(state):
    """다른 구단의 검토 중인 제안과 실제 서명해 원구단에 통보한 문서를 구분한다."""
    market = state.get("freeAgency") or {}
    day = "2027-07-03"
    players = [f for f in state.get("freeAgents", []) if f["name"] == "Scoot Henderson"]
    sheets = [
        o for o in market.get("offers", []) if o.get("status") == "offer_sheet_rfa"
    ]
    if not (
        state["currentDate"] == market.get("currentDate") == day
        and market.get("isMoratorium")
        and len(players) == len(sheets) == 1
        and players[0]["id"] == sheets[0]["faId"]
        and players[0].get("prevTeamId") == "POR"
        and players[0].get("isRfa")
        and players[0].get("birdRights") == "full_bird"
        and not players[0].get("renounced")
        and sheets[0].get("teamId") == "MEM"
        and sheets[0].get("years") == 4
        and sheets[0].get("option") == "PO"
        and sheets[0].get("firstYearSalary") == 44_127_068
        and sheets[0].get("rfaReceipt") == {"date": day, "period": "moratorium"}
        and sheets[0].get("rfaMatchDeadline") == "2027-07-07"
    ):
        raise ValueError("헨더슨의 원소속팀과 멤피스 오퍼시트 접수 상태를 확인하세요.")


def require_sign_trade(state, *, opening=False):
    """기사나 FA 번호의 출신지 대신 해당 시장의 직전 소속팀과 현재 자산을 대조한다."""
    team = next((t for t in state.get("teams", []) if t["id"] == "ATL"), {})
    market = state.get("freeAgency") or {}
    matches = [f for f in state.get("freeAgents", []) if f["name"] == "Grant Williams"]
    if opening:
        other = [f for f in state.get("freeAgents", []) if f["name"] == "Noah Clowney"]
        if (
            len(other) != 1
            or other[0].get("askingSalary") != 13_082_793
            or any(
                o["faId"] == other[0]["id"]
                and o["status"] in {"verbal_agreed", "offer_sheet_rfa"}
                for o in market.get("offers", [])
            )
        ):
            raise ValueError("7월 1일 클라우니의 희망 연봉과 협상 상태를 확인하세요.")
    day = "2027-07-01" if opening else "2027-07-06"
    if not (
        state.get("userTeamId") == "ATL"
        and state.get("currentDate") == market.get("currentDate") == day
        and market.get("isMoratorium") is opening
        and (not opening or market.get("moratoriumEndDate") == "2027-07-06")
        and len(matches) == 1
        and matches[0].get("prevTeamId") == "CHA"
        and not matches[0].get("renounced")
        and not any(
            o["faId"] == matches[0]["id"]
            and o["status"] in {"verbal_agreed", "offer_sheet_rfa"}
            for o in market.get("offers", [])
        )
        and any(
            p["name"] == "Corey Kispert" and not p.get("isTwoWay")
            for p in team.get("players", [])
        )
        and any(
            a["id"] == "CLE:2029:2" and not a.get("forfeit")
            for a in team.get("picks", {}).get("ledger", {}).get("assets", [])
        )
    ):
        raise ValueError("사인앤트레이드 시점·원소속팀·보상 선수와 픽을 확인하세요.")


def prepare(stop, path, photo):
    image = photo.read_bytes()
    if not image.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError(f"화면 확인 필요 {photo}")
    snapshot = json.loads(path.read_bytes())
    meta = snapshot["meta"]
    state = snapshot["state"]
    teams = state["teams"]
    if (
        meta["currentDate"] != state["currentDate"]
        or not str(meta["currentDate"]).startswith(str(stop.year) + "-")
        or not meta["userTeamId"] == state["userTeamId"] == stop.team
        or len(teams) != 30
        or len({team["id"] for team in teams}) != 30
        or not any(t["id"] == stop.team for t in teams)
    ):
        raise ValueError(f"시점 또는 로스터가 맞지 않습니다. {path}")
    if stop.key in ("11-affiliate", "11-rehab"):
        team = next(t for t in teams if t["id"] == stop.team)
        if stop.key == "11-affiliate":
            events = team.get("affiliateLog", {}).get("entries", [])
            if not any(
                sum(e["games"] for e in events if e["playerId"] == p["id"])
                == p.get("gLeagueStats", {}).get("gp")
                and sum(e["playerId"] == p["id"] and e["games"] > 0 for e in events)
                >= 2
                and p.get("gLeagueAssigned")
                for p in team["players"]
            ):
                raise ValueError("파견 기간과 현재 명단을 확인하세요.")
        elif not any(
            m.get("quickLinkTab") == "dev"
            and m["date"] == state["currentDate"]
            and m["id"].startswith("msg-heal-")
            and any(
                p["id"] == m.get("targetPlayerId")
                and p.get("minuteCapGames", 0) > 0
                and not p.get("injury")
                and not p.get("gLeagueAssigned")
                for p in team["players"]
            )
            for m in state.get("inbox", [])
        ):
            raise ValueError("복귀 승인 연락과 출전 자격을 확인하세요.")
    if stop.key == "11-lottery":
        require_draft_exchange(state)
    if stop.key == "11-match":
        require_rfa(state)
    if stop.key in ("11-market", "11-sign-trade"):
        require_sign_trade(state, opening=stop.key == "11-market")
    if stop.key == "10-return":
        require_reunion(state)
    if stop.key == "09-briefs":
        require_briefs(state)
    if stop.key == "09-counter":
        require_counter(state)
    raw = json.dumps(
        snapshot, ensure_ascii=False, allow_nan=False, separators=(",", ":")
    ).encode("utf-8")
    if len(raw) > 180_000_000:
        raise ValueError(f"저장 크기가 너무 큽니다. {path}")
    record = {
        k: v
        for k, v in asdict(stop).items()
        if k not in ("photo", "year") and v is not None
    }
    if stop.key == "09-development":
        played = development_line(*development_report(state))
        record["summary"] = f"{played}. {stop.summary}"
    record.update(
        image="data:image/png;base64," + b64(image),
        date=meta["currentDate"],
        bytes=len(raw),
    )
    return record, b64(gzip.compress(raw, compresslevel=5, mtime=0))


def render(html, meta, files):
    keys = [v.key for v in CHECKPOINTS]
    if (
        "nba-gm-tour-db" not in html
        or "nba-gm-unified-db" in html
        or "</body>" not in html
        or 'id="tour-list"' in html
    ):
        raise ValueError("먼저 npm run build:tour로 체험 전용 빌드를 만들어 주세요.")
    if (
        len(meta) != len(files)
        or [r["key"] for r in meta] != keys
        or len(set(keys)) != len(keys)
        or not all(re.fullmatch("[0-9a-z-]+", key) for key in keys)
    ):
        raise ValueError("체험 경로가 누락되거나 중복됐습니다.")
    content = json.dumps(meta, ensure_ascii=False, separators=(",", ":")).replace(
        "<", r"\u003c"
    )
    scripts = [f'<script type="application/json" id="tour-list">{content}</script>']
    for key, body in zip(keys, files, strict=True):
        if not body or "<" in body:
            raise ValueError(key)
        scripts.append(
            f'<script type="application/octet-stream" id="tour-{key}">{body}</script>'
        )
    before, end, after = html.rpartition("</body>")
    html = before + "\n".join(scripts) + end + after
    return re.sub(
        r"<title>[^<]*</title>", "<title>NBA GM · 단장 체험판</title>", html, count=1
    )


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source", type=Path, default=APP / "dist-tour/index.html")
    p.add_argument("--samples", type=Path, required=True)
    p.add_argument("--archive", type=Path, help="2076년 BOS 저장을 별도로 지정")
    p.add_argument("--shots", type=Path, default=APP.parent / "reports/phase11/screens")
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()
    records, files = [], []
    for stop in CHECKPOINTS:
        backup = args.samples / (stop.key + ".json")
        if stop.panel == "archive" and args.archive:
            backup = args.archive
        entry, body = prepare(stop, backup, args.shots / (stop.photo + ".png"))
        records.append(entry)
        files.append(body)
        print(stop.key, stop.team, entry["date"], entry["bytes"], flush=True)
    html = render(args.source.read_text(), records, files)
    args.out.write_text(html)
    print(args.out, args.out.stat().st_size, "바이트")


if __name__ == "__main__":
    main()
