#!/usr/bin/env bash
set -euo pipefail

# Usage: ./scripts/release.sh [patch|minor|major]
# Default: patch
#
# Bumps the version in src/config.ts and builds dist/ and dist-debug/.
# Nothing is committed or tagged: if a build fails, config.ts is put back as it
# was; if it succeeds, the commands that publish the version are printed.

BUMP="${1:-patch}"
CONFIG="src/config.ts"

cd "$(dirname "$0")/.."

# Extract current semver from config.ts
CURRENT=$(sed -n "s/.*version: 'v\([0-9]*\.[0-9]*\.[0-9]*\).*/\1/p" "$CONFIG")
if [ -z "$CURRENT" ]; then
  echo "Error: could not read version from $CONFIG" >&2
  exit 1
fi

IFS='.' read -r MAJOR MINOR PATCH <<< "$CURRENT"

case "$BUMP" in
  major) MAJOR=$((MAJOR + 1)); MINOR=0; PATCH=0 ;;
  minor) MINOR=$((MINOR + 1)); PATCH=0 ;;
  patch) PATCH=$((PATCH + 1)) ;;
  *) echo "Usage: $0 [patch|minor|major]" >&2; exit 1 ;;
esac

NEW_TAG="v${MAJOR}.${MINOR}.${PATCH}"

if git rev-parse -q --verify "refs/tags/${NEW_TAG}" >/dev/null; then
  echo "Error: tag ${NEW_TAG} already exists" >&2
  exit 1
fi

echo "Bumping version: v${CURRENT} -> ${NEW_TAG}"

# Keep the original so a failed build leaves no trace
BACKUP=$(mktemp)
cp "$CONFIG" "$BACKUP"
restore() {
  cp "$BACKUP" "$CONFIG"
  rm -f "$BACKUP"
  echo "Build failed: $CONFIG restored to v${CURRENT}" >&2
}
trap restore ERR

# Written through a temporary file: `sed -i` takes different arguments on macOS and Linux
sed "s/version: 'v[^']*'/version: '${NEW_TAG}'/" "$BACKUP" > "$CONFIG"

echo "Building production..."
npm run build

echo "Building debug..."
npm run build:debug

trap - ERR
rm -f "$BACKUP"

echo ""
echo "Release ${NEW_TAG} built successfully."
echo "  Production: dist/"
echo "  Debug:      dist-debug/"
echo ""
echo "To publish it, commit the version bump and tag that commit:"
echo "  git commit -m \"${NEW_TAG}\" ${CONFIG}"
echo "  git tag ${NEW_TAG}"
