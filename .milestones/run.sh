#!/usr/bin/env bash
# Apply, verify and commit one Momento milestone.
#
#   bash .milestones/run.sh <milestone number>
#
# What it does, stopping at the first failure:
#   1. Checks you are at the repo root, the milestone exists, the previous
#      milestone is tagged and this one is not.
#   2. Copies .milestones/N/files/ over the working tree and removes any files
#      listed in .milestones/N/deleted.txt.
#   3. Runs npm ci, lint, typecheck, tests and build, and from milestone 7 the
#      .NET server tests (dotnet test).
#   4. Commits with .milestones/N/COMMIT_MSG and tags the commit milestone-N.
#
# It never pushes. Push yourself when you are happy: git push --follow-tags
#
# If a check fails, fix the problem (or ask for a fix), then run the same
# command again: it resumes without the clean-tree check.

set -euo pipefail

say()  { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

N="${1:-}"
[[ "$N" =~ ^[0-9]+$ ]] || fail "Usage: bash .milestones/run.sh <milestone number>"

MS=".milestones/$N"
PAYLOAD="$MS/files"
MARKER=".milestones/.applying-$N"
TAG="milestone-$N"

# 1. Preconditions ----------------------------------------------------------
command -v git >/dev/null || fail "git is not installed."
command -v npm >/dev/null || fail "npm is not installed (Node.js 22.12 or newer is needed)."

TOP="$(git rev-parse --show-toplevel 2>/dev/null)" || fail "Not inside a git repository."
[[ "$(cd "$TOP" && pwd -P)" == "$(pwd -P)" ]] || fail "Run this from the repo root: $TOP"

[[ -d "$PAYLOAD" ]]       || fail "$PAYLOAD not found."
[[ -f "$MS/COMMIT_MSG" ]] || fail "$MS/COMMIT_MSG not found."

git config user.name  >/dev/null || fail "Set your git name first:  git config user.name \"Your Name\""
git config user.email >/dev/null || fail "Set your git email first: git config user.email you@example.com"

if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
  fail "$TAG is already committed and tagged. Nothing to do."
fi

if (( N > 0 )); then
  PREV="milestone-$((N - 1))"
  git rev-parse -q --verify "refs/tags/$PREV" >/dev/null \
    || fail "$PREV is not committed yet. Run: bash .milestones/run.sh $((N - 1))"
fi

if [[ -f "$MARKER" ]]; then
  say "Resuming milestone $N (skipping the clean-tree check)"
else
  DIRTY="$(git status --porcelain -- . ':(exclude).milestones')"
  [[ -z "$DIRTY" ]] || fail "Working tree has uncommitted changes outside .milestones:
$DIRTY
Commit or stash them first."
fi

# 2. Apply the milestone ------------------------------------------------------
say "Applying milestone $N"
touch "$MARKER"
cp -R "$PAYLOAD/." .

if [[ -f "$MS/deleted.txt" ]]; then
  while IFS= read -r path || [[ -n "$path" ]]; do
    path="${path%$'\r'}"
    [[ -z "$path" || "$path" == \#* ]] && continue
    if [[ -e "$path" ]]; then
      git rm -q -r --cached --ignore-unmatch -- "$path" >/dev/null 2>&1 || true
      rm -rf -- "$path"
      echo "  removed $path"
    fi
  done < "$MS/deleted.txt"
fi

# 3. Verify ---------------------------------------------------------------------
say "Installing dependencies (npm ci)"
npm ci --no-audit --no-fund

say "Lint";       npm run lint
say "Typecheck";  npm run typecheck
say "Tests";      npm test
say "Build";      npm run build

if [[ -f server/Momento.slnx ]]; then
  command -v dotnet >/dev/null || fail "The .NET 10 SDK is needed from milestone 7 (server/). Install it from https://dotnet.microsoft.com/download"
  say "Server tests (dotnet test)"
  dotnet test server/Momento.slnx --nologo
fi

# 4. Commit and tag -----------------------------------------------------------
say "Committing"
git add -A -- . ':(exclude).milestones'
git add -- .milestones/run.sh "$MS/COMMIT_MSG"
for f in NOTES.md CHANGES.md deleted.txt; do
  [[ -f "$MS/$f" ]] && git add -- "$MS/$f"
done

git commit -q -F "$MS/COMMIT_MSG"
git tag -a "$TAG" -m "Milestone $N"
rm -f "$MARKER"

say "Milestone $N committed and tagged as $TAG"
git log --oneline -1
echo
echo "Next: review, then push when ready:  git push --follow-tags"
