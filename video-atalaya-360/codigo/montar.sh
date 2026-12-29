cd /tmp/claude-0/s/822660451525/scratchpad
bash fin.sh S9; bash fin.sh S6
rm -f lista.txt; for s in 1 2 3 4 5 6 7 8 9; do for f in out/S$s/*.jpg; do echo "file '$PWD/$f'"; echo "duration 0.0416666667"; done; done > lista.txt
FF=$(command -v ffmpeg || v/bin/python -c "import imageio_ffmpeg as i;print(i.get_ffmpeg_exe())")
cat out/S?/*.jpg | $FF -y -loglevel error -f image2pipe -c:v mjpeg -framerate 24 -i - -i voz/mezcla.wav -vf "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p" -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:v libx264 -preset slow -crf 17 -c:a aac -b:a 256k -movflags +faststart atalaya-360-el-futuro-de-decidir.mp4
$FF -y -loglevel error -i atalaya-360-el-futuro-de-decidir.mp4 -c:v libx264 -preset slow -b:v 1550k -pass 1 -an -f null /dev/null
$FF -y -loglevel error -i atalaya-360-el-futuro-de-decidir.mp4 -c:v libx264 -preset slow -b:v 1550k -pass 2 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart web.mp4
ls -la *.mp4; $FF -i atalaya-360-el-futuro-de-decidir.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -E "Duration|Stream|frame=|I:|Peak:"|tail -9
