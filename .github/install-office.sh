#!/bin/bash
# LibreOffice and Poppler for the CI jobs. A package mirror sometimes accepts
# the connection and then sends nothing: twice in one evening a job sat here
# for ten minutes over a twenty-second install. So each try is timed.
set -u
apt() { sudo timeout -k 10 "$1" apt-get -o Acquire::Retries=3 -o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20 "${@:2}"; }
for try in 1 2 3; do
  if apt 60 update && apt 150 install -y --no-install-recommends libreoffice-impress libreoffice-writer poppler-utils; then exit 0; fi
  echo "try $try did not finish"
  sudo dpkg --configure -a || true
done
exit 1
