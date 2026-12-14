"""공개한 검산 경로에서 보호선 바로 양옆 순번과 연결 자산의 수령자를 뽑는다."""

from dataclasses import dataclass
import hashlib
from typing import Callable

from pick_check import teams


@dataclass(frozen=True)
class Boundary:
    origin: str
    cut: int
    title: str
    note: str
    related: str = ""
    applies: Callable[[dict], bool] = lambda row: True
    blocked: str = ""

    @property
    def ids(self):
        return [self.origin, *self.related.split()]


def denver_later(row):
    # 2027년 첫 양도 뒤 2029년 보호 또는 2028년 첫 양도 뒤 한 해 대기.
    if row["DEN:2027:1"][0] > 5:
        return row["DEN:2029:1"][0] <= 5
    return row["DEN:2028:1"][0] > 5


# 분기를 선택하기 위한 선행 조건만 적는다. 수령 구단은 독립 검산을 마친 기록을 그대로 읽는다.
BOUNDARIES = (
    Boundary(
        "MIA:2027:1",
        14,
        "다음 해로 넘어가는 1라운드",
        "14순위까지는 MIA가 보유하고 2028년 원픽을 CHA에 보냅니다. 15순위부터는 2027년에 의무를 마칩니다.",
        "MIA:2028:1",
    ),
    Boundary(
        "LAL:2027:1",
        4,
        "두 라운드에 걸친 양도",
        "MEM은 4순위까지는 LAL의 2라운드, 5순위부터는 1라운드를 받습니다. 후자의 2라운드는 BKN으로 갑니다.",
        "LAL:2027:2",
    ),
    Boundary(
        "DAL:2027:1",
        2,
        "다른 구단의 다음 해 2라운드",
        "2순위까지는 DAL이 보유하고 CHA가 다음 해 MIA 2라운드를 받습니다. 3순위부터는 DAL의 1라운드가 CHA로 가고 MIA 2라운드는 DET의 묶음에서 정산됩니다.",
        "MIA:2028:2",
    ),
    Boundary(
        "SAS:2027:1",
        16,
        "SAC와 OKC의 연동 조건",
        "16순위까지는 SAC가 1라운드를 받고 OKC가 2라운드 두 장을 받습니다. 17순위부터는 OKC가 1라운드, SAC가 2라운드 두 장을 받습니다.",
        "SAC:2027:2 CHA:2027:2",
    ),
    Boundary(
        "MIL:2027:1",
        4,
        "두 팀이 함께 상위 네 순번에 든 경우",
        "NOP가 MIL보다 앞선 경로만 셉니다. 두 장 모두 4순위 이내면 NOP가 둘 다 받고, MIL이 5순위면 MIL의 원픽은 ATL로 갑니다.",
        "NOP:2027:1",
        lambda r: r["NOP:2027:1"][0] < r["MIL:2027:1"][0],
    ),
    Boundary(
        "UTA:2027:1",
        5,
        "앞선 두 시즌의 제한",
        "5순위까지는 UTA가 보유하는 조건입니다. 6순위부터는 세 장을 앞에서부터 MEM·UTA·PHX가 받습니다.",
        "MIN:2027:1 CLE:2027:1",
        blocked="UTA는 2025년 5순위와 2026년 2순위였습니다. 3년 연속 상위 5순위 제한으로 2027년에는 6순위가 가장 앞입니다.",
    ),
    Boundary(
        "DEN:2027:1",
        5,
        "첫 번째 의무 시작",
        "5순위까지는 한 해 미룹니다. 6순위부터는 OKC·LAC·TOR의 배분에 들어가 첫 번째 의무가 끝납니다.",
        "DEN:2028:1 DEN:2029:1 DEN:2030:1",
    ),
    Boundary(
        "ATL:2027:2",
        55,
        "마지막 다섯 자리",
        "55순위까지 ATL이 보유합니다. 56순위부터 DAL로 넘어갑니다.",
    ),
    Boundary(
        "NOP:2027:2",
        55,
        "POR과 NOP 중 늦은 한 장",
        "POR 원픽이 더 빠른 경로만 셉니다. CHA가 앞선 순번을 갖고 나머지는 55순위까지 POR, 56순위부터 HOU가 받습니다.",
        "POR:2027:2",
        lambda r: r["POR:2027:2"][0] < r["NOP:2027:2"][0],
    ),
    Boundary(
        "BOS:2028:1",
        1,
        "선행 스왑의 1순위 보호",
        "SAS가 뒤에 있는 경로만 셉니다. BOS 1순위는 교환하지 않습니다. 2순위는 SAS에 먼저 넘어갑니다. 이어 PHI와 LAC의 조건도 정산합니다.",
        "SAS:2028:1 LAC:2028:1 PHI:2028:1 BOS:2028:2",
        lambda r: r["SAS:2028:1"][0] > 2,
    ),
    Boundary(
        "LAC:2028:1",
        16,
        "PHI의 스왑과 BOS 양도",
        "16순위까지 PHI가 가진 원픽 중 한 장으로 BOS와 비교합니다. 17순위부터는 BOS로 직접 갑니다.",
        "PHI:2028:1 BOS:2028:1 SAS:2028:1",
    ),
    Boundary(
        "PHI:2028:1",
        8,
        "BOS·BKN과 2라운드 대체",
        "8순위까지는 BOS와의 교환 대상이고 BKN은 PHI 2라운드를 받습니다. 9순위부터 BKN·PHX 등의 배분에 포함됩니다.",
        "PHI:2028:2 BOS:2028:1 BKN:2028:1 PHX:2028:1",
    ),
    Boundary(
        "DEN:2028:1",
        5,
        "첫 번째 의무의 첫 이월",
        "2027년에 5순위 이내였을 때만 셉니다. 올해도 보호되면 2029년에 다시 판정합니다.",
        "DEN:2027:1 DEN:2029:1 DEN:2030:1",
        lambda r: r["DEN:2027:1"][0] <= 5,
    ),
    Boundary(
        "BOS:2028:2",
        45,
        "1라운드와 반대로 정한 순번",
        "46순위부터는 NYK가 받습니다. 로터리에서는 1라운드 1순위면 2라운드가 항상 46순위여서 SAS 대체 조건은 생기지 않습니다.",
        "BOS:2028:1",
    ),
    Boundary(
        "DEN:2028:2",
        33,
        "2라운드 앞 세 자리",
        "31~33순위면 DEN이 보유하고 34순위부터 WAS로 넘어갑니다.",
    ),
    Boundary(
        "DET:2028:2",
        55,
        "묶음에 들어갈지 결정",
        "55순위까지는 DET의 묶음으로 들어가 마지막 순번을 UTA로 보냅니다. 56순위부터 DET의 원픽은 PHI가 받습니다.",
        "NYK:2028:2 MIA:2028:2 CHA:2028:2 LAC:2028:2",
    ),
    Boundary(
        "DEN:2029:1",
        5,
        "첫 번째 의무의 마지막 이월",
        "앞선 두 해가 모두 5순위 이내인 경우만 셉니다. 또 보호되면 2라운드로 대체하는 조항이 있습니다.",
        "DEN:2027:1 DEN:2028:1 DEN:2029:2 DEN:2030:1",
        lambda r: max(r["DEN:2027:1"][0], r["DEN:2028:1"][0]) <= 5,
        "앞선 두 해가 모두 5순위 이내여서 3년째 5순위는 추첨 규칙상 불가능합니다. 대체 조항은 임의 순서로만 검사합니다.",
    ),
    Boundary(
        "DEN:2029:1",
        5,
        "두 번째 의무의 첫 판정",
        "2027년에 첫 양도를 마치고 2028년을 건너뛴 경로만 셉니다. 5순위까지는 한 해 더 미루고 6순위부터 두 번째 의무가 끝납니다.",
        "DEN:2027:1 DEN:2028:1 DEN:2030:1",
        lambda r: r["DEN:2027:1"][0] > 5,
    ),
    Boundary(
        "LAC:2029:1",
        3,
        "PHI에 준 교환권",
        "PHI가 4순위보다 늦은 경로만 셉니다. 3순위까지는 LAC가 보유하고 4순위는 PHI와 바꿉니다.",
        "PHI:2029:1",
        lambda r: r["PHI:2029:1"][0] > 4,
    ),
    Boundary(
        "ORL:2029:1",
        2,
        "MEM의 교환과 대체",
        "MEM이 3순위보다 늦은 경로만 셉니다. 2순위까지는 ORL이 보유하고 MEM이 2라운드를 받습니다. 3순위면 두 구단이 1라운드를 교환합니다.",
        "MEM:2029:1 ORL:2029:2",
        lambda r: r["MEM:2029:1"][0] > 3,
    ),
    Boundary(
        "MIN:2029:1",
        5,
        "보호와 CHA의 교환 순서",
        "5순위까지는 MIN을 UTA 배분에서 빼고 CHA의 교환을 반영합니다. 6순위부터는 UTA가 앞선 두 장을 받습니다. 2라운드도 이 조건에 연동됩니다. 교환 순서는 게임의 해석입니다.",
        "MIN:2029:2 UTA:2029:1 CLE:2029:1 CHA:2029:1",
    ),
    Boundary(
        "DEN:2030:1",
        5,
        "두 번째 의무 종료",
        "2028년에 첫 양도를 마쳤거나, 2027년에 양도하고 2029년에 보호된 경우만 셉니다. 5순위까지 DEN이 보유하고 6순위부터 OKC가 받습니다.",
        "DEN:2027:1 DEN:2028:1 DEN:2029:1",
        denver_later,
    ),
    Boundary(
        "GSW:2030:1",
        20,
        "MEM에 줄 라운드",
        "20순위까지는 GSW가 1라운드를 보유하고 MEM은 2라운드를 받습니다. 21순위부터는 MEM에 1라운드만 보냅니다.",
        "GSW:2030:2",
    ),
    Boundary(
        "MIN:2030:1",
        1,
        "SAS가 교환할 수 있는 첫 순번",
        "SAS와 DAL이 2순위보다 늦은 경우만 셉니다. 1순위는 MIN이 보유합니다. 2순위는 SAS가 선행 교환을 마친 뒤 MIN과 바꿉니다.",
        "SAS:2030:1 DAL:2030:1",
        lambda r: min(r["SAS:2030:1"][0], r["DAL:2030:1"][0]) > 2,
    ),
    Boundary(
        "MIN:2030:1",
        3,
        "CHA의 후순위 교환",
        "SAS와 DAL 중 한 팀이 3순위보다 앞서고 CHA가 4순위보다 늦은 경우만 셉니다. 3순위까지는 CHA 교환 대상에서 빠지고 4순위는 바꿉니다.",
        "SAS:2030:1 DAL:2030:1 CHA:2030:1",
        lambda r: (
            min(r["SAS:2030:1"][0], r["DAL:2030:1"][0]) < 3 and r["CHA:2030:1"][0] > 4
        ),
    ),
    Boundary(
        "CHA:2030:2",
        55,
        "BOS가 받는 마지막 다섯 자리",
        "55순위까지는 CHA가 보유하고 56순위부터 BOS로 갑니다.",
    ),
    Boundary(
        "MEM:2030:2",
        50,
        "MIN의 2라운드 조건",
        "50순위까지는 MEM이 보유하고 51순위부터 MIN으로 갑니다.",
    ),
    Boundary(
        "HOU:2031:2",
        55,
        "ATL과 OKC의 연동",
        "55순위까지는 HOU와 ATL 중 앞선 원픽을 OKC가, 늦은 원픽을 HOU가 받습니다. 56순위부터는 HOU의 원픽은 BOS로, ATL의 원픽은 OKC로 갑니다.",
        "ATL:2031:2",
    ),
    Boundary(
        "GSW:2032:2",
        50,
        "MEM의 2라운드 조건",
        "50순위까지 GSW가 보유하고 51순위부터 MEM이 받습니다.",
    ),
)


