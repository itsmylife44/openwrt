# Shared functions: the OpenWrt slot on the Zyxel PM5100-T1.
# 0-24 MB: image. 24-32 MB: settings, 8 rotating copies of 1 MB.
PM_BLOCK=131072
PM_IMAGE_MAX=25165824
PM_CFG_START=25165824
PM_CFG_SEG=1048576
PM_CFG_COUNT=8

pm_mtd() {	# name -> mtd number
	sed -n "s/^mtd\([0-9]*\):.* \"$1\"\$/\1/p" /proc/mtd
}

pm_is_openwrt() {	# file or device
	[ "$(dd if="$1" bs=4 count=1 2>/dev/null)" = HDR2 ] &&
	[ "$(dd if="$1" bs=1 skip=292 count=7 2>/dev/null)" = OpenWrt ]
}

pm_slot() {	# prints the name of the OpenWrt slot; fails unless there is exactly one
	local name found= n
	for name in stock-tclinux stock-tclinux-slave; do
		n=$(pm_mtd $name)
		[ -n "$n" ] || return 1
		pm_is_openwrt /dev/mtd$n || continue
		[ -z "$found" ] || return 1
		found=$name
	done
	[ -n "$found" ] && echo $found
}

pm_sum() { sha256sum | cut -d' ' -f1; }

pm_check_image() {
	local size
	size=$(wc -c < "$1")
	[ "$size" -gt 1048576 ] && [ "$size" -le $PM_IMAGE_MAX ] || {
		echo "Invalid size"; return 1; }
	pm_is_openwrt "$1" || {
		echo "Not an OpenWrt image for the PM5100 (pm5100-openwrt-zyxel.bin)"; return 1; }
	# model, also read by the bootloader
	[ "$(dd if="$1" bs=1 skip=280 count=4 2>/dev/null | hexdump -v -e '1/1 "%02x"')" = 04050f04 ] || {
		echo "Image for another model"; return 1; }
	[ "$(dd if="$1" bs=1 skip=4 count=4 2>/dev/null | hexdump -v -e '1/4 "%u"')" = 372 ] || {
		echo "Invalid header"; return 1; }
	[ "$(dd if="$1" bs=4 skip=2 count=1 2>/dev/null | hexdump -v -e '1/4 "%u"')" = "$size" ] || {
		echo "Incomplete file"; return 1; }
	# the CRC32 the bootloader checks (inverted in the file); gzip writes it at the end
	local want got
	want=$(dd if="$1" bs=4 skip=3 count=1 2>/dev/null | hexdump -v -e '1/4 "%08x"')
	got=$(dd if="$1" bs=372 skip=1 2>/dev/null | gzip -1 -c | tail -c 8 | hexdump -v -n 4 -e '1/4 "%08x"')
	[ $((0x$got ^ 0xffffffff)) = $((0x$want)) ] || {
		echo "Damaged file (CRC)"; return 1; }
}

pm_write() {	# file slot offset: writes and reads back
	local n size blocks
	n=$(pm_mtd "$2"); size=$(wc -c < "$1")
	blocks=$(((size + PM_BLOCK - 1) / PM_BLOCK))
	mtd -q -q -p "$3" write "$1" "$2" >/dev/null 2>&1 || return 1
	[ "$(dd if=/dev/mtd$n bs=$PM_BLOCK skip=$(($3 / PM_BLOCK)) count=$blocks 2>/dev/null |
		head -c "$size" | pm_sum)" = "$(pm_sum < "$1")" ]
}
