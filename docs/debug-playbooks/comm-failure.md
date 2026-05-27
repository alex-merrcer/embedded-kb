# 通信故障排查

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：通信故障的排查核心是"先看波形再改代码"，用逻辑分析仪抓取实际信号，对比协议规范找到差异点。

## 它解决什么问题？

嵌入式系统中，芯片之间、芯片与传感器之间、芯片与上位机之间的通信是最容易出问题的环节。I2C 设备读不到数据、SPI 数据错位、UART 乱码、CAN 总线丢帧——这些问题可能源于硬件（信号完整性、电平匹配、上拉电阻），也可能源于软件（时序配置、中断冲突、缓冲区溢出），还可能源于协议理解偏差（地址格式、ACK/NACK 时序）。

通信故障排查的核心方法论是：先抓波形，确认物理层信号是否正确；再分析协议层，确认数据帧格式是否符合预期；最后检查软件层，确认配置和逻辑是否正确。很多工程师一遇到通信问题就去改代码，但实际问题可能只是一个缺少上拉电阻的硬件设计缺陷。

逻辑分析仪是通信调试最重要的工具。它可以同时捕获多路数字信号的时序关系，解码各种通信协议（I2C、SPI、UART、CAN 等），直接显示传输的数据内容。对于嵌入式工程师来说，逻辑分析仪就像外科医生的手术刀——没有它，很多问题根本无法诊断。

## 嵌入式常见场景

- **I2C 设备无响应**：地址发送后收不到 ACK，可能是设备未上电、地址错误、或缺少上拉电阻。
- **SPI 数据错位**：读回的数据与预期不符，可能是时钟极性（CPOL）或相位（CPHA）配置错误。
- **UART 乱码**：接收到的数据全是乱码，通常是波特率不匹配或时钟源误差过大。

## 最小代码示例

```c
/*
 * I2C 通信故障排查辅助函数
 * 扫描 I2C 总线上所有响应的设备地址
 */
#include "stm32f1xx_hal.h"
#include <stdio.h>

extern I2C_HandleTypeDef hi2c1;

void i2c_scan(void) {
    printf("Scanning I2C bus...\n");

    for (uint8_t addr = 1; addr < 128; addr++) {
        HAL_StatusTypeDef status;
        status = HAL_I2C_IsDeviceReady(&hi2c1, (addr << 1), 2, 10);

        if (status == HAL_OK) {
            printf("  Found device at 0x%02X (7-bit)\n", addr);
        }
    }

    printf("Scan complete.\n");
}

/*
 * SPI 发送接收辅助函数（带错误检查）
 */
extern SPI_HandleTypeDef hspi1;

HAL_StatusTypeDef spi_transfer(uint8_t *tx, uint8_t *rx, uint16_t len) {
    HAL_StatusTypeDef status;

    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_4, GPIO_PIN_RESET);  /* CS low */
    status = HAL_SPI_TransmitReceive(&hspi1, tx, rx, len, 1000);
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_4, GPIO_PIN_SET);    /* CS high */

    if (status != HAL_OK) {
        printf("SPI error: %d\n", status);
        printf("  SPI SR = 0x%02lX\n", hspi1.Instance->SR);
    }

    return status;
}
```

## 常见错误

1. **I2C 缺少上拉电阻**：I2C 是开漏输出，需要外部上拉电阻将总线拉高。典型值为 4.7kΩ（标准模式）或 2.2kΩ（快速模式）。没有上拉电阻，SDA/SCL 始终为低，通信完全无法进行。
2. **SPI 时钟极性/相位不匹配**：主机和从机的 CPOL/CPHA 配置必须一致。常见的组合有 Mode 0（CPOL=0, CPHA=0）和 Mode 3（CPOL=1, CPHA=1），如果配错会导致数据采样位置偏移一位。
3. **UART 波特率误差过大**：如果芯片的 UART 时钟源无法精确分频出目标波特率（误差超过 2-3%），接收端就会采样错误。使用 8MHz HSE + PLL 通常比 8MHz HSI 精度更高。
4. **I2C 地址格式混淆**：7 位地址和 8 位地址（含 R/W 位）的区别。HAL 库通常使用 7 位地址左移一位的形式，即 `(addr << 1)`。
5. **片选信号管理不当**：SPI 通信时忘记拉低 CS，或者在两次传输之间意外释放 CS，导致从机状态机复位。

## 调试方法

**逻辑分析仪抓包流程：**

1. 连接探针：将逻辑分析仪的通道连接到通信信号线（SCL/SDA、SCK/MOSI/MISO/CS、TX/RX）。
2. 设置采样率：至少是信号频率的 4 倍以上。I2C 400kHz 至少需要 2MHz 采样率。
3. 设置触发条件：例如在 I2C 的 START 条件（SDA 下降沿时 SCL 为高）触发。
4. 使用协议解码器：Saleae Logic 等工具内置了 I2C/SPI/UART 解码器，直接显示传输的数据。

**I2C 常见故障速查：**

| 现象 | 可能原因 | 检查方法 |
|------|----------|----------|
| SCL/SDA 恒低 | 缺少上拉电阻 | 万用表测量空闲时电平 |
| NACK after address | 地址错误或设备未响应 | I2C scan 扫描总线 |
| 数据错位 | 时序问题 | 示波器检查 SDA/SCL 时序 |
| 间歇性失败 | 总线冲突或干扰 | 检查是否有多个主机 |

**UART 常见故障速查：**

| 现象 | 可能原因 | 检查方法 |
|------|----------|----------|
| 全是乱码 | 波特率不匹配 | 确认双方波特率设置 |
| 部分数据丢失 | 接收缓冲区溢出 | 检查中断优先级和处理速度 |
| 完全无数据 | TX/RX 接反或引脚配置错误 | 示波器检查 TX 引脚波形 |

## 面试问题

1. **I2C 设备读不到数据，你的排查步骤是什么？**
   参考答案：首先用万用表检查 SDA/SCL 空闲时是否为高电平（排除上拉电阻缺失）；然后用 I2C scan 程序扫描总线，确认设备是否响应；接着用逻辑分析仪抓取波形，检查地址字节是否正确、ACK 是否收到；最后检查软件配置（时钟速度、地址格式、超时设置）。

2. **SPI 通信数据不正确，如何判断是主机问题还是从机问题？**
   参考答案：用逻辑分析仪同时抓取 SCK、MOSI、MISO、CS 四路信号。检查：CS 是否在传输期间保持低电平？SCK 频率和极性是否正确？MOSI 上的数据是否与代码发送的一致？如果 MOSI 正确但 MISO 异常，问题在从机侧；如果 MOSI 就不对，问题在主机侧。

3. **如何设计一个可靠的嵌入式通信协议？**
   参考答案：至少包含帧头（用于同步）、长度字段、校验字段（CRC 或 checksum）、应答机制。考虑超时重传、序列号防重放、错误恢复机制。对于关键数据，增加 ACK/NACK 机制和重试逻辑。

## 相关链接

- [UART 收发框架](../code-templates/uart-framework.md)
- [I2C 设备驱动](../code-templates/i2c-driver.md)
- [SPI 设备驱动](../code-templates/spi-driver.md)
- [调试手册总览](index.md)
