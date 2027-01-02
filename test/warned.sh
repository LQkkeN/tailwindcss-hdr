#!/bin/sh
# warned.sh <command>: runs it, and is red too when it warns of a setting it does not know, or Stryker
# of a file that is gone.
{
  "$@" 2>&1
  printf '\nexit %s\n' "$?"
} | awk '
  /^exit [0-9]+$/ { ran = ($2 == 0); next }
  { print }
  /Ignored unknown option|npm warn (Unknown project|invalid) config|Unknown stryker config|did not result in any files/ { warned = warned "\n" $0 }
  END {
    if (warned != "") print "red for its warning:" warned
    exit warned != "" || !ran
  }'
