# UART

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：UART 是最基础的异步串行通信，两根线就能让两个设备"说话"。

## 它解决什么问题？

在嵌入式开发中，最常遇到的通信需求就是"发几个字节给另一个设备"。UART（Universal Asynchronous Receiver/Transmitter）正是为此而生的。它不需要时钟线（异步），只需要 TX（发送）和 RX（接收）两根信号线，就能实现全双工通信。这种简洁性让它成为了嵌入式系统中最通用的通信接口。

UART 的核心机制是"约定好的速度"——双方必须事先约定相同的波特率（baud rate），比如 9600、115200 等。每个字节被包装成一个"帧"：起始位（拉低）+ 5-8 个数据位 + 可选校验位 + 停止位（拉高）。接收方在检测到起始位后，按照波特率逐位采样数据。

需要注意的是，UART 只是"将并行数据转为串行"的硬件机制，它本身不定义数据格式。上层协议（如 AT 指令、Modbus RTU）负责定义"发什么数据、怎么理解数据"。另外，UART 是点对点协议，一根 TX/RX 线只能连接两个设备。

## 嵌入式常见场景

- **调试打印（printf 重定向）**：将 MCU 的 printf 输出重定向到 UART，连接电脑的串口助手查看日志。这是嵌入式开发最基本的调试手段，通常使用 115200 波特率。
- **连接 GPS 模块**：GPS 模块（如 NEO-6M）通过 UART 以 NMEA 协议持续输出位置信息，MCU 解析 `$GPGGA`、`$GPRMC` 等语句获取经纬度。
- **蓝牙/WiFi 模块通信**：HC-05 蓝牙模块、ESP8266 WiFi 模块等常用 UART AT 指令进行配置和数据透传。

## 最小代码/电路示例

### STM32 UART 发送示例

```c
#include "stm32f1xx_hal.h"

UART_HandleTypeDef huart1;

void UART1_Init(void) {
    huart1.Instance = USART1;
    huart1.Init.BaudRate = 115200;
    huart1.Init.WordLength = UART_WORDLENGTH_8B;
    huart1.Init.StopBits = UART_STOPBITS_1;
    huart1.Init.Parity = UART_PARITY_NONE;
    huart1.Init.Mode = UART_MODE_TX_RX;
    huart1.Init.HwFlowCtl = UART_HWCONTROL_NONE;
    HAL_UART_Init(&huart1);
}

void UART_SendString(const char *str) {
    HAL_UART_Transmit(&huart1, (uint8_t *)str, strlen(str), 1000);
}

// printf 重定向
int fputc(int ch, FILE *f) {
    HAL_UART_Transmit(&huart1, (uint8_t *)&ch, 1, 100);
    return ch;
}
```

### UART 帧格式图

```
空闲(高)  起始位  D0 D1 D2 D3 D4 D5 D6 D7  [校验]  停止位  空闲(高)
 ──────    ┌──┐  ┌┐┌┐┌┐┌┐┌┐┌┐┌┐┌┐          ┌──┐   ──────
           └──┘  └┘└┘└┘└┘└┘└┘└┘└┘          └──┘
 IDLE      START  DATA (LSB first)    PARITY STOP   IDLE
```

## 常见错误

1. **波特率不匹配**：一端用 115200，另一端用 9600，会收到乱码。这是最常见的 UART 问题。
2. **TX/RX 接反**：A 设备的 TX 应接 B 设备的 RX，反之亦然。接反后双方都发不出去也收不到。
3. **电平不匹配**：TTL 电平（0/3.3V 或 0/5V）不能直接接 RS-232 电平（±12V），需要电平转换芯片（如 MAX3232）。
4. **忽略流控制**：高速传输或接收方处理慢时，不使用硬件流控（RTS/CTS）可能导致数据丢失。
5. **波特率精度不够**：某些晶振频率（如 11.0592MHz vs 12MHz）下，UART 波特率误差可能过大，导致通信不稳定。

## 调试方法

- **串口助手测试**：使用 SSCOM、PuTTY、minicom 等工具连接电脑，先确认能收到数据。注意检查 COM 口、波特率、数据位、停止位、校验位设置。
- **逻辑分析仪抓波形**：确认起始位、数据位、停止位是否正确，验证实际波特率是否与配置一致。
- **环回测试**：将 MCU 的 TX 和 RX 短接，发送数据后检查是否能收到相同的数据，排除硬件问题。
- **检查时钟配置**：UART 波特率由系统时钟分频得到，如果时钟配置错误（如 HSE 未起振用了 HSI），实际波特率会偏离预期。

## 面试问题

**Q1：UART 的波特率和比特率有什么区别？**

A：波特率（baud rate）是每秒传输的符号数，比特率（bit rate）是每秒传输的比特数。在 UART 中，每个符号就是 1 个比特（二进制调制），所以两者数值相同。但在更复杂的调制方式中（如 QAM），一个符号可以携带多个比特，波特率会低于比特率。

**Q2：UART 通信中收到乱码，你会怎么排查？**

A：首先确认双方波特率、数据位、停止位、校验位设置是否一致（最常见原因）。然后检查 TX/RX 是否接反。再用示波器看波形，确认电平是否匹配（TTL vs RS-232）、信号质量是否良好。如果是自制 PCB，检查晶振频率是否正确，因为波特率由时钟分频得来。

**Q3：UART 如何实现多设备通信？**

A：UART 本身是点对点协议，不能直接挂多设备。可以通过以下方式扩展：1）使用 RS-485 将 UART 转为总线协议（半双工，需要协议层管理收发方向）；2）使用模拟开关（如 CD4052）切换连接；3）软件层面实现简单的主从协议，但物理上仍然是点对点。

## 相关链接

- [RS-485](rs485.md) - UART 转差分总线
- [Modbus](modbus.md) - 常跑在 UART 上的应用层协议
- [通信协议总览](index.md)
