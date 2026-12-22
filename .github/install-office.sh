#!/bin/bash
# LibreOffice and Poppler for the CI jobs: 107 MB, five seconds as a rule.
# On some runners the nearby mirror gives 0.3 MB/s and the job sits here for
# ten minutes, so the first try is short and the next ones ask Ubuntu's own
# server. What was already downloaded is kept between tries.
set -u
MIRRORS=/etc/apt/apt-mirrors.txt
apt() { sudo timeout -k 10 "$1" apt-get -o Acquire::Retries=3 -o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20 "${@:2}"; }
for limit in 90 240 240; do
  if apt 60 update && apt "$limit" install -y --no-install-recommends libreoffice-impress libreoffice-writer poppler-utils; then exit 0; fi
  echo "not finished in ${limit}s; asking another server"
  sudo timeout 60 dpkg --configure -a || true
  if [ -f "$MIRRORS" ]; then printf 'http://archive.ubuntu.com/ubuntu/\tpriority:1\n' | sudo tee "$MIRRORS" > /dev/null; fi
done
exit 1
