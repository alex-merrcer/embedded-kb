# DMA

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：DMA（Direct Memory Access）允许外设和内存之间直接传输数据，无需 CPU 介入，大幅降低 CPU 负载。

## 它解决什么问题？

在没有 DMA 的情况下，外设与内存之间的数据传输需要 CPU 逐字节搬运：读取外设数据寄存器、写入内存地址、递增地址指针、检查传输完成。对于高速数据流（如 ADC 连续采样、UART 高波特率接收、SPI 高速通信），CPU 的大部分时间都在做搬运工作，没有时间处理实际业务逻辑。

DMA 控制器是一个独立的硬件模块，可以在外设和内存之间（或内存和内存之间）自动搬运数据，完全不需要 CPU 参与。CPU 只需要在传输开始前配置好源地址、目标地址和传输长度，DMA 就会自动完成整个传输，传输完成后通过中断通知 CPU。这样 CPU 可以专注于数据处理和其他任务。

## DMA 通道与请求映射

STM32 的 DMA 通道与外设有固定的映射关系（以 STM32F1 为例）：

| DMA | 通道 | 外设请求 |
|-----|------|----------|
| DMA1 | Channel 1 | ADC1, TIM2_CH3, TIM4_CH1 |
| DMA1 | Channel 2 | SPI1_RX, USART3_TX, TIM1_CH1, TIM2_UP |
| DMA1 | Channel 3 | SPI1_TX, USART3_RX, TIM1_CH2, TIM3_CH3 |
| DMA1 | Channel 4 | SPI2_RX, USART1_TX, TIM1_CH4, TIM3_CH1 |
| DMA1 | Channel 5 | SPI2_TX, USART1_RX, TIM1_TRIG, TIM3_CH2 |
| DMA1 | Channel 6 | USART2_RX, TIM3_CH4, TIM1_UP |
| DMA1 | Channel 7 | USART2_TX, TIM2_CH2, TIM4_CH2 |

> 以上为 STM32F1 的 DMA1 映射，不同系列差异很大，需要 datasheet 验证。STM32F4 有 DMA1(8 stream) 和 DMA2(8 stream)，每个 stream 可选择不同 channel。

## 嵌入式常见场景

- **ADC 连续采集**：定时器触发 ADC 转换，ADC 转换完成自动通过 DMA 存入数组，CPU 只在数组满时处理数据。
- **UART 高速接收**：DMA 接收 UART 数据到环形缓冲区，配合 IDLE 中断实现不定长数据帧接收。
- **内存拷贝**：DMA 的内存到内存模式可以高效搬运大块数据，如 memcpy 的硬件加速。

## 最小代码示例

```c
// STM32F4xx - ADC1 + DMA 连续采集
#include "stm32f4xx_hal.h"

ADC_HandleTypeDef hadc1;
DMA_HandleTypeDef hdma_adc1;
uint16_t adc_buffer[100]; // 采样缓冲区

void ADC_DMA_Init(void)
{
    // DMA 时钟使能
    __HAL_RCC_DMA2_RCC_ENABLE();

    // DMA 配置 (ADC1 使用 DMA2 Stream 0 Channel 0, 需要 datasheet 验证)
    hdma_adc1.Instance = DMA2_Stream0;
    hdma_adc1.Init.Channel = DMA_CHANNEL_0;
    hdma_adc1.Init.Direction = DMA_PERIPH_TO_MEMORY;
    hdma_adc1.Init.PeriphInc = DMA_PINC_DISABLE;
    hdma_adc1.Init.MemInc = DMA_MINC_ENABLE;
    hdma_adc1.Init.PeriphDataAlignment = DMA_PDATAALIGN_HALFWORD;
    hdma_adc1.Init.MemDataAlignment = DMA_MDATAALIGN_HALFWORD;
    hdma_adc1.Init.Mode = DMA_CIRCULAR;
    hdma_adc1.Init.Priority = DMA_PRIORITY_HIGH;
    HAL_DMA_Init(&hdma_adc1);

    // 关联 DMA 到 ADC
    __HAL_LINKDMA(&hadc1, DMA_Handle, hdma_adc1);

    // ADC 配置为连续转换模式
    __HAL_RCC_ADC1_RCC_ENABLE();
    hadc1.Instance = ADC1;
    hadc1.Init.ContinuousConvMode = ENABLE;
    hadc1.Init.DMAContinuousRequests = ENABLE;
    hadc1.Init.Resolution = ADC_RESOLUTION_12B;
    hadc1.Init.NbrOfConversion = 1;
    HAL_ADC_Init(&hadc1);

    ADC_ChannelConfTypeDef ch = {0};
    ch.Channel = ADC_CHANNEL_0;
    ch.Rank = 1;
    ch.SamplingTime = ADC_SAMPLETIME_84CYCLES;
    HAL_ADC_ConfigChannel(&hadc1, &ch);

    // 启动 ADC + DMA
    HAL_ADC_Start_DMA(&hadc1, (uint32_t *)adc_buffer, 100);
}

// DMA 传输完成回调
void HAL_ADC_ConvCpltCallback(ADC_HandleTypeDef *hadc)
{
    // adc_buffer 已填满，处理数据
}
```

