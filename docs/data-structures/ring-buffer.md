# 环形缓冲区

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：环形缓冲区（Ring Buffer / Circular Buffer）是用固定大小数组实现的 FIFO 队列，头尾指针回绕形成逻辑环，是嵌入式中最常用的数据缓冲结构。

## 它解决什么问题？

UART、SPI 等外设产生的数据速率往往与处理任务的速率不一致。如果直接处理，高速数据会导致丢失；如果用动态队列，频繁的内存分配会导致碎片和不确定的延迟。环形缓冲区用固定大小的数组和两个索引（读指针和写指针）解决了这个问题：生产者写入数据后推进写指针，消费者读取数据后推进读指针，当指针到达数组末尾时回绕到开头，形成逻辑上的环形结构。

单生产者单消费者（SPSC）的环形缓冲区可以设计为无锁的——只要生产者只写 head、消费者只写 tail，且使用内存屏障保证可见性，就不需要互斥锁或关中断，极大降低了对实时性的影响。

## 嵌入式常见场景

1. **UART 接收缓冲**：UART 中断将接收到的字节写入环形缓冲区，主任务从缓冲区读取并解析协议帧，速率不匹配时缓冲区起到削峰填谷的作用。
2. **音频流缓冲**：音频 DAC 需要持续的数据流，解码任务将 PCM 数据写入环形缓冲区，DMA 从缓冲区读取数据送到 DAC，保证播放不卡顿。
3. **日志缓冲**：系统日志先写入环形缓冲区，后台任务定期将缓冲区内容刷写到 Flash 或发送到网络，避免日志输出阻塞业务逻辑。

## 最小代码示例

```c
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

#define RING_BUF_SIZE 256
#define RING_BUF_MASK (RING_BUF_SIZE - 1)

// 要求 RING_BUF_SIZE 为 2 的幂次
typedef struct {
    uint8_t buffer[RING_BUF_SIZE];
    volatile uint32_t head;  // 写指针（生产者更新）
    volatile uint32_t tail;  // 读指针（消费者更新）
} ring_buffer_t;

void ring_buf_init(ring_buffer_t *rb)
{
    rb->head = 0;
    rb->tail = 0;
}

bool ring_buf_is_empty(const ring_buffer_t *rb)
{
    return rb->head == rb->tail;
}

bool ring_buf_is_full(const ring_buffer_t *rb)
{
    return ((rb->head + 1) & RING_BUF_MASK) == rb->tail;
}

// 写入一个字节，返回是否成功
bool ring_buf_put(ring_buffer_t *rb, uint8_t data)
{
    if (ring_buf_is_full(rb)) {
        return false;
    }
    rb->buffer[rb->head] = data;
    // 内存屏障：确保数据写入在 head 更新之前对消费者可见
    __asm volatile("dmb" ::: "memory");
    rb->head = (rb->head + 1) & RING_BUF_MASK;
    return true;
}

// 读取一个字节，返回是否成功
bool ring_buf_get(ring_buffer_t *rb, uint8_t *data)
{
    if (ring_buf_is_empty(rb)) {
        return false;
    }
    *data = rb->buffer[rb->tail];
    // 内存屏障：确保读取数据在 tail 更新之前完成
    __asm volatile("dmb" ::: "memory");
    rb->tail = (rb->tail + 1) & RING_BUF_MASK;
    return true;
}

uint32_t ring_buf_count(const ring_buffer_t *rb)
{
    return (rb->head - rb->tail) & RING_BUF_MASK;
}
```

### UART 接收中断中的使用

```c
#include "driver/uart.h"

static ring_buffer_t uart_rx_buf;

static void uart_isr(void *arg)
{
    uint8_t data;
    while (uart_read_byte(&data) == OK) {
        ring_buf_put(&uart_rx_buf, data);
    }
}

void process_uart_data(void)
{
    uint8_t byte;
    while (ring_buf_get(&uart_rx_buf, &byte)) {
        // 处理接收到的字节
        parse_protocol(byte);
    }
}
```

## 常见错误

1. **缓冲区大小不是 2 的幂次**：使用位掩码 `(head + 1) & MASK` 代替取模运算 `% SIZE`，前提是大小为 2 的幂次，否则回绕计算错误。
2. **多生产者或多消费者场景下不加锁**：无锁环形缓冲区仅适用于单生产者单消费者。多个生产者同时写入 head 会导致数据覆盖。
3. **忘记内存屏障**：在 ARM 等弱内存序架构上，不使用内存屏障可能导致写入顺序与预期不一致，消费者读到未更新的数据。
4. **满缓冲区时丢弃策略不明**：缓冲区满时应明确是丢弃新数据（覆盖写）还是返回失败（丢弃旧数据），并添加溢出计数器监控。
5. **缓冲区过大浪费 RAM**：应根据数据速率和处理延迟精确计算所需大小，256 字节足以应对大多数 UART 场景。

## 调试方法

- 添加 `overflow_count` 计数器，缓冲区满时递增，定期打印监控数据丢失情况。
- 使用 `ring_buf_count()` 实时查看缓冲区使用量，判断是否存在持续积压。
- 在开发阶段断言 `RING_BUF_SIZE` 为 2 的幂次：`_Static_assert((RING_BUF_SIZE & (RING_BUF_SIZE - 1)) == 0)`。
- 使用逻辑分析仪或示波器测量外设的数据速率，验证缓冲区大小是否足够。

## 面试问题

1. **为什么环形缓冲区的大小要设为 2 的幂次？**
   使用位掩码 `& (SIZE - 1)` 代替取模 `% SIZE` 运算，位运算只需一条指令，取模需要除法指令，在高频调用的中断中性能差异显著。

2. **如何实现无锁的 SPSC 环形缓冲区？**
   生产者只修改 head，消费者只修改 tail。通过 `volatile` 和内存屏障保证可见性。关键是 head 和 tail 的更新对对方来说是原子可见的。

3. **缓冲区满了该怎么办？**
   取决于应用场景：丢弃新数据（适合非关键数据）、覆盖旧数据（适合只需要最新值）、阻塞等待（适合必须保证不丢数据但可以延迟的场景）。

## 相关链接

- [FreeRTOS Stream Buffer](https://www.freertos.org/RTOS-stream-buffer.html) - 基于环形缓冲区的流式数据传输
- [Lock-Free SPSC Ring Buffer 算法](https://www.kernel.org/doc/html/latest/kernel-hacking/locking.html)
