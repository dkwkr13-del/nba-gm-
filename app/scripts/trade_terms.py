"""개막 원장의 실제 서명일을 분리한다. 옵션 행사일이나 보도일은 쓰지 않는다."""

from datetime import date
import re

MONTHS = "June July August September October November December".split()
# 달러 소수점까지 포함하되 다음 문장의 행사·트레이드 일자가 섞이지 않게 한다.
SIGNATURE = re.compile(
    r"\bSigned (?P<label>(?:[A-Za-z0-9/$-]|\.(?=\d)| )*?(?:contract|extension)) "
    r"(?P<month>June|July|August|September|October|November|December) "
    r"(?P<day>\d{1,2}), 2026\b",
    re.I,
)


def signing(raw):
    found = []
    for m in SIGNATURE.finditer(raw):
        label = m["label"].lower()
        if "day " in label:
            continue
        try:
            signed = date(
                2026, 6 + MONTHS.index(m["month"].title()), int(m["day"])
            ).isoformat()
        except ValueError:
            continue
        if signed > "2026-12-05":
            continue
        kind = (
            "extension"
            if "extension" in label
            else "two_way"
            if "two-way" in label
            else "standard"
        )
        found.append((signed, kind))
    return max(found, default=None)


def identify(player, two_way):
    row = signing(player["contract"]["raw"])
    if not row:
        return None
    signed, kind = row
    if (kind == "two_way") != two_way:
        return None
    draft = player.get("draft") or {}
    if kind == "standard" and draft.get("year") == 2026 and draft.get("pick"):
        kind = "draft"
    if kind == "extension" and draft.get("year") == 2023 and draft.get("round") == 1:
        kind = "rookie_extension"
    return dict(date=signed, kind=kind)
