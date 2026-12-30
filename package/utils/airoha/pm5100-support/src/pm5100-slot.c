// SPDX-License-Identifier: GPL-2.0-only
/*
 * Zyxel PM5100-T1: make writable ONLY the firmware slot that holds OpenWrt.
 *
 * Both slots are read-only in the device tree. The other slot normally holds
 * the stock Zyxel firmware, the only way back: it is never unlocked here.
 */
#include <linux/err.h>
#include <linux/module.h>
#include <linux/mtd/mtd.h>
#include <linux/string.h>

#define HDR_LEN		372
#define HDR_VERSION	292

static const char * const slots[] = { "stock-tclinux", "stock-tclinux-slave" };
static struct mtd_info *unlocked;

static bool holds_openwrt(struct mtd_info *mtd)
{
	u8 h[HDR_LEN];
	size_t got = 0;
	int ret = mtd_read(mtd, 0, sizeof(h), &got, h);

	if ((ret && !mtd_is_bitflip(ret)) || got != sizeof(h))
		return false;
	return !memcmp(h, "HDR2", 4) && !memcmp(h + HDR_VERSION, "OpenWrt", 8);
}

static int __init pm5100_slot_init(void)
{
	struct mtd_info *mtd[ARRAY_SIZE(slots)];
	int i, own = -1, count = 0, ret = 0;

	for (i = 0; i < ARRAY_SIZE(slots); i++) {
		mtd[i] = get_mtd_device_nm(slots[i]);
		if (IS_ERR(mtd[i])) {
			pr_err("pm5100-slot: %s not found\n", slots[i]);
			while (i--)
				put_mtd_device(mtd[i]);
			return -ENODEV;
		}
	}
	for (i = 0; i < ARRAY_SIZE(slots); i++) {
		if (holds_openwrt(mtd[i])) {
			own = i;
			count++;
		}
	}
	if (count != 1) {
		pr_err("pm5100-slot: %d slots hold OpenWrt, nothing unlocked\n", count);
		ret = -EPERM;
	}
	for (i = 0; i < ARRAY_SIZE(slots); i++) {
		if (ret || i != own)
			put_mtd_device(mtd[i]);
	}
	if (ret)
		return ret;

	unlocked = mtd[own];
	unlocked->flags |= MTD_WRITEABLE;
	pr_info("pm5100-slot: %s is writable\n", slots[own]);
	return 0;
}

static void __exit pm5100_slot_exit(void)
{
	unlocked->flags &= ~MTD_WRITEABLE;
	put_mtd_device(unlocked);
}

module_init(pm5100_slot_init);
module_exit(pm5100_slot_exit);
MODULE_DESCRIPTION("Zyxel PM5100-T1 OpenWrt slot unlock");
MODULE_LICENSE("GPL");
