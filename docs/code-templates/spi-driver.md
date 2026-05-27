# SPI 设备驱动

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：SPI 驱动的核心是管理片选信号和时钟配置，通过全双工传输实现高速数据交换。

## 它解决什么问题？

SPI（Serial Peripheral Interface）是嵌入式中最常用的高速同步通信接口，速度可达几十 MHz，远超 I2C 和 UART。SPI 使用四根线：SCK（时钟）、MOSI（主出从入）、MISO（主入从出）、CS（片选）。每个从设备有独立的 CS 线，主机通过拉低 CS 来选中目标设备。

与 I2C 不同，SPI 没有标准的地址机制和 ACK 机制，通信协议完全由从设备决定。有些设备使用寄存器映射（类似 I2C），有些使用命令字节，有些使用固定长度的数据帧。因此 SPI 驱动通常需要针对具体设备编写。

SPI 驱动的关键问题包括：时钟极性/相位配置（CPOL/CPHA，共 4 种模式）、片选信号管理（何时拉低/拉高）、DMA 传输（大数据量时减轻 CPU 负担）、以及全双工操作（同时发送和接收）。

## 嵌入式常见场景

- **Flash 存储器读写**：SPI NOR Flash（如 W25Qxx）的读写擦除操作。
- **传感器数据采集**：高速 ADC（如 ADS1256）、陀螺仪（如 MPU6500）等使用 SPI 接口。
- **显示屏驱动**：OLED、TFT 等显示屏通过 SPI 接收显示数据。

## 最小代码示例

```c
/*
 * SPI 设备驱动模板
 * 支持片选管理、DMA 传输、错误处理
 */
#include "stm32f1xx_hal.h"
#include <stdio.h>
#include <string.h>

/* ========== SPI 设备句柄 ========== */
typedef struct {
    SPI_HandleTypeDef *hspi;
    GPIO_TypeDef      *cs_port;
    uint16_t           cs_pin;
    uint32_t           timeout;
} spi_dev_t;

/* ========== 片选控制 ========== */
static void spi_cs_low(spi_dev_t *dev) {
    HAL_GPIO_WritePin(dev->cs_port, dev->cs_pin, GPIO_PIN_RESET);
}

static void spi_cs_high(spi_dev_t *dev) {
    HAL_GPIO_WritePin(dev->cs_port, dev->cs_pin, GPIO_PIN_SET);
}

/* ========== 基础传输 ========== */

/* 全双工传输（同时发送和接收） */
int spi_transfer(spi_dev_t *dev, const uint8_t *tx, uint8_t *rx, uint16_t len) {
    HAL_StatusTypeDef status;

    spi_cs_low(dev);
    status = HAL_SPI_TransmitReceive(dev->hspi, (uint8_t *)tx, rx, len,
                                      dev->timeout);
    spi_cs_high(dev);

    if (status != HAL_OK) {
        printf("SPI transfer error: %d\n", status);
        return -1;
    }
    return 0;
}

/* 只发送 */
int spi_send(spi_dev_t *dev, const uint8_t *data, uint16_t len) {
    HAL_StatusTypeDef status;

    spi_cs_low(dev);
    status = HAL_SPI_Transmit(dev->hspi, (uint8_t *)data, len, dev->timeout);
    spi_cs_high(dev);

    if (status != HAL_OK) {
        printf("SPI send error: %d\n", status);
        return -1;
    }
    return 0;
}

/* 只接收 */
int spi_receive(spi_dev_t *dev, uint8_t *data, uint16_t len) {
    HAL_StatusTypeDef status;

    spi_cs_low(dev);
    status = HAL_SPI_Receive(dev->hspi, data, len, dev->timeout);
    spi_cs_high(dev);

    if (status != HAL_OK) {
        printf("SPI receive error: %d\n", status);
        return -1;
    }
    return 0;
}

/* ========== DMA 传输 ========== */
int spi_send_dma(spi_dev_t *dev, const uint8_t *data, uint16_t len) {
    spi_cs_low(dev);
    HAL_StatusTypeDef status = HAL_SPI_Transmit_DMA(dev->hspi,
                                                      (uint8_t *)data, len);
    if (status != HAL_OK) {
        spi_cs_high(dev);
        return -1;
    }
    /* CS 在 DMA 完成回调中拉高 */
    return 0;
}

/* DMA 完成回调 */
void HAL_SPI_TxCpltCallback(SPI_HandleTypeDef *hspi) {
    /* 拉高 CS（需要根据实际设备确定） */
    /* HAL_GPIO_WritePin(GPIOA, GPIO_PIN_4, GPIO_PIN_SET); */
}

/* ========== 寄存器操作（适用于寄存器映射的 SPI 设备） ========== */

/* 读寄存器 */
uint8_t spi_read_reg(spi_dev_t *dev, uint8_t reg) {
    uint8_t tx[2] = { reg | 0x80, 0x00 };  /* bit7=1 表示读 */
    uint8_t rx[2] = { 0 };
    spi_transfer(dev, tx, rx, 2);
    return rx[1];
}

/* 写寄存器 */
void spi_write_reg(spi_dev_t *dev, uint8_t reg, uint8_t value) {
    uint8_t tx[2] = { reg & 0x7F, value };  /* bit7=0 表示写 */
    spi_transfer(dev, tx, NULL, 2);
}

/* ========== 使用示例 ========== */
static spi_dev_t flash_dev = {
    .hspi    = &hspi1,
    .cs_port = GPIOA,
    .cs_pin  = GPIO_PIN_4,
    .timeout = 1000,
};

void read_flash_id(void) {
    uint8_t tx[4] = { 0x9F, 0, 0, 0 };  /* JEDEC ID 命令 */
    uint8_t rx[4] = { 0 };

    spi_transfer(&flash_dev, tx, rx, 4);

    printf("Manufacturer ID: 0x%02X\n", rx[1]);
    printf("Memory Type:     0x%02X\n", rx[2]);
    printf("Capacity:        0x%02X\n", rx[3]);
}
```

