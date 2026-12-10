#!/usr/bin/env bash
set -u

missing=0
for name in \
  UPCZ_KEYSTORE_B64 \
  UPCZ_KEYSTORE_PASSWORD \
  UPCZ_KEY_ALIAS \
  UPCZ_KEY_PASSWORD \
  UPCZ_API_URL \
  UPCZ_PRIVACY_URL \
  UPCZ_VERSION_CODE; do
  if [ -z "${!name:-}" ]; then
    echo "::error::${name} is not set. See mobile/RELEASE.md."
    missing=1
  fi
done

if [ -n "${UPCZ_VERSION_CODE:-}" ] && ! [[ "${UPCZ_VERSION_CODE}" =~ ^[1-9][0-9]*$ ]]; then
  echo "::error::UPCZ_VERSION_CODE must be a positive integer. See mobile/RELEASE.md."
  missing=1
fi

if [ "$missing" -ne 0 ]; then
  exit 1
fi

echo "Release settings OK."
exit 0
