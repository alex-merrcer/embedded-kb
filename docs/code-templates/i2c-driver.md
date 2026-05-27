# I2C 设备驱动

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：I2C 驱动的核心是实现寄存器读写操作，通过"写地址 + 读数据"的两阶段过程访问从设备的内部寄存器。

## 它解决什么问题？

I2C（Inter-Integrated Circuit）是嵌入式中最常用的低速通信总线，只需要两根线（SCL 时钟线、SDA 数据线）就能连接多个设备。传感器（温度、加速度、陀螺仪）、EEPROM、RTC（实时时钟）、IO 扩展器等大量外设都使用 I2C 接口。一个可靠的 I2C 驱动是嵌入式开发的基础。

I2C 通信的核心操作是寄存器读写：主机发送从设备地址 + 寄存器地址，然后写入数据（写操作）或读取数据（读操作）。大多数 I2C 从设备都采用这种"寄存器映射"的方式组织内部功能——通过读写不同的寄存器来配置设备、获取数据、清除状态。

I2C 驱动需要处理的问题包括：超时机制（防止总线死锁）、错误处理（NACK、总线忙、仲裁丢失）、重试机制（偶发通信失败时自动重试）、以及不同从设备的时序差异。

## 嵌入式常见场景

- **传感器数据读取**：从温度传感器、加速度计等设备读取测量数据。
- **EEPROM 读写**：向 EEPROM 写入配置参数或从 EEPROM 读取校准数据。
- **RTC 时间操作**：读取或设置实时时钟的时间和日期。

## 最小代码示例

```c
/*
 * I2C 设备驱动模板
 * 实现寄存器级别的读写操作，支持超时和错误处理
 */
#include "stm32f1xx_hal.h"
#include <stdio.h>
#include <stdbool.h>

/* ========== I2C 设备句柄 ========== */
typedef struct {
    I2C_HandleTypeDef *hi2c;     /* I2C 外设句柄 */
    uint8_t            addr_7bit; /* 7 位从设备地址 */
    uint32_t           timeout;   /* 通信超时（ms） */
    uint8_t            retries;   /* 重试次数 */
} i2c_dev_t;

/* ========== 基础读写操作 ========== */

/* 写寄存器（单字节地址） */
int i2c_write_reg(i2c_dev_t *dev, uint8_t reg, const uint8_t *data, uint16_t len) {
    HAL_StatusTypeDef status;
    uint8_t buf[1 + len];
    buf[0] = reg;
    for (uint16_t i = 0; i < len; i++) {
        buf[1 + i] = data[i];
    }

    for (uint8_t retry = 0; retry <= dev->retries; retry++) {
        status = HAL_I2C_Master_Transmit(dev->hi2c,
                                          dev->addr_7bit << 1,
                                          buf, sizeof(buf),
                                          dev->timeout);
        if (status == HAL_OK) {
            return 0;
        }
        HAL_Delay(1);
    }

    printf("I2C write error: addr=0x%02X reg=0x%02X status=%d\n",
           dev->addr_7bit, reg, status);
    return -1;
}

/* 读寄存器（单字节地址） */
int i2c_read_reg(i2c_dev_t *dev, uint8_t reg, uint8_t *data, uint16_t len) {
    HAL_StatusTypeDef status;

    for (uint8_t retry = 0; retry <= dev->retries; retry++) {
        /* 阶段1：写寄存器地址 */
        status = HAL_I2C_Master_Transmit(dev->hi2c,
                                          dev->addr_7bit << 1,
                                          &reg, 1,
                                          dev->timeout);
        if (status != HAL_OK) {
            HAL_Delay(1);
            continue;
        }

        /* 阶段2：读数据 */
        status = HAL_I2C_Master_Receive(dev->hi2c,
                                         dev->addr_7bit << 1,
                                         data, len,
                                         dev->timeout);
        if (status == HAL_OK) {
            return 0;
        }
        HAL_Delay(1);
    }

    printf("I2C read error: addr=0x%02X reg=0x%02X status=%d\n",
           dev->addr_7bit, reg, status);
    return -1;
}

/* 写单个字节 */
int i2c_write_byte(i2c_dev_t *dev, uint8_t reg, uint8_t value) {
    return i2c_write_reg(dev, reg, &value, 1);
}

/* 读单个字节 */
int i2c_read_byte(i2c_dev_t *dev, uint8_t reg, uint8_t *value) {
    return i2c_read_reg(dev, reg, value, 1);
}

/* 修改寄存器中的特定位 */
int i2c_modify_reg(i2c_dev_t *dev, uint8_t reg, uint8_t mask, uint8_t value) {
    uint8_t current;
    if (i2c_read_byte(dev, reg, &current) != 0) {
        return -1;
    }
    uint8_t new_val = (current & ~mask) | (value & mask);
    if (new_val == current) {
        return 0;  /* 无需修改 */
    }
    return i2c_write_byte(dev, reg, new_val);
}

/* ========== I2C 总线扫描 ========== */
void i2c_scan(i2c_dev_t *dev) {
    printf("Scanning I2C bus...\n");
    for (uint8_t addr = 1; addr < 128; addr++) {
        HAL_StatusTypeDef status;
        status = HAL_I2C_IsDeviceReady(dev->hi2c, addr << 1, 2, 10);
        if (status == HAL_OK) {
            printf("  Found device at 0x%02X\n", addr);
        }
    }
    printf("Scan complete.\n");
}

/* ========== 使用示例：读取温度传感器 ========== */
static i2c_dev_t temp_sensor = {
    .hi2c      = &hi2c1,
    .addr_7bit = 0x48,     /* TMP102 地址 */
    .timeout   = 100,
    .retries   = 3,
};

float read_temperature(void) {
    uint8_t data[2];
    if (i2c_read_reg(&temp_sensor, 0x00, data, 2) != 0) {
        return -999.0f;
    }

    /* 转换温度值（TMP102 格式） */
    int16_t raw = (int16_t)((data[0] << 8) | data[1]);
    raw >>= 4;  /* 12 位精度 */
    return raw * 0.0625f;
}
```

## 常见错误

1. **地址格式混淆**：7 位地址 vs 8 位地址（含 R/W 位）。HAL 库使用 7 位地址左移一位的形式，即 `addr_7bit << 1`。
2. **I2C 总线死锁**：SDA 被从设备拉低不释放，导致总线无法继续通信。解决方法是发送 9 个时钟脉冲释放总线。
3. **不处理 NACK**：从设备不存在或未响应时会返回 NACK，驱动必须检测并处理这种情况。
4. **超时设置不合理**：超时太短可能导致正常通信被中断，超时太长会导致系统卡死。
5. **时钟速度过快**：某些 I2C 设备不支持快速模式（400kHz），使用标准模式（100kHz）更安全。

## 调试方法

**I2C 通信波形检查：**

用逻辑分析仪或示波器同时抓取 SCL 和 SDA 信号，检查：
- 起始条件：SCL 为高时 SDA 从高变低
- 地址字节：7 位地址 + 1 位 R/W
- ACK/NACK：第 9 个时钟周期 SDA 的电平
- 停止条件：SCL 为高时 SDA 从低变高

**I2C 总线恢复：**

```c
void i2c_bus_recovery(void) {
    /* 配置 SCL 为 GPIO 输出 */
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin  = GPIO_PIN_6;  /* SCL */
    gpio.Mode = GPIO_MODE_OUTPUT_OD;
    gpio.Speed = GPIO_SPEED_FREQ_LOW;
    HAL_GPIO_Init(GPIOB, &gpio);

    /* 发送 9 个时钟脉冲 */
    for (int i = 0; i < 9; i++) {
        HAL_GPIO_WritePin(GPIOB, GPIO_PIN_6, GPIO_PIN_RESET);
        HAL_Delay(1);
        HAL_GPIO_WritePin(GPIOB, GPIO_PIN_6, GPIO_PIN_SET);
        HAL_Delay(1);
    }

    /* 重新初始化 I2C 外设 */
    HAL_I2C_Init(&hi2c1);
}
```

## 面试问题

1. **I2C 通信中 NACK 是什么意思？如何处理？**
   参考答案：NACK（Negative Acknowledge）表示从设备在第 9 个时钟周期没有将 SDA 拉低，表示不确认。可能原因：从设备地址错误、从设备未上电、从设备忙、总线冲突。处理方式：检查地址是否正确、确认从设备供电、增加重试机制、检查上拉电阻。

2. **I2C 总线死锁（SDA 恒低）如何恢复？**
   参考答案：手动切换 SCL 为 GPIO 模式，发送 9 个时钟脉冲，让从设备释放 SDA。然后发送停止条件，重新初始化 I2C 外设。这个过程称为"I2C 总线恢复"。

3. **如何设计一个可复用的 I2C 设备驱动框架？**
   参考答案：将 I2C 通信操作与设备功能逻辑分离；使用设备句柄（包含地址、超时等参数）而非硬编码；提供通用的寄存器读写接口；支持不同长度的寄存器地址（8 位/16 位）；实现错误处理和重试机制。

## 相关链接

- [SPI 设备驱动](spi-driver.md)
- [通信故障排查](../debug-playbooks/comm-failure.md)
- [代码模板总览](index.md)
