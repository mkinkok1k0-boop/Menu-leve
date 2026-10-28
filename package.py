from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "dist" / "menu-leve-v1.2.zip"
FILES = (
    ".env.example",
    "index.html",
    "menu-preview.html",
    "app.js",
    "menu-preview.js",
    "catalog.json",
    "favicon.svg",
    "saas.css",
    "vite.config.js",
    "package.json",
    "package-lock.json",
    "README.md",
    "LICENSE.txt",
    "LISTING-DRAFT.md",
    "MARKET-RESEARCH.md",
    "package.py",
    "lib/menu-domain.js",
    "lib/menu-preview.js",
    "supabase/migrations/202610240001_menu_leve_saas.sql",
    "supabase/functions/_shared/payment-provider.ts",
    "supabase/functions/create-checkout/index.ts",
    "supabase/functions/delete-account/index.ts",
    "tests/unit.test.mjs",
    "tests/database.test.mjs",
    "tests/saas-browser-tests.mjs",
    "web-dist/index.html",
    "web-dist/menu-preview.html",
    "previews/cover.png",
    "previews/saas-home-desktop.png",
    "previews/pricing-desktop.png",
    "previews/editor-desktop.png",
    "previews/menu-desktop.png",
    "previews/menu-mobile.png",
    "previews/menu-mobile-pt.png",
)


def main():
    missing = [name for name in FILES if not (ROOT / name).is_file()]
    if missing:
        raise FileNotFoundError(f"Package files missing: {', '.join(missing)}")
    OUTPUT.parent.mkdir(exist_ok=True)
    with ZipFile(OUTPUT, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for name in FILES:
            info = ZipInfo(name, date_time=(2026, 10, 24, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            archive.writestr(info, (ROOT / name).read_bytes())
        for directory in ("web-dist/assets", "public"):
            for path in sorted((ROOT / directory).glob("*")):
                if not path.is_file() or path.suffix == ".map":
                    continue
                name = path.relative_to(ROOT).as_posix()
                if name in FILES:
                    continue
                info = ZipInfo(name, date_time=(2026, 10, 24, 0, 0, 0))
                info.compress_type = ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                archive.writestr(info, path.read_bytes())
    print(f"Package created: {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
