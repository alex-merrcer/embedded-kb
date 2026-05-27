# SPI

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：SPI 是用四根线实现的高速同步全双工通信，靠片选线选择设备。

## 它解决什么问题？

当嵌入式系统需要高速传输数据时，I2C 的速率（通常 400 kbps）就不够用了。SPI（Serial Peripheral Interface）由 Motorola 定义，使用独立的时钟线 SCLK 和全双工数据线（MOSI/MISO），没有地址机制，靠独立的片选线（SS/CS）选择设备。它的速率可以轻松达到几十 MHz，是 Flash 存储、LCD 显示、高速 ADC 等场景的首选。

SPI 的全双工特性意味着主机和从机可以同时发送和接收数据——每发一个 bit 的同时也能收一个 bit。这在某些场景（如读写 SPI Flash）中非常高效：发送地址的同时就能开始接收数据。

SPI 的主要缺点是需要为每个从机提供独立的片选线（GPIO），设备多了会占用大量引脚。另外 SPI 没有标准化的协议层，每个芯片厂商定义自己的命令集，移植性不如 I2C。

## 嵌入式常见场景

- **SPI Flash 读写**：W25Q128 等 NOR Flash 通过 SPI 存储固件、字库、图片等数据，读取速率可达几十 MB/s。
- **LCD/OLED 显示驱动**：ST7789、SSD1306 等显示屏通过 SPI 接收帧数据，刷新速率远高于 I2C 方案。
- **高速 ADC 采样**：ADS1256、MCP3208 等 ADC 通过 SPI 输出采样数据，速率可达数百 kSPS。

## 最小代码/电路示例

### SPI 连接图

```
    MCU (Master)          Slave 1 (Flash)       Slave 2 (LCD)
    ┌──────────┐          ┌──────────┐          ┌──────────┐
    │   MOSI ──┼──────────┤ DI       │          │          │
    │   MISO ──┼──────────┤ DO ──────┼──\       │          │
    │   SCLK ──┼──────────┤ CLK      │   \──────┼── DI     │
    │   SS1  ──┼──────────┤ CS       │          │          │
    │   SS2  ──┼─────────────────────────────────┼── CS     │
    └──────────┘          └──────────┘          └──────────┘
```

### SPI 四种模式 (CPOL/CPHA)

```
Mode 0: CPOL=0, CPHA=0  →  空闲低, 第一个边沿采样   (最常用)
Mode 1: CPOL=0, CPHA=1  →  空闲低, 第二个边沿采样
Mode 2: CPOL=1, CPHA=0  →  空闲高, 第一个边沿采样
Mode 3: CPOL=1, CPHA=1  →  空闲高, 第二个边沿采样
```

### STM32 SPI 发送接收示例

```c
#include "stm32f1xx_hal.h"

SPI_HandleTypeDef hspi1;

void SPI1_Init(void) {
    hspi1.Instance = SPI1;
    hspi1.Init.Mode = SPI_MODE_MASTER;
    hspi1.Init.Direction = SPI_DIRECTION_2LINES;
    hspi1.Init.DataSize = SPI_DATASIZE_8BIT;
    hspi1.Init.CLKPolarity = SPI_POLARITY_LOW;   // CPOL = 0
    hspi1.Init.CLKPhase = SPI_PHASE_1EDGE;       // CPHA = 0 → Mode 0
    hspi1.Init.NSS = SPI_NSS_SOFT;               // 软件控制片选
    hspi1.Init.BaudRatePrescaler = SPI_BAUDRATEPRESCALER_4;  // 需要 datasheet 验证实际速率
    HAL_SPI_Init(&hspi1);
}

// SPI 收发（全双工）
uint8_t SPI_TransferByte(uint8_t tx_data) {
    uint8_t rx_data;
    HAL_SPI_TransmitReceive(&hspi1, &tx_data, &rx_data, 1, 100);
    return rx_data;
}

// 读取 SPI Flash JEDEC ID
void Flash_ReadID(void) {
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_4, GPIO_PIN_RESET);  // CS 拉低
    SPI_TransferByte(0x9F);   // JEDEC ID 命令
    uint8_t mfg = SPI_TransferByte(0xFF);  // 制造商 ID
    uint8_t type = SPI_TransferByte(0xFF); // 存储类型
    uint8_t cap = SPI_TransferByte(0xFF);  // 容量
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_4, GPIO_PIN_SET);    // CS 拉高
    // 预期: mfg=0xEF(Winbond), type=0x40, cap=0x18(128Mbit)
    // 实际值需要 datasheet 验证
}
```

## 常见错误

1. **CPOL/CPHA 模式不匹配**：这是 SPI 最常见的错误。主机和从机的时钟极性和相位必须一致，否则采样位置错误，数据全是 0x00 或 0xFF。
2. **片选信号管理不当**：SPI 传输期间 CS 必须保持低电平。传输完成后必须拉高 CS，否则从机可能无法正确锁存数据。
3. **MOSI/MISO 接错**：主机的 MOSI（Master Out Slave In）应接从机的 DI/SDI；主机的 MISO 应接从机的 DO/SDO。不同芯片的引脚命名不统一，容易混淆。
4. **总线上多个设备驱动冲突**：当使用多个从机且共享 MOSI/MISO 线时，未被选中的从机的 MISO 引脚应处于高阻态（三态），否则会与当前设备冲突。
5. **速率设置不当**：时钟频率过高超出从机支持范围，导致数据错误。应根据从机 datasheet 的最大时钟频率设置分频系数。

## 调试方法

- **逻辑分析仪**：同时抓取 SCLK、MOSI、MISO、CS 四路信号，逐 bit 对照协议规范验证数据正确性。
- **检查模式配置**：用示波器看 SCLK 空闲电平（CPOL）和数据采样沿（CPHA），与从机 datasheet 对比。
- **JEDEC ID 测试**：对 SPI Flash 先发送读 ID 命令（0x9F），确认能读到正确的厂商和容量信息，这是验证 SPI 基本通信是否正常的快速方法。
- **降低速率测试**：如果高速通信有问题，先用最低速率（如分频 256）测试，确认基本功能后再提高速率。

## 面试问题

**Q1：SPI 的四种模式有什么区别？如何选择？**

A：SPI 模式由 CPOL（时钟极性）和 CPHA（时钟相位）决定。CPOL 决定空闲时 SCLK 是高还是低；CPHA 决定数据在第一个还是第二个时钟边沿采样。选择哪种模式取决于从机 datasheet 的规定。最常用的是 Mode 0（CPOL=0, CPHA=0），即空闲低电平、上升沿采样。

**Q2：SPI 和 I2C 各适合什么场景？如何选择？**

A：SPI 适合高速场景（Flash、LCD、高速 ADC），优点是速率高、全双工、协议简单；缺点是需要更多引脚（每多一个从机多一根 CS）。I2C 适合低速多设备场景（传感器、EEPROM），优点是只需两根线、有地址机制；缺点是速率较低、半双工。如果引脚充裕且速率要求高，选 SPI；如果引脚紧张且设备多、速率要求不高，选 I2C。

**Q3：如何在 SPI 总线上挂多个从机？**

A：有两种方案：1）每个从机独立 CS 线（推荐），通过软件选择拉低哪个 CS 来选中设备，MOSI/MISO/SCLK 共享。2）使用译码器（如 74HC138）减少 CS 线数量。注意未被选中的从机 MISO 引脚必须能三态输出，否则会冲突。

## 相关链接

- [I2C](i2c.md) - 另一种常用的板内通信总线
- [SDIO](sdio.md) - SD 卡也用 SPI 模式
- [通信协议总览](index.md)
