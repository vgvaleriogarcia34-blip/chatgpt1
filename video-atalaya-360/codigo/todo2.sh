cd /tmp/claude-0/s/822660451525/scratchpad
until pgrep -f "rk.py S5" >/dev/null; do sleep 5; done; while pgrep -f "rk.py S5" >/dev/null; do sleep 3; done
v/bin/python rk.py S9 on 8 0 1 1440 20 2>&1 | grep Error; echo S9ok
for k in S9 S8 S4 S7 S3 S1 S2 S6 S5; do bash fin.sh $k; done; echo TODO
