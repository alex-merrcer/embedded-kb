# BLE 蓝牙

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：BLE（Bluetooth Low Energy）是低功耗短距无线协议，ESP32 通过 NimBLE 协议栈实现 BLE 广播、扫描、连接和数据交换。

## 它解决什么问题？

Wi-Fi 虽然带宽大，但功耗高且配置复杂（需要 SSID 和密码）。BLE 专为低功耗、小数据量、短距离通信设计，非常适合可穿戴设备、传感器信标、手机配网等场景。设备通过广播（advertising）让周围设备发现自己，手机 App 可以扫描、连接并交换数据，无需复杂的网络配置。

ESP-IDF 提供了 NimBLE 协议栈（开源、轻量）作为 BLE 实现，支持 GAP（设备发现和连接）、GATT（数据服务和特征值）等核心协议。

## 嵌入式常见场景

1. **手机配网**：设备通过 BLE 广播，手机 App 扫描到后连接，将 Wi-Fi 凭证通过 GATT 特征值写入设备，设备再切换到 Wi-Fi 模式联网。
2. **传感器数据广播**：温湿度传感器通过 BLE 广播数据（如 iBeacon 格式），手机或网关扫描接收，无需建立连接。
3. **设备固件升级（BLE OTA）**：通过 BLE GATT 建立连接后，将新固件分块传输到设备完成升级。

## 最小代码示例

### BLE 广播（Advertising）

```c
#include "esp_log.h"
#include "nvs_flash.h"
#include "esp_nimble_hci.h"
#include "nimble/nimble_port.h"
#include "nimble/nimble_port_freertos.h"
#include "host/ble_hs.h"
#include "host/util/util.h"

static const char *TAG = "ble";

static void ble_on_reset(int reason)
{
    ESP_LOGE(TAG, "BLE reset, reason: %d", reason);
}

static void ble_on_sync(void)
{
    ESP_LOGI(TAG, "BLE host synced");

    // 设置设备名称
    ble_svc_gap_device_name_set("ESP32-BLE");
    ble_svc_gap_device_appearance_set(0x0000);

    // 配置广播参数
    struct ble_gap_adv_params adv_params = {
        .conn_mode = BLE_GAP_CONN_MODE_UND,  // 可连接
        .disc_mode = BLE_GAP_DISC_MODE_GEN,  // 可发现
        .itvl_min = 0x20,   // 最小广播间隔 20ms
        .itvl_max = 0x40,   // 最大广播间隔 40ms
    };

    // 开始广播
    int rc = ble_gap_adv_start(BLE_OWN_ADDR_PUBLIC, NULL, BLE_HS_FOREVER,
                               &adv_params, NULL, NULL);
    if (rc != 0) {
        ESP_LOGE(TAG, "adv start failed: %d", rc);
        return;
    }
    ESP_LOGI(TAG, "Advertising started");
}

void ble_host_task(void *param)
{
    ESP_LOGI(TAG, "BLE host task started");
    nimble_port_run();
    nimble_port_freertos_deinit();
}

void app_main(void)
{
    ESP_ERROR_CHECK(nvs_flash_init());

    // 初始化 NimBLE
    esp_nimble_hci_init();
    nimble_port_init();

    ble_hs_cfg.reset_cb = ble_on_reset;
    ble_hs_cfg.sync_cb = ble_on_sync;

    // 启动 BLE 主机任务
    nimble_port_freertos_init(ble_host_task);
}
```

### GATT 服务器 - 自定义服务和特征值

```c
#include "host/ble_gatt.h"

// 自定义 UUID
static const ble_uuid128_t gatt_svr_svc_uuid =
    BLE_UUID128_INIT(0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0,
                     0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0);

static const ble_uuid128_t gatt_svr_chr_uuid =
    BLE_UUID128_INIT(0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0,
                     0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf1);

static int gatt_svr_chr_access(uint16_t conn_handle, uint16_t attr_handle,
                               struct ble_gatt_access_ctxt *ctxt, void *arg)
{
    if (ctxt->op == BLE_GATT_ACCESS_OP_READ_CHR) {
        const char *value = "Hello BLE";
        os_mbuf_append(ctxt->om, value, strlen(value));
        return 0;
    }
    return BLE_ATT_ERR_UNLIKELY;
}

static const struct ble_gatt_svc_def gatt_svr_defs[] = {
    {
        .type = BLE_GATT_SVC_TYPE_PRIMARY,
        .uuid = &gatt_svr_svc_uuid.u,
        .characteristics = (struct ble_gatt_chr_def[]){
            {
                .uuid = &gatt_svr_chr_uuid.u,
                .access_cb = gatt_svr_chr_access,
                .flags = BLE_GATT_CHR_F_READ,
            },
            { 0 },  // 数组终止符
        },
    },
    { 0 },  // 数组终止符
};

// 在 ble_on_sync 中调用
// ble_gatts_count_cfg(gatt_svr_defs);
// ble_gatts_add_svcs(gatt_svr_defs);
```

## 常见错误

1. **NVS 未初始化**：BLE 协议栈依赖 NVS 存储配对信息和校准数据，必须在 BLE 初始化前调用 `nvs_flash_init()`。
2. **UUID 格式错误**：128 位 UUID 的字节序容易出错，注意 NimBLE 使用小端序。
3. **广播数据超长**：广播数据最长 31 字节（传统广播），超长需要使用扩展广播（BLE 5.0）或扫描响应。
4. **GATT 表注册顺序**：必须先调用 `ble_gatts_count_cfg()` 再调用 `ble_gatts_add_svcs()`，顺序颠倒会失败。
5. **忘记处理连接事件**：只实现了广播但没有连接事件回调，设备虽然可被发现但无法建立连接。

## 调试方法

- 使用 nRF Connect（手机 App）扫描和连接 ESP32 BLE 设备，验证广播和 GATT 服务。
- 启用 NimBLE 调试日志：`CONFIG_NIMBLE_LOG_LEVEL=DEBUG`。
- 使用 Wireshark + BLE 抓包工具分析空口数据。
- 检查 `ble_gap_adv_start()` 的返回值确认广播是否成功启动。
- 使用 `ble_gap_conn_info()` 查看当前连接参数。

## 面试问题

1. **BLE 和经典蓝牙（Bluetooth Classic）的主要区别是什么？**
   BLE 针对低功耗、小数据量优化，不支持音频流等大数据传输；经典蓝牙支持 SPP、A2DP 等高吞吐场景但功耗高。ESP32 同时支持两者，ESP32-S3/C3 仅支持 BLE。

2. **GATT 的 Service、Characteristic 和 Descriptor 分别是什么？**
   Service 是功能分组（如心率服务），Characteristic 是具体数据项（如心率值），Descriptor 是 Characteristic 的元数据（如描述文字、通知开关）。

3. **BLE 广播和连接模式各适合什么场景？**
   广播模式适合一对多、无需确认的数据推送（如信标、温度广播）；连接模式适合需要可靠双向通信的场景（如配网、OTA）。

## 相关链接

- [ESP-IDF NimBLE 文档](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/api-reference/bluetooth/nimble/index.html)
- [ESP-IDF BLE GATT 服务器示例](https://github.com/espressif/esp-idf/tree/master/examples/bluetooth/nimble/bleprph)
- [Bluetooth SIG GATT 规范](https://www.bluetooth.com/specifications/specs/generic-attribute-profile/)