## 常见错误

1. **CPOL/CPHA 配置不匹配**：主机和从机的时钟极性/相位必须一致。最安全的做法是查阅从设备 datasheet，确认其支持的 SPI 模式。
2. **片选信号管理不当**：在两次独立操作之间必须拉高 CS，否则从设备的状态机可能不会复位。但在一次完整操作（如读取多字节）期间，CS 必须保持低电平。
3. **SPI 速度过快**：某些从设备的最大 SPI 时钟频率有限（如 EEPROM 通常 10-20MHz），超过限制会导致数据错误。
4. **MISO 未处理**：只发送不接收时，也需要读取 MISO 数据（或丢弃），否则接收缓冲区可能溢出。
5. **DMA 传输时 CS 时机错误**：DMA 传输是异步的，CS 应该在 DMA 完成回调中拉高，而不是在调用 DMA 函数后立即拉高。

## 调试方法

**SPI 波形检查：**

用逻辑分析仪同时抓取 SCK、MOSI、MISO、CS 四路信号：
- CS 下降沿表示传输开始
- SCK 的空闲电平（CPOL）和采样边沿（CPHA）
- MOSI 和 MISO 的数据在 SCK 边沿处变化/采样
- CS 上升沿表示传输结束

**SPI 速度优化：**

```c
/* 检查 SPI 实际传输速度 */
void spi_speed_test(spi_dev_t *dev, uint32_t len) {
    uint8_t *buf = malloc(len);
    uint32_t start = HAL_GetTick();
    spi_send(dev, buf, len);
    uint32_t elapsed = HAL_GetTick() - start;
    float speed = (float)len / elapsed * 1000 / 1024;
    printf("SPI speed: %.1f KB/s (%lu bytes in %lu ms)\n",
           speed, len, elapsed);
    free(buf);
}
```

## 面试问题

1. **SPI 的四种模式（CPOL/CPHA）有什么区别？**
   参考答案：CPOL 决定时钟空闲时的电平（0=低，1=高）；CPHA 决定数据在第几个边沿采样（0=第一个边沿，1=第二个边沿）。Mode 0（CPOL=0,CPHA=0）和 Mode 3（CPOL=1,CPHA=1）是最常用的两种模式，它们的数据采样时刻相同（都是上升沿采样），只是空闲电平不同。

2. **SPI 和 I2C 如何选择？**
   参考答案：SPI 速度更快（可达 MHz 级）、全双工、协议简单，但需要更多引脚（每增加一个从设备需要一根 CS 线）；I2C 速度较慢（标准 100kHz/快速 400kHz）、半双工、有标准协议，但只需要两根线就能连接多个设备。高速数据传输选 SPI，引脚紧张选 I2C。

3. **如何实现 SPI DMA 传输？**
   参考答案：配置 DMA 通道，源地址设为发送缓冲区，目标地址设为 SPI 数据寄存器，传输方向为内存到外设。启动 DMA 后，SPI 每发送一个字节就会自动从 DMA 读取下一个字节。传输完成后 DMA 触发中断，在中断回调中处理完成事件（如拉高 CS）。

## 相关链接

- [I2C 设备驱动](i2c-driver.md)
- [通信故障排查](../debug-playbooks/comm-failure.md)
- [代码模板总览](index.md)
