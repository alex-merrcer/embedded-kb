# ESP32 型号对比

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：ESP32 系列包含多款芯片，核心差异在于 CPU 架构、无线协议支持、外设和成本，选型时需根据项目需求逐一匹配。

## 它解决什么问题？

ESP32 系列芯片型号众多，初学者或新项目选型时容易混淆。不同型号在 CPU 核心数、无线协议、USB 支持、PSRAM 容量、功耗等方面差异显著。错误的选型可能导致后期功能缺失或成本浪费。了解各型号的核心差异是项目规划的第一步。

## 嵌入式常见场景

1. **低成本 Wi-Fi 传感器节点**：只需要基本 Wi-Fi 连接和少量 GPIO，ESP32-C3 是最佳选择，成本最低且 RISC-V 架构易于维护。
2. **需要 USB 和 AI 推理的应用**：如 USB 摄像头或边缘 AI，ESP32-S3 提供 USB OTG 和向量指令加速，适合图像和音频处理。
3. **高吞吐量双模通信**：需要同时运行 Wi-Fi 和 BLE 且对性能有要求，原版 ESP32 双核架构提供更好的多任务能力。

## 功能对比表

| 特性 | ESP32 | ESP32-S2 | ESP32-S3 | ESP32-C3 |
|---|---|---|---|---|
| CPU 架构 | Xtensa 双核 LX6 | Xtensa 单核 LX7 | Xtensa 双核 LX7 | RISC-V 单核 |
| 主频 | 240 MHz | 240 MHz | 240 MHz | 160 MHz |
| Wi-Fi | 802.11 b/g/n | 802.11 b/g/n | 802.11 b/g/n | 802.11 b/g/n |
| Bluetooth | BT 4.2 + BLE | 无 | BLE 5.0 | BLE 5.0 |
| USB | 无 | USB OTG | USB OTG | USB Serial/JTAG |
| PSRAM 支持 | 最大 8 MB | 最大 8 MB | 最大 8 MB | 无 |
| Flash 支持 | 最大 16 MB | 最大 16 MB | 最大 16 MB | 最大 16 MB |
| ADC 通道 | 18 通道 (12-bit) | 20 通道 (12-bit) | 20 通道 (12-bit) | 5 通道 (12-bit) |
| GPIO 数量 | 34 | 43 | 45 | 22 |
| 低功耗模式 | Modem Sleep / Light Sleep / Deep Sleep | 同左 | 同左 | 同左 |
| Deep Sleep 电流 | 约 10 uA | 约 10 uA | 约 10 uA | 约 5 uA |
| 参考价格区间 | 中等 | 中等 | 中高 | 低 |

## 最小代码示例

```c
#include <stdio.h>
#include "esp_chip_info.h"
#include "esp_log.h"

static const char *TAG = "chip_info";

void app_main(void)
{
    esp_chip_info_t chip_info;
    esp_chip_info(&chip_info);

    ESP_LOGI(TAG, "Chip model: %s",
             chip_info.model == CHIP_ESP32   ? "ESP32"   :
             chip_info.model == CHIP_ESP32S2 ? "ESP32-S2" :
             chip_info.model == CHIP_ESP32S3 ? "ESP32-S3" :
             chip_info.model == CHIP_ESP32C3 ? "ESP32-C3" : "Unknown");

    ESP_LOGI(TAG, "Cores: %d, Revision: %d",
             chip_info.cores, chip_info.revision);
    ESP_LOGI(TAG, "Features: %s%s%s",
             (chip_info.features & CHIP_FEATURE_WIFI_BGN) ? "WiFi " : "",
             (chip_info.features & CHIP_FEATURE_BLE)      ? "BLE "  : "",
             (chip_info.features & CHIP_FEATURE_BT)       ? "BT "   : "");
}
```

## 常见错误

1. **为 ESP32-S2 编写 BLE 代码**：ESP32-S2 不支持蓝牙，移植代码前必须确认型号的无线能力。
2. **在 ESP32-C3 上依赖 PSRAM**：ESP32-C3 不支持 PSRAM，内存密集型应用需要选择其他型号。
3. **选型只看价格**：ESP32-C3 虽然便宜，但 GPIO 数量少、无 PSRAM、ADC 通道少，可能无法满足复杂外设需求。
4. **忽略 USB 差异**：ESP32-S2/S3 的 USB OTG 与 ESP32-C3 的 USB Serial/JTAG 功能完全不同，前者可做 USB Host/Device，后者仅用于调试和烧录。
5. **假设所有型号引脚兼容**：不同型号的 GPIO 编号、ADC 通道映射、strapping pins 都不同，硬件设计不能直接复制。

## 调试方法

- 使用 `esp_chip_info()` 在运行时打印芯片型号、核心数和功能标志。
- 在 `menuconfig` 中确认 `CONFIG_IDF_TARGET` 设置正确。
- 查看乐鑫官方的引脚布局图（pinout diagram）确认每个型号的可用 GPIO。
- 使用 `idf.py set-target <target>` 切换目标芯片，验证编译是否通过。

## 面试问题

1. **如果项目需要 BLE 5.0 和 USB OTG，应该选哪个型号？为什么？**
   ESP32-S3，它是唯一同时支持 BLE 5.0 和 USB OTG 的型号，且提供双核 LX7 处理器。

2. **ESP32 和 ESP32-S3 都是双核 240MHz，它们有什么区别？**
   ESP32-S3 使用更新的 LX7 核心（vs LX6），支持向量指令扩展、USB OTG、BLE 5.0，GPIO 更多，但不支持经典蓝牙。

3. **为什么 ESP32-C3 在低成本市场很受欢迎？**
   RISC-V 架构授权成本低、BLE 5.0 满足大部分短距通信需求、USB Serial/JTAG 省去外部调试器、22 个 GPIO 满足简单外设需求。

## 相关链接

- [ESP32 系列产品选型指南](https://www.espressif.com/en/products/socs)
- [ESP-IDF 支持的目标芯片](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/get-started/index.html)
