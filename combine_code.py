import os
from pathlib import Path
import re

# folders to include
SOURCE_FOLDERS = ["src"]

# file extensions to include
EXTENSIONS = {".ts", ".tsx", ".js", ".jsx", ".json"}

# folders to ignore
IGNORE_DIRS = {
    "node_modules",
    ".expo",
    ".git",
    "dist",
    "build",
    "example",
    ".next",
    "coverage",
    ".orchestrator",
    "__pycache__",
}

# file patterns to ignore (test/spec files)
IGNORE_REGEX = re.compile(r"\.(test|spec)\.(ts|tsx)$")

OUTPUT_FILE = "immerzap_mobile_app.txt"


def should_ignore_dir(path: Path):
    for part in path.parts:
        if part in IGNORE_DIRS:
            return True
    return False


def should_ignore_file(path: Path):
    return bool(IGNORE_REGEX.search(path.name))


def collect_files(base_dir: Path):
    files = []

    for folder in SOURCE_FOLDERS:
        folder_path = base_dir / folder
        if not folder_path.exists():
            continue

        for root, dirs, filenames in os.walk(folder_path):
            root_path = Path(root)

            # skip ignored directories
            if should_ignore_dir(root_path):
                continue

            for file in filenames:
                path = root_path / file

                if path.suffix in EXTENSIONS and not should_ignore_file(path):
                    files.append(path)

    return sorted(files)


def combine_files(base_dir: Path, files):
    with open(OUTPUT_FILE, "w", encoding="utf-8") as out:
        for file in files:
            relative_path = file.relative_to(base_dir)

            out.write("\n")
            out.write("//")
            out.write("=" * 80 + "\n")
            out.write(f"//FILE: {relative_path}\n")
            out.write("//")
            out.write("=" * 80 + "\n\n")

            try:
                with open(file, "r", encoding="utf-8") as f:
                    out.write(f.read())
            except Exception as e:
                out.write(f"[ERROR READING FILE: {e}]")

            out.write("\n\n")


def main():
    base_dir = Path.cwd()

    print("Scanning project...")
    files = collect_files(base_dir)

    print(f"Found {len(files)} files (excluding test/spec files)")

    combine_files(base_dir, files)

    print("\nDone!")
    print(f"Combined file created: {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
