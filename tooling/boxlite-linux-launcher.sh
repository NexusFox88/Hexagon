#!/bin/bash
# Linux distribution bootstrap. Third-party binaries are installed privately on first use.
set -euo pipefail
umask 077
here=$(cd -- "$(dirname -- "$0")" && pwd -P)
if [[ "$(uname -s)-$(uname -m)" != Linux-x86_64 ]]; then
  echo "This installer requires x86_64 Linux." >&2; exit 1
fi
if (( EUID == 0 )); then echo 'Run as a regular user in a private directory.' >&2; exit 1; fi
if [[ ! -O "$here" || -n $(find "$here" -maxdepth 0 -perm /022 -print) ]]; then
  echo 'Extract the archive into a directory owned by you and writable only by you.' >&2; exit 1
fi
cd "$here"
if [[ -x current/hexagon ]]; then exec current/hexagon "$@"; fi
if [[ ! -r /dev/kvm || ! -w /dev/kvm ]]; then
  echo 'Your user needs read and write access to /dev/kvm. Check hardware virtualization and your kvm group.' >&2; exit 1
fi
for cmd in bash curl tar xz sha256sum sha512sum flock bwrap; do
  command -v "$cmd" >/dev/null || { echo "Install $cmd before starting Hexagon (bwrap is provided by bubblewrap)." >&2; exit 1; }
done
if ! bwrap --unshare-user --ro-bind / / -- /usr/bin/true; then
  echo 'User namespaces are unavailable. Check your distribution policy for Bubblewrap.' >&2; exit 1
fi
if (( $(df -Pk . | awk 'END {print $4}') < 4194304 )); then echo 'Free at least 4 GiB for setup.' >&2; exit 1; fi
(
  flock -n 9 || { echo 'Setup is already running in this folder.' >&2; exit 1; }
  [[ ! -x current/hexagon ]] || exit 0
  [[ ! -e current && ! -L current ]] || { echo 'Use a fresh extraction directory.' >&2; exit 1; }
  sha256sum --check --quiet files.sha256
  mkdir -p .downloads
  scratch=$(mktemp -d "$here/.stage.XXXXXXXX")
  trap 'rm -r -- "$scratch"' EXIT
  fetch() {
    local name=$1 url=$2 digest=$3 algo=$4
    local file="$here/.downloads/$name"
    if ! echo "$digest  $file" | "$algo" --check --status 2>/dev/null; then
      echo "Downloading $name"
      curl --proto '=https' --proto-redir '=https' --fail --location --retry 3 --retry-delay 2 --connect-timeout 15 \
        --max-time 300 --continue-at - --output "$file.part" "$url"
      if ! echo "$digest  $file.part" | "$algo" --check --status; then
        rm -- "$file.part"
        echo "Checksum failed for $name. Retry from a trusted network." >&2; return 1
      fi
      mv -- "$file.part" "$file"
    fi
  }
  echo 'Installing Node, PostgreSQL, BoxLite and the Pi guest. The first launch downloads several hundred MB.'
  fetch node.tar.xz https://nodejs.org/dist/v24.8.0/node-v24.8.0-linux-x64.tar.xz \
    2598641d188b41793930917f1a99a81c9615856b4205d408a44ab676c1acbb3d sha256sum
  fetch postgres.tgz https://registry.npmjs.org/@embedded-postgres/linux-x64/-/linux-x64-17.10.0-beta.17.tgz \
    854e128276b5f62c433ff9773ffce41e143d074243577f6a03ded1373e7941c9e07918c50b9ff51b7e8b663383549f3891524751340c9a5cbb9f358ef23b3c92 sha512sum
  mkdir "$scratch/node" "$scratch/database"
  tar -xJf .downloads/node.tar.xz -C "$scratch/node" --strip-components=1
  tar -xzf .downloads/postgres.tgz -C "$scratch/database" --strip-components=1
  export PATH="$scratch/node/bin:/usr/bin:/bin:/usr/sbin:/sbin"
  if [[ -f "$scratch/database/native/pg-symlinks.json" ]]; then
    (cd "$scratch/database"; node scripts/hydrate-symlinks.js)
  fi
  cp -R payload "$scratch/app"
  cd "$scratch/app"
  mkdir bin
  cp "$scratch/node/bin/node" bin/node
  mv "$scratch/database/native" postgres
  export npm_config_registry=https://registry.npmjs.org npm_config_replace_registry_host=always
  export npm_config_cache="$here/.downloads/npm" npm_config_userconfig=/dev/null
  npm ci --omit=dev --ignore-scripts --prefer-offline --no-audit --no-fund
  echo 'Preparing the pinned Linux guest image.'
  HEXAGON_IMAGE_BUILD_DIR="$scratch/build" node tooling/boxlite-image.mjs "$scratch/app/guest"
  node --input-type=module -e "import fs from 'node:fs';fs.writeFileSync('components.json',JSON.stringify({machine:'linux-x64',guest:JSON.parse(fs.readFileSync('guest/index.json'))}))"
  bin/node --version
  postgres/bin/postgres --version
  cd "$here"
  mv -T "$scratch/app" current
) 9>.install.lock
exec current/hexagon "$@"
