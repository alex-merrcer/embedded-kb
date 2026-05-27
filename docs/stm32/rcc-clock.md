# 系统时钟 RCC

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：RCC（Reset and Clock Control）是 STM32 的时钟管理中枢，负责配置系统主频和各外设的时钟源与分频。

## 它解决什么问题？

MCU 的所有操作都依赖时钟信号。CPU 执行指令需要时钟，定时器计数需要时钟，串口波特率需要时钟，ADC 采样需要时钟。没有正确的时钟配置，MCU 无法正常工作。RCC 模块就是 STM32 中负责"时钟分配"的核心，它从时钟源（晶振或内部 RC）出发，经过 PLL 倍频和各级分频，为 CPU 和每个外设提供所需的时钟频率。

时钟配置直接影响系统性能和功耗：主频越高性能越强但功耗越大；关闭不用的外设时钟可以降低功耗。在低功耗应用中，合理配置时钟树是延长电池寿命的关键手段。

## STM32 时钟源

| 时钟源 | 缩写 | 说明 | 典型频率 |
|--------|------|------|----------|
| 高速内部时钟 | HSI | 内部 RC 振荡器，精度较低 | 8 MHz (F1), 16 MHz (F4) |
| 高速外部时钟 | HSE | 外部晶振，精度高 | 4-26 MHz（常用 8 MHz 或 25 MHz） |
| 锁相环 | PLL | 倍频器，将输入时钟倍频到高频 | 最高 72 MHz (F1), 168 MHz (F4) |
| 低速内部时钟 | LSI | 内部低频 RC，用于看门狗 | 约 40 kHz (需要 datasheet 验证) |
| 低速外部时钟 | LSE | 外部 32.768 kHz 晶振，用于 RTC | 32.768 kHz |

## 时钟树概览

```
HSE (8MHz) ──┬── PLL (x9) ── SYSCLK (72MHz) ──┬── AHB Prescaler (/1) ── HCLK (72MHz) ── CPU, DMA, SRAM
              │                                  │
              │                                  ├── APB1 Prescaler (/2) ── PCLK1 (36MHz) ── UART2-5, TIM2-7, I2C, SPI2-3
              │                                  │
              │                                  └── APB2 Prescaler (/1) ── PCLK2 (72MHz) ── UART1, TIM1, SPI1, ADC
              │
              └── 直通（不分频）── USB 时钟（需要 48MHz，通过 PLL 分频得到）

LSE (32.768kHz) ── RTC
LSI (~40kHz) ── IWDG (独立看门狗)
```

> 以上为 STM32F103 的典型时钟树，其他系列有所不同，需要 datasheet 验证。

## 嵌入式常见场景

- **系统初始化**：上电后第一件事就是配置时钟，将 HSE 通过 PLL 倍频到目标主频（如 72MHz），否则 MCU 运行在默认的 HSI 8MHz，性能远低于预期。
- **低功耗模式**：进入 Stop 模式前关闭 HSE 和 PLL，只保留 LSE 维持 RTC；唤醒后重新配置时钟。
- **USB 通信**：USB 需要精确的 48MHz 时钟，必须选择合适的 PLL 分频系数，HSE 晶振精度要求较高（通常 20ppm 以内）。

## 最小代码示例

```c
// STM32F1xx - SystemClock_Config 配置 72MHz 主频
#include "stm32f1xx_hal.h"

void SystemClock_Config(void)
{
    RCC_OscInitTypeDef osc = {0};
    RCC_ClkInitTypeDef clk = {0};

    // 配置 HSE 作为 PLL 输入
    osc.OscillatorType = RCC_OSCILLATORTYPE_HSE;
    osc.HSEState = RCC_HSE_ON;
    osc.HSEPredivValue = RCC_HSE_PREDIV_DIV1;
    osc.PLL.PLLState = RCC_PLL_ON;
    osc.PLL.PLLSource = RCC_PLLSOURCE_HSE;
    osc.PLL.PLLMUL = RCC_PLL_MUL9; // 8MHz x 9 = 72MHz
    if (HAL_RCC_OscConfig(&osc) != HAL_OK)
    {
        Error_Handler();
    }

    // 配置系统时钟和总线分频
    clk.ClockType = RCC_CLOCKTYPE_HCLK | RCC_CLOCKTYPE_SYSCLK
                  | RCC_CLOCKTYPE_PCLK1 | RCC_CLOCKTYPE_PCLK2;
    clk.SYSCLKSource = RCC_SYSCLKSOURCE_PLLCLK;
    clk.AHBCLKDivider = RCC_SYSCLK_DIV1;    // HCLK = 72MHz
    clk.APB1CLKDivider = RCC_HCLK_DIV2;     // PCLK1 = 36MHz
    clk.APB2CLKDivider = RCC_HCLK_DIV1;     // PCLK2 = 72MHz
    if (HAL_RCC_ClockConfig(&clk, FLASH_LATENCY_2) != HAL_OK)
    {
        Error_Handler();
    }
}
```

