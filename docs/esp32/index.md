# ESP32 总览

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：ESP32 是乐鑫推出的低成本、高集成度 Wi-Fi + 蓝牙 SoC 系列，是嵌入式 IoT 开发中最常用的无线微控制器平台之一。

## 它解决什么问题？

传统嵌入式项目中，无线通信模块往往需要额外的芯片和驱动开发，增加了硬件复杂度和成本。ESP32 系列将 Wi-Fi、蓝牙、处理器、外设集成在单颗芯片上，让开发者能够以极低的成本快速构建联网设备。

ESP32 系列覆盖了从高性能双核到低功耗单核的多种需求。ESP32 提供 Xtensa 双核处理器和丰富的外设；ESP32-S2 增加了 USB OTG 支持；ESP32-S3 增强了 AI 加速能力并支持 USB 和 BLE 5.0；ESP32-C3 则采用 RISC-V 架架，在保持低成本的同时提供了足够的性能。

该系列芯片拥有庞大的开源社区和成熟的 ESP-IDF 开发框架，支持 FreeRTOS、丰富的驱动库和云平台对接，大幅降低了 IoT 产品的开发门槛。

## 嵌入式常见场景

1. **智能家居设备**：智能插座、灯控、传感器节点等需要 Wi-Fi 连接到云平台或手机 App 的场景。ESP32 的低功耗模式和 STA/AP 双模式切换能力非常适合这类应用。
2. **工业数据采集**：通过 Wi-Fi 或蓝牙将传感器数据上传到边缘网关或云端。ESP32 的多通道 ADC 和丰富 GPIO 可以直接连接多种传感器。
3. **BLE 信标与网关**：利用 BLE 功能实现室内定位、资产追踪或作为 BLE-Wi-Fi 网关，将蓝牙设备数据转发到云端。
4. **原型开发与教育**：ESP32 开发板价格低廉，配合 Arduino 或 ESP-IDF 框架，适合快速原型验证和嵌入式教学。

## 最小代码示例

```c
#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_log.h"
#include "driver/gpio.h"

#define BLINK_GPIO GPIO_NUM_2

static const char *TAG = "main";

void app_main(void)
{
    // Configure GPIO
    gpio_reset_pin(BLINK_GPIO);
    gpio_set_direction(BLINK_GPIO, GPIO_MODE_OUTPUT);

    ESP_LOGI(TAG, "ESP32 blink started");

    int level = 0;
    while (1) {
        gpio_set_level(BLINK_GPIO, level);
        level = !level;
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}
```

## 常见错误

1. **混淆 ESP32 型号**：不同型号的外设、引脚映射和功能差异很大，在 menuconfig 和代码中必须选择正确的 target（如 `esp32s3`、`esp32c3`）。
2. **忽视电源要求**：ESP32 在 Wi-Fi 发射瞬间峰值电流可达 350mA 以上，使用劣质 USB 线或不稳定的 3.3V 供电会导致反复重启。
3. **未初始化 NVS 就使用 Wi-Fi**：Wi-Fi 驱动依赖 NVS 存储校准数据，忘记调用 `nvs_flash_init()` 会导致 Wi-Fi 初始化失败。
4. **GPIO 引脚冲突**：部分 GPIO 在启动时有特殊电平要求（strapping pins），误用可能导致启动模式异常。
5. **栈空间不足**：ESP32 任务默认栈大小为 4096 字节，涉及网络和 JSON 解析时容易栈溢出。

## 调试方法

- 使用 `idf.py monitor` 查看串口日志，支持地址到源码行的回溯（backtrace）。
- 配置 `CONFIG_FREERTOS_USE_TRACE_FACILITY` 和 `CONFIG_FREERTOS_GENERATE_RUN_TIME_STATS` 查看任务运行时统计。
- 使用 `esp_log_level_set()` 动态调整模块日志级别。
- 对于 Wi-Fi 问题，启用 `CONFIG_ESP_WIFI_DEBUG_LOG_ENABLE` 获取详细日志。
- 使用 `esp_system_abort()` 和 core dump 功能获取崩溃时的完整内存快照。

## 面试问题

1. **ESP32、ESP32-S3 和 ESP32-C3 的主要区别是什么？分别适合什么场景？**
   考察对乐鑫产品线的理解：架构差异（Xtensa vs RISC-V）、外设差异（USB、BLE 版本、AI 加速）、成本和功耗权衡。

2. **ESP32 的 Wi-Fi 和 BLE 可以同时工作吗？需要注意什么？**
   可以共存，但共享射频资源需要时分复用，ESP-IDF 的 coexistence 机制会自动调度，但高吞吐场景下可能出现延迟增加。

3. **如何为 ESP32 项目选择合适的分区表（partition table）？**
   考察对 flash 布局的理解：OTA 场景需要双 app 分区、NVS 分区大小规划、以及 spiffs/littlefs 数据分区的放置。

## 相关链接

- [ESP-IDF 编程指南](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/)
- [ESP32 系列芯片对比](https://www.espressif.com/en/products/socs)
- [ESP32 技术参考手册](https://www.espressif.com/sites/default/files/documentation/esp32_technical_reference_manual_en.pdf)
