# 串口日志调试

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：串口日志是嵌入式最简单直接的调试手段，通过 UART 输出运行状态信息，类似桌面开发中的 printf。

## 它解决什么问题？

在嵌入式开发中，很多时候我们无法连接调试器（例如产品已经出厂），或者调试器断点会影响实时性（例如 USB、电机控制等时序敏感场景）。串口日志提供了一种轻量级、低侵入的调试方式——程序在运行过程中主动输出关键信息，工程师通过串口助手查看这些信息来判断程序状态。

`printf` 是 C 语言中最常用的格式化输出函数，但在裸机嵌入式环境中，默认情况下 `printf` 并不知道该把数据输出到哪里。需要通过"重定向"（retarget）机制，将 printf 的底层输出函数重定向到 UART 外设。这样调用 `printf("Hello\n")` 就会通过串口发送出去。

除了基本的 printf 重定向，嵌入式日志系统还需要考虑：日志级别控制（debug/info/warning/error）、时间戳、模块标识、缓冲区管理等。对于高速采集场景，还可以使用 SEGGER RTT（Real Time Transfer）或 ARM SWO（Serial Wire Output）等无需额外 UART 硬件的日志方案。

## 嵌入式常见场景

- **程序流程确认**：在关键函数入口和出口添加 printf，确认程序是否按预期流程执行。
- **变量值监控**：定时打印传感器读数、通信状态等关键变量，观察运行时数据变化。
- **错误现场记录**：在错误处理分支打印错误码和上下文信息，便于事后分析。

## 最小代码示例

```c
/*
 * printf 重定向到 UART（STM32 HAL 库）
 * 需要在项目设置中勾选 "Use MicroLIB"（Keil）
 * 或使用 --specs=nano.specs --specs=nosys.specs（GCC）
 */
#include "stm32f1xx_hal.h"

extern UART_HandleTypeDef huart1;

/* 重定向 fputc 到 UART */
int fputc(int ch, FILE *f) {
    HAL_UART_Transmit(&huart1, (uint8_t *)&ch, 1, HAL_MAX_DELAY);
    return ch;
}

/* 带日志级别的简单日志宏 */
#define LOG_LEVEL_DEBUG 0
#define LOG_LEVEL_INFO  1
#define LOG_LEVEL_WARN  2
#define LOG_LEVEL_ERROR 3
#define LOG_LEVEL       LOG_LEVEL_DEBUG  /* 编译时设置最低输出级别 */

#define LOG(level, fmt, ...) \
    do { \
        if ((level) >= LOG_LEVEL) { \
            printf("[%s] " fmt "\n", \
                (level) == LOG_LEVEL_DEBUG ? "DBG" : \
                (level) == LOG_LEVEL_INFO  ? "INF" : \
                (level) == LOG_LEVEL_WARN  ? "WRN" : "ERR", \
                ##__VA_ARGS__); \
        } \
    } while (0)

#define LOG_DBG(fmt, ...) LOG(LOG_LEVEL_DEBUG, fmt, ##__VA_ARGS__)
#define LOG_INF(fmt, ...) LOG(LOG_LEVEL_INFO,  fmt, ##__VA_ARGS__)
#define LOG_WRN(fmt, ...) LOG(LOG_LEVEL_WARN,  fmt, ##__VA_ARGS__)
#define LOG_ERR(fmt, ...) LOG(LOG_LEVEL_ERROR, fmt, ##__VA_ARGS__)

void app_main(void) {
    LOG_INF("System started, clock: %lu Hz", HAL_RCC_GetSysClockFreq());
    LOG_DBG("Entering main loop");

    while (1) {
        uint16_t adc_val = read_adc();
        LOG_DBG("ADC: %u", adc_val);
        HAL_Delay(1000);
    }
}
```

## 常见错误

1. **printf 输出没有反应**：最常见的原因是没有勾选 MicroLIB（Keil）或没有正确配置 syscall（GCC）。另外检查 UART 初始化是否在 printf 之前完成。
2. **printf 导致程序卡死**：UART 发送是阻塞的，如果在中断中调用 printf，可能导致死锁（中断中等待 UART 发送完成，而发送完成依赖中断）。中断中应使用缓冲区 + 标志位的方式。
3. **日志输出过多影响实时性**：频繁的 printf 调用会占用大量 CPU 时间（尤其是低波特率时），可能破坏实时任务的时序。解决方案是使用异步日志或提高波特率。
4. **格式化字符串与参数类型不匹配**：`printf("%d", (uint32_t)val)` 在 32 位平台上没问题，但 `%d` 对应 int 类型，打印 uint32_t 应该用 `%u` 或 `%lu`。
5. **浮点数打印失败**：默认的 nano libc 不支持浮点格式化，需要链接完整的 libc 或使用 `--specs=nano.specs` 加 `-u _printf_float`。

## 调试方法

**验证 printf 重定向是否工作：**

1. 确认 UART 外设初始化正确：检查波特率、数据位、停止位配置。
2. 确认底层输出函数已重定向：Keil 中检查 `fputc`，GCC 中检查 `_write`。
3. 用示波器/逻辑分析仪抓 TX 引脚波形，确认有数据发出。
4. 用串口助手（如 PuTTY、mobaxterm、minicom）接收数据，确认格式正确。

**SEGGER RTT 方案（无需额外 UART）：**

```c
#include "SEGGER_RTT.h"

void app_main(void) {
    SEGGER_RTT_Init();
    SEGGER_RTT_printf(0, "System started\n");

    while (1) {
        SEGGER_RTT_printf(0, "Counter: %d\n", counter++);
        HAL_Delay(500);
    }
}
```

RTT 使用芯片的 RAM 作为缓冲区，调试探针（J-Link）通过 SWD 接口读取，不需要占用 UART 引脚，也不影响程序实时性。

## 面试问题

1. **如何在中断服务程序中安全地输出调试信息？**
   参考答案：不能在中断中直接调用阻塞的 printf。应该在中断中将调试信息写入环形缓冲区（ring buffer），然后设置标志位。在主循环中检查标志位，如果有待输出的日志，从缓冲区取出并通过 UART 发送。或者使用 DMA 发送 + 双缓冲方案。

2. **RTT 和传统 UART printf 相比有什么优势？**
   参考答案：RTT 不需要额外的 UART 硬件引脚，通过 SWD 接口读取日志数据；RTT 写入是非阻塞的，对程序实时性影响极小；RTT 还支持上行（目标到主机）和下行（主机到目标）双向通信。缺点是需要 J-Link 调试器，且只能在调试连接时使用。

3. **嵌入式日志系统应该如何设计分级和过滤机制？**
   参考答案：通常分为 DEBUG、INFO、WARN、ERROR 四个级别。编译时通过宏开关控制最低输出级别（低于该级别的日志在编译时就被消除，不占代码空间）；运行时可以通过全局变量或配置参数动态调整。每个日志条目应包含时间戳、模块名、级别和消息内容。

## 相关链接

- [GDB 调试](gdb.md)
- [UART 收发框架](../code-templates/uart-framework.md)
- [环形缓冲区模板](../code-templates/ring-buffer.md)
- [调试手册总览](index.md)
