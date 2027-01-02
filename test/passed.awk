# node --test exits 0 with tests skipped, expected to fail, or no longer found. Here every test
# passes, and there are -v want=N, or up to a tenth more: raise it with the tests. A test that
# returns early, or loops over nothing, passes too, so every line of the tests has to run.
# Node alone counts a failed hook of a `describe`, in the exit status that stands last.
# Without the colours that FORCE_COLOR asks for.
{ print; gsub(/\033\[[0-9;]*m/, "") }
$2 == "tests" && NF == 3 { tests = $3 }
$2 == "pass" { passed = $3 }
# With -v skips=1 a test may skip itself on a machine that cannot run it, but not in CI.
$2 == "skipped" && skips && ENVIRON["CI"] == "" { passed += $3 }
/[.](test|spec)[.][a-z]+ +[|]/ { measured = 1 }
# The lines that did not run stand last: 100.00 is rounded.
/[.][a-z]+ +[|].*[|].*[|].*[|].*[0-9]/ { unrun = 1 }
$2 " " $3 == "all files" { ran = $5 }
$1 == "exit" { status = $2 }
END {
  want += 0
  counted = want > 0 && passed == tests && passed >= want && passed * 10 < want * 11 + 10
  if (counted && measured && !unrun && ran == 100 && status == "0") exit 0
  print "want " want " tests or up to a tenth more, all passed, none skipped, every line of them run, and exit 0"
  exit 1
}
