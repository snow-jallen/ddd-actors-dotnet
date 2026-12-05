#!/usr/bin/env bash
# retag.sh: re-point the book's tags (174 chNN-sMM + v1.0.0) at the GA history.
# Background and evidence: editorial/code-notes/tag-history.md.
#
# Every tag is re-created as an annotated tag with `git mktag`, byte-for-byte the same as its
# old tag object except the `object` line: same name, message, tagger and tagger date. The
# result is identical to the tags the third GA pass made on 2026-12-03 (verified with
# `git hash-object -t tag`; they were later overwritten by origin's stale tags).
#
# Run the stages one at a time, from anywhere:
#
#   bash editorial/code-notes/retag.sh plan     # read-only: print tag -> new commit, check it
#   bash editorial/code-notes/retag.sh apply    # back up refs/tags, then re-point LOCAL tags
#   bash editorial/code-notes/retag.sh verify   # read-only: check the local result (+ MinVer)
#   bash editorial/code-notes/retag.sh push     # DESTRUCTIVE: force-push all tags to origin
#   bash editorial/code-notes/retag.sh undo     # put LOCAL tags back from the backup
#
# Environment: SAMPLE=<path to the sample repo> (default ../../sample from this file);
# SKIP_MINVER=1 skips the dotnet MinVer check in verify.
#
# ch21-s10 is not on main by design: the book (21.10, Appendix C) puts it on branch
# upgrade/akka-1.6, one commit on top of ch21-s09. It is re-pointed to that branch's tip.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SAMPLE="${SAMPLE:-$(cd "$here/../../sample" && pwd)}"
g() { git -C "$SAMPLE" "$@"; }

# The GA history as pushed to origin on 2026-12-04. Refuse to run against anything else.
EXPECT_MAIN=a55fa7b2de3619eef9d2ffaf29923aca44170c1c
EXPECT_UPGRADE=26603b9c625a617d59fed90c86d4b573f7e3cd8b
UPGRADE_BRANCH=upgrade/akka-1.6
BACKUP=refs/backup/pre-retag/tags
# Tag bodies to keep. refs/backup/pre-ga/tags equals today's refs/tags except ch21-s10, whose
# pre-GA body carries the 2026-11-16 re-tag (made when the commit gained ClosedHierarchyTests).
BODY_SRC=refs/backup/pre-ga/tags

die() { echo "retag: $*" >&2; exit 1; }
book_tags() { g for-each-ref --format='%(refname:strip=2)' refs/tags | grep -E '^(ch[0-9]{2}-s[0-9]{2}|v1\.0\.0)$' | sort -V; }

preflight() {
  [[ "$(g rev-parse main)" == "$EXPECT_MAIN" ]] || die "main is not $EXPECT_MAIN; stop and re-check."
  [[ "$(g rev-parse "$UPGRADE_BRANCH")" == "$EXPECT_UPGRADE" ]] || die "$UPGRADE_BRANCH is not $EXPECT_UPGRADE."
  [[ "$(g rev-parse "$UPGRADE_BRANCH^")" == "$EXPECT_MAIN" ]] || die "$UPGRADE_BRANCH is not one commit on main."
  if g rev-parse -q --verify origin/main >/dev/null; then
    [[ "$(g rev-parse origin/main)" == "$EXPECT_MAIN" ]] || die "origin/main differs from main."
  fi
  [[ "$(book_tags | wc -l)" -eq 175 ]] || die "expected 175 book tags (174 ch + v1.0.0)."
}

