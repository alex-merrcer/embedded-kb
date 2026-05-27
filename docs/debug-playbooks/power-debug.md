# 功耗调试

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：功耗调试的核心是找到每一个"偷电"的地方——未关闭的外设时钟、漏电的 GPIO、错误的睡眠模式配置。

## 它解决什么问题？

电池供电的嵌入式产品（如物联网传感器、可穿戴设备、智能门锁）对功耗有严格要求。产品规格可能要求待机电流低于 10μA，但实测却达到了几百 μA 甚至 mA 级别。功耗调试的目标就是找出所有超出预期的电流消耗源，并逐个消除。

功耗问题比功能问题更难调试，因为它往往是多个因素叠加的结果。一个未关闭的外设时钟可能只多消耗几十 μA，三个这样的问题加起来就能让电池寿命缩短一半。而且功耗问题经常是"隐藏"的——代码逻辑看起来完全正确，但某个寄存器的一位没有正确配置。

功耗调试需要测量工具（高精度电流表或功耗分析仪）和系统化的排查方法。不能靠猜，必须靠数据。先测量基线电流，再逐个关闭外设和功能，观察电流变化，直到找到所有异常的电流消耗源。

## 嵌入式常见场景

- **待机电流超标**：产品进入睡眠模式后，电流远高于 datasheet 标称值。
- **电池寿命不达标**：产品电池只能用几天，而设计目标是几个月。
- **温度异常**：某个芯片或元件发热严重，说明存在异常电流消耗。

## 最小代码示例

```c
/*
 * 低功耗模式配置检查函数
 * 逐项检查影响功耗的配置项
 */
#include "stm32f1xx_hal.h"
#include <stdio.h>

void check_power_config(void) {
    printf("=== Power Config Check ===\n");

    /* 检查所有 GPIO 的配置状态 */
    printf("GPIOA->CRL  = 0x%08lX\n", GPIOA->CRL);
    printf("GPIOA->CRH  = 0x%08lX\n", GPIOA->CRH);
    printf("GPIOA->ODR  = 0x%08lX\n", GPIOA->ODR);

    /* 检查外设时钟使能状态 */
    printf("RCC->APB1ENR = 0x%08lX\n", RCC->APB1ENR);
    printf("RCC->APB2ENR = 0x%08lX\n", RCC->APB2ENR);
    printf("RCC->AHBENR  = 0x%08lX\n", RCC->AHBENR);

    /* 检查当前功耗模式 */
    printf("PWR->CR  = 0x%04X\n", (uint16_t)PWR->CR);
    printf("PWR->CSR = 0x%04X\n", (uint16_t)PWR->CSR);

    printf("==========================\n");
}

/*
 * 进入 STOP 模式前的 GPIO 最小化配置
 * 未使用的 GPIO 配置为模拟输入（最低功耗）
 */
void gpio_minimize_power(void) {
    GPIO_InitTypeDef gpio = {0};

    /* 未使用的引脚配置为模拟输入 */
    gpio.Pin  = GPIO_PIN_0 | GPIO_PIN_1 | GPIO_PIN_2 | GPIO_PIN_3;
    gpio.Mode = GPIO_MODE_ANALOG;
    HAL_GPIO_Init(GPIOA, &gpio);

    /* 关闭未使用的外设时钟 */
    __HAL_RCC_SPI1_CLK_DISABLE();
    __HAL_RCC_TIM2_CLK_DISABLE();
    __HAL_RCC_ADC1_CLK_DISABLE();
}
```

## 常见错误

