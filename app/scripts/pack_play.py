"""일반판과 체험판, 검증 보고서를 오프라인 시작 화면에서 연결한다."""

from argparse import ArgumentParser
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from pack_tour import APP, CHECKPOINTS

START = APP.parent / "reports" / "phase11" / "start.html"
GAME = "NBA-GM-Phase11.html"
TOUR = "NBA-GM-Phase11-tour.html"
REPORT = "NBA-GM-Phase11-report.html"


class MenuParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = set()

    def handle_starttag(self, tag, attrs):
        if tag in ("base", "script", "iframe", "form") or any(
            k == "src" for k, _ in attrs
        ):
            raise ValueError("시작 화면에는 문서 내부의 스타일과 상대 링크만 씁니다.")
        if tag == "a":
            self.urls.add(dict(attrs).get("href") or "")


def validate_links(text, report):
    parser = MenuParser()
    parser.feed(text)
    parser.close()
    routes = {GAME, TOUR, REPORT}
    routes.update(TOUR + "#" + scene.key for scene in CHECKPOINTS)
    routes.update(
        REPORT + "#" + key
        for key in ("court", "claims", "career", "rookies", "screens", "intro")
        if f'id="{key}"' in report
    )
    if parser.urls - routes:
        raise ValueError(
            "알 수 없는 시작 주소 " + ", ".join(sorted(parser.urls - routes))
        )
    if not {GAME, TOUR, REPORT}.issubset(parser.urls):
        raise ValueError("일반판, 체험판 또는 보고서 링크 누락")
    for stage in ("08-", "09-", "10-", "11-"):
        if not any(u.startswith(TOUR + "#" + stage) for u in parser.urls):
            raise ValueError("단계별 체험 주소 확인 " + stage)


def bundle(game, tour, report, target):
    inputs = {GAME: game, TOUR: tour, REPORT: report}
    if target.suffix.lower() != ".zip" or target.resolve() in {
        p.resolve() for p in inputs.values()
    }:
        raise ValueError("실행 파일과 다른 경로의 ZIP을 지정하세요.")
    start = START.read_text(encoding="utf-8")
    document = report.read_text(encoding="utf-8")
    if 'id="snapshot"' not in document:
        raise ValueError("검증 보고서 자료 누락")
    validate_links(start, document)
    del document
    for path, required, other in (
        (game, b"nba-gm-unified-db", b"nba-gm-tour-db"),
        (tour, b"nba-gm-tour-db", b"nba-gm-unified-db"),
    ):
        raw = path.read_bytes()
        if required not in raw or other in raw:
            raise ValueError("일반판과 체험판 저장 공간 확인")
        if path == tour and any(
            f'id="tour-{key}"'.encode() not in raw
            for key in ["list", *(scene.key for scene in CHECKPOINTS)]
        ):
            raise ValueError("체험판 장면 누락")
        del raw
    target.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as folder:
        staging = Path(folder) / "play.zip"
        digest = {}
        with ZipFile(staging, "w") as z:

            def add(name, contents):
                z.writestr(
                    ZipInfo(name), contents, compress_type=ZIP_DEFLATED, compresslevel=6
                )
                digest[name] = sha256(contents).hexdigest()

            add("index.html", start.encode())
            add(
                "시작하기.txt",
                START.with_suffix(".txt")
                .read_text(encoding="utf-8")
                .encode("utf-8-sig"),
            )
            for name, path in inputs.items():
                add(name, path.read_bytes())
            add(
                "SHA256.txt",
                "".join(f"{val}  {k}\n" for k, val in digest.items()).encode(),
            )
        with ZipFile(staging) as z:
            if len(z.namelist()) != len(digest) or any(
                sha256(z.read(k)).hexdigest() != v for k, v in digest.items()
            ):
                raise ValueError("압축 뒤 자료 불일치")
        staging.replace(target)


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("--game", type=Path, default=APP / "dist-single" / "index.html")
    p.add_argument("--tour", type=Path, required=True)
    p.add_argument("--report", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    a = p.parse_args()
    bundle(a.game, a.tour, a.report, a.out)
    print(a.out, a.out.stat().st_size, "바이트")
