# 定时器中断

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：定时器中断是嵌入式系统的"心跳"，通过配置预分频器和重装载值精确控制中断频率，驱动周期性任务。

## 它解决什么问题？

嵌入式系统中有大量需要周期执行的任务：ADC 采样、PID 控制计算、LED 闪烁、按键扫描、通信超时检测等。如果都用 HAL_Delay() 软件延时，CPU 会被阻塞在延时循环中，无法做其他事情。定时器中断让硬件自动计数，到达设定时间后触发中断，CPU 只需要在中断中处理任务，其余时间可以执行其他逻辑。

定时器的核心参数是预分频器（Prescaler）和重装载值（Counter Period/Autoreload）。定时器时钟经过预分频器分频后作为计数器的时钟源，计数器从 0 计数到重装载值时产生更新事件（中断）。通过调整这两个参数，可以精确控制中断频率。

STM32 的通用定时器功能非常丰富：输入捕获（测量脉冲宽度）、输出比较（生成 PWM）、编码器接口等。但最基础的用途就是定时中断。掌握定时器中断的配置方法，是嵌入式开发的基本功。

## 嵌入式常见场景

- **周期性采样**：定时触发 ADC 采样，确保采样间隔精确一致。
- **LED 闪烁/按键扫描**：用定时器中断替代 HAL_Delay()，实现非阻塞的周期操作。
- **PWM 输出**：配置定时器输出比较模式，生成 PWM 信号控制电机、LED 亮度等。

## 最小代码示例

```c
/*
 * 定时器中断模板
 * 以 STM32 HAL 库为例，配置 TIM2 产生 1ms 中断
 */
#include "stm32f1xx_hal.h"

/* ========== 定时器配置 ========== */
/*
 * 定时器中断频率计算公式：
 * freq = timer_clk / (prescaler + 1) / (period + 1)
 *
 * 示例：72MHz 时钟，1ms 中断
 * freq = 72,000,000 / 72 / 1000 = 1000 Hz (1ms)
 */
void timer_init_1ms(void) {
    /* TIM2 时钟使能 */
    __HAL_RCC_TIM2_CLK_ENABLE();

    /* 配置定时器参数 */
    htim2.Instance = TIM2;
    htim2.Init.Prescaler         = 72 - 1;    /* 预分频：72MHz / 72 = 1MHz */
    htim2.Init.CounterMode       = TIM_COUNTERMODE_UP;
    htim2.Init.Period            = 1000 - 1;  /* 重装载：1MHz / 1000 = 1kHz */
    htim2.Init.ClockDivision     = TIM_CLOCKDIVISION_DIV1;
    htim2.Init.AutoReloadPreload = TIM_AUTORELOAD_PRELOAD_ENABLE;
    HAL_TIM_Base_Init(&htim2);

    /* 配置 NVIC 中断优先级 */
    HAL_NVIC_SetPriority(TIM2_IRQn, 5, 0);
    HAL_NVIC_EnableIRQ(TIM2_IRQn);
}

/* 启动定时器中断 */
void timer_start(void) {
    HAL_TIM_Base_Start_IT(&htim2);
}

/* 停止定时器中断 */
void timer_stop(void) {
    HAL_TIM_Base_Stop_IT(&htim2);
}

/* ========== 中断处理 ========== */
/* 在 stm32f1xx_it.c 中 */
void TIM2_IRQHandler(void) {
    HAL_TIM_IRQHandler(&htim2);
}

/* HAL 定时器中断回调函数 */
static volatile uint32_t tick_1ms = 0;

void HAL_TIM_PeriodElapsedCallback(TIM_HandleTypeDef *htim) {
    if (htim->Instance == TIM2) {
        tick_1ms++;

        /* 1ms 任务：按键扫描 */
        if (tick_1ms % 10 == 0) {
            /* 每 10ms 扫描一次按键 */
            button_scan();
        }

        /* 1s 任务：LED 闪烁 */
        if (tick_1ms % 1000 == 0) {
            led_toggle();
        }

        /* 100ms 任务：ADC 采样 */
        if (tick_1ms % 100 == 0) {
            adc_trigger_conversion();
        }
    }
}

/* ========== PWM 输出示例 ========== */
/*
 * PWM 频率计算：
 * pwm_freq = timer_clk / (prescaler + 1) / (period + 1)
 * 占空比 = pulse / (period + 1) * 100%
 */
void pwm_init(uint32_t freq_hz) {
    uint32_t timer_clk = 72000000;
    uint32_t prescaler = 0;
    uint32_t period = timer_clk / freq_hz - 1;

    /* 如果周期太大，增加预分频 */
    if (period > 0xFFFF) {
        prescaler = period / 0xFFFF + 1;
        period = timer_clk / (prescaler + 1) / freq_hz - 1;
    }

    htim3.Instance = TIM3;
    htim3.Init.Prescaler   = prescaler;
    htim3.Init.Period      = period;
    htim3.Init.CounterMode = TIM_COUNTERMODE_UP;
    HAL_TIM_Base_Init(&htim3);

    /* 配置 PWM 通道 */
    TIM_OC_InitTypeDef oc = {0};
    oc.OCMode     = TIM_OCMODE_PWM1;
    oc.Pulse      = period / 2;  /* 50% 占空比 */
    oc.OCPolarity = TIM_OCPOLARITY_HIGH;
    oc.OCFastMode = TIM_OCFAST_DISABLE;
    HAL_TIM_PWM_ConfigChannel(&htim3, &oc, TIM_CHANNEL_1);

    /* 启动 PWM */
    HAL_TIM_PWM_Start(&htim3, TIM_CHANNEL_1);
}

/* 动态调整 PWM 占空比 */
void pwm_set_duty(uint8_t duty_percent) {
    uint32_t pulse = (htim3.Init.Period + 1) * duty_percent / 100;
    __HAL_TIM_SET_COMPARE(&htim3, TIM_CHANNEL_1, pulse);
}

/* ========== 使用示例 ========== */
int main(void) {
    HAL_Init();
    SystemClock_Config();

    timer_init_1ms();
    timer_start();

    while (1) {
        /* 主循环处理非时间敏感的任务 */
        process_communication();
        update_display();
    }
}
```

