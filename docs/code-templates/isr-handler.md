# 中断服务程序（ISR）

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：ISR 的核心原则是"快进快出"——在中断中只做最少的工作（设置标志、读取数据），把耗时处理推迟到主循环中。

## 它解决什么问题？

中断是嵌入式系统响应外部事件的核心机制。当外设（UART、定时器、GPIO 等）需要 CPU 处理时，会触发中断信号，CPU 暂停当前任务，跳转到对应的中断服务程序（ISR）执行。ISR 的执行效率直接影响系统的实时性和稳定性。

ISR 的设计有一个核心矛盾：需要在最短时间内完成处理，但又不能遗漏重要数据。例如 UART 接收中断，如果 ISR 处理太慢，下一个字节到来时会覆盖当前数据；如果 ISR 处理太多（如在中断中做协议解析），会阻塞其他低优先级中断。

嵌入式最佳实践是"中断中做最少的事"：在 ISR 中只完成最关键的操作（读取数据、清除标志、设置通知标志），然后返回主循环，在主循环中完成数据处理、协议解析等耗时操作。这种模式称为"中断 + 延迟处理"（ISR + Deferred Processing），是嵌入式系统设计的基础模式。

## 嵌入式常见场景

- **UART 接收处理**：在中断中将接收到的字节存入环形缓冲区，主循环中从缓冲区取出数据进行协议解析。
- **定时器周期任务**：在定时器中断中设置标志位，主循环中根据标志位执行周期性任务（如 ADC 采样、PID 控制）。
- **外部事件响应**：在 GPIO 中断中记录事件发生时间，主循环中处理事件逻辑。

## 最小代码示例

```c
/*
 * 中断服务程序模板：中断 + 延迟处理模式
 * 以 UART 接收为例
 */
#include "stm32f1xx_hal.h"
#include <stdbool.h>

/* ========== 中断安全的标志位 ========== */
/* 使用 volatile 确保编译器不会优化掉对这个变量的读取 */
static volatile bool uart_rx_ready = false;
static volatile uint8_t uart_rx_byte = 0;

/* ========== 中断安全的环形缓冲区 ========== */
#define RX_BUF_SIZE 256
static volatile uint8_t rx_buf[RX_BUF_SIZE];
static volatile uint32_t rx_head = 0;  /* ISR 写入位置 */
static volatile uint32_t rx_tail = 0;  /* 主循环读取位置 */

static bool rx_buf_put(uint8_t byte) {
    uint32_t next = (rx_head + 1) % RX_BUF_SIZE;
    if (next == rx_tail) {
        return false;  /* 缓冲区满 */
    }
    rx_buf[rx_head] = byte;
    rx_head = next;
    return true;
}

static bool rx_buf_get(uint8_t *byte) {
    if (rx_head == rx_tail) {
        return false;  /* 缓冲区空 */
    }
    *byte = rx_buf[rx_tail];
    rx_tail = (rx_tail + 1) % RX_BUF_SIZE;
    return true;
}

/* ========== ISR 实现 ========== */
/* UART 接收中断处理函数 */
void USART1_IRQHandler(void) {
    if (__HAL_UART_GET_FLAG(&huart1, UART_FLAG_RXNE)) {
        /* 读取数据寄存器（自动清除 RXNE 标志） */
        uint8_t byte = (uint8_t)(huart1.Instance->DR & 0xFF);

        /* 存入环形缓冲区 */
        rx_buf_put(byte);

        /* 设置数据就绪标志 */
        uart_rx_ready = true;
    }

    /* 处理溢出错误 */
    if (__HAL_UART_GET_FLAG(&huart1, UART_FLAG_ORE)) {
        __HAL_UART_CLEAR_OREFLAG(&huart1);
    }
}

/* ========== 主循环处理 ========== */
void app_main(void) {
    /* 使能 UART 接收中断 */
    __HAL_UART_ENABLE_IT(&huart1, UART_IT_RXNE);

    while (1) {
        /* 延迟处理：从缓冲区取出数据 */
        uint8_t byte;
        while (rx_buf_get(&byte)) {
            /* 这里可以做耗时的协议解析、数据处理等 */
            process_received_byte(byte);
        }

        /* 其他任务 */
        /* ... */
    }
}
```

