# WiFi

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：WiFi 是嵌入式设备接入互联网的最常用无线方式，通过 802.11 标准实现局域网通信。

## 它解决什么问题？

嵌入式设备需要联网才能实现远程监控、OTA 升级、云端数据交互等功能。WiFi 基于 IEEE 802.11 标准，利用已有的家庭/办公基础设施（路由器），让嵌入式设备直接接入互联网，无需额外的网关设备。相比蜂窝网络，WiFi 不需要 SIM 卡和流量费；相比 BLE/Zigbee，WiFi 带宽大得多，可以直接传输图片、视频等大数据。

WiFi 有 2.4 GHz 和 5 GHz 两个频段。2.4 GHz 穿墙能力强但信道拥挤（只有 3 个不重叠信道），5 GHz 信道多但穿墙衰减大。嵌入式中常用的是 2.4 GHz 频段（ESP32、ESP8266 等），因为芯片成本低、功耗相对可控。

WiFi 的主要缺点是功耗较高，不适合电池供电的长期运行设备。在嵌入式中，通常采用"间歇连接"策略：大部分时间休眠，定时唤醒连接 WiFi 上传数据后再休眠。

## 嵌入式常见场景

- **智能家居设备**：智能插座、智能灯泡通过 WiFi 连接家庭路由器，使用 MQTT 协议与云端通信，实现手机 APP 远程控制。
- **工业数据网关**：工厂中的 WiFi 网关将 RS-485/CAN 总线的数据通过 WiFi 上传到 MES/SCADA 系统。
- **无线摄像头/门铃**：IP 摄像头通过 WiFi 传输视频流到 NVR 或云服务器。

## 最小代码/电路示例

### WiFi STA/AP 模式

```
STA 模式 (Station): 设备连接到现有路由器
┌──────┐        ┌──────────┐        ┌────────┐
│ MCU  │──WiFi──│  路由器   │──有线──│  互联网 │
└──────┘        └──────────┘        └────────┘

AP 模式 (Access Point): 设备自己创建热点
┌──────┐        ┌──────────┐
│ 手机  │──WiFi──│  MCU/AP  │
└──────┘        └──────────┘
```

### ESP32 WiFi 连接示例 (ESP-IDF)

```c
#include "esp_wifi.h"
#include "esp_event.h"
#include "esp_log.h"

static const char *TAG = "wifi";

void wifi_init_sta(const char *ssid, const char *password) {
    // 初始化网络接口
    esp_netif_init();
    esp_event_loop_create_default();
    esp_netif_create_default_wifi_sta();

    // WiFi 初始化配置
    wifi_init_config_t cfg = WIFI_INIT_CONFIG_DEFAULT();
    esp_wifi_init(&cfg);

    // 配置 STA 模式
    wifi_config_t wifi_config = {
        .sta = {
            .threshold.authmode = WIFI_AUTH_WPA2_PSK,
            // .sta.ssid 和 .sta.password 需要通过 strncpy 复制
        },
    };
    strncpy((char *)wifi_config.sta.ssid, ssid, sizeof(wifi_config.sta.ssid));
    strncpy((char *)wifi_config.sta.password, password, sizeof(wifi_config.sta.password));

    esp_wifi_set_mode(WIFI_MODE_STA);
    esp_wifi_set_config(WIFI_IF_STA, &wifi_config);
    esp_wifi_start();

    ESP_LOGI(TAG, "WiFi STA initialized, connecting to %s...", ssid);
}
```

## 常见错误

1. **密码或 SSID 错误**：最常见的问题。WiFi SSID 区分大小写，密码至少 8 个字符（WPA2）。建议在代码中加日志打印连接状态。
2. **2.4 GHz / 5 GHz 混淆**：嵌入式 WiFi 芯片（如 ESP32）通常只支持 2.4 GHz，连接 5 GHz 专用的 WiFi 网络会失败。
3. **信道拥挤**：在密集 WiFi 环境中（如公寓楼），2.4 GHz 信道严重拥挤，导致丢包率高、延迟大。可以通过路由器选择较少干扰的信道。
4. **DHCP 超时**：设备连接 WiFi 后需要通过 DHCP 获取 IP 地址，如果网络繁忙可能超时。应设置合理的超时时间和重试机制。
5. **功耗管理不当**：WiFi 持续工作时电流约 100-200mA（需要 datasheet 验证具体模块值），电池供电设备必须使用休眠策略。

## 调试方法

- **串口日志**：ESP32/ESP8266 的 AT 指令或 SDK 日志会输出连接状态、错误码，这是最基本的调试手段。
- **路由器管理页面**：查看路由器的已连接设备列表，确认设备是否成功获取 IP。
- **ping 测试**：从电脑 ping 设备的 IP 地址，确认网络连通性。
- **WiFi 分析工具**：使用 WiFi Analyzer 等手机 APP 查看周围 WiFi 信道分布，选择干扰最少的信道。
- **抓包分析**：使用 Wireshark 在路由器上抓包，分析 MQTT/HTTP 等应用层协议。

## 面试问题

**Q1：WiFi STA 模式和 AP 模式有什么区别？什么时候用哪种？**

A：STA（Station）模式：设备作为客户端连接到现有路由器，可以访问互联网。AP（AP）模式：设备自己创建 WiFi 热点，其他设备连接到它，形成局域网但通常不能上网。典型用法：正常工作时用 STA 模式联网；首次配置时切换到 AP 模式，手机连接后通过网页配置 WiFi 名称和密码（称为 SmartConfig 或 SoftAP 配网）。

**Q2：WiFi 和 BLE 在物联网中各适合什么场景？**

A：WiFi 适合高带宽、需要联网的场景（摄像头、网关、智能音箱），优点是带宽大、可直接上网，缺点是功耗高。BLE 适合低功耗、近距离交互的场景（传感器、可穿戴、遥控器），优点是功耗极低、手机直连，缺点是带宽小、需要网关才能上网。有些芯片（如 ESP32）同时支持 WiFi 和 BLE，可以作为 BLE 转 WiFi 的网关。

**Q3：嵌入式 WiFi 的功耗优化有哪些策略？**

A：1）DTIM 间隔：设置较长的 DTIM 间隔，让设备在 Beacon 帧之间休眠。2）Light Sleep：CPU 休眠但 WiFi 保持连接，醒来后立即可用。3）Deep Sleep + 定时唤醒：完全断电休眠，定时醒来重新连接上传数据。4）批量发送：将多次小数据合并为一次大数据发送，减少唤醒次数。5）降低发射功率：在信号足够好的情况下降低 TX Power。

## 相关链接

- [BLE](ble.md) - 低功耗无线替代方案
- [MQTT](mqtt.md) - WiFi 上最常用的 IoT 应用协议
- [通信协议总览](index.md)
