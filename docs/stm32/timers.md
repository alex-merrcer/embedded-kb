# 定时器

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：定时器是 STM32 中最灵活的外设之一，可以实现精确计时、PWM 输出、输入捕获、输出比较等多种功能。

## 它解决什么问题？

嵌入式系统中大量任务需要精确的时间控制：LED 呼吸灯需要 PWM 调光、电机需要 PWM 调速、超声波测距需要测量脉冲宽度、系统需要周期性的任务调度。软件延时（如 `for` 循环）不够精确且浪费 CPU 资源，而定时器是硬件级的计时器，可以在后台自动计数，不占用 CPU 时间。

STM32 的定时器非常强大：基本定时器（TIM6/7）提供简单的定时中断；通用定时器（TIM2-5, TIM9-14）支持 PWM、输入捕获、输出比较；高级定时器（TIM1/8）还支持互补输出和死区插入，专门用于驱动三相电机。一个定时器通常有 4 个通道，每个通道可以独立配置为不同的功能。

## 定时器分类

| 类型 | 定时器 | 特点 | 典型用途 |
|------|--------|------|----------|
| 高级定时器 | TIM1, TIM8 | 互补输出、死区、刹车 | 三相电机驱动 |
| 通用定时器 | TIM2-TIM5 | 4通道、PWM/捕获/比较 | PWM 输出、编码器 |
| 通用定时器 | TIM9-TIM14 | 2通道 | 简单 PWM、脉冲计数 |
| 基本定时器 | TIM6, TIM7 | 仅定时中断和 DAC 触发 | 周期性任务、DAC 触发 |

> 以上以 STM32F4 为例，不同系列定时器数量不同，需要 datasheet 验证。

## 嵌入式常见场景

- **PWM 控制**：通过定时器输出不同占空比的 PWM 信号，控制 LED 亮度、电机转速、舵机角度。
- **输入捕获**：测量外部信号的频率和脉宽，如红外遥控解码、超声波测距。
- **编码器接口**：定时器的编码器模式可以直接读取正交编码器信号，无需软件解码。
- **系统滴答**：使用 SysTick（Cortex-M 内置）或 TIM 提供 1ms 的系统时基，用于 `HAL_Delay()` 和 RTOS 调度。

## 最小代码示例

```c
// STM32F4xx - TIM2 产生 1kHz PWM 输出 (PA0, Channel 1)
#include "stm32f4xx_hal.h"

TIM_HandleTypeDef htim2;

void PWM_Init(void)
{
    __HAL_RCC_TIM2_RCC_ENABLE();
    __HAL_RCC_GPIOA_RCC_ENABLE();

    // GPIO 配置为复用推挽
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin = GPIO_PIN_0;
    gpio.Mode = GPIO_MODE_AF_PP;
    gpio.Pull = GPIO_NOPULL;
    gpio.Speed = GPIO_SPEED_FREQ_HIGH;
    gpio.Alternate = GPIO_AF1_TIM2;
    HAL_GPIO_Init(GPIOA, &gpio);

    // 定时器基本配置
    htim2.Instance = TIM2;
    htim2.Init.Prescaler = 84 - 1;         // 84MHz / 84 = 1MHz
    htim2.Init.Period = 1000 - 1;           // 1MHz / 1000 = 1kHz
    htim2.Init.CounterMode = TIM_COUNTERMODE_UP;
    htim2.Init.ClockDivision = TIM_CLOCKDIVISION_DIV1;
    HAL_TIM_PWM_Init(&htim2);

    // PWM 通道配置
    TIM_OC_InitTypeDef oc = {0};
    oc.OCMode = TIM_OCMODE_PWM1;
    oc.Pulse = 500;                          // 50% 占空比
    oc.OCPolarity = TIM_OCPOLARITY_HIGH;
    oc.OCFastMode = TIM_OCFAST_DISABLE;
    HAL_TIM_PWM_ConfigChannel(&htim2, &oc, TIM_CHANNEL_1);

    HAL_TIM_PWM_Start(&htim2, TIM_CHANNEL_1);
}

// 动态修改占空比
void PWM_SetDuty(uint32_t channel, uint32_t pulse)
{
    __HAL_TIM_SET_COMPARE(&htim2, channel, pulse);
}
```

## 常见错误

1. **时钟频率计算错误**：定时器时钟可能经过 APB 分频器倍频。如果 APB 分频系数不为 1，定时器时钟 = APB 时钟 x 2。例如 APB1 = 36MHz 时，TIM2-7 的时钟为 72MHz。
2. **ARR 和 PSC 值混淆**：PSC（预分频器）和 ARR（自动重装载值）都是从 0 开始计数的，实际分频系数 = PSC + 1，实际周期 = ARR + 1。
3. **PWM 模式 1 和 2 混淆**：PWM1 模式下 CNT < CCR 时输出有效电平，PWM2 模式相反。选错模式会导致占空比反向。
4. **忘记使能定时器时钟**：和 GPIO 一样，定时器也需要先使能时钟才能配置。
5. **中断回调函数名错误**：HAL 库的定时器中断回调函数是 `HAL_TIM_PeriodElapsedCallback()`，不是直接在 ISR 中处理业务逻辑。

## 调试方法

- **示波器测量 PWM**：直接测量 GPIO 引脚输出的 PWM 波形，确认频率和占空比。
- **查看计数器值**：在调试器中观察 TIMx->CNT 寄存器，确认计数器是否在正常计数。
- **GPIO 翻转验证定时**：在定时器中断回调中翻转 GPIO，用示波器测量翻转周期。
- **HAL 时钟函数**：调用 `HAL_RCC_GetPCLK1Freq()` 和 `HAL_RCC_GetPCLK2Freq()` 获取 APB 时钟，再根据分频系数计算定时器时钟。

## 面试问题

**Q1：STM32 定时器的时钟频率怎么计算？**

定时器时钟来源于 APB 总线时钟。如果 APB 预分频系数为 1，定时器时钟 = APB 时钟；如果 APB 预分频系数不为 1（如 APB1 分频 2），定时器时钟 = APB 时钟 x 2。以 STM32F4 为例：APB1 = 42MHz，分频系数 2，所以 TIM2-7 的时钟 = 42 x 2 = 84MHz。APB2 = 84MHz，分频系数 1，所以 TIM1 的时钟 = 84MHz。

**Q2：如何用定时器测量外部信号的频率？**

配置定时器为输入捕获模式，设置边沿触发（上升沿或下降沿）。当捕获到边沿时，硬件自动将当前计数器值锁存到 CCR 寄存器。两次捕获值的差值就是信号的周期（以定时器时钟为单位）。频率 = 定时器时钟 / (CCR2 - CCR1)。注意处理计数器溢出的情况。

**Q3：什么是定时器的中央对齐模式？**

中央对齐模式（Center-Aligned Mode）下，计数器从 0 向上计数到 ARR，然后向下计数回 0，形成三角波形。与向上计数模式相比，中央对齐模式的 PWM 频率降低一半，但开关损耗减半，常用于电机驱动和电源变换器。高级定时器 TIM1/TIM8 的互补 PWM 通常使用中央对齐模式。

## 相关链接

- [系统时钟 RCC](rcc-clock.md)（定时器时钟源）
- [中断与 NVIC](nvic-interrupts.md)（定时器中断）
- [GPIO](gpio.md)（PWM 输出引脚）
- [ADC/DAC](adc-dac.md)（定时器触发 ADC）
- [DMA](dma.md)（定时器触发 DMA）