## 常见错误

1. **HSE 晶振不起振**：晶振匹配电容不正确、PCB 走线过长、晶振质量差都会导致 HSE 启动失败。HSE 超时后系统会自动切换到 HSI，但主频会远低于预期。
2. **Flash 等待周期不匹配**：主频提高后必须增加 Flash 等待周期（LATENCY），否则 CPU 读取 Flash 会出错。72MHz 需要 2 个等待周期（需要 datasheet 验证）。
3. **APB1 外设频率超限**：APB1 总线最大频率通常为 36MHz（F1）或 42MHz（F4），挂在 APB1 上的外设（如 UART2、TIM2）时钟不能超过此限制。
4. **PLL 参数计算错误**：错误的 PLL 倍频系数会导致系统运行在非预期频率，串口波特率偏移、定时器计时不准确。
5. **忘记使能外设时钟**：RCC 中每个外设都有独立的时钟门控位，使用前必须使能。

## 调试方法

- **MCO 引脚输出时钟**：将系统时钟或 HSE/HSI 通过 MCO 引脚（PA8）输出，用示波器测量实际频率。
- **串口波特率验证**：配置串口输出数据，如果收到乱码说明时钟配置有误。
- **RCC 寄存器查看**：在调试器中查看 RCC->CR（时钟控制）、RCC->CFGR（时钟配置）、RCC->CFGR2 等寄存器。
- **HAL_RCC_GetSysClockFreq()**：调用此函数获取当前系统时钟频率，通过串口打印验证。
- **GPIO 翻转计时**：在主循环中翻转 GPIO，测量周期，间接验证主频。

## 面试问题

**Q1：STM32 的时钟树是怎么组织的？**

时钟源（HSE/HSI）经过 PLL 倍频产生系统时钟 SYSCLK，SYSCLK 经过 AHB 分频器得到 HCLK（给 CPU 和 DMA），HCLK 经过 APB1 和 APB2 分频器得到 PCLK1 和 PCLK2（给外设）。APB1 通常分频到较低频率（如 36MHz），挂载低速外设；APB2 不分频或少分频，挂载高速外设。每个外设还有独立的时钟门控，可以通过 RCC 寄存器单独开关。

**Q2：为什么 STM32 需要 Flash 等待周期？**

Flash 的读取速度是固定的（约 30-50ns，需要 datasheet 验证），当 CPU 主频提高到一定程度后，一个时钟周期短于 Flash 的读取时间，CPU 需要等待额外的时钟周期才能获取到数据。72MHz 时需要 2 个等待周期（即一次读取需要 3 个时钟周期）。如果忘记设置等待周期，CPU 读取到的是未稳定的数据，会导致 HardFault。

**Q3：如何实现低功耗时钟管理？**

在空闲时可以降低主频（如从 72MHz 降到 8MHz HSI），关闭不用的外设时钟（`__HAL_RCC_GPIOx_CLK_DISABLE()`），进入 Sleep/Stop/Standby 模式。Stop 模式下关闭所有高速时钟，只保留 LSE/LSI 维持 RTC 和看门狗。唤醒后需要重新配置时钟树。

## 相关链接

- [STM32 总览](index.md)
- [GPIO](gpio.md)（MCO 引脚输出时钟）
- [中断与 NVIC](nvic-interrupts.md)
- [定时器](timers.md)（定时器时钟源）
- [UART/USART](uart.md)（波特率依赖时钟）
- [USB](usb.md)（USB 需要 48MHz 时钟）
