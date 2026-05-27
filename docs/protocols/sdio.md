# SDIO

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：SDIO 是 SD 卡的标准接口，支持 1-bit 和 4-bit 数据模式，配合 FATFS 实现文件系统。

## 它解决什么问题？

嵌入式系统经常需要存储大量数据：数据采集的日志、固件升级包、音频文件、配置文件等。SPI Flash 容量有限且没有文件系统标准，EEPROM 更小。SD 卡提供了大容量（几 GB 到几 TB）、低成本、可插拔的存储方案。SDIO（SD Input/Output）是 SD 卡的标准接口协议，支持 1-bit 和 4-bit 数据模式，时钟频率可达 50 MHz（高速模式），远快于 SPI 模式。

除了 SD 卡，SDIO 接口也可以连接其他 SDIO 设备（如 WiFi 模块 SDIO 接口的 ESP32）。SD 卡规范向下兼容：支持 SDIO 模式和 SPI 模式，大多数 MCU 的 SPI 外设也能驱动 SD 卡，但速度较慢。

在实际嵌入式开发中，SD 卡通常配合 FATFS 文件系统使用。FATFS 是一个开源的 FAT 文件系统实现，支持 FAT12/16/32，可以运行在资源受限的 MCU 上，让 SD 卡上的文件能被电脑直接读取。

## 嵌入式常见场景

- **数据采集记录**：环境监测站将传感器数据以 CSV 格式写入 SD 卡，定期取出分析。MCU 使用 FATFS 创建日志文件，每天一个文件。
- **固件升级**：将固件 bin 文件放入 SD 卡，插入设备后 MCU 自动检测并执行固件升级（OTA 的离线方案）。
- **多媒体播放**：MP3 播放器、数码相框等设备从 SD 卡读取音频/图片文件，通过 DAC 或 LCD 播放。

## 最小代码/电路示例

### SD 卡引脚定义 (SD 模式)

```
Pin 1: CD/DAT3  (Card Detect / Data 3)
Pin 2: CMD      (Command / Response)
Pin 3: VSS      (Ground)
Pin 4: VDD      (3.3V Power)
Pin 5: CLK      (Clock)
Pin 6: VSS      (Ground)
Pin 7: DAT0     (Data 0)
Pin 8: DAT1     (Data 1, 4-bit 模式)
Pin 9: DAT2     (Data 2, 4-bit 模式)
```

### 1-bit vs 4-bit 模式对比

```
1-bit 模式: CLK + CMD + DAT0 = 3 根信号线 (最简单)
4-bit 模式: CLK + CMD + DAT0-DAT3 = 6 根信号线 (速度快4倍)
SPI 模式:   SCLK + MOSI + MISO + CS = 4 根信号线 (兼容性最好)
```

### STM32 SDIO + FATFS 示例

```c
#include "fatfs.h"
#include <stdio.h>

FATFS fs;
FIL fil;
FRESULT fres;

void SD_Card_WriteLog(const char *filename, const char *data) {
    // 挂载文件系统
    fres = f_mount(&fs, "", 1);
    if (fres != FR_OK) {
        // 挂载失败，可能是 SD 卡未插入或格式不对
        return;
    }

    // 打开文件（追加模式）
    fres = f_open(&fil, filename, FA_WRITE | FA_OPEN_APPEND);
    if (fres != FR_OK) {
        return;
    }

    // 写入数据
    UINT bytes_written;
    f_write(&fil, data, strlen(data), &bytes_written);

    // 关闭文件（刷新缓存）
    f_close(&fil);
}

// 使用示例
void DataLogger_Task(void) {
    char log_buf[128];
    float temperature = ReadTemperature();  // 读取传感器
    snprintf(log_buf, sizeof(log_buf), "%.2f\r\n", temperature);
    SD_Card_WriteLog("datalog.csv", log_buf);
}
```

## 常见错误

1. **电源不稳定**：SD 卡在写入时瞬间电流可达 100mA 以上，如果电源不够稳定会导致写入失败甚至文件系统损坏。需要在 VDD 附近放 100nF + 10uF 去耦电容。
2. **未正确卸载就拔卡**：写入后没有调用 f_close() 或 f_mount(NULL) 就拔卡，数据可能还在缓冲区中没有写入 SD 卡，导致数据丢失。
3. **SD 卡格式问题**：FATFS 默认支持 FAT16/FAT32，大容量 SD 卡（>32GB）通常格式化为 exFAT，需要在 FATFS 配置中启用 exFAT 支持。
4. **SPI 模式速率慢**：使用 SPI 模式时，时钟频率受 SPI 外设限制，可能只有几 MHz。SDIO 4-bit 模式可达 50 MHz × 4bit，速率差距很大。
5. **CMD 线和 DAT 线需要上拉**：SDIO 接口的 CMD 和 DAT 线需要 47-100kΩ 上拉电阻（需要 datasheet 验证），否则初始化可能失败。

## 调试方法

- **先用 SPI 模式测试**：SPI 模式接线简单、调试容易，确认 SD 卡能正常读写后再切换到 SDIO 模式。
- **CMD0/CMD8 测试**：SD 卡初始化序列从 CMD0（复位）开始，然后 CMD8（检查电压范围），再到 ACMD41（初始化）。每个命令都有响应，检查响应可以定位初始化在哪一步失败。
- **FATFS 错误码**：FRESULT 枚举值（FR_OK、FR_NO_FILE、FR_DISK_ERR 等）可以直接定位问题。
- **用电脑检查 SD 卡**：将 SD 卡取出插电脑，检查文件系统是否正常、文件内容是否正确。

## 面试问题

**Q1：SDIO 模式和 SPI 模式有什么区别？各适合什么场景？**

A：SDIO 模式：使用专用的 SDIO 外设，支持 1-bit/4-bit，速率高（最高 50MHz × 4bit = 25 MB/s），需要 CMD + DAT0-3 + CLK 线。SPI 模式：使用通用 SPI 外设，只有 1-bit，速率较低（通常 < 10 MB/s），接线简单。如果 MCU 有 SDIO 外设且对速率有要求，用 SDIO 模式；如果引脚紧张或 MCU 没有 SDIO 外设，用 SPI 模式。

**Q2：FATFS 的工作流程是什么？**

A：1）f_mount() 挂载文件系统（读取 SD 卡的 MBR 和 BPB 获取分区信息）。2）f_open() 打开或创建文件。3）f_read()/f_write() 读写数据。4）f_close() 关闭文件（将缓冲区数据写入 SD 卡）。5）f_mount(NULL) 卸载文件系统。关键点：写入后必须 f_close() 才能保证数据落盘。

**Q3：如何保证 SD 卡数据不丢失？**

A：1）每次写入后立即 f_close()。2）使用 f_sync() 定期刷新缓冲区。3）在断电检测中断中优先调用 f_close()。4）使用双文件交替写入（写 A 文件时 B 文件作为备份）。5）在文件开头写校验和，读取时验证完整性。

## 相关链接

- [SPI](spi.md) - SD 卡也支持 SPI 模式
- [通信协议总览](index.md)
