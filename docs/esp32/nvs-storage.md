# NVS 存储

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：NVS（Non-Volatile Storage）是 ESP-IDF 提供的键值对存储系统，将数据持久化到 Flash 中，适合保存配置参数和设备状态。

## 它解决什么问题？

嵌入式设备断电后 RAM 中的数据会丢失。设备的 Wi-Fi 配置、校准参数、用户设置等需要在重启后保留。虽然可以直接操作 Flash，但 Flash 的擦写特性（按扇区擦除、写入前必须擦除）使得直接操作既复杂又容易出错。NVS 提供了简洁的键值对 API，内部处理 Flash 的擦写对齐、磨损均衡和数据完整性校验。

## 嵌入式常见场景

1. **保存 Wi-Fi 凭证**：将 SSID 和密码存储到 NVS，设备重启后自动读取并连接，无需硬编码。
2. **设备运行计数**：记录设备重启次数、累计运行时间等统计数据。
3. **校准数据存储**：ADC 校准参数、传感器偏移量等工厂校准数据持久化保存。

## 最小代码示例

```c
#include <stdio.h>
#include "nvs_flash.h"
#include "nvs.h"
#include "esp_log.h"

static const char *TAG = "nvs";

void nvs_example(void)
{
    // 初始化 NVS
    esp_err_t ret = nvs_flash_init();
    if (ret == ESP_ERR_NVS_NO_FREE_PAGES ||
        ret == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        // NVS 分区损坏或版本不匹配，擦除后重试
        ESP_ERROR_CHECK(nvs_flash_erase());
        ESP_ERROR_CHECK(nvs_flash_init());
    }

    // 打开 NVS 命名空间
    nvs_handle_t handle;
    ESP_ERROR_CHECK(nvs_open("storage", NVS_READWRITE, &handle));

    // 写入整数
    int32_t boot_count = 0;
    nvs_get_i32(handle, "boot_count", &boot_count);
    boot_count++;
    ESP_LOGI(TAG, "Boot count: %ld", boot_count);
    nvs_set_i32(handle, "boot_count", boot_count);

    // 写入字符串
    nvs_set_str(handle, "device_name", "ESP32-Node-01");

    // 写入 blob（二进制数据）
    float calibration[3] = {1.02f, 0.98f, 1.00f};
    nvs_set_blob(handle, "cal_data", calibration, sizeof(calibration));

    // 提交写入（必须调用，否则数据不会持久化）
    ESP_ERROR_CHECK(nvs_commit(handle));

    // 读取字符串
    char name[32] = {0};
    size_t name_len = sizeof(name);
    if (nvs_get_str(handle, "device_name", name, &name_len) == ESP_OK) {
        ESP_LOGI(TAG, "Device name: %s", name);
    }

    // 读取 blob
    float read_cal[3] = {0};
    size_t cal_len = sizeof(read_cal);
    if (nvs_get_blob(handle, "cal_data", read_cal, &cal_len) == ESP_OK) {
        ESP_LOGI(TAG, "Cal: %.2f %.2f %.2f",
                 read_cal[0], read_cal[1], read_cal[2]);
    }

    // 关闭句柄
    nvs_close(handle);
}

void app_main(void)
{
    nvs_example();
}
```

## NVS 支持的数据类型

| 类型 | API 写入 | API 读取 | 用途 |
|---|---|---|---|
| int8_t | `nvs_set_i8` | `nvs_get_i8` | 小整数 |
| int16_t | `nvs_set_i16` | `nvs_get_i16` | 短整数 |
| int32_t | `nvs_set_i32` | `nvs_get_i32` | 标准整数 |
| int64_t | `nvs_set_i64` | `nvs_get_i64` | 长整数 |
| uint8_t | `nvs_set_u8` | `nvs_get_u8` | 小无符号数 |
| uint16_t | `nvs_set_u16` | `nvs_get_u16` | 短无符号数 |
| uint32_t | `nvs_set_u32` | `nvs_get_u32` | 无符号整数 |
| uint64_t | `nvs_set_u64` | `nvs_get_u64` | 无符号长整数 |
| string | `nvs_set_str` | `nvs_get_str` | 字符串 |
| blob | `nvs_set_blob` | `nvs_get_blob` | 二进制数据 |

## 常见错误

1. **忘记调用 `nvs_commit()`**：`nvs_set_xxx` 只写入缓存，不调用 `nvs_commit()` 则断电后数据丢失。
2. **NVS 分区大小不足**：默认分区表中 NVS 分区通常为 24KB，存储大量 blob 数据时可能不够，需要自定义分区表。
3. **字符串长度未初始化**：调用 `nvs_get_str()` 前，`size_t` 参数必须初始化为缓冲区大小，否则可能返回 `ESP_ERR_NVS_INVALID_LENGTH`。
4. **多任务并发访问**：NVS 句柄不是线程安全的，多任务同时操作同一命名空间需要用互斥锁保护。
5. **未处理初始化失败**：NVS 分区损坏时 `nvs_flash_init()` 会返回错误，必须处理这种情况（擦除后重新初始化）。

## 调试方法

- 使用 `idf.py nvse` 或 `nvs_flash_read()` 查看 NVS 分区原始内容。
- 通过 `nvs_get_stats()` 查看命名空间的键值对数量和已用空间。
- 自定义分区表中增大 NVS 分区大小以容纳更多数据。
- 使用 `nvs_erase_key()` 和 `nvs_erase_all()` 清理不需要的数据。
- 配置 `CONFIG_NVS_ENCRYPTION` 启用 NVS 加密保护敏感数据。

## 面试问题

1. **NVS 和 SPIFFS/LittleFS 有什么区别？各适合什么场景？**
   NVS 是键值对存储，适合小量结构化数据（配置、校准值）；SPIFFS/LittleFS 是文件系统，适合存储文件（固件、图片、日志）。NVS 有磨损均衡，频繁更新少量键值时更可靠。

2. **NVS 的磨损均衡是如何工作的？**
   NVS 将数据分散写入 Flash 的不同位置，避免反复擦写同一扇区。当空间不足时，自动压缩和迁移活跃数据，释放已删除键占用的空间。

3. **如何在多任务环境下安全使用 NVS？**
   两种方式：使用 `nvs_open()` 为每个任务获取独立句柄；或者用互斥锁保护共享句柄的读写操作。

## 相关链接

- [ESP-IDF NVS 文档](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/api-reference/storage/nvs_flash.html)
- [ESP-IDF NVS 示例](https://github.com/espressif/esp-idf/tree/master/examples/storage/nvs)
