.section .rodata.map,"a"
.balign 4
.global city_data
.global city_end
city_data:
.incbin "data/istanbul-tiles.bin"
city_end:
.balign 4
.global detay_data
.global detay_end
detay_data:
.incbin "data/istanbul-detay.bin"
detay_end:
