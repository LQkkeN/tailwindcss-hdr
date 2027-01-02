#!/usr/bin/env bash
# What npm's scripts cannot hold: a pipe that is red when its first command fails.
set -euo pipefail

# Each comment that switches a check off stands in exceptions.txt too, where a reviewer sees it. Of
# its own ESLint asks the reason. knip passes over an export under a comment with one of the names.
switches='(node[:]coverage|prettier[-]ignore|Stryker +disable|# *shellcheck +[a-z-]+=).*|(//|\*)(.*[^[:alnum:]])?@(alias|beta|public).*'
{ git grep --untracked -IoE "$switches" -- ':!exceptions.txt' ':!*.md' || [ $? = 1 ]; } | LC_ALL=C sort | diff exceptions.txt - || {
  echo 'an exception is new, changed or gone: look at it, then bring exceptions.txt in line'
  exit 1
}
# Every shell script, by its ending or its first line, as a git hook has only that. One in another
# language has a linter of its own.
git grep --untracked -Ilz '' | xargs -0 awk '
  FNR > 1 { nextfile }
  /^#!.*[\/ ](ba|da|k)?sh( |$)/ || FILENAME ~ /[.]sh$/ { print FILENAME; next }
  /^#! *\// && FILENAME !~ /[.]([cm]?[jt]s|[jt]sx)$/ {
    print FILENAME ": no tool reads it, so give its language a linter here" > "/dev/stderr"
    found = 1
  }
  END { exit found }' | tr '\n' '\0' | xargs -0 -r shellcheck
# Without ShellCheck, which ran above, actionlint would skip the scripts in a workflow's steps.
{ git grep --untracked -lz '' -- ':/.github/workflows/*.y*ml' || [ $? = 1 ]; } | xargs -0 -r actionlint
