# I2C

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：I2C 是一种两线式串行总线（SCL + SDA），支持多设备挂载，通过设备地址寻址，适合短距离板级通信。

## 它解决什么问题？

在一块 PCB 板上，MCU 需要与多个低速外设通信：温度传感器、EEPROM、实时时钟（RTC）、OLED 显示屏、陀螺仪等。如果每个设备都用独立的 GPIO 线连接，引脚消耗很大。I2C 只需要两根线（SCL 时钟线 + SDA 数据线）就可以挂载多个设备（理论上最多 127 个），每个设备有唯一的地址，MCU 通过地址选择与哪个设备通信。

I2C 是半双工通信（同一时刻只能发送或接收），速度比 SPI 慢（标准模式 100kHz，快速模式 400kHz，高速模式 3.4MHz），但引脚消耗少、布线简单、支持多主控，非常适合板级传感器网络。

## I2C 通信协议

```
主机发送 START 条件
    ↓
发送 7 位设备地址 + 1 位读/写位
    ↓
从机应答 (ACK)
    ↓
发送/接收数据字节 (每字节后有 ACK/NACK)
    ↓
主机发送 STOP 条件
```

- **START 条件**：SCL 为高时，SDA 从高变低。
- **STOP 条件**：SCL 为高时，SDA 从低变高。
- **ACK**：接收方在第 9 个时钟将 SDA 拉低，表示收到数据。
- **NACK**：接收方不拉低 SDA，表示不接收或无应答。

## 嵌入式常见场景

- **EEPROM 读写**：AT24C02 等 I2C EEPROM 用于存储掉电需要保存的配置数据，如设备序列号、校准参数。
- **传感器采集**：BMP280（气压）、MPU6050（陀螺仪加速度计）、BH1750（光照）等常用传感器都支持 I2C 接口。
- **OLED 显示**：0.96 寸 SSD1306 OLED 屏幕通过 I2C 接口显示简单文字和图形。

## 最小代码示例

```c
// STM32F4xx - I2C1 读写 EEPROM (AT24C02)
#include "stm32f4xx_hal.h"

I2C_HandleTypeDef hi2c1;

#define EEPROM_ADDR  0xA0  // AT24C02 写地址 (7位地址 0x50 左移1位)

void I2C1_Init(void)
{
    __HAL_RCC_I2C1_RCC_ENABLE();
    __HAL_RCC_GPIOB_RCC_ENABLE();

    // PB6=SCL, PB7=SDA
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin = GPIO_PIN_6 | GPIO_PIN_7;
    gpio.Mode = GPIO_MODE_AF_OD;
    gpio.Pull = GPIO_PULLUP;
    gpio.Speed = GPIO_SPEED_FREQ_HIGH;
    gpio.Alternate = GPIO_AF4_I2C1;
    HAL_GPIO_Init(GPIOB, &gpio);

    // I2C 配置
    hi2c1.Instance = I2C1;
    hi2c1.Init.ClockSpeed = 100000;  // 100kHz 标准模式
    hi2c1.Init.DutyCycle = I2C_DUTYCYCLE_2;
    hi2c1.Init.OwnAddress1 = 0;
    hi2c1.Init.AddressingMode = I2C_ADDRESSINGMODE_7BIT;
    HAL_I2C_Init(&hi2c1);
}

// 写一个字节到 EEPROM
HAL_StatusTypeDef EEPROM_WriteByte(uint16_t mem_addr, uint8_t data)
{
    uint8_t buf[2] = { (uint8_t)mem_addr, data };
    return HAL_I2C_Master_Transmit(&hi2c1, EEPROM_ADDR, buf, 2, HAL_MAX_DELAY);
}

// 从 EEPROM 读取一个字节
HAL_StatusTypeDef EEPROM_ReadByte(uint16_t mem_addr, uint8_t *data)
{
    HAL_I2C_Master_Transmit(&hi2c1, EEPROM_ADDR, (uint8_t *)&mem_addr, 1, HAL_MAX_DELAY);
    return HAL_I2C_Master_Receive(&hi2c1, EEPROM_ADDR | 0x01, data, 1, HAL_MAX_DELAY);
}

// 7位地址 vs 10位地址说明：
// HAL_I2C_Master_Transmit 的 DevAddress 参数：
//   - 7位模式：直接传 7位地址（如 0x50），HAL 会自动左移
//   - 10位模式：传 10位地址，HAL 处理两字节地址帧
// 注意：HAL 库对 7位地址的处理可能因版本而异，需要 datasheet 和 HAL 源码验证
```

## 常见错误

1. **外部上拉电阻缺失**：I2C 的 SCL 和 SDA 是开漏输出，必须接外部上拉电阻（通常 4.7K 到 VCC），否则总线无法输出高电平。
2. **设备地址混淆**：I2C 设备地址有 7 位和 10 位之分，且 HAL 库的地址处理方式可能与数据手册标注不同。数据手册通常给 7 位地址，HAL 库可能需要左移一位。
3. **总线死锁**：如果通信过程中主机或从机异常复位，SDA 可能被从机拉低导致总线死锁。需要在 SCL 上发送时钟脉冲释放 SDA。
4. **上拉电阻值不合适**：上拉电阻太大导致上升沿太慢（总线电容充电慢），太小导致驱动电流过大。需要根据总线速度和负载电容选择。
5. **多主机冲突**：I2C 支持多主机，但需要仲裁机制。如果两个主机同时发送，仲裁失败的一方会自动退出。

## 调试方法

- **逻辑分析仪**：最有效的 I2C 调试工具，可以解析地址、数据和应答位，直观看到通信过程。
- **示波器观察波形**：测量 SCL 频率和 SDA 的上升沿/下降沿质量，确认信号完整性。
- **扫描设备地址**：发送 START + 地址 + NACK，检查是否有 ACK 返回，可以扫描总线上所有设备。
- **HAL 状态检查**：检查 `HAL_I2C_Master_Transmit()` 的返回值，HAL_ERROR 通常表示 NACK 或总线错误。
- **总线恢复**：如果总线死锁，手动在 SCL 上发送 9 个时钟脉冲，释放 SDA。

## 面试问题

**Q1：I2C 的 7 位地址和 10 位地址有什么区别？**

7 位地址是最常用的模式，理论可寻址 127 个设备（地址 0x00 和 0x7F 保留）。10 位地址扩展到 1024 个设备，但需要额外的地址字节，协议更复杂。实际项目中 7 位地址已经足够，10 位地址很少使用。需要注意的是，HAL 库中 7 位地址可能需要左移 1 位（取决于 HAL 版本），要参考具体 HAL 实现。

**Q2：I2C 总线的上拉电阻怎么选？**

上拉电阻的选取需要考虑：(1) 总线速度：快速模式（400kHz）需要更小的电阻（2.2K-4.7K）；(2) 总线电容：连接的设备越多、走线越长，电容越大，需要更小的电阻；(3) 电源电压：3.3V 系统通常用 4.7K，5V 系统用 10K。一般原则是：在信号上升沿满足时序要求的前提下，选择尽可能大的电阻以降低功耗。

**Q3：I2C 总线死锁怎么处理？**

总线死锁通常发生在从机在 ACK 阶段异常复位，导致 SDA 被拉低。解决方法：(1) 在 SCL 上手动发送 9 个时钟脉冲（用 GPIO 模拟），让从机释放 SDA；(2) 检测到 SDA 持续为低超过一定时间后，发送 STOP 条件；(3) 如果以上方法都无效，可以断电重启从机。在软件层面，可以实现总线恢复函数，在每次通信前检查总线状态。

## 相关链接

- [GPIO](gpio.md)（I2C 引脚配置为开漏输出）
- [系统时钟 RCC](rcc-clock.md)（I2C 时钟配置）
- [DMA](dma.md)（I2C + DMA 传输）
- [SPI](spi.md)（另一种常见串行总线对比）
