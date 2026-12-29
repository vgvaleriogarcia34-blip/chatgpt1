# fin.sh plano : posicion + composicion + limpieza
cd /tmp/claude-0/s/822660451525/scratchpad; k=$1; n=$(python3 -c "import json;print(len(json.load(open('cams.json'))['cams']['$k']))")
h=$((n/2)); v/bin/python rp.py $k 0 $h >/dev/null 2>&1 & v/bin/python rp.py $k $h $n >/dev/null 2>&1 & wait
v/bin/python prof.py $k
for j in 0 1 2 3; do v/bin/python comp.py $k $((n*j/4)) $((n*(j+1)/4)) > /tmp/c_$k$j 2>&1 & done; wait
c=$(ls out/$k | wc -l); echo "$k $c/$n $(date +%T)"; [ $c = $n ] && rm -f fr/$k/p_*.exr