1. **未关闭外设时钟**：初始化外设后忘记在不需要时关闭其时钟。每个外设时钟都会消耗电流，即使外设本身没有在工作。
2. **GPIO 浮空输入**：未使用的 GPIO 引脚配置为浮空输入，引脚电平在高低之间随机漂移，导致输入级 CMOS 管频繁翻转，消耗额外电流。正确做法是配置为模拟输入或推挽输出固定电平。
3. **调试接口未关闭**：SWD/JTAG 接口在低功耗模式下仍然消耗电流。某些芯片需要显式禁用调试接口才能达到最低功耗。
4. **电源管理 IC 配置错误**：外部 LDO 的使能引脚、反馈电阻网络配置不当，导致静态电流过大。
5. **唤醒源未正确配置**：配置了某个外设作为唤醒源，但该外设一直处于活跃状态，导致芯片无法真正进入低功耗模式。

## 调试方法

**功耗测量方法：**

| 方法 | 适用场景 | 精度 | 成本 |
|------|----------|------|------|
| 万用表（电流档） | 稳态电流 | mA 级 | 低 |
| 电流探头 + 示波器 | 动态电流波形 | mA 级 | 中 |
| 功耗分析仪（PPA/Nordic PPK） | μA 级 + 动态 | μA 级 | 中高 |
| 串联精密电阻 + ADC | 自制方案 | 可调 | 低 |

**逐项排查流程：**

```c
/*
 * 功耗排查步骤（伪代码）
 * 1. 测量基线电流（所有外设开启）
 * 2. 逐个关闭外设，每次测量电流
 * 3. 找出电流下降最大的外设
 * 4. 分析该外设的配置是否正确
 */
void power_audit(void) {
    float i_baseline = measure_current_mA();
    printf("Baseline: %.2f mA\n", i_baseline);

    /* 关闭 UART */
    HAL_UART_DeInit(&huart1);
    float i_after_uart = measure_current_mA();
    printf("After UART off: %.2f mA (delta: %.2f mA)\n",
           i_after_uart, i_baseline - i_after_uart);

    /* 关闭 SPI */
    HAL_SPI_DeInit(&hspi1);
    float i_after_spi = measure_current_mA();
    printf("After SPI off: %.2f mA\n", i_after_spi);

    /* ... 继续排查其他外设 ... */
}
```

**GPIO 漏电检查：**

未使用的 GPIO 配置为模拟输入模式是最省电的。以下是各模式的功耗对比：

| GPIO 模式 | 功耗影响 |
|-----------|----------|
| 模拟输入 | 最低（输入级完全断开） |
| 推挽输出（固定电平） | 低 |
| 浮空输入 | 高（CMOS 管频繁翻转） |
| 上拉/下拉输入 | 中（取决于外部信号） |

## 面试问题

1. **电池供电产品的待机电流远超预期，如何系统排查？**
   参考答案：首先测量实际待机电流，与 datasheet 标称值对比；然后逐个关闭外设时钟，观察电流变化；检查所有未使用的 GPIO 是否配置为模拟输入；检查是否还有外设在低功耗模式下保持活跃；检查外部器件（传感器、通信模块）是否正确进入了低功耗模式；最后检查电源管理电路本身的静态电流。

2. **STM32 的 Sleep、Stop、Standby 三种低功耗模式有什么区别？**
   参考答案：Sleep 模式只关闭 CPU 时钟，外设继续运行，唤醒延迟最低（立即）；Stop 模式关闭所有时钟和大部分电源域，保留 SRAM 和寄存器内容，唤醒延迟较长（几 μs）；Standby 模式关闭几乎所有电源，只保留备份域和唤醒逻辑，功耗最低但唤醒后相当于复位。

3. **如何设计一个低功耗的嵌入式系统？**
   参考答案：从硬件选型开始就考虑功耗（选择低功耗 MCU 和外设）；合理设计电源管理电路（使用可关断的 LDC）；软件上采用事件驱动架构（大部分时间在睡眠，有事件才唤醒）；精细管理每个外设的时钟和电源；使用 DMA 减少 CPU 工作时间；合理设置唤醒间隔。

## 相关链接

- [启动失败排查](boot-failure.md)
- [定时器中断](../code-templates/timer-isr.md)
- [调试手册总览](index.md)
