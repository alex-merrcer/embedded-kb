# OTA 升级

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：OTA（Over-The-Air）允许设备通过网络远程更新固件，无需物理连接，是 IoT 设备维护的核心能力。

## 它解决什么问题？

IoT 设备部署后往往分散在各处，逐一物理连接更新固件成本极高。OTA 让设备能够通过 Wi-Fi 下载新固件并自动更新。ESP-IDF 的 OTA 方案基于分区表设计：Flash 被划分为多个 app 分区（ota_0、ota_1），当前运行的分区和待更新的分区交替使用，更新失败可以回滚到上一个版本，保证设备不会变砖。

## 嵌入式常见场景

1. **远程固件更新**：设备定期检查云端是否有新版本，下载后自动升级并重启。
2. **A/B 升级**：新固件写入备用分区，启动后验证成功才标记为有效，失败自动回滚。
3. **本地 OTA**：通过局域网 HTTP 服务器或蓝牙传输新固件，适合无互联网连接的设备。

## 分区表布局

```
# Name,   Type, SubType, Offset,   Size,    Flags
nvs,      data, nvs,     0x9000,   0x6000,
phy_init, data, phy,     0xf000,   0x1000,
otadata,  data, ota,     0x10000,  0x2000,
ota_0,    app,  ota_0,   0x20000,  0x1E0000,
ota_1,    app,  ota_1,   0x200000, 0x1E0000,
storage,  data, spiffs,  0x3E0000, 0x20000,
```

关键点：
- `otadata` 分区记录当前活动的 app 分区编号
- `ota_0` 和 `ota_1` 交替作为活动分区
- `storage` 用于存储用户数据

## 最小代码示例

### HTTPS OTA

```c
#include "esp_ota_ops.h"
#include "esp_http_client.h"
#include "esp_https_ota.h"
#include "esp_log.h"

static const char *TAG = "ota";

esp_err_t do_firmware_upgrade(const char *url)
{
    ESP_LOGI(TAG, "Starting OTA from: %s", url);

    esp_http_client_config_t config = {
        .url = url,
        .cert_pem = NULL,  // 生产环境应提供服务器证书
        .timeout_ms = 10000,
        .keep_alive_enable = true,
    };

    esp_https_ota_config_t ota_config = {
        .http_config = &config,
    };

    esp_https_ota_handle_t ota_handle = NULL;
    esp_err_t ret = esp_https_ota_begin(&ota_config, &ota_handle);
    if (ret != ESP_OK || ota_handle == NULL) {
        ESP_LOGE(TAG, "OTA begin failed: %s", esp_err_to_name(ret));
        return ret;
    }

    // 分块下载和写入
    while (1) {
        ret = esp_https_ota_perform(ota_handle);
        if (ret == ESP_ERR_HTTPS_OTA_IN_PROGRESS) {
            // 正在下载，继续循环
            continue;
        }
        break;
    }

    if (ret != ESP_OK) {
        ESP_LOGE(TAG, "OTA perform failed: %s", esp_err_to_name(ret));
        esp_https_ota_abort(ota_handle);
        return ret;
    }

    // 验证并完成
    if (!esp_https_ota_is_image_data_bootable(ota_handle)) {
        ESP_LOGE(TAG, "Image is not bootable");
        esp_https_ota_abort(ota_handle);
        return ESP_FAIL;
    }

    ret = esp_https_ota_finish(ota_handle);
    if (ret == ESP_OK) {
        ESP_LOGI(TAG, "OTA successful, restarting...");
        esp_restart();
    }

    return ret;
}
```

### 手动 OTA（使用 esp_ota_ops）

