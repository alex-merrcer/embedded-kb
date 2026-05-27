# 中断与 NVIC

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：中断是 MCU 响应外部事件的机制，NVIC 是 ARM Cortex-M 内核中管理中断优先级和分发的核心控制器。

## 它解决什么问题？

在嵌入式系统中，MCU 需要同时处理多个任务：响应按键、接收串口数据、定时采样 ADC、检测电机过流。如果用轮询方式逐一检查，不仅浪费 CPU 资源，还可能错过关键事件。中断机制允许外设在事件发生时主动打断 CPU 当前任务，跳转到对应的中断服务函数（ISR）处理，处理完成后恢复原任务。

NVIC（Nested Vectored Interrupt Controller，嵌套向量中断控制器）是 Cortex-M 内核内置的中断管理单元。它负责：(1) 接收外设中断请求；(2) 根据优先级决定是否打断当前执行；(3) 自动保存/恢复上下文（硬件压栈）；(4) 跳转到对应的中断向量。NVIC 支持中断嵌套，即高优先级中断可以打断低优先级中断的执行。

## 中断优先级机制

STM32 的中断优先级分为 **抢占优先级**（Preemption Priority）和 **子优先级**（Sub Priority）：

- **抢占优先级**：决定是否可以打断当前正在执行的中断。高抢占优先级的中断可以打断低抢占优先级的中断。
- **子优先级**：当两个中断的抢占优先级相同时，子优先级高的先执行。子优先级不能实现嵌套。

优先级分组通过 `NVIC_SetPriorityGrouping()` 配置（STM32 通常使用 4 位优先级，共 16 级）：

| 分组 | 抢占优先级位数 | 子优先级位数 | 抢占级数 | 子级数 |
|------|---------------|-------------|----------|--------|
| NVIC_PRIORITYGROUP_4 | 4 | 0 | 16 | 1 |
| NVIC_PRIORITYGROUP_3 | 3 | 1 | 8 | 2 |
| NVIC_PRIORITYGROUP_2 | 2 | 2 | 4 | 4 |
| NVIC_PRIORITYGROUP_1 | 1 | 3 | 2 | 8 |
| NVIC_PRIORITYGROUP_0 | 0 | 4 | 1 | 16 |

> 数字越小优先级越高。

## 嵌入式常见场景

- **按键外部中断**：GPIO 配置为 EXTI 上升沿/下降沿触发，按键按下时立即响应，无需轮询。
- **定时器中断**：定时器溢出或比较匹配时触发中断，实现精确的周期性任务（如 1ms 系统滴答、PID 控制周期）。
- **串口接收中断**：每收到一个字节触发一次中断，配合环形缓冲区实现非阻塞接收。

## 最小代码示例

```c
// STM32F1xx - 外部中断 EXTI 配置（按键触发）
#include "stm32f1xx_hal.h"

// PC13 按键外部中断配置
void EXTI_Init_Button(void)
{
    __HAL_RCC_GPIOC_RCC_ENABLE();
    __HAL_RCC_AFIO_RCC_ENABLE();

    GPIO_InitTypeDef gpio = {0};
    gpio.Pin = GPIO_PIN_13;
    gpio.Mode = GPIO_MODE_IT_FALLING; // 下降沿触发
    gpio.Pull = GPIO_PULLUP;
    HAL_GPIO_Init(GPIOC, &gpio);

    // 配置 NVIC
    HAL_NVIC_SetPriority(EXTI15_10_IRQn, 2, 0);
    HAL_NVIC_EnableIRQ(EXTI15_10_IRQn);
}

// 中断服务函数
void EXTI15_10_IRQHandler(void)
{
    HAL_GPIO_EXTI_IRQHandler(GPIO_PIN_13);
}

// 中断回调函数
void HAL_GPIO_EXTI_Callback(uint16_t GPIO_Pin)
{
    if (GPIO_Pin == GPIO_PIN_13)
    {
        HAL_GPIO_TogglePin(GPIOA, GPIO_PIN_5); // 翻转 LED
    }
}

int main(void)
{
    HAL_Init();
    SystemClock_Config();
    EXTI_Init_Button();

    // 配置优先级分组（通常在 HAL_Init 中已设置）
    HAL_NVIC_SetPriorityGrouping(NVIC_PRIORITYGROUP_2);

    while (1)
    {
        // 主循环处理非实时任务
    }
}
```

## 常见错误

1. **中断优先级分组不一致**：整个项目应只调用一次 `HAL_NVIC_SetPriorityGrouping()`，混用不同分组会导致优先级计算错误。
2. **ISR 中使用阻塞函数**：在中断服务函数中调用 `HAL_Delay()` 或等待标志位会导致系统卡死，ISR 应尽可能短。
3. **忘记清除中断标志**：EXTI 中断必须在 ISR 中清除 PR 寄存器标志位（HAL 库的 `HAL_GPIO_EXTI_IRQHandler` 已处理），否则会反复进入中断。
4. **中断向量表未正确放置**：如果使用 bootloader，需要将中断向量表偏移到应用程序的起始地址（通过 SCB->VTOR 设置）。
5. **优先级数字理解错误**：数字越小优先级越高！初学者常以为数字越大优先级越高。

## 调试方法

- **断点调试**：在 ISR 入口打断点，确认中断是否被触发。注意：断点会暂停整个系统，对时间敏感的中断可能影响外设行为。
- **GPIO 翻转法**：在 ISR 入口/出口翻转一个 GPIO，用示波器测量中断执行时间和频率。
- **查看 NVIC 寄存器**：在调试器中查看 NVIC->ISER（中断使能）、NVIC->IP（优先级）、SCB->SHPR（系统异常优先级）。
- **统计中断次数**：在 ISR 中递增计数器，主循环中定期打印，确认中断频率是否正确。
- **HardFault 调试**：如果中断配置错误导致 HardFault，检查 SCB->CFSR 寄存器获取故障原因。

## 面试问题

**Q1：Cortex-M 的中断响应过程是怎样的？**

当外设发出中断请求且 NVIC 判定其优先级足够高时：(1) CPU 完成当前指令；(2) 硬件自动将 xPSR、PC、LR、R12、R3-R0 压入当前栈（自动保存上下文）；(3) 从中断向量表读取对应 ISR 的地址；(4) 跳转到 ISR 执行。ISR 结束后执行 BX LR（特殊返回值），硬件自动出栈恢复上下文。整个过程通常只需 12 个时钟周期。

**Q2：中断嵌套是怎么实现的？**

NVIC 通过比较当前执行的中断优先级和新中断请求的优先级来决定是否嵌套。如果新中断的抢占优先级高于当前中断，NVIC 会打断当前 ISR，保存其上下文，跳转到新 ISR 执行。新 ISR 完成后，恢复被打断的 ISR 继续执行。需要注意，中断嵌套会增加栈消耗，必须确保栈空间足够。

**Q3：什么是中断向量表？它在哪里？**

中断向量表是一个数组，每个元素是一个函数指针，指向对应的中断服务函数。Cortex-M 的向量表默认位于 Flash 起始地址（0x0800_0000）。前几个条目是固定的：栈指针初始值、Reset_Handler、NMI_Handler、HardFault_Handler 等。可以通过修改 SCB->VTOR 寄存器将向量表重映射到 RAM 或其他 Flash 地址，这在 bootloader + 应用程序的架构中很常见。

## 相关链接

- [GPIO](gpio.md)（GPIO 外部中断 EXTI）
- [系统时钟 RCC](rcc-clock.md)
- [定时器](timers.md)（定时器中断）
- [DMA](dma.md)（DMA 中断）
