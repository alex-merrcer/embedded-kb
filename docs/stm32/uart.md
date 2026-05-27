# UART/USART

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：UART 是最常用的异步串行通信接口，通过两根线（TX/RX）实现设备间的全双工数据传输。

## 它解决什么问题？

在嵌入式开发中，MCU 需要与外部设备交换数据：与 PC 通信（调试打印）、与 GPS 模块通信（获取定位）、与蓝牙模块通信（无线数据）、与其他 MCU 通信（多机协同）。UART（Universal Asynchronous Receiver/Transmitter）是最简单、最通用的串行通信方式，只需要两根信号线（TX 发送、RX 接收），无需时钟线，通过约定好的波特率实现异步通信。

USART（Universal Synchronous/Asynchronous Receiver/Transmitter）是 UART 的增强版，额外支持同步模式（有时钟线）。在实际使用中，绝大多数场景都是异步模式，所以 UART 和 USART 通常可以混用。STM32 的 USART 还支持 LIN、智能卡、IrDA 等特殊协议。

## UART 通信参数

| 参数 | 说明 | 常见值 |
|------|------|--------|
| 波特率 | 每秒传输的比特数 | 9600, 115200 |
| 数据位 | 每帧的数据位数 | 8 位 |
| 停止位 | 帧结束标志 | 1 位 |
| 校验位 | 错误检测 | 无、奇校验、偶校验 |
| 流控 | 防止数据溢出 | 无、RTS/CTS |

## 嵌入式常见场景

- **调试打印**：将 printf 重定向到 UART，通过 USB 转串口模块连接 PC，用串口助手查看调试信息。
- **AT 指令通信**：WiFi 模块（ESP8266）、蓝牙模块（HC-05）、GSM 模块（SIM800）通常使用 UART + AT 指令控制。
- **GPS 数据解析**：GPS 模块通过 UART 输出 NMEA 语句，MCU 解析 `$GPGGA`、`$GPRMC` 等获取经纬度和时间。

## 最小代码示例

```c
// STM32F1xx - UART1 发送和接收 (PA9-TX, PA10-RX)
#include "stm32f1xx_hal.h"
#include <stdio.h>

UART_HandleTypeDef huart1;

void UART1_Init(void)
{
    __HAL_RCC_USART1_RCC_ENABLE();
    __HAL_RCC_GPIOA_RCC_ENABLE();

    // PA9=TX, PA10=RX
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin = GPIO_PIN_9;
    gpio.Mode = GPIO_MODE_AF_PP;
    gpio.Speed = GPIO_SPEED_FREQ_HIGH;
    HAL_GPIO_Init(GPIOA, &gpio);

    gpio.Pin = GPIO_PIN_10;
    gpio.Mode = GPIO_MODE_AF_INPUT;
    gpio.Pull = GPIO_PULLUP;
    HAL_GPIO_Init(GPIOA, &gpio);

    // UART 配置
    huart1.Instance = USART1;
    huart1.Init.BaudRate = 115200;
    huart1.Init.WordLength = UART_WORDLENGTH_8B;
    huart1.Init.StopBits = UART_STOPBITS_1;
    huart1.Init.Parity = UART_PARITY_NONE;
    huart1.Init.Mode = UART_MODE_TX_RX;
    huart1.Init.HwFlowCtl = UART_HWCONTROL_NONE;
    HAL_UART_Init(&huart1);
}

// printf 重定向
int fputc(int ch, FILE *f)
{
    HAL_UART_Transmit(&huart1, (uint8_t *)&ch, 1, HAL_MAX_DELAY);
    return ch;
}

int main(void)
{
    HAL_Init();
    SystemClock_Config();
    UART1_Init();

    uint8_t rx_byte;
    printf("STM32 UART Demo\r\n");

    while (1)
    {
        // 阻塞接收一个字节
        if (HAL_UART_Receive(&huart1, &rx_byte, 1, 100) == HAL_OK)
        {
            printf("Received: 0x%02X\r\n", rx_byte);
        }
    }
}
```

## 常见错误

1. **波特率不匹配**：发送端和接收端的波特率必须一致。如果时钟配置有误导致实际主频偏离预期，波特率也会偏移，出现乱码。
2. **TX/RX 接反**：发送端的 TX 应连接到接收端的 RX，反之亦然。接反后双方都无法收到数据。
3. **未使能 GPIO 复用时钟**：UART 引脚需要配置为复用功能，且需要使能 AFIO 时钟（F1 系列）。
4. **阻塞接收卡死主循环**：`HAL_UART_Receive()` 阻塞模式会一直等待直到收到数据或超时，如果超时时间设置过长，会影响其他任务。
5. **接收缓冲区溢出**：高速数据流下如果处理不及时，UART 的硬件 FIFO 或软件缓冲区会溢出，导致数据丢失。

## 调试方法

- **串口助手验证**：使用 SSCOM、PuTTY、minicom 等工具连接 USB 转串口，确认收发正常。
- **示波器测量波特率**：发送固定字节（如 0x55），用示波器测量一个 bit 的宽度，验证波特率准确性。
- **环回测试**：将 TX 和 RX 短接，MCU 发送的数据会自己收到，验证 UART 配置是否正确。
- **IDLE 中断 + DMA**：使用 IDLE 线中断配合 DMA 接收不定长数据，是工业级串口接收的标准方案。
- **错误标志检查**：查看 USART->SR 寄存器的 ORE（过载错误）、FE（帧错误）、PE（校验错误）标志。

## 面试问题

**Q1：UART 和 USART 有什么区别？**

UART 只支持异步通信（无时钟线），USART 额外支持同步通信（有时钟线 CK）。在异步模式下两者功能完全相同。USART 的同步模式可以用于驱动需要时钟信号的外设，但实际项目中很少使用。选择时主要看型号：STM32F103C8T6 有 3 个 USART（USART1/2/3）和 2 个 UART（UART4/5），功能上 USART 更强。

**Q2：什么是 UART 的 IDLE 线中断？有什么用途？**

IDLE 线中断在 UART 总线空闲（一帧数据传输完毕后没有新数据）时触发。配合 DMA 使用，可以实现不定长数据接收：DMA 持续接收数据到缓冲区，当总线空闲时触发 IDLE 中断，此时 DMA 缓冲区中就是一帧完整的数据。这是工业级串口协议解析的标准方案，避免了固定长度接收的限制。

**Q3：UART 波特率误差多少可以接受？**

一般要求总误差不超过 3%（包括发送端和接收端的误差）。以 115200 波特率为例，每个 bit 约 8.68us。如果实际偏差超过 3%，累积到一帧的最后一个 bit 时（10 个 bit），误差可能达到半个 bit 以上，导致采样错误。使用外部晶振（HSE）可以将波特率误差控制在 0.1% 以内。

## 相关链接

- [系统时钟 RCC](rcc-clock.md)（波特率依赖时钟）
- [DMA](dma.md)（UART + DMA 接收）
- [GPIO](gpio.md)（UART 引脚复用）
- [中断与 NVIC](nvic-interrupts.md)（UART 中断）