```c
#include "esp_ota_ops.h"
#include "esp_log.h"

static const char *TAG = "ota_manual";

void manual_ota_example(const uint8_t *firmware_data, size_t firmware_size)
{
    // 获取下一个可用的 OTA 分区
    const esp_partition_t *update_partition = esp_ota_get_next_update_partition(NULL);
    if (update_partition == NULL) {
        ESP_LOGE(TAG, "No OTA partition found");
        return;
    }

    ESP_LOGI(TAG, "Writing to partition: %s at offset 0x%lx",
             update_partition->label, update_partition->address);

    // 开始 OTA
    esp_ota_handle_t ota_handle;
    ESP_ERROR_CHECK(esp_ota_begin(update_partition, firmware_size, &ota_handle));

    // 写入固件数据（实际应用中分块写入）
    ESP_ERROR_CHECK(esp_ota_write(ota_handle, firmware_data, firmware_size));

    // 结束并验证
    ESP_ERROR_CHECK(esp_ota_end(ota_handle));

    // 设置启动分区
    ESP_ERROR_CHECK(esp_ota_set_boot_partition(update_partition));

    ESP_LOGI(TAG, "OTA complete, restarting...");
    esp_restart();
}
```

### OTA 回滚保护

```c
#include "esp_ota_ops.h"

void app_main(void)
{
    // 检查当前固件是否已被标记为有效
    esp_ota_img_states_t state;
    const esp_partition_t *running = esp_ota_get_running_partition();

    if (esp_ota_get_state_partition(running, &state) == ESP_OK) {
        if (state == ESP_OTA_IMG_PENDING_VERIFY) {
            // 首次启动新固件，进行自检
            bool app_is_valid = perform_self_test();

            if (app_is_valid) {
                // 自检通过，标记固件为有效
                esp_ota_mark_app_valid_cancel_rollback();
                ESP_LOGI(TAG, "Firmware marked valid");
            } else {
                // 自检失败，回滚到上一个版本
                ESP_LOGE(TAG, "Self-test failed, rolling back");
                esp_ota_mark_app_invalid_rollback_and_reboot();
            }
        }
    }

    // 正常业务逻辑...
}
```

## 常见错误

1. **忘记处理 OTA 分区**：不调用 `esp_ota_get_next_update_partition()` 直接硬编码分区地址，分区表变更时代码会出错。
2. **未实现回滚机制**：新固件有 bug 时设备变砖。应使用 `ESP_OTA_IMG_PENDING_VERIFY` 状态配合自检逻辑。
3. **HTTP 而非 HTTPS**：使用 HTTP 下载固件容易被中间人攻击替换固件。生产环境必须使用 HTTPS 并验证服务器证书。
4. **未检查固件大小**：固件超过分区大小会导致写入失败。在 `esp_ota_begin()` 前应检查可用空间。
5. **断电恢复不完善**：OTA 过程中断电后设备应能正常启动到原有固件，`esp_ota_get_running_partition()` 会返回正确的活动分区。

## 调试方法

- 使用 `idf.py partition-table` 查看当前分区表布局。
- `esp_ota_get_running_partition()` 和 `esp_ota_get_state_partition()` 检查当前运行状态。
- 在 menuconfig 中启用 `CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE` 以支持回滚功能。
- 使用 `esptool.py read_flash` 读取 OTA data 分区验证切换逻辑。
- 通过 `CONFIG_ESP_HTTP_CLIENT_ENABLE_HTTPS` 和证书配置验证 HTTPS 连接。

## 面试问题

1. **ESP32 OTA 的 A/B 分区机制是如何工作的？**
   两个 app 分区交替使用。OTA 写入非活动分区，完成后修改 otadata 标记指向新分区，重启后从新分区启动。如果新固件有问题，可以通过回滚机制切回旧分区。

2. **如何防止 OTA 更新后设备变砖？**
   使用 `esp_ota_mark_app_valid_cancel_rollback()` 和 `ESP_OTA_IMG_PENDING_VERIFY` 状态。新固件首次启动时执行自检，通过后才标记为有效，否则自动回滚。

3. **OTA 过程中 Wi-Fi 断开怎么办？**
   `esp_https_ota_perform()` 会返回错误，代码应调用 `esp_https_ota_abort()` 清理资源。已写入的数据不会影响当前运行的固件，设备继续正常工作，下次重启后仍运行旧固件。

## 相关链接

- [ESP-IDF OTA 文档](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/api-reference/system/ota.html)
- [ESP-IDF HTTPS OTA 示例](https://github.com/espressif/esp-idf/tree/examples/system/ota/advanced_https_ota)
- [ESP-IDF 分区表文档](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/api-guides/partition-tables.html)
