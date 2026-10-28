from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "dist" / "menu-leve-v1.1.zip"
FILES = (
    "index.html",
    "styles.css",
    "app.js",
    "catalog.json",
    "favicon.svg",
    "editor.html",
    "editor.css",
    "editor.js",
    "README.md",
    "LICENSE.txt",
)


def main():
    OUTPUT.parent.mkdir(exist_ok=True)
    with ZipFile(OUTPUT, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for name in FILES:
            path = ROOT / name
            if not path.is_file():
                raise FileNotFoundError(f"Ficheiro do produto em falta: {name}")
            info = ZipInfo(name, date_time=(2026, 10, 24, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            archive.writestr(info, path.read_bytes())
    print(f"Pacote criado: {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
