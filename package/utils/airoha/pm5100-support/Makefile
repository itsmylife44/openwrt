# SPDX-License-Identifier: GPL-2.0-only
include $(TOPDIR)/rules.mk
include $(INCLUDE_DIR)/kernel.mk

PKG_NAME:=pm5100-support
PKG_RELEASE:=5
PKG_LICENSE:=GPL-2.0-only
PKG_FLAGS:=nonshared

include $(INCLUDE_DIR)/package.mk

define KernelPackage/pm5100-slot
  SUBMENU:=Other modules
  TITLE:=Zyxel PM5100-T1 OpenWrt slot unlock
  DEPENDS:=@TARGET_airoha_en7523
  FILES:=$(PKG_BUILD_DIR)/pm5100-slot.ko
  AUTOLOAD:=$(call AutoLoad,20,pm5100-slot)
endef

define Package/pm5100-support
  SECTION:=utils
  CATEGORY:=Utilities
  SUBMENU:=Airoha
  TITLE:=Zyxel PM5100-T1 saved settings, fiber and update pages
  DEPENDS:=+kmod-pm5100-slot +kmod-nft-bridge +nftables +xpon-agent +luci-base +ucode +ucode-mod-fs +ucode-mod-ubus +ucode-mod-uloop
endef

define Build/Compile
	$(MAKE) $(KERNEL_MAKE_FLAGS) -C "$(LINUX_DIR)" M="$(PKG_BUILD_DIR)" modules
endef

define Package/pm5100-support/install
	$(INSTALL_DIR) $(1)/lib/functions $(1)/lib/preinit $(1)/etc/uci-defaults $(1)/etc/init.d $(1)/usr/sbin
	$(INSTALL_DATA) ./files/pm5100.sh $(1)/lib/functions/
	$(INSTALL_DATA) ./files/80_pm5100_config $(1)/lib/preinit/
	$(INSTALL_BIN) ./files/pm5100-config $(1)/usr/sbin/
	$(INSTALL_BIN) ./files/pm5100-config.init $(1)/etc/init.d/pm5100-config
	$(INSTALL_BIN) ./files/pm5100-fiber.init $(1)/etc/init.d/pm5100-fiber
	$(INSTALL_BIN) ./files/pm5100-lan $(1)/usr/sbin/
	$(INSTALL_BIN) ./files/pm5100-lan.init $(1)/etc/init.d/pm5100-lan
	$(INSTALL_BIN) ./files/60_pm5100_lan $(1)/etc/uci-defaults/
	$(INSTALL_DIR) $(1)/www/luci-static/resources/view/pm5100 $(1)/usr/share/luci/menu.d $(1)/usr/share/rpcd/acl.d
	$(INSTALL_DATA) ./files/fiber.js $(1)/www/luci-static/resources/view/pm5100/
	$(INSTALL_DATA) ./files/fiber-status.js $(1)/www/luci-static/resources/view/pm5100/
	$(INSTALL_DATA) ./files/update.js $(1)/www/luci-static/resources/view/pm5100/
	$(INSTALL_DIR) $(1)/www/luci-static/resources/pm5100 $(1)/www/luci-static/resources/view/status/include
	$(INSTALL_DATA) ./files/pm5100-ui.js $(1)/www/luci-static/resources/pm5100/ui.js
	$(INSTALL_DATA) ./files/theme.css $(1)/www/luci-static/resources/pm5100/theme.css
	$(INSTALL_DATA) ./files/menu.js $(1)/www/luci-static/resources/pm5100/
	$(INSTALL_DATA) ./files/05_pm5100.js $(1)/www/luci-static/resources/view/status/include/
	$(INSTALL_BIN) ./files/pm5100-monitor $(1)/usr/sbin/
	$(INSTALL_BIN) ./files/pm5100-monitor.init $(1)/etc/init.d/pm5100-monitor
	$(INSTALL_DATA) ./files/menu.json $(1)/usr/share/luci/menu.d/luci-pm5100-fiber.json
	$(INSTALL_DATA) ./files/acl.json $(1)/usr/share/rpcd/acl.d/luci-pm5100-fiber.json
endef

$(eval $(call KernelPackage,pm5100-slot))
$(eval $(call BuildPackage,pm5100-support))