def traces(records):
    """각 경로의 7개 연도를 묶는다. 박탈된 순번이 뒤에 오는 번호를 바꾸지 않는다."""
    for start in range(0, len(records), 7):
        path = {}
        for year, row in enumerate(records[start : start + 7], 2027):
            for i in range(60):
                origin, dest = row[i * 6 : i * 6 + 3], row[i * 6 + 3 : i * 6 + 6]
                if origin == "---":
                    continue
                path[f"{origin}:{year}:{1 if i < 30 else 2}"] = (i + 1, dest)
        if len(path) != 415:
            raise ValueError("7개 연도 지명권 수 확인 필요")
        yield path


def compare(paths, rules=BOUNDARIES):
    results = [[dict(count=0, run=None, slots=[]) for _ in range(2)] for _ in rules]
    for run, path in enumerate(paths, 1):
        for rule, sides in zip(rules, results, strict=True):
            try:
                side = path[rule.origin][0] - rule.cut
                if side not in (0, 1) or not rule.applies(path):
                    continue
                entry = sides[side]
                if not entry["count"]:
                    entry["slots"] = [path[k] for k in rule.ids]
                    entry["run"] = run
                entry["count"] += 1
            except KeyError as exc:
                raise ValueError("연결된 원픽 누락 " + str(exc)) from exc
    return results


