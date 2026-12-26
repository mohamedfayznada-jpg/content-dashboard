#!/usr/bin/env bash
# نسخة محلية من الدورة الكاملة — تشغّل بـbash صريح.
exec bash "$(dirname "$0")/pipeline.sh" "$@"
