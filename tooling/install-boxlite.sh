#!/bin/bash
# Hexagon user installation. Release builds substitute the two pins below.
set -euo pipefail
umask 077
pinned_digest=''
pinned_tag=''
fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $HOME == /* && $HOME != / && -O $HOME ]] || fail 'Use your own home directory.'
(( EUID != 0 )) || fail 'Run Hexagon as a regular user.'
[[ $(uname -s)-$(uname -m) == Linux-x86_64 ]] || fail 'This package requires x86_64 Linux.'
for program in tar sha256sum flock mktemp find; do
  command -v "$program" >/dev/null || fail "Install $program before proceeding."
done
base="$HOME/.local/share/hexagon-boxlite"
cmd="$HOME/.local/bin/hexagon"
data="$HOME/.hexagon/boxlite"
[[ -z ${HEXAGON_DATA_DIR:-} || $HEXAGON_DATA_DIR == "$data" ]] || fail 'This installation manages the default workspace. Unset HEXAGON_DATA_DIR or use an extracted bundle for custom workspaces.'
for dir in "$HOME/.local" "$HOME/.local/share" "$HOME/.local/bin" "$base"; do
  [[ -d $dir ]] || mkdir -- "$dir"
  unsafe=$(find "$dir" -maxdepth 0 \( -perm -020 -o -perm -002 \) -print)
  [[ ! -L $dir && -O $dir && -z $unsafe ]] || fail "Use a private, user-owned directory at $dir."
done
[[ ! -L "$base/.lock" ]] || fail 'Invalid installation lock.'
exec 9>"$base/.lock"
flock -n 9 || fail 'Another Hexagon command is active. Wait for it to finish.'
state="$base/versions"
is_hash() { [[ $1 =~ ^[a-f0-9]{64}$ ]]; }
managed() {
  is_hash "$1" && [[ -d "$base/$1" && ! -L "$base/$1" && -O "$base/$1" && -x "$base/$1/hexagon" && -f "$base/$1/.hexagon-install" && $(<"$base/$1/.hexagon-install") == "$1" ]]
}
current=''
previous=''
if [[ -e $state || -L $state ]]; then
  [[ -f $state && ! -L $state && -O $state ]] || fail 'Invalid installation metadata.'
  read -r current previous < "$state"
  managed "$current" || fail 'Check the installed version before proceeding.'
  [[ -z $previous ]] || managed "$previous" || fail 'Check the previous version before proceeding.'
fi
installed=false
if [[ -e $cmd || -L $cmd ]]; then
  [[ -f $cmd && ! -L $cmd && -O $cmd && -f $base/manager && ! -L $base/manager && $cmd -ef $base/manager ]] ||
    fail "Another command already exists at $cmd. Nothing was replaced."
  installed=true
fi
if [[ $installed == true && $0 -ef $cmd ]]; then
  op=${1:-start-console}
  case "$op" in
    upgrade|rollback|uninstall) shift ;;
    *)
      [[ -n $current ]] || fail 'No version selected.'
      # The launched daemon must not inherit the installer lock.
      "$base/$current/hexagon" "$@" 9>&-
      exit $?
      ;;
  esac
else
  op=install
  [[ ${1:-} != install ]] || shift
fi
if [[ -n $current ]]; then
  status=$("$base/$current/hexagon" status 9>&-) || fail 'Could not establish service state.'
  [[ $status == 'Local service is stopped.' ]] || fail 'Run hexagon stop and try again.'
fi
if [[ $op == uninstall ]]; then
  [[ $# == 0 && -n $current ]] || fail 'Usage: hexagon uninstall'
  for partial in "$base"/.archive-*.part; do
    hash=${partial##*/.archive-}
    if is_hash "${hash%.part}" && [[ -f $partial && ! -L $partial ]]; then rm -f -- "$partial"; fi
  done
  for dir in "$base"/*; do
    digest=${dir##*/}
    if managed "$digest"; then rm -rf -- "$dir"; fi
  done
  rm -f -- "$state" "$cmd" "$base/manager"
  printf 'Removed managed binaries. Your workspace remains at %s\n' "$data"
  exit 0
