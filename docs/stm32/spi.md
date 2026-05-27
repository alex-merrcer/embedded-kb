# SPI

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：SPI 是一种高速全双工同步串行总线，通过四根线（SCK、MOSI、MISO、CS）实现主从设备间的快速数据交换。

## 它解决什么问题？

当嵌入式系统需要高速数据传输时，I2C 的 400kHz 就显得力不从心了。SPI（Serial Peripheral Interface）可以轻松达到几 MHz 甚至几十 MHz 的时钟频率，适合对速度要求高的场景：Flash 存储器读写、LCD 屏幕刷新、高速 ADC 数据采集、SD 卡操作等。

SPI 采用主从架构，主机控制时钟线 SCK，通过 CS（Chip Select）片选线选择从机。全双工意味着主机发送数据的同时可以接收数据（MOSI 和 MISO 同时工作）。代价是每个从机需要一根独立的 CS 线，引脚消耗比 I2C 多。

## SPI 信号线

| 信号 | 方向 | 说明 |
|------|------|------|
| SCK (SCLK) | 主 → 从 | 时钟信号，由主机产生 |
| MOSI | 主 → 从 | 主机发送数据线 |
| MISO | 从 → 主 | 从机发送数据线 |
| CS (NSS) | 主 → 从 | 片选信号，低电平有效 |

## SPI 四种模式（CPOL/CPHA）

| 模式 | CPOL | CPHA | 时钟空闲电平 | 数据采样边沿 |
|------|------|------|-------------|-------------|
| Mode 0 | 0 | 0 | 低 | 第一个边沿（上升沿）采样 |
| Mode 1 | 0 | 1 | 低 | 第二个边沿（下降沿）采样 |
| Mode 2 | 1 | 0 | 高 | 第一个边沿（下降沿）采样 |
| Mode 3 | 1 | 1 | 高 | 第二个边沿（上升沿）采样 |

> 最常用的是 Mode 0（CPOL=0, CPHA=0）和 Mode 3（CPOL=1, CPHA=1）。

## 嵌入式常见场景

- **Flash 存储**：W25Q128 等 SPI NOR Flash 用于存储固件、字库、图片等大容量数据。
- **LCD 驱动**：ST7789、ILI9341 等 TFT 屏幕通过 SPI 接口刷新显示内容。
- **传感器通信**：ADXL345（加速度计）、LIS3DH（陀螺仪）等高速传感器使用 SPI 接口。

## 最小代码示例

```c
// STM32F4xx - SPI1 全双工发送接收 (PA5=SCK, PA6=MISO, PA7=MOSI, PA4=CS)
#include "stm32f4xx_hal.h"

SPI_HandleTypeDef hspi1;

void SPI1_Init(void)
{
    __HAL_RCC_SPI1_RCC_ENABLE();
    __HAL_RCC_GPIOA_RCC_ENABLE();

    // SCK, MOSI, MISO 复用推挽
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin = GPIO_PIN_5 | GPIO_PIN_7; // SCK, MOSI
    gpio.Mode = GPIO_MODE_AF_PP;
    gpio.Pull = GPIO_NOPULL;
    gpio.Speed = GPIO_SPEED_FREQ_VERY_HIGH;
    gpio.Alternate = GPIO_AF5_SPI1;
    HAL_GPIO_Init(GPIOA, &gpio);

    gpio.Pin = GPIO_PIN_6; // MISO
    gpio.Mode = GPIO_MODE_AF_PP;
    gpio.Pull = GPIO_NOPULL;
    HAL_GPIO_Init(GPIOA, &gpio);

    // CS 片选 (软件控制)
    gpio.Pin = GPIO_PIN_4;
    gpio.Mode = GPIO_MODE_OUTPUT_PP;
    gpio.Pull = GPIO_NOPULL;
    gpio.Speed = GPIO_SPEED_FREQ_HIGH;
    HAL_GPIO_Init(GPIOA, &gpio);
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_4, GPIO_PIN_SET); // 默认不选中

    // SPI 配置
    hspi1.Instance = SPI1;
    hspi1.Init.Mode = SPI_MODE_MASTER;
    hspi1.Init.Direction = SPI_DIRECTION_2LINES;
    hspi1.Init.DataSize = SPI_DATASIZE_8BIT;
    hspi1.Init.CLKPolarity = SPI_POLARITY_LOW;   // CPOL = 0
    hspi1.Init.CLKPhase = SPI_PHASE_1EDGE;       // CPHA = 0
    hspi1.Init.NSS = SPI_NSS_SOFT;               // 软件控制 CS
    hspi1.Init.BaudRatePrescaler = SPI_BAUDRATEPRESCALER_8; // APB2=84MHz, 84/8=10.5MHz
    hspi1.Init.FirstBit = SPI_FIRSTBIT_MSB;
    HAL_SPI_Init(&spi1);
}

// SPI 收发一个字节
uint8_t SPI_TransferByte(uint8_t tx_data)
{
    uint8_t rx_data;
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_4, GPIO_PIN_RESET); // CS 拉低
    HAL_SPI_TransmitReceive(&hspi1, &tx_data, &rx_data, 1, HAL_MAX_DELAY);
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_4, GPIO_PIN_SET);   // CS 拉高
    return rx_data;
}
```