# Prints "tag old-tag-object new-commit" for every book tag. Matching is by commit subject
# against main's first-parent history (all subjects are unique there); ch21-s10's subject is
# found only at the tip of upgrade/akka-1.6. Aborts on any missing or ambiguous match, or if
# the order of the ch tags on main differs from their book order.
declare -A SUBJ2SHA SUBJCOUNT SHA2IDX
build_map() {
  local i=0 sha subj
  while IFS=$'\t' read -r sha subj; do
    SUBJ2SHA["$subj"]=$sha; SUBJCOUNT["$subj"]=$(( ${SUBJCOUNT["$subj"]:-0} + 1 ))
    SHA2IDX[$sha]=$i; i=$((i + 1))
  done < <(g log --reverse --first-parent --format='%H%x09%s' main)
  local up_subj; up_subj="$(g log -1 --format=%s "$UPGRADE_BRANCH")"
  local t obj subj new last=-1
  MAP=()
  while read -r t; do
    obj="$(g rev-parse "refs/tags/$t")"
    subj="$(g log -1 --format=%s "refs/tags/$t^{commit}")"
    if [[ -n "${SUBJ2SHA[$subj]:-}" ]]; then
      [[ "${SUBJCOUNT[$subj]}" -eq 1 ]] || die "$t: subject '$subj' is not unique on main."
      new="${SUBJ2SHA[$subj]}"
    elif [[ "$subj" == "$up_subj" && "$t" == ch21-s10 ]]; then
      new="$(g rev-parse "$UPGRADE_BRANCH")"
    else
      die "$t: no commit with subject '$subj' on main or $UPGRADE_BRANCH."
    fi
    # The tag's own name must open its commit subject (ch tags) or name the release (v1.0.0).
    case "$t" in
      ch*) [[ "$subj" == "$t:"* || "$t" == ch21-s09 ]] || die "$t: subject '$subj' does not start with '$t:'." ;;
      v1.0.0) [[ "$subj" == "chore(main): release 1.0.0" ]] || die "v1.0.0: unexpected subject '$subj'." ;;
    esac
    if [[ "$t" == ch* && "$t" != ch21-s10 ]]; then
      (( ${SHA2IDX[$new]} > last )) || die "$t: out of order on main."
      last=${SHA2IDX[$new]}
    fi
    MAP+=("$t $obj $new")
  done < <(book_tags)
  # ch21-s09 is main's tip; ch21-s10 sits directly on it.
  [[ "${SUBJ2SHA["docs: Chapter 21 in the tag index"]}" == "$EXPECT_MAIN" ]] || die "ch21-s09's commit is not main's tip."
}

cmd_plan() {
  preflight; build_map
  local line t obj new cur moved=0
  printf '%-10s %-9s -> %-9s %s\n' TAG NOW NEW SUBJECT
  for line in "${MAP[@]}"; do
    read -r t obj new <<<"$line"
    cur="$(g rev-parse "refs/tags/$t^{commit}")"
    [[ "$cur" != "$new" ]] && moved=$((moved + 1))
    printf '%-10s %-9s -> %-9s %s\n' "$t" "${cur:0:7}" "${new:0:7}" "$(g log -1 --format=%s "$new")"
  done
  echo "$moved of ${#MAP[@]} tags would move."
}

cmd_apply() {
  preflight; build_map
  # 1. Backup (local refs only; origin keeps the old tags until `push`).
  if [[ -n "$(g for-each-ref --count=1 "$BACKUP")" ]]; then
    echo "Backup $BACKUP/* already exists; leaving it as it is."
  else
    g for-each-ref --format="create $BACKUP/%(refname:strip=2) %(objectname)" refs/tags | g update-ref --stdin
    echo "Backed up $(g for-each-ref "$BACKUP" | wc -l) tags to $BACKUP/*."
  fi
  # 2. New tag objects: the old body with only the object line replaced.
  local line t obj new src newobj tx=""
  for line in "${MAP[@]}"; do
    read -r t obj new <<<"$line"
    src="$BODY_SRC/$t"; g rev-parse -q --verify "$src" >/dev/null || src="refs/tags/$t"
    [[ "$(g cat-file -t "$src")" == tag ]] || die "$t: $src is not an annotated tag."
    [[ "$(g cat-file tag "$src" | sed -n 3p)" == "tag $t" ]] || die "$t: $src names another tag."
    newobj="$(g cat-file tag "$src" | sed "1s/^object [0-9a-f]\{40\}\$/object $new/" | g mktag)"
    [[ "$(g rev-parse "$newobj^{commit}")" == "$new" ]] || die "$t: mktag produced the wrong target."
    tx+="update refs/tags/$t $newobj $obj"$'\n'
  done
  # 3. One atomic transaction: either every tag moves or none does.
  printf '%s' "$tx" | g update-ref -m "retag onto GA history" --stdin
  echo "Re-pointed ${#MAP[@]} local tags. Next: retag.sh verify"
}

