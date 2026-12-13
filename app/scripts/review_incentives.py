"""일반 캡에 포함된 인센티브와 에이프런에만 추가되는 금액을 분리한다."""

# 12월 5일 당시 계약과 공개 개인·구단 계약표의 동일 연도 금액을 대조한다.
# 선수나 구단의 실제 달성 여부는 추측하지 않는다.
CAP_UPDATE = {
    "kyle-kuzma": "기본급 $19,431,819, 이미 배분한 이적 보너스 $633,333, 캡에 포함되는 성과 보너스 $425,000을 더했습니다. 추가 $2,575,000은 에이프런에만 더합니다.",
    "luguentz-dort": "6월 29일 구단이 행사한 옵션의 기본급 $17,722,222에 별도 성과 보너스 $1,000,000이 있습니다. ESPN과 기존 게임의 중간 금액 대신 공개 구단·개인 표의 캡 분류를 사용합니다.",
    "dorian-finneysmith": "기본급 $13,335,000에 이적 보너스 $861,974가 이미 적용됐습니다. 2027·2028년은 각각 6월 29일 보장 전환이며 마지막 해는 선수 옵션입니다.",
    "aaron-wiggins": "일반 캡에는 첫해 기본급 $8,831,776과 인센티브 $196,262를 반영했습니다. 별도 $196,262는 에이프런에만 더합니다.",
    "dillon-brooks": "",
    "jaylen-brown": "2026년 캡의 35%인 $57,736,350이 공개 캡과 같습니다. 개인 표의 이적 보너스가 캡과 기본급의 차이보다 매년 $32 큽니다. 게임은 공시 캡 산입액을 사용했습니다.",
    "nicolas-claxton": "ESPN과 두 공개 계약표의 기본급이 같아 캡에 반영되는 인센티브를 더한 연봉을 달러 단위로 적용했습니다.",
    "saddiq-bey": "2026년은 두 계약표와 ESPN에서 확인한 기본급 $6,440,678에 인센티브 $116,402를 포함합니다.",
}
KICKER = {
    "caleb-martin": "기본급에 이미 배분된 이적 보너스 $1,037,593을 더한 금액이 공개 캡 산입액과 일치합니다.",
    "dejounte-murray": "개인 표의 이적 보너스가 공시 캡과 기본급 차이보다 $2 큽니다. ESPN과도 일치하는 공시 캡을 사용했습니다.",
    "jalen-green": "개인 표의 이적 보너스 $502,332와 공시 캡과 기본급의 차이 $251,166이 다릅니다. ESPN과도 일치하는 공시 캡을 사용했습니다.",
}


def adjust(data, observed, p, row, ref, prior):
    club, slug, _, tw, seen = ref
    if tw or not prior.get("rows"):
        return
    profile = data["profiles"].get(slug, {})
    extra = profile.get("unlikely", [])
    paid = profile.get("paid", [])
    if (
        not any(extra)
        and not paid
        and not any(r[4] for r in seen)
        and slug not in CAP_UPDATE
    ):
        return
    if club != row["team"]:
        assert slug == "jordan-poole" and row["move"] > "2026-12-05"
    terms = prior["rows"]
    assert len(terms) == len(seen)
    notes = CAP_UPDATE.get(slug) or KICKER.get(slug)
    if notes:
        row["incentiveNote"] = notes
    if profile:
        row.update(profile=slug, unlikely=extra)
    if slug == "jaylen-brown":
        assert seen[0][1] * 100 == observed["cba"]["salaryCap"] * 35
    if slug == "dorian-finneysmith":
        assert profile["vest"] == ["2027-06-29", "2028-06-29"]
        for i, date in enumerate(profile["vest"], 1):
            assert terms[i][0] == seen[i][1] == 13335000 and seen[i][3] == 0
            terms[i][1] = 0
            terms[i][3] = date
        assert terms[2][2] == "PO"
    if slug in CAP_UPDATE:
        assert profile and profile["signed"] <= "2026-12-05"
        assert (row.get("espn") or {}).get("amount") in (p["salary"], seen[0][2])
        row["action"] = "correction"
        prior["openingCap"] = seen[0][1]
    adjustment = {}
    for i, (entry, source) in enumerate(zip(terms, seen)):
        year, cap, base, guarantee, likely = source[:5]
        assert year == 2026 + i
        unlikely = extra[i] if extra else 0
        kicker = paid[i] if paid else 0
        if not (likely or unlikely or kicker):
            continue
        if slug in CAP_UPDATE:
            entry[0] = cap
        if kicker:
            # 보너스 지급 내역과 실제 캡 산입액이 다른 세 계약에 한해 차이를 기록한다.
            assert kicker - (cap - base - likely) == {
                "jaylen-brown": 32,
                "dejounte-murray": 2,
                "jalen-green": 251166,
            }.get(slug, 0)
        if likely or kicker or slug in CAP_UPDATE:
            # 신인 급여표가 기본급에 인센티브를 포함하여 보여주는 경우에도 한 번만 차감한다.
            assert entry[0] == cap or (
                slug == "kingston-flemings" and entry[0] == row["scale"]["amounts"][i]
            )
            if entry[2] == "TO":
                assert entry[1] == 0
            else:
                assert guarantee + likely == cap or (kicker and guarantee == base)
                entry[1] = entry[0] - likely
                entry[3] = None
        adjustment[year] = {
            k: n
            for k, n in (
                ("likely", likely),
                ("unlikely", unlikely),
                ("kickerPaid", kicker),
            )
            if n
        }
    if adjustment:
        prior["incentives"] = adjustment
    assert prior.get("openingCap", p["salary"]) == terms[0][0], slug


def validate(data, observed, links, terms):
    totals = {club: [0] * 6 for club in observed["teams"].values()}
    teams = {r[1]: r[0] for r in observed["players"]}
    # 구단 표의 기준일에는 풀이 이미 BKN으로 이동했다. 합계 대조에만 자료의 소속을 쓴다.
    count = 0
    for key, link in links.items():
        changes = terms.get(key, {}).get("incentives", {})
        if not changes:
            continue
        if any(v.get("unlikely") for v in changes.values()):
            count += 1
        for y, bonus in changes.items():
            totals[teams[link["slug"]]][y - 2026] += bonus.get("unlikely", 0)
    assert totals == data["bonuses"] and count == 30
    assert list(map(sum, zip(*totals.values()))) == [
        43429384,
        21164075,
        12019871,
        1300000,
        1300000,
        1300000,
    ]
