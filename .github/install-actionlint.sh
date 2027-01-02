#!/bin/sh
# Puts actionlint, which GitHub's runners lack, on the PATH of the job's later steps.
set -eu

cd "$RUNNER_TEMP"
releases=https://github.com/rhysd/actionlint/releases/download
curl -fsSL --retry 3 --retry-all-errors -o actionlint.tgz \
  "$releases/v1.7.12/actionlint_1.7.12_linux_amd64.tar.gz"
echo "8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8  actionlint.tgz" | sha256sum -c
tar -xzf actionlint.tgz actionlint
echo "$RUNNER_TEMP" >>"$GITHUB_PATH"
