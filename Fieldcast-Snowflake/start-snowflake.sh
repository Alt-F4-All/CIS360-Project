#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
exec java -cp 'Fieldcast.jar:lib/*' FieldcastServer --snowflake
