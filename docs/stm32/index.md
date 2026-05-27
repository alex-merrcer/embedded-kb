# STM32 总览

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：STM32 是 ST 公司基于 ARM Cortex-M 内核的 32 位微控制器家族，覆盖从低成本到高性能的全场景嵌入式应用。

## 它解决什么问题？

在嵌入式开发中，工程师需要一颗既能满足实时性要求、又有丰富外设接口、同时兼顾功耗和成本的微控制器。传统的 8 位单片机（如 8051）性能有限，难以胜任复杂的通信协议栈和数据处理任务；而 Linux 级别的处理器又过于昂贵且启动时间长。STM32 正是填补这一空白的产品。

STM32 家族基于 ARM Cortex-M 内核，从 Cortex-M0（超低功耗）到 Cortex-M7（高性能 DSP），覆盖了几乎所有嵌入式应用场景。它提供了统一的开发生态（STM32CubeMX、HAL 库、LL 库），使得工程师可以在不同系列之间快速迁移，降低学习成本。

对于中国嵌入式工程师而言，STM32 几乎是行业标配。无论是消费电子、工业控制、汽车电子还是物联网终端，STM32 都是面试和实际项目中最常出现的 MCU 平台。

## STM32 家族一览

| 系列 | 内核 | 定位 | 典型应用 |
|------|------|------|----------|
| STM32F0 | Cortex-M0 | 入门级，低成本 | 简单控制、消费电子 |
| STM32F1 | Cortex-M3 | 主流经典 | 工业控制、教学 |
| STM32F2 | Cortex-M3 | 高性能 F1 | 需要更多外设的场景 |
| STM32F3 | Cortex-M4F | 混合信号 | 电机控制、ADC 应用 |
| STM32F4 | Cortex-M4F | 高性能主流 | 音频处理、图形显示 |
| STM32F7 | Cortex-M7 | 高端 | HMI、以太网 |
| STM32H7 | Cortex-M7 | 旗舰 | 高速数据采集、AI 推理 |
| STM32G0 | Cortex-M0+ | 超值型 | 替代 F0 的新选择 |
| STM32G4 | Cortex-M4F | 混合信号增强 | 数字电源、电机控制 |
| STM32L0/L1/L4/L5 | Cortex-M0/M3/M4F/M33 | 超低功耗 | 可穿戴、IoT 传感器 |
| STM32U5 | Cortex-M33 | 超低功耗旗舰 | 高端可穿戴 |
| STM32WB/WL | Cortex-M4F + M0+ | 无线 | BLE、LoRa、Zigbee |
| STM32MP1 | Cortex-A7 + M4 | MPU | Linux + 实时控制 |

## 嵌入式常见场景

- **工业控制**：使用 STM32F4 驱动多路电机，通过 CAN 总线与上位机通信，配合编码器实现闭环控制。
- **物联网终端**：使用 STM32L4 低功耗 MCU 采集传感器数据，通过 LoRa 或 NB-IoT 定期上报。
- **消费电子**：使用 STM32F1/F4 驱动 TFT 屏幕和触摸按键，实现 HMI 人机交互界面。

## 最小代码示例

```c
// STM32F103 点亮 LED（HAL 库）
#include "stm32f1xx_hal.h"

int main(void)
{
    HAL_Init();
    SystemClock_Config();

    __HAL_RCC_GPIOC_RCC_ENABLE();
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin = GPIO_PIN_13;
    gpio.Mode = GPIO_MODE_OUTPUT_PP;
    gpio.Speed = GPIO_SPEED_FREQ_LOW;
    HAL_GPIO_Init(GPIOC, &gpio);

    while (1)
    {
        HAL_GPIO_TogglePin(GPIOC, GPIO_PIN_13);
        HAL_Delay(500);
    }
}
```

## 常见错误

1. **忘记使能外设时钟**：STM32 的每个外设都有独立的时钟门控，使用前必须通过 RCC 使能，否则寄存器写入无效。
2. **时钟配置错误**：HSE 晶振不匹配或 PLL 参数错误，导致系统运行在错误频率，串口波特率偏移。
3. **中断优先级冲突**：未正确配置 NVIC 优先级分组，导致高优先级中断被低优先级中断阻塞（优先级反转）。
4. **引脚复用冲突**：同一引脚被多个外设同时配置，导致功能异常。
5. **电源域混淆**：部分外设需要独立供电（如 USB 的 3.3V 或电池域），忽略会导致外设不工作。

## 调试方法

- **SWD 调试**：使用 ST-Link 或 J-Link 通过 SWD 接口连接，配合 STM32CubeIDE 进行断点调试和变量观察。
- **串口打印**：通过 USART 输出调试信息，使用 printf 重定向。
- **GPIO 翻转测量**：在关键代码段插入 GPIO 翻转，用示波器测量执行时间。
- **时钟验证**：通过 MCO 引脚输出系统时钟，用示波器确认频率是否正确。
- **STM32CubeMonitor**：ST 官方工具，可实时监控变量和外设状态。

## 面试问题

**Q1：STM32 的启动流程是怎样的？**

上电后，硬件从地址 0x0000_0000 读取栈指针初始值，从 0x0000_0004 读取复位向量（Reset_Handler）。Reset_Handler 依次执行 SystemInit（配置时钟）、__libc_init_array（C 库初始化）、然后跳转到 main 函数。STM32 支持从 Flash、SRAM 或系统存储器启动，通过 BOOT0/BOOT1 引脚选择。

**Q2：HAL 库和 LL 库有什么区别？**

HAL 库（Hardware Abstraction Layer）是高层抽象，代码可移植性强但执行效率较低，适合快速开发。LL 库（Low Layer）是接近寄存器操作的轻量级封装，执行效率高但可移植性稍差。实际项目中可以混合使用，对外设初始化用 HAL，对性能敏感的中断处理用 LL。

**Q3：STM32 的 Flash 和 SRAM 分别有什么用途？**

Flash 用于存储程序代码和常量数据，掉电不丢失。SRAM 用于存储运行时的变量和栈，掉电丢失但读写速度快。STM32F103C8T6 有 64KB Flash 和 20KB SRAM（需要 datasheet 验证）。部分型号还支持 Flash 模拟 EEPROM，用于存储掉电需要保存的配置数据。

## 相关链接

- [STM32 命名与选型](naming.md)
- [GPIO](gpio.md)
- [中断与 NVIC](nvic-interrupts.md)
- [系统时钟 RCC](rcc-clock.md)
- [定时器](timers.md)
- [ADC/DAC](adc-dac.md)
- [DMA](dma.md)
- [UART/USART](uart.md)
- [I2C](i2c.md)
- [SPI](spi.md)
- [CAN](can.md)
- [USB](usb.md)
