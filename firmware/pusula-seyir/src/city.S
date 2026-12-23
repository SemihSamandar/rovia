.section .rodata.map,"a"
.balign 4
.global maket_data
.global maket_end
maket_data:
.incbin "data/maket.bin"
maket_end:
.balign 4
.global yapi_data
.global yapi_end
yapi_data:
.incbin "data/yapilar.bin"
yapi_end:
