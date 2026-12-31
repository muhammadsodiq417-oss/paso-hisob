#!/bin/bash
# Windows dasturi sinovlarini virtual ekranda, ikki bo'lakda bir vaqtda yurgizadi.
# ELECTRON — electron fayli (linux-x64), PRINTER va PRINT_DIR — cups-pdf printeri (bo'lsa jim chop ham sinaladi).
cd "$(dirname "$0")"; L=${1:-$(mktemp -d)}; mkdir -p "$L"
yur() { SHARD=$1/3 CONC=2 timeout 150 xvfb-run -a -s "-screen 0 1366x768x24" bash -c 'openbox >/dev/null 2>&1 & sleep .4; node test.js' > "$L/win-$1.log" 2>&1; }
yur 1 & yur 2 & yur 3 & wait
grep -h -A5 "YIQILDI" "$L"/win-*.log | cut -c1-600; grep -h "Page size\|/.* o'tdi$" "$L"/win-*.log