cmd_verify() {
  local fail=0 t c want
  ok() { printf '  ok    %s\n' "$*"; }
  bad() { printf '  FAIL  %s\n' "$*"; fail=1; }
  [[ "$(g rev-parse main)" == "$EXPECT_MAIN" ]] || bad "main moved"
  echo "Tags:"
  local n_main=0 n_off=0
  while read -r t; do
    c="$(g rev-parse "refs/tags/$t^{commit}")"
    [[ "$(g cat-file -t "refs/tags/$t")" == tag ]] || bad "$t is not annotated"
    if [[ "$t" == ch21-s10 ]]; then
      [[ "$c" == "$EXPECT_UPGRADE" ]] && [[ "$(g rev-parse "$c^")" == "$(g rev-parse 'ch21-s09^{commit}')" ]] \
        && ok "ch21-s10 = tip of $UPGRADE_BRANCH, parent = ch21-s09" || bad "ch21-s10 -> ${c:0:7}"
    elif g merge-base --is-ancestor "$c" main; then n_main=$((n_main + 1))
    else bad "$t (${c:0:7}) is not an ancestor of main"; n_off=$((n_off + 1)); fi
    # Message, tagger and date unchanged: everything but the object line equals the source body.
    local src="$BODY_SRC/$t"; g rev-parse -q --verify "$src" >/dev/null || src="$BACKUP/$t"
    if g rev-parse -q --verify "$src" >/dev/null; then
      cmp -s <(g cat-file tag "refs/tags/$t" | sed 1d) <(g cat-file tag "$src" | sed 1d) || bad "$t: tag body changed"
    fi
  done < <(book_tags)
  [[ $n_main -eq 174 && $n_off -eq 0 ]] && ok "174 of 174 tags (173 ch + v1.0.0) are ancestors of main" || bad "$n_main tags on main"
  [[ "$(g tag --merged main | grep -c '^ch')" -eq 173 ]] && ok "git tag --merged main lists 173 ch tags" || bad "tag --merged main"
  [[ "$(g rev-parse 'v1.0.0^{commit}')" == "$(g rev-parse main~2)" ]] && ok "v1.0.0 = main~2 (0aa829a, chore(main): release 1.0.0)" || bad "v1.0.0"
  [[ "$(g rev-parse 'ch21-s09^{commit}')" == "$EXPECT_MAIN" ]] && ok "ch21-s09 = main tip" || bad "ch21-s09"
  want="v1.0.0-2-g${EXPECT_MAIN:0:7}"
  [[ "$(g describe --tags --match 'v*' main 2>/dev/null)" == "$want" ]] && ok "git describe main = $want" || bad "git describe main"
  echo "Side branches start at their tag (Appendix C):"
  local b base
  for b in $(g for-each-ref --format='%(refname:strip=2)' refs/heads/wrong refs/heads/alt); do
    base="$(sed -E 's#^(wrong|alt)/(ch[0-9]{2}-s[0-9]{2}).*#\2#' <<<"$b")"
    [[ "$(g rev-parse "$b^")" == "$(g rev-parse "$base^{commit}")" ]] && ok "$b on $base" || bad "$b is not one commit on $base"
  done
  echo "Book listings and quoted diffs:"
  [[ "$(g diff --stat ch21-s09 ch21-s10 -- . ':!*.lock.json' | tail -1 | xargs)" == "12 files changed, 447 insertions(+), 4 deletions(-)" ]] \
    && ok "ch21-s09..ch21-s10 stat matches section 21.10" || bad "ch21-s10 --stat differs from the book"
  [[ "$(g log --format=%h ch21-s08..ch21-s09 | xargs)" == "a55fa7b 4591cf5 0aa829a 50fc3ca" ]] \
    && ok "git log ch21-s08..ch21-s09 matches section 21.9" || bad "ch21-s08..ch21-s09 log differs from the book"
  if [[ "${SKIP_MINVER:-0}" != 1 ]] && command -v dotnet >/dev/null && [[ "$(g rev-parse --is-bare-repository)" == false ]]; then
    echo "MinVer at HEAD (needs HEAD = main; creates obj/ in src/Ohmline.Node, which is git-ignored):"
    if [[ "$(g rev-parse HEAD)" == "$EXPECT_MAIN" ]]; then
      local v
      v="$(cd "$SAMPLE" && dotnet msbuild src/Ohmline.Node/Ohmline.Node.csproj -restore -nologo \
            -target:MinVer -getProperty:MinVerVersion 2>/dev/null | tail -1 | tr -d '[:space:]')"
      [[ "$v" == 1.0.1-alpha.0.2 ]] && ok "MinVerVersion = $v (book 21.9: 1.0.1-alpha.0.2)" || bad "MinVerVersion = '$v', expected 1.0.1-alpha.0.2"
    else
      echo "  skip  HEAD is not main"
    fi
  fi
  (( fail == 0 )) && echo "All checks passed." || { echo "Some checks FAILED."; return 1; }
}

