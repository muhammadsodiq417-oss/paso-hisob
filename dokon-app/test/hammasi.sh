#!/bin/bash
# Hamma sinovni bir vaqtda, bo'laklab yurgizadi (taxminan 3 daqiqa). Natija: har faylning yakuni va yiqilganlari.
cd "$(dirname "$0")"; L=${1:-$(mktemp -d)}; mkdir -p "$L"; rm -f "$L"/*.log
yur() { SHARD=$2 CONC=$3 timeout 170 node $1.js > "$L/$1-${2%/*}.log" 2>&1; }
( yur ekran 1/3 2; yur yadro 1/1 3 ) & ( yur ekran 2/3 2; yur bosh 1/1 3 ) & ( yur ekran 3/3 2; yur skaner 1/1 3 ) & ( yur yangilash 1/1 1; yur eskiqarz 1/1 2 ) & wait
( yur sync 1/3 2 ) & ( yur sync 2/3 2 ) & ( yur sync 3/3 2 ) & ( yur qobiq 1/1 2 ) & wait
( yur koprik 1/3 2 ) & ( yur koprik 2/3 2 ) & ( yur koprik 3/3 2 ) & wait
( yur sms 1/3 2 ) & ( yur sms 2/3 2 ) & ( yur sms 3/3 2 ) & wait
for f in $(ls *.js | grep -v "yordam\|namuna"); do b=${f%.js}; [ -e "$L/$b-1.log" ] || yur $b 1/1 2; done
grep -h -A4 "YIQILDI" "$L"/*.log | cut -c1-600; grep -h "/.* o'tdi$" "$L"/*.log