def build(rows, checks):
    """두 정산 방법에서 동일한 순번·수령자 대조를 마친 경로만 받는다."""
    cases = [
        dict(ids=b.ids, cut=b.cut, title=b.title, note=b.note, blocked=b.blocked)
        for b in BOUNDARIES
    ]
    data = dict(sha256={}, cases=cases)
    for mode in ("mixed", "lottery"):
        records = rows["paths"][mode]
        if len(records) != checks[mode]["runs"] * 7:
            raise ValueError("검산 경로 수 불일치")
        data["sha256"][mode] = hashlib.sha256(
            "".join(records).encode("ascii")
        ).hexdigest()
        for case, sides in zip(cases, compare(traces(records)), strict=True):
            case[mode] = sides
    validate(data, checks)
    return data


def validate(data, checks):
    if data["sha256"] != {m: checks[m]["sha256"] for m in ("mixed", "lottery")}:
        raise ValueError("원픽 검산 경로가 다릅니다.")
    for rule, case in zip(BOUNDARIES, data["cases"], strict=True):
        if any(
            case[k] != getattr(rule, k)
            for k in ("ids", "cut", "title", "note", "blocked")
        ):
            raise ValueError("보호 조건 대조 불일치 " + rule.title)
        for mode in ("mixed", "lottery"):
            n = checks[mode]["runs"]
            sides = case[mode]
            if len(sides) != 2 or sum(s["count"] for s in sides) > n:
                raise ValueError("두 순번의 경로 수 오류")
            for i, record in enumerate(sides):
                if mode == "lottery" and not i and rule.blocked:
                    if record != dict(count=0, run=None, slots=[]):
                        raise ValueError("추첨 제한과 충돌하는 사례 " + rule.title)
                    continue
                run = record["run"]
                if (
                    not run
                    or not 1 <= run <= n
                    or not 1 <= record["count"] <= n - run + 1
                ):
                    raise ValueError(
                        f"{mode} {rule.title} {rule.cut + i}순위 검산 사례 누락"
                    )
                row = dict(zip(rule.ids, record["slots"], strict=True))
                if row[rule.origin][0] != rule.cut + i or not rule.applies(row):
                    raise ValueError(f"{rule.title} 사례 선행 조건 불일치")
                for key, (rank, club) in row.items():
                    if (
                        club not in teams
                        or not 1 <= rank <= 60
                        or int(key[-1]) != 1 + (rank > 30)
                    ):
                        raise ValueError("연결된 원픽 순번·수령자 확인 필요 " + key)
