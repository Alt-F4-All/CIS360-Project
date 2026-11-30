#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"

# Compile the restored terminal program separately from the running website.
mkdir -p build/classes
javac --release 17 -cp 'lib/*' -d build/classes src/*.java

printf '%s\n' 'Java source compiled successfully into build/classes.'
printf '%s\n' 'To run the original terminal program from this folder:'
printf '%s\n' "java -cp 'build/classes:lib/*' Main"