## 常见错误

1. **预分频器和重装载值计算错误**：常见的坑是忘记加 1。定时器计数从 0 开始，所以 N 个计数对应 Period = N-1。
2. **时钟源未使能**：使用定时器前必须使能其时钟（`__HAL_RCC_TIMx_CLK_ENABLE()`），否则定时器完全不工作。
3. **中断优先级配置不当**：定时器中断优先级太低，被其他高优先级中断阻塞，导致定时不准确。
4. **中断回调函数中执行耗时操作**：定时器中断回调应该快速返回，耗时操作应设置标志位在主循环中处理。
5. **定时器溢出处理**：使用 16 位定时器时，Period 最大值为 65535。如果需要更长的定时周期，需要软件计数。

## 调试方法

**定时器频率验证：**

```c
/* 用 GPIO 翻转验证定时器频率 */
void timer_freq_verify(void) {
    led_init();
    timer_init_1ms();

    while (1) {
        /* 在中断中翻转 GPIO */
        /* 用示波器测量 GPIO 频率，应为 500Hz（1ms 翻转一次） */
    }
}
```

**定时器配置检查：**

```c
void timer_debug(TIM_HandleTypeDef *htim) {
    printf("Timer config:\n");
    printf("  Prescaler: %lu\n", htim->Init.Prescaler + 1);
    printf("  Period:    %lu\n", htim->Init.Period + 1);
    printf("  Clock:     %lu Hz\n", HAL_RCC_GetPCLK1Freq() * 2);
    printf("  Freq:      %lu Hz\n",
           (HAL_RCC_GetPCLK1Freq() * 2) /
           (htim->Init.Prescaler + 1) /
           (htim->Init.Period + 1));
}
```

**中断执行时间测量：**

```c
/* 测量中断回调执行时间 */
void HAL_TIM_PeriodElapsedCallback(TIM_HandleTypeDef *htim) {
    if (htim->Instance == TIM2) {
        uint32_t start = DWT->CYCCNT;  /* 需要先使能 DWT 计数器 */

        /* 任务代码 */
        /* ... */

        uint32_t cycles = DWT->CYCCNT - start;
        /* 如果 cycles > 定时器周期时钟数，说明中断处理太慢 */
    }
}
```

## 面试问题

1. **如何计算定时器的中断频率？**
   参考答案：公式为 freq = timer_clk / (prescaler + 1) / (period + 1)。timer_clk 是定时器的输入时钟频率（通常为 APB1 或 APB2 时钟的 2 倍）。例如 72MHz 时钟，Prescaler=71，Period=999，则 freq = 72000000 / 72 / 1000 = 1000Hz。

2. **定时器中断和 SysTick 有什么区别？**
   参考答案：SysTick 是 Cortex-M 内核自带的 24 位倒计数定时器，通常用于 RTOS 的时基（如 FreeRTOS 的 tick）和 HAL_Delay()。通用定时器是芯片外设，功能更丰富（输入捕获、输出比较、PWM 等），位数更多（16 位或 32 位），可以独立配置。SysTick 是全局的，通用定时器可以有多个独立实例。

3. **如何用定时器实现精确的 PWM 输出？**
   参考答案：配置定时器为 PWM 模式（OCMode = PWM1 或 PWM2），设置 Period 决定 PWM 频率，设置 Pulse 决定占空比。通过 HAL_TIM_PWM_Start() 启动输出。动态调整占空比使用 __HAL_TIM_SET_COMPARE()。高级定时器还支持互补输出和死区时间，适合驱动 H 桥电机。

## 相关链接

- [GPIO LED 闪烁](gpio-blink.md)
- [中断服务程序](isr-handler.md)
- [代码模板总览](index.md)
