# LaTeX Studio

[![Desktop build](https://github.com/PranavTJ-05/latex-studio/actions/workflows/desktop.yml/badge.svg)](https://github.com/PranavTJ-05/latex-studio/actions/workflows/desktop.yml) · [Download the latest release](https://github.com/PranavTJ-05/latex-studio/releases/latest)

A local LaTeX editor for Ubuntu with a live PDF preview, project history and an MCP server for Codex and Claude Code. Source files and compiled PDFs stay on your computer.

![Light editor and PDF preview](artifacts/classic-light.png)

## Install a desktop release

Install Node.js 24.10 or later with npm, Python 3.12+, Docker, Zenity and Chrome or Chromium. Start Docker and make sure your user can run it. Download both **latex-studio.tar.gz** and **SHA256SUMS** from the same release. Run these commands in the download directory.

```sh
sha256sum -c SHA256SUMS
mkdir -p "$HOME/Applications/latex-studio"
tar -xzf latex-studio.tar.gz -C "$HOME/Applications/latex-studio"
cd "$HOME/Applications/latex-studio"
python3 scripts/setup.py --local
npm run open
```

The first installation downloads the compiler images and npm dependencies. Allow at least 15 GB of free disk space. For automatic updates, open **LaTeX Studio Setup**, choose **Connect GitHub releases** and enter `PranavTJ-05/latex-studio`. This requires an authenticated GitHub CLI. See [desktop installation and GitHub releases](#desktop-installation-and-github-releases) below.

## Using the editor

Open [LaTeX Studio](http://127.0.0.1:4387) or launch **LaTeX Studio** from the desktop application menu. The installed launcher and MCP server both start the local service on demand.

Use the **sun or moon** in the editor or dashboard to switch between light and dark themes. The choice persists across all projects in this browser. Under **File → Settings → Appearance**, choose Classic or Compact layout independently of theme. The source editor follows the theme by default. Choose textmate or midnight to keep a specific editor palette. PDF preview inversion remains independent and never affects exported files.

## Writing and exporting

- Select the Studio logo in the header to create a project, import an Overleaf source ZIP, or manage folders, favorites, copies and archives. The starter resume contains fictional examples. Replace them with your own details.
- In the Files panel, use **New file** or **Upload file**. Paths such as `sections/skills.tex` create nested folders. A folder's menu creates a file inside it. Use the file menu to duplicate a resume, rename or move files, or set the main document. Changing tabs lets you edit inputs while keeping the same compilation root.
- Use **File → Settings → Compiler** to choose the main file, engine, TeX Live version and auto compile. The Recompile dropdown also offers auto compile, draft mode and error handling. Each root can use a different engine. Paths in LaTeX should be relative to the project directory. Use the correct spelling `\usepackage{graphicx}` in the preamble. Load local fonts with XeLaTeX or LuaLaTeX and fontspec.
- **Ctrl+Enter** compiles. **Ctrl+S** saves immediately. The editor also saves automatically. **Ctrl+F** searches the current file. Use **Search project** for all files. Open the history clock to compare saved versions and restore an earlier one.
- Use the arrow between panes to find a line in the PDF. Double-click rendered text to find its source. SyncTeX works best on visible text in the most recent successful build. Check **Logs** for warnings and errors. A failed compile keeps the previous preview.
- **Download** compiles pending changes if needed, then saves to `~/Downloads/Resume`. Existing filenames receive numbered suffixes. The project title menu exports source ZIP, DOCX, Markdown and HTML. Pandoc conversions are best effort and can lose layout, custom macros and some graphics. Source ZIPs include assets and omit build caches, history and editor settings.

Double-click the name of a source file in the file tree to rename it. Enter only the name. The underlying file still uses the TeX extension. A main document displayed as **Backend_Resume** saves as **Backend_Resume.pdf**. To switch resumes use the file’s three-dot menu and **Set as main**. Renaming files does not rewrite references in other source files.

The **Software_resume** template creates four synthetic variants for exploring the workspace. In Visual mode, headings and simple emphasis render inline outside the line being edited. Unsupported commands stay in the source. Review threads, replies and chat are saved locally, with updates visible across tabs on this machine. Sharing links only work on this computer. No remote accounts, invitations, external file sync, billing, direct submission or hosted AI service is configured. The AI panel copies a prompt you can send through a connected MCP client.

## MCP

The local stdio server is named `latex-studio`. Restart existing Claude Code or Codex sessions to discover new tools. For another client, configure the absolute paths returned by `command -v node` and `realpath mcp.ts` as the command and sole argument. New installations can register with:

```sh
codex mcp add latex-studio -- "$(command -v node)" "$PWD/mcp.ts"
claude mcp add --scope user --transport stdio latex-studio -- "$(command -v node)" "$PWD/mcp.ts"
```

In an existing installation, restart the client and check the registration with `codex mcp get latex-studio` or `claude mcp get latex-studio`. In the editor, open **Integrations → Connection guide** for a project-specific prompt. Ask the client to use `list_projects` and `list_files` first. Paths returned by MCP include the extension.

A typical request is “Use latex-studio to duplicate main.tex as backend.tex, tailor the summary using only my existing experience, compile backend.tex and export its PDF.”

Use list_projects → list_files → read_file. Pass the current file revision to edit_file or write_file. New paths use revision 0. edit_file replaces one exact, unique substring. Reread after a revision conflict. Use search_project, get_history and restore_revision to inspect and recover edits. compile_project and export_pdf accept an optional root and engine. Use the same values for both operations. get_compile_logs returns the build log. rename_file takes id, path, rev and to. export_document takes id, optional root, and format (docx, md, html).

### Project and file management

The local server advertises 25 tools. Start with a request like “Use latex-studio to duplicate my resume project. In the copy, create a backend variant, set it as main, compile it and export the PDF. Keep the original unchanged.”

- Use `get_project` with an ID from `list_projects`. Pass its current `updated` value as `expectedUpdated` for project changes. Reread it after any source or metadata edit.
- `update_project` changes the name, folder, favorite flag, main document (`root`) or compiler (`engine`). `duplicate_project` copies the current project files and compiler settings without sharing revision history.
- `archive_project` and `restore_project` are reversible. Permanent `delete_project` requires the archived project's exact `confirmName` and latest update stamp. It removes revisions, discussions and build artifacts. PDFs already saved in Downloads are unaffected.
- `create_file` creates UTF-8 files including nested paths. `copy_file`, `rename_file` and `delete_file` require the current source revision. The main file cannot be deleted until you select a new root. To recover a deleted file, use `get_history` with its former path, then `restore_revision` with `rev: 0` and a saved `sourceRev`. `edit_file` optionally accepts `replaceAll: true` for repeated literal matches. Project search accepts `regex`, `whole` and `matchCase`.
- `export_file` downloads one file or binary asset. `export_zip` downloads the whole source tree. These use the same destination and filename collision handling as the editor.

The automated tests use temporary databases. For a live check of the registered Codex command run `STUDIO_TEST_REGISTERED=1 node --test tests/crud.ts`. This creates two uniquely named temporary projects in the active workspace, exercises the project and file lifecycle, and removes those two projects. It skips downloads in live mode.

Only enable the connector for trusted clients. It can read and edit **all** projects in this local workspace. Project content supplied to an AI client may be sent to its provider. There is no hosted Overleaf sync or account system.

## Setup and maintenance

Use Node.js 24.10+ and Docker with the Linux daemon running. On a fresh installation:

```sh
npm ci
docker pull texlive/texlive:latest
docker pull texlive/texlive:TL2025-historic
docker pull pandoc/core:latest
npm run build
npm run open
```

For foreground operation, run `npm start` with the port free. Restart the server after backend changes. Rebuild the frontend after source changes. The launcher log is in `~/.local/share/latex-studio/server.log`. Back up the entire `~/.local/share/latex-studio` directory with the service stopped. SQLite stores source files, binary assets, revision history, settings and the last build per root. History accumulates locally. Node 24 may print an experimental SQLite warning.

The server binds to 127.0.0.1. It assumes a trusted local computer. Do not expose its unauthenticated API through a proxy. The compiler runs TeX Live 2025 or 2026 using latexmk, without host mounts or networking. Source files are streamed to a temporary container and discarded after each build. Shell escape and project latexmk configuration are disabled. Packages requiring external programs, remote resources or custom build scripts may require adaptation. A build is limited to 120 seconds, two CPUs and 1536 MiB memory. The request limit is 75 MB including base64 encoding. ZIP imports allow up to 100 MB unpacked and 3000 entries.

Override STUDIO_PORT, STUDIO_HOME, STUDIO_DOWNLOADS or TEX_IMAGE as needed. Use the same environment in the server and MCP client. Run `npm test` with Chrome and Docker installed. The tests use a temporary database and download folder.

## Desktop installation and GitHub releases

On Ubuntu, install Node.js 24.10 or newer, Docker, Python 3.12+, Zenity and Chrome or Chromium. The desktop launcher opens a standalone browser app window. The fallback is your default browser.

1. Run `npm run setup` and choose **Install this local build**. For terminal-only installation use `python3 scripts/setup.py --local`. Open **LaTeX Studio** from the Applications menu. The second launcher, **LaTeX Studio Setup**, manages updates.
2. To distribute updates, put this application source, including `.github/workflows/desktop.yml` and the npm lockfile, in a trusted GitHub repository. GitHub Actions tests pull requests. A successful push to main publishes a release containing the runtime bundle and SHA-256 checksum. GitHub Actions must be enabled and permitted to create releases. The workflow never needs your resume database.
3. Sign in to GitHub CLI on the desktop with release read access. Open the setup wizard, select **Connect GitHub releases**, enter `owner/repository` and confirm. The updater installs the latest workflow build, checks the checksum and activates a new local version. Use **Check for updates now** for a manual check. Daily updates use a systemd user timer. Check it with `systemctl --user status latex-studio-update.timer`. Use **Disable automatic updates** in the wizard to stop it.
4. Save work before restarting a running server. Updates leave the existing process running until its next restart. Signing out and back in, then launching the app, starts the installed build. If using MCP with releases, use the stable path `~/.local/share/latex-studio-app/current/mcp.ts` expanded to an absolute path.

Only trust a repository whose maintainers you authorize to run software locally. The checksum checks file integrity within a release. It does not authenticate the publisher. Application releases and source-project sync are separate. The updater does not send projects to GitHub.

For a local release run `npm run build && npm test && npm run package`. For desktop screenshots start the service on port 4390 with STUDIO_SAMPLE=1 and an empty temporary STUDIO_HOME. Then run `node scripts/capture.mjs`. The screenshots in artifacts use synthetic data.