## 常见错误

1. **忘记 volatile 修饰**：在 ISR 中修改的变量，主循环中读取时编译器可能使用缓存值。必须用 `volatile` 修饰所有跨中断/主循环共享的变量。
2. **在 ISR 中调用阻塞函数**：如 `HAL_Delay()`、`printf()`、`HAL_UART_Transmit()`（阻塞模式）。这些函数会等待硬件完成操作，在 ISR 中调用会导致死锁或阻塞其他中断。
3. **不清理中断标志**：中断处理完成后没有清除对应的标志位，导致中断反复触发（中断风暴）。
4. **中断优先级配置不当**：高优先级中断被低优先级中断阻塞，或者相同优先级的中断互相嵌套（取决于芯片架构）。
5. **共享数据没有原子保护**：主循环和 ISR 访问同一个多字节变量（如 32 位计数器），读取过程中被中断打断，导致读到不一致的值。

## 调试方法

**ISR 执行时间测量：**

```c
/* 使用 GPIO 翻转测量 ISR 执行时间 */
void USART1_IRQHandler(void) {
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_5, GPIO_PIN_SET);  /* 示波器触发 */

    /* ISR 处理逻辑 */
    if (__HAL_UART_GET_FLAG(&huart1, UART_FLAG_RXNE)) {
        uint8_t byte = (uint8_t)(huart1.Instance->DR & 0xFF);
        rx_buf_put(byte);
    }

    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_5, GPIO_PIN_RESET);  /* 测量高电平时间 */
}
```

用示波器测量 GPIO 高电平持续时间，即为 ISR 执行时间。确保这个时间远小于中断触发间隔。

**中断丢失检测：**

```c
/* 在 ISR 中增加计数器 */
static volatile uint32_t isr_count = 0;

void USART1_IRQHandler(void) {
    isr_count++;
    /* ... 正常处理 ... */
}

/* 在主循环中定期打印 */
void debug_print_isr_stats(void) {
    static uint32_t last_count = 0;
    printf("ISR count: %lu (delta: %lu)\n",
           isr_count, isr_count - last_count);
    last_count = isr_count;
}
```

**堆栈使用检查：**

ISR 使用主栈（MSP），如果 ISR 嵌套太深或局部变量太大，可能导致栈溢出。在链接脚本中为栈预留足够空间，并使用栈填充模式（stack fill pattern）检测栈使用峰值。

## 面试问题

1. **为什么 ISR 中要使用 volatile 变量？不加会怎样？**
   参考答案：volatile 告诉编译器每次访问该变量都要从内存读取，不要使用寄存器缓存。如果不加 volatile，编译器可能认为变量在循环中没有被修改，将读取操作优化为只执行一次，导致主循环永远看不到 ISR 中的更新。这是嵌入式开发中最常见的 bug 之一。

2. **如何在 ISR 中安全地传递大量数据给主循环？**
   参考答案：使用环形缓冲区（ring buffer）。ISR 将数据写入缓冲区（生产者），主循环从缓冲区读取数据（消费者）。关键点：head 和 tail 指针用 volatile 修饰；单生产者单消费者情况下不需要锁；缓冲区大小设为 2 的幂可以用位运算替代取模。

3. **中断优先级如何设计？**
   参考答案：时间最敏感的中断（如电机 PWM、高速 ADC）设为最高优先级；数据通信中断（UART、SPI、I2C）设为中等优先级；非时间敏感的中断（按键、定时器统计）设为低优先级。相同优先级的中断不会互相嵌套。注意 NVIC 的优先级分组配置（抢占优先级和子优先级的比例）。

## 相关链接

- [环形缓冲区模板](ring-buffer.md)
- [定时器中断](timer-isr.md)
- [状态机模板](state-machine.md)
- [代码模板总览](index.md)
