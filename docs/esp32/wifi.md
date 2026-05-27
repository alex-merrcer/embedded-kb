# WiFi

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：ESP32 的 Wi-Fi 驱动支持 STA（连接路由器）和 AP（自身作为热点）两种模式，是 IoT 设备联网的核心能力。

## 它解决什么问题？

IoT 设备需要与云端或其他设备通信。ESP32 内置的 Wi-Fi 模块省去了外部 Wi-Fi 芯片的硬件成本和驱动开发工作。ESP-IDF 的 Wi-Fi 驱动封装了 802.11 协议栈的复杂性，开发者只需调用简洁的 API 即可完成扫描、连接、数据收发等操作，同时支持 STA 和 AP 模式切换，满足各种联网拓扑需求。

## 嵌入式常见场景

1. **设备联网上报数据**：设备以 STA 模式连接家庭或工厂 Wi-Fi，通过 MQTT/HTTP 定时上传传感器数据到云平台。
2. **配网热点**：设备首次使用时以 AP 模式创建热点，手机 App 连接热点后下发路由器 SSID 和密码，设备切换到 STA 模式联网。
3. **设备发现**：通过 mDNS 注册服务，局域网内其他设备可以通过域名（如 `mydevice.local`）发现和访问设备。

## 最小代码示例

### STA 模式连接路由器

```c
#include <string.h>
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "esp_wifi.h"
#include "esp_log.h"
#include "nvs_flash.h"

static const char *TAG = "wifi";
static EventGroupHandle_t s_wifi_event_group;
#define WIFI_CONNECTED_BIT BIT0

static void wifi_event_handler(void *arg, esp_event_base_t event_base,
                               int32_t event_id, void *event_data)
{
    if (event_base == WIFI_EVENT && event_id == WIFI_EVENT_STA_START) {
        esp_wifi_connect();
    } else if (event_base == WIFI_EVENT && event_id == WIFI_EVENT_STA_DISCONNECTED) {
        ESP_LOGW(TAG, "Disconnected, reconnecting...");
        esp_wifi_connect();
    } else if (event_base == IP_EVENT && event_id == IP_EVENT_STA_GOT_IP) {
        ip_event_got_ip_t *event = (ip_event_got_ip_t *)event_data;
        ESP_LOGI(TAG, "Got IP: " IPSTR, IP2STR(&event->ip_info.ip));
        xEventGroupSetBits(s_wifi_event_group, WIFI_CONNECTED_BIT);
    }
}

void wifi_init_sta(void)
{
    s_wifi_event_group = xEventGroupCreate();

    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());
    esp_netif_create_default_wifi_sta();

    wifi_init_config_t cfg = WIFI_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_wifi_init(&cfg));

    esp_event_handler_instance_t instance_any_id, instance_got_ip;
    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        WIFI_EVENT, ESP_EVENT_ANY_ID, &wifi_event_handler, NULL, &instance_any_id));
    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        IP_EVENT, IP_EVENT_STA_GOT_IP, &wifi_event_handler, NULL, &instance_got_ip));

    wifi_config_t wifi_config = {
        .sta = {
            .ssid = "YOUR_SSID",
            .password = "YOUR_PASSWORD",
        },
    };
    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_STA));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_STA, &wifi_config));
    ESP_ERROR_CHECK(esp_wifi_start());

    ESP_LOGI(TAG, "WiFi STA initialized");
}

void app_main(void)
{
    ESP_ERROR_CHECK(nvs_flash_init());
    wifi_init_sta();

    // 等待连接成功
    xEventGroupWaitBits(s_wifi_event_group, WIFI_CONNECTED_BIT,
                        pdFALSE, pdTRUE, portMAX_DELAY);
    ESP_LOGI(TAG, "Connected to AP");
}
```

### Wi-Fi 扫描

```c
void wifi_scan(void)
{
    wifi_scan_config_t scan_config = {
        .ssid = NULL,
        .bssid = NULL,
        .channel = 0,
        .show_hidden = true,
    };

    ESP_ERROR_CHECK(esp_wifi_scan_start(&scan_config, true));

    uint16_t ap_count = 0;
    esp_wifi_scan_get_ap_num(&ap_count);
    ESP_LOGI(TAG, "Found %d APs", ap_count);

    wifi_ap_record_t *ap_records = malloc(sizeof(wifi_ap_record_t) * ap_count);
    esp_wifi_scan_get_ap_records(&ap_count, ap_records);

    for (int i = 0; i < ap_count; i++) {
        ESP_LOGI(TAG, "[%d] SSID:%s RSSI:%d CH:%d",
                 i, ap_records[i].ssid, ap_records[i].rssi, ap_records[i].primary);
    }
    free(ap_records);
}
```

## 常见错误

1. **忘记初始化 NVS**：Wi-Fi 驱动依赖 NVS 存储 PHY 校准数据，必须在 `esp_wifi_init()` 之前调用 `nvs_flash_init()`。
2. **SSID 或密码拼写错误**：不会报编译错误，运行时连接失败。注意 SSID 和密码最长 32 和 64 字节。
3. **在断开事件中不重连**：Wi-Fi 断开是常见事件（路由器重启、信号弱等），必须在断开事件中调用 `esp_wifi_connect()` 进行重连。
4. **未等待 IP 获取就发送数据**：连接 AP 不等于有 IP 地址，必须等到 `IP_EVENT_STA_GOT_IP` 事件后才能进行网络通信。
5. **STA+AP 共存时功率问题**：同时运行 STA 和 AP 模式时，射频资源需要共享，吞吐量会下降，需要合理规划。

## 调试方法

- 启用 `CONFIG_ESP_WIFI_DEBUG_LOG_ENABLE` 获取详细的 Wi-Fi 驱动日志。
- 使用 `esp_wifi_sta_get_ap_info()` 查看当前连接的 AP 信息（RSSI、信道等）。
- 监控 RSSI 值判断信号强度：-30dBm 为极好，-70dBm 以下可能不稳定。
- 使用 `esp_netif_get_ip_info()` 检查 IP 配置是否正确。
- 通过路由器管理页面确认设备是否成功关联。

## 面试问题

1. **ESP32 Wi-Fi 连接失败的常见原因有哪些？如何排查？**
   SSID/密码错误、信号弱（RSSI 低于 -75dBm）、路由器 MAC 过滤、信道不匹配。排查时先检查日志中的 disconnect reason code，对照 802.11 标准错误码表定位。

2. **ESP32 的 STA 和 AP 模式可以同时工作吗？**
   可以，使用 `WIFI_MODE_APSTA` 模式。但射频资源时分复用，吞吐量和延迟会有影响。

3. **如何实现低功耗 Wi-Fi 通信？**
   使用 Modem Sleep（自动在空闲时关闭射频）或 Light Sleep（进一步降低 CPU 频率），配合 `esp_wifi_set_ps(WIFI_PS_MODEM)` 启用自动省电模式。

## 相关链接

- [ESP-IDF Wi-Fi 驱动文档](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/api-reference/network/esp_wifi.html)
- [ESP-IDF Wi-Fi 示例](https://github.com/espressif/esp-idf/tree/master/examples/wifi)
