cd /tmp/claude-0/s/822660451525/scratchpad
r(){ v/bin/python rk.py $1 $2 $3 0 1 1440 20 2>&1 | grep -E '^KF|Error'; }
r S9 on 16; r S8 on 16; r S4 on 12; r S7 on 16; r S3 off 24; r S3 on 24; r S1 on 24; r S2 on 16; r S6 on 16; r S5 on 6; echo FIN