## 常见错误

1. **DMA 通道选择错误**：每个外设对应固定的 DMA 通道（F1）或 stream/channel 组合（F4），选错会导致传输不触发。
2. **地址对齐问题**：源地址和目标地址的数据宽度必须匹配。外设寄存器是 16 位，内存也应该是 halfword 对齐。
3. **缓冲区溢出**：DMA 传输速度可能快于数据处理速度，如果缓冲区太小或处理太慢，新数据会覆盖旧数据。
4. **DMA 优先级冲突**：多个 DMA 通道同时工作时，优先级高的通道会抢占总线带宽，可能导致低优先级通道传输延迟。
5. **内存缓存一致性（F7/H7）**：带 Cache 的 STM32（如 F7、H7）需要在 DMA 传输前后处理 Cache 一致性，否则 CPU 读到的是旧数据。

## 调试方法

- **查看 DMA 计数器**：调试器中查看 DMA_SxNDTR 寄存器，显示剩余传输字节数，可以判断 DMA 是否在工作。
- **内存内容检查**：在调试器中查看目标缓冲区内容，确认数据是否被正确填充。
- **DMA 中断统计**：在 DMA 半传输和传输完成中断中递增计数器，确认中断触发频率。
- **逻辑分析仪**：配合外设（如 SPI）使用逻辑分析仪观察数据传输时序。
- **性能对比**：对比使用 DMA 和不使用 DMA 时的 CPU 占用率。

## 面试问题

**Q1：DMA 的传输模式有哪些？**

DMA 有三种模式：(1) 单次模式（Normal）：传输完成后停止，需要重新配置才能再次传输；(2) 循环模式（Circular）：传输完成后自动从头开始，适合连续采集场景；(3) 内存到内存模式（Memory-to-Memory）：不需要外设触发，直接在两个内存区域之间搬运数据。循环模式是最常用的，配合 ADC 连续采集和 UART 接收非常方便。

**Q2：DMA 和中断有什么区别？**

中断是外设通知 CPU "有数据了"，CPU 仍然需要自己去搬运数据。DMA 是"我帮你搬"，CPU 只需要告诉 DMA 源地址、目标地址和长度，DMA 硬件自动完成搬运。中断方式每个字节都需要 CPU 介入一次，DMA 方式 CPU 只介入一次（配置和完成通知）。对于高速数据流，DMA 的优势非常明显。

**Q3：什么是 DMA 双缓冲模式？**

双缓冲模式下，DMA 有两个内存缓冲区交替使用。当 DMA 写入缓冲区 A 时，CPU 可以处理缓冲区 B 的数据；DMA 写满 A 后自动切换到 B，CPU 开始处理 A。这种乒乓操作可以实现真正的零拷贝，在音频流和视频流处理中很常见。STM32F4 及以上系列支持此功能。

## 相关链接

- [ADC/DAC](adc-dac.md)（ADC + DMA 连续采集）
- [UART/USART](uart.md)（UART + DMA 接收）
- [SPI](spi.md)（SPI + DMA 传输）
- [定时器](timers.md)（定时器触发 DMA）
