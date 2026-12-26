#!/usr/bin/env python3
"""Local Ubuntu desktop installer and optional GitHub release updater."""
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess as sp
import sys
import tarfile
import tempfile

root = Path(__file__).resolve().parents[1]
base = Path.home() / ".local/share/latex-studio-app"
apps = Path.home() / ".local/share/applications"
config = base / "repository"
current = base / "current"
title = "LaTeX Studio Setup"
node_path = base / "node-bin"
if node_path.is_file():
    os.environ["PATH"] = node_path.read_text()+os.pathsep+os.environ["PATH"]


def run(*args, cwd=root):
    return sp.check_output(args, cwd=cwd, text=True, stderr=sp.STDOUT, timeout=1200).strip()


def dialog(*args):
    result = sp.run(["zenity", "--title", title, *args], text=True, stdout=sp.PIPE)
    if result.returncode:
        raise SystemExit(0)
    return result.stdout.strip()


def desktop(path):
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Install Node.js 24.10 or later first.")
    node_path.write_text(str(Path(node).parent))
    python = sys.executable
    apps.mkdir(parents=True, exist_ok=True)
    for name, label, cmd in [
        ("latex-studio", "LaTeX Studio", f'"{node}" "{path}/start.ts"'),
        ("latex-studio-setup", title, f'"{python}" "{path}/scripts/setup.py"'),
    ]:
        launcher = apps / (name + ".desktop")
        launcher.write_text(f"""[Desktop Entry]
Type=Application
Name={label}
Exec={cmd}
Icon={path}/public/studio.svg
Path={path}
Terminal=false
Categories=Office;
""")
        launcher.chmod(0o755)


def prepare(path):
    for image in ("texlive/texlive:latest", "texlive/texlive:TL2025-historic", "pandoc/core:latest"):
        try:
            run("docker", "image", "inspect", "--format", "{{.Id}}", image)
        except sp.CalledProcessError:
            run("docker", "pull", image)
    if not (path / "dist/index.html").exists():
        run("npm", "ci", cwd=path)
        run("npm", "run", "build", cwd=path)
    elif not (path / "node_modules/fastify").exists():
        run("npm", "ci", "--omit=dev", "--ignore-scripts", cwd=path)


def activate(path):
    base.mkdir(parents=True, exist_ok=True)
    link = base / f"current-{os.getpid()}"
    link.symlink_to(path, target_is_directory=True)
    link.replace(current)
    desktop(current)


def install_bundle(folder, tag):
    archive = folder / "latex-studio.tar.gz"
    expected = (folder / "SHA256SUMS").read_text().split()[0]
    if hashlib.sha256(archive.read_bytes()).hexdigest() != expected:
        raise ValueError("Release checksum mismatch")
    dest = base / (tag + "-" + expected[:16])
    if not dest.exists():
        with tempfile.TemporaryDirectory(dir=base) as tmp:
            with tarfile.open(archive) as tar:
                tar.extractall(tmp, filter="data")
            prepare(Path(tmp))
            Path(tmp).rename(dest)
    activate(dest)


def update(repo):
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
        raise ValueError("Enter repository as owner/name.")
    tag = run("gh", "release", "view", "--repo", repo, "--json", "tagName", "--jq", ".tagName")
    if not re.fullmatch(r"desktop-[0-9]+-[0-9]+", tag):
        raise ValueError("The latest release is not a desktop workflow build.")
    if current.exists() and current.resolve().name.startswith(tag + "-") and config.exists() and config.read_text()==repo:
        return
    with tempfile.TemporaryDirectory() as tmp:
        run("gh", "release", "download", tag, "--repo", repo, "-D", tmp, "-p", "latex-studio.tar.gz", "-p", "SHA256SUMS")
        install_bundle(Path(tmp), tag)


def timer(enabled):
    units = Path.home()/".config/systemd/user"
    units.mkdir(parents=True, exist_ok=True)
    unit = "latex-studio-update"
    if enabled:
        (units / (unit+".service")).write_text(f"""[Unit]
Description=Install the latest LaTeX Studio release
[Service]
Type=oneshot
Environment="PATH={os.environ['PATH']}"
ExecStart="{sys.executable}" "{current}/scripts/setup.py" --update
""")
        (units / (unit+".timer")).write_text("""[Unit]
Description=Check for LaTeX Studio desktop releases daily
[Timer]
OnCalendar=daily
Persistent=true
[Install]
WantedBy=timers.target
""")
        run("systemctl", "--user", "daemon-reload")
        run("systemctl", "--user", "enable", "--now", unit+".timer")
    elif (units / (unit+".timer")).exists():
        run("systemctl", "--user", "disable", "--now", unit+".timer")


def main():
    base.mkdir(parents=True, exist_ok=True)
    if "--update" in sys.argv:
        update(config.read_text())
        return
    if "--local" in sys.argv:
        prepare(root)
        activate(root)
        return
    choice = dialog("--list", "--width=540", "--height=325", "--text=Choose a desktop installation or update option.", "--column=Action",
                    "Install this local build", "Connect GitHub releases", "Check for updates now", "Disable automatic updates")
    if choice.startswith("Install"):
        prepare(root)
        timer(False)
        activate(root)
    elif choice.startswith("Connect"):
        repo = dialog("--entry", "--text=Trusted GitHub repository with the desktop workflow (owner/name)", "--entry-text="+(config.read_text() if config.exists() else ""))
        dialog("--question", "--no-markup", "--text=Install software from "+repo+" and check daily? Only connect repositories whose maintainers you trust. No projects are uploaded.")
        update(repo)
        config.write_text(repo)
        timer(True)
    elif choice.startswith("Check"):
        if not config.exists():
            raise ValueError("Connect GitHub releases first.")
        update(config.read_text())
    elif choice.startswith("Disable"):
        timer(False)
    else:
        return
    dialog("--info", "--text=Setup complete. Installed builds take effect when the local server next starts. Your projects stay on this computer.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        detail = (getattr(exc, "output", None) or str(exc))[-900:]
        if len(sys.argv)==1:
            dialog("--error", "--no-markup", "--text="+detail)
        else:
            print(detail, file=sys.stderr)
        sys.exit(1)
