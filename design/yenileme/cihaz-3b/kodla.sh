#!/bin/bash
# Blender karelerini uygulamanın zeminine (colors.bg) yerleştirip videoya çevirir.
#   kodla.sh <kare klasörü: f-arama, f-bulundu, f-bagli, kapali içerir> <çıktı klasörü>
set -e
IN="$1"; OUT="$2"
# Zemin ve cihazın altındaki yumuşak gölge.
# Renk RGB olarak hesaplanır: "color" kaynağı YUV'dan geçip zemini kaydırıyor.
ffmpeg -v error -y -f lavfi -i "nullsrc=s=760x960,format=gbrp" -filter_complex \
  "[0]geq=r='0.5+lerp(246,42,0.23*exp(-(pow((X-380)/130,2)+pow((Y-922)/13,2))))':g='0.5+lerp(238,20,0.23*exp(-(pow((X-380)/130,2)+pow((Y-922)/13,2))))':b='0.5+lerp(227,24,0.23*exp(-(pow((X-380)/130,2)+pow((Y-922)/13,2))))'" -frames:v 1 "$IN/bg.png"
for n in arama bulundu bagli; do
  ffmpeg -v error -y -loop 1 -framerate 30 -i "$IN/bg.png" -framerate 30 -start_number 0 -i "$IN/f-$n/%04d.png" -filter_complex \
    "[0][1]overlay=shortest=1:format=gbrp,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709:range=tv" \
    -c:v libx264 -preset slow -crf 19 -profile:v high -colorspace bt709 -color_primaries bt709 -color_trc iec61966-2-1 \
    -movflags +faststart -an "$OUT/cihaz-$n.mp4" &
done
wait
ffmpeg -v error -y -i "$IN/bg.png" -i "$IN/kapali/0000.png" -filter_complex "overlay=format=gbrp" -frames:v 1 "$OUT/cihaz-kapali.png"
