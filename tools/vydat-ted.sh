#!/bin/bash
# Spousti vydani dnesniho prispevku: zapise cas do vydat-ted.txt a pushne (GitHub Actions pak hned vyda).
# Pousti ho Planovac uloh Windows (uz se nepouziva, vydava GitHub v 17:45) (druhy beh vyda pripadny druhy prispevek dne).
cd "$HOME/Projects/zapi-publisher" || exit 1
mkdir -p .cache; log=.cache/vydat.log
git pull -q --rebase || { echo "$(date '+%F %T') pull selhal" >> $log; exit 1; }
d=$(date +%F)
ls -d queue/${d}_* >/dev/null 2>&1 || { echo "$(date '+%F %T') dnes nic" >> $log; exit 0; }
date '+%F %T' > vydat-ted.txt
git add vydat-ted.txt && git commit -qm "Vydat dnešní příspěvek" && git push -q && echo "$(date '+%F %T') spusteno: $(ls -d queue/${d}_* | head -1)" >> $log