cmd_push() {
  preflight
  echo "This force-pushes every local tag to origin ($(g remote get-url origin)),"
  echo "replacing the 175 stale tags there. It rewrites public history."
  local differ
  differ="$( { diff <(g ls-remote --tags origin | grep -v '\^{}$' | awk '{print $2, $1}' | sort) \
                  <(g for-each-ref --format='%(refname) %(objectname)' refs/tags | sort) || true; } \
             | { grep -c '^>' || true; } )"
  echo "Tags that differ from origin: $differ"
  SKIP_MINVER=1 cmd_verify >/dev/null || die "verify fails; not pushing."
  read -r -p "Type 'force-push tags' to continue: " answer
  [[ "$answer" == "force-push tags" ]] || die "not confirmed."
  # ---------------------------------------------------------------- DESTRUCTIVE STEP
  g push --atomic --force origin 'refs/tags/*'
  # ----------------------------------------------------------------------------------
  if diff -q <(g ls-remote --tags origin | grep -v '\^{}$' | awk '{print $2, $1}' | sort) \
             <(g for-each-ref --format='%(refname) %(objectname)' refs/tags | sort) >/dev/null; then
    echo "origin's tags now equal the local tags."
  else
    die "origin's tags still differ from the local tags; check git ls-remote --tags origin."
  fi
}

cmd_undo() {
  [[ -n "$(g for-each-ref --count=1 "$BACKUP")" ]] || die "no backup at $BACKUP/*."
  g for-each-ref --format="update refs/tags/%(refname:strip=4) %(objectname)" "$BACKUP" \
    | g update-ref -m "undo retag" --stdin
  echo "Local tags restored from $BACKUP/*. If you already pushed, run: git -C \"$SAMPLE\" push --atomic --force origin 'refs/tags/*'"
}

case "${1:-plan}" in
  plan) cmd_plan ;;
  apply) cmd_apply ;;
  verify) cmd_verify ;;
  push) cmd_push ;;
  undo) cmd_undo ;;
  *) die "usage: $0 plan|apply|verify|push|undo" ;;
esac
