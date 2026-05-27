# ADC/DAC

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：ADC 将模拟信号（电压）转换为数字值，DAC 将数字值转换为模拟电压，是 MCU 与模拟世界交互的桥梁。

## 它解决什么问题？

现实世界中的信号大多是模拟量：温度传感器输出的电压、电池电压、声音信号、光敏电阻的分压等。MCU 内部是数字系统，只能处理 0 和 1，无法直接理解这些连续变化的电压。ADC（Analog-to-Digital Converter）将模拟电压采样并量化为数字值，MCU 就可以用软件处理这些数据了。

反过来，当 MCU 需要输出一个精确的模拟电压时（如产生参考电压、驱动模拟仪表、输出音频信号），就需要 DAC（Digital-to-Analog Converter）。STM32 内置的 ADC 通常是 12 位逐次逼近型（SAR），DAC 通常是 12 位。虽然精度不如独立的 ADC/DAC 芯片，但对于大多数嵌入式应用已经足够。

## ADC 关键参数

| 参数 | 说明 | 典型值 |
|------|------|--------|
| 分辨率 | 量化精度 | 12 位（0-4095）, 可配置为 10/8/6 位 |
| 采样时间 | 对电容充电的时间 | 可配置，越长精度越高 |
| 转换时间 | 采样时间 + 量化时间 | 12 位约 1-几 us (需要 datasheet 验证) |
| 输入通道 | 可连接的模拟引脚数量 | 通常 16 个外部通道 |
| 触发源 | 启动转换的方式 | 软件触发、定时器触发、外部触发 |
| DMA 支持 | 自动传输结果 | 支持，适合连续采集 |

## 嵌入式常见场景

- **温度采集**：NTC 热敏电阻分压后接 ADC，通过查表或公式计算温度值。
- **电池电压监测**：通过电阻分压将电池电压（如 12V）降到 ADC 输入范围（0-3.3V），定期采样判断电量。
- **音频采集**：使用定时器触发 ADC 以固定采样率（如 8kHz）采集麦克风信号，配合 DMA 实现连续采集。

## 最小代码示例

```c
// STM32F4xx - ADC 单次转换读取 PA0 模拟电压
#include "stm32f4xx_hal.h"

ADC_HandleTypeDef hadc1;

void ADC_Init(void)
{
    __HAL_RCC_ADC1_RCC_ENABLE();
    __HAL_RCC_GPIOA_RCC_ENABLE();

    // PA0 模拟输入
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin = GPIO_PIN_0;
    gpio.Mode = GPIO_MODE_ANALOG;
    gpio.Pull = GPIO_NOPULL;
    HAL_GPIO_Init(GPIOA, &gpio);

    // ADC 配置
    hadc1.Instance = ADC1;
    hadc1.Init.Resolution = ADC_RESOLUTION_12B;
    hadc1.Init.ScanConvMode = DISABLE;
    hadc1.Init.ContinuousConvMode = DISABLE;
    hadc1.Init.ExternalTrigConv = ADC_SOFTWARE_START;
    hadc1.Init.DataAlign = ADC_DATAALIGN_RIGHT;
    hadc1.Init.NbrOfConversion = 1;
    HAL_ADC_Init(&hadc1);

    // 通道配置
    ADC_ChannelConfTypeDef ch = {0};
    ch.Channel = ADC_CHANNEL_0;
    ch.Rank = 1;
    ch.SamplingTime = ADC_SAMPLETIME_84CYCLES;
    HAL_ADC_ConfigChannel(&hadc1, &ch);
}

uint16_t ADC_Read(void)
{
    HAL_ADC_Start(&hadc1);
    HAL_ADC_PollForConversion(&hadc1, 100);
    uint16_t value = HAL_ADC_GetValue(&hadc1);
    HAL_ADC_Stop(&hadc1);
    return value;
}

// 将 ADC 值转换为电压
float ADC_ToVoltage(uint16_t adc_value)
{
    return (float)adc_value * 3.3f / 4096.0f;
}
```

## 常见错误

1. **采样时间太短**：ADC 内部有一个采样电容需要充电，如果信号源阻抗高而采样时间短，电容充不满，导致测量值偏低。
2. **输入电压超范围**：ADC 输入电压不能超过 VDDA（通常 3.3V）或低于 VSSA（0V），否则会损坏 ADC。超过范围的信号需要分压或钳位保护。
3. **参考电压不稳**：ADC 精度依赖于参考电压（VDDA）的稳定性。如果 VDDA 有纹波，ADC 结果也会有误差。
4. **未等待转换完成**：启动 ADC 转换后需要等待 EOC 标志或使用 DMA，否则读取到的是上一次的值。
5. **多通道扫描模式配置错误**：多通道扫描时需要正确设置 Rank 和 NbrOfConversion，否则通道顺序混乱。

## 调试方法

- **已知电压校准**：用万用表测量一个已知电压，对比 ADC 读数，验证转换精度。
- **串口打印 ADC 值**：定期读取 ADC 并通过串口输出，观察数值是否稳定。
- **噪声分析**：对同一电压多次采样，计算标准差，评估 ADC 噪声水平。
- **示波器观察采样时刻**：如果使用定时器触发 ADC，可以用示波器确认触发频率和采样时机。
- **DMA 传输验证**：使用 DMA 传输 ADC 结果时，检查 DMA 缓冲区是否被正确填充。

## 面试问题

**Q1：STM32 ADC 的 12 位分辨率是什么意思？**

12 位分辨率意味着 ADC 将参考电压（通常 3.3V）分为 2^12 = 4096 个量化等级。最小可分辨电压 = 3.3V / 4096 = 0.8mV。ADC 输出值 0 对应 0V，4095 对应 3.3V。提高分辨率可以使用过采样技术：4 倍过采样可以将有效分辨率提高 1 位（从 12 位到 13 位）。

**Q2：什么是 ADC 的注入通道和规则通道？**

规则通道（Regular Channel）是正常采样序列，最多 16 个通道按配置的顺序依次转换。注入通道（Injected Channel）类似于中断，可以打断正在进行的规则通道转换，优先采集注入通道的数据。注入通道常用于需要紧急采样的场景，如过流保护检测。

**Q3：为什么需要用 DMA 传输 ADC 数据？**

在连续采集模式下，ADC 每完成一次转换就产生一个 EOC 中断，CPU 需要在中断中读取结果。如果采样率很高（如 1MHz），CPU 大部分时间都在处理中断，没有时间做其他事。使用 DMA 可以让 ADC 转换结果自动传输到内存缓冲区，CPU 只需要在缓冲区满时处理一次，大幅降低 CPU 负载。

## 相关链接

- [DMA](dma.md)（ADC + DMA 连续采集）
- [定时器](timers.md)（定时器触发 ADC）
- [GPIO](gpio.md)（ADC 输入引脚）
- [系统时钟 RCC](rcc-clock.md)（ADC 时钟配置）
