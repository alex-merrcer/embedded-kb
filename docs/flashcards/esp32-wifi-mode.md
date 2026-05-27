# ESP32 WiFi 模式速记卡

<span class="status-tag ai-draft">AI 草稿</span>

## 核心概念

**STA 模式（Station）** - 站点模式
- ESP32 作为客户端连接到现有 WiFi 网络
- 需要 SSID 和密码
- 通过路由器获取 IP 地址
- 可以访问互联网

**AP 模式（Access Point）** - 接入点模式
- ESP32 自己创建 WiFi 网络
- 其他设备可以连接到 ESP32
- ESP32 作为 DHCP 服务器分配 IP
- 通常用于配置或直连通信

**STA+AP 模式** - 同时工作
- 同时作为客户端和接入点
- 可以桥接两个网络
- 功耗较高，稳定性需要注意

## 速记要点

- STA 模式：连接路由器，访问互联网，最常用
- AP 模式：创建热点，用于设备配网或直连
- 扫描功能：`esp_wifi_scan_start()` 扫描周围 WiFi
- 重连机制：断开后自动重连，需要配置重连间隔和次数
- 功耗管理：DTIM 节能模式、Modem-sleep、Light-sleep、Deep-sleep

## 常见陷阱

- **信道冲突**：STA 和 AP 模式同时工作时，必须使用相同信道
- **密码错误**：WPA2 密码长度 8-63 字符，错误不会立即报错
- **DHCP 超时**：连接路由器后 DHCP 获取 IP 失败，需要检查路由器配置