## 常见错误

1. **CPOL/CPHA 配置错误**：SPI 模式必须与从设备匹配。如果从设备要求 Mode 0 而主机配置为 Mode 3，数据采样边沿错位，通信完全失败。
2. **CS 片选时序错误**：CS 必须在通信开始前拉低，通信结束后拉高。如果 CS 时序不对，从设备不会响应。
3. **MISO 浮空**：当多个从机挂载在同一 SPI 总线上时，未被选中的从机的 MISO 应该设为高阻态，否则会干扰总线。
4. **时钟频率超限**：从设备有最大 SPI 时钟频率限制（如 W25Q Flash 通常 80MHz），主机时钟不能超过从设备的限制。
5. **全双工误解**：SPI 是全双工的，发送的同时一定在接收。如果只需要发送而忽略接收数据，MISO 线上的数据仍然存在。

## 调试方法

- **逻辑分析仪**：同时观察 SCK、MOSI、MISO、CS 四根线的时序，确认 CPOL/CPHA 和数据内容。
- **示波器**：测量 SCK 频率和信号质量，确认上升沿/下降沿是否干净。
- **环回测试**：将 MOSI 和 MISO 短接，发送的数据应该被原样收到。
- **读取设备 ID**：大多数 SPI 设备支持读取设备 ID 命令（如 Flash 的 JEDEC ID），可以用来验证通信是否正常。
- **HAL 状态检查**：检查 `HAL_SPI_TransmitReceive()` 的返回值。

## 面试问题

**Q1：SPI 的四种模式怎么理解？**

CPOL 决定时钟空闲时的电平：CPOL=0 空闲为低，CPOL=1 空闲为高。CPHA 决定数据在哪个时钟边沿采样：CPHA=0 在第一个边沿采样，CPHA=1 在第二个边沿采样。四种组合对应 Mode 0-3。选择哪种模式取决于从设备的数据手册，最常见的是 Mode 0 和 Mode 3。记住：CPHA=0 时数据在 CS 拉低后立即有效。

**Q2：SPI 和 I2C 怎么选？**

SPI 速度快（可达几十 MHz）、全双工、协议简单，但引脚多（每增加一个从机多一根 CS 线）。I2C 速度慢（最高 3.4MHz）、半双工、协议复杂，但引脚少（只有 2 根线，从机靠地址区分）。一般原则：高速数据传输用 SPI（Flash、LCD），低速传感器网络用 I2C（温度、气压、EEPROM）。

**Q3：SPI 的 NSS（片选）有几种管理方式？**

三种：(1) 软件管理：GPIO 手动控制 CS，最灵活，推荐使用；(2) 硬件管理输出：STM32 自动控制 CS，只能用于单从机场景；(3) 硬件管理输入：STM32 作为从机时，CS 由主机控制。实际项目中几乎都用软件管理，因为可以精确控制 CS 时序、支持多从机。

## 相关链接

- [GPIO](gpio.md)（SPI 引脚复用、CS 片选）
- [系统时钟 RCC](rcc-clock.md)（SPI 时钟分频）
- [DMA](dma.md)（SPI + DMA 高速传输）
- [I2C](i2c.md)（另一种串行总线对比）