fi
scratch=$(mktemp -d "$base/.stage.XXXXXXXX")
cleanup() { rm -rf -- "$scratch"; }
trap cleanup EXIT
if [[ $op == rollback ]]; then
  [[ $# == 0 && -n $previous ]] || fail 'No prior version to restore.'
  next=$previous
  printf '%s\n' 'Switching binaries only. The workspace database will not be rolled back.'
else
  if [[ $# == 2 ]]; then
    archive=$1
    next=$2
  elif [[ $# == 0 && $op == install ]] && is_hash "$pinned_digest"; then
    next=$pinned_digest
    file=hexagon-boxlite-linux-x64.tar.gz
    archive="$(dirname -- "$0")/$file"
    if [[ ! -f $archive ]]; then
      [[ $pinned_tag =~ ^v[0-9][0-9A-Za-z.-]+$ ]] || fail "Place $file beside this installer."
      echo 'Downloading the release archive.'
      archive="$base/.archive-$next.part"
      [[ ! -L $archive ]] || fail 'Invalid download path.'
      url="https://github.com/NexusFox88/Hexagon/releases/download/$pinned_tag/$file"
      actual=''
      if [[ -f $archive ]]; then actual=$(sha256sum < "$archive"); fi
      if [[ ${actual%% *} != "$next" ]]; then
        curl -q --proto '=https' --proto-redir '=https' -fsSL --retry 3 --max-time 300 \
          --continue-at - --output "$archive" "$url" || {
          code=$?
          if [[ $code == 33 || $code == 22 ]]; then rm -f -- "$archive"; fi
          fail 'Download interrupted. Run the same installer again to resume.'
        }
      fi
    fi
  else
    fail 'Supply the trusted release archive path and its SHA-256 digest.'
  fi
  is_hash "$next" && [[ -f $archive ]] || fail 'Expected an archive and a lowercase SHA-256 digest.'
  cp -- "$archive" "$scratch/checked.tar.gz"
  actual=$(sha256sum < "$scratch/checked.tar.gz")
  if [[ $archive == "$base/.archive-$next.part" ]]; then rm -f -- "$archive"; fi
  [[ ${actual%% *} == "$next" ]] || fail 'Archive checksum mismatch. The installed version is unchanged.'
  if ! managed "$next"; then
    [[ ! -e $base/$next && ! -L $base/$next ]] || fail 'Unrecognized version directory. Nothing was replaced.'
    echo 'Verified the archive. Preparing the private runtime.'
    mkdir "$scratch/app"
    tar --no-same-owner --no-same-permissions -xzf "$scratch/checked.tar.gz" -C "$scratch/app"
    [[ -f "$scratch/app/hexagon" && -x "$scratch/app/hexagon" && ! -L "$scratch/app/hexagon" ]] || fail 'Bad release layout.'
    # This is a fresh scratch tree. All downloaded components remain private.
    "$scratch/app/hexagon" doctor 9>&-
    printf '%s\n' "$next" > "$scratch/app/.hexagon-install"
    mv "$scratch/app" "$base/$next"
  else
    "$base/$next/hexagon" doctor 9>&-
  fi
fi
if [[ $op == rollback ]]; then "$base/$next/hexagon" doctor 9>&-; fi
if [[ $installed == false ]]; then
  [[ ! -L $base/manager && ! -e $base/manager ]] || fail 'Check the installation manager before proceeding.'
  cp -- "$0" "$base/manager"
  chmod 700 "$base/manager"
  ln "$base/manager" "$cmd"
fi
if [[ $current != "$next" ]]; then
  printf '%s %s\n' "$next" "$current" > "$scratch/versions"
  mv -f -- "$scratch/versions" "$state"
fi
printf 'Hexagon is ready. Run %s to open the Console.\n' "$cmd"
