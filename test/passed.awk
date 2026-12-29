# node --test exits 0 with tests skipped, expected to fail, or no longer found, and a pipe drops
# its exit code, which the script therefore prints last. Here every test passes, and there are at
# least -v want=N: raise it with the tests. With -v skips=1 a test may skip itself on a machine
# that cannot run it, but not in CI.
$1 == "exit" { status = $2; next }
{ print }
$2 == "tests" { tests = $3 }
$2 == "pass" { passed = $3 }
$2 == "skipped" { skipped = $3 }
END {
  if (skips && ENVIRON["CI"] == "") passed += skipped
  if (status == "0" && passed == tests && passed >= want) exit 0
  print "want exit code 0 and " want " tests or more, all passed, none skipped"
  exit 1
}
