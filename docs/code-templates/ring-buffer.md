# 环形缓冲区模板

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：环形缓冲区是嵌入式中最基础的数据结构，用固定大小的数组实现 FIFO 队列，在中断和主循环之间安全传递数据。

## 它解决什么问题？

嵌入式系统中，数据的生产速度和消费速度往往不一致。UART 每收到一个字节就触发中断（生产速度快），但主循环中的协议解析需要处理完整帧才能继续（消费速度慢）。如果没有缓冲，高速数据就会丢失。环形缓冲区（Ring Buffer / Circular Buffer）用一个固定大小的数组和两个指针（头指针和尾指针）实现 FIFO 队列，当指针到达数组末尾时回绕到开头，形成"环形"。

环形缓冲区是嵌入式开发中使用频率最高的数据结构之一。它在 ISR 和主循环之间建立了一个"缓冲区"：ISR 快速将数据写入缓冲区，主循环按需从缓冲区读取数据。单生产者单消费者（SPSC）的环形缓冲区天然支持无锁并发——生产者只修改 head，消费者只修改 tail，不需要互斥锁。

环形缓冲区的设计需要考虑几个关键问题：缓冲区满时的行为（丢弃新数据还是覆盖旧数据）、缓冲区大小的选择（太小会溢出，太大浪费内存）、以及是否需要支持 DMA 操作。

## 嵌入式常见场景

- **UART 接收缓冲**：ISR 将接收到的字节写入环形缓冲区，主循环从缓冲区读取数据进行协议解析。
- **日志缓冲**：高速采集的数据先写入环形缓冲区，然后通过低速接口（如 UART）慢慢发送出去。
- **音频流缓冲**：音频数据从存储设备读出后写入环形缓冲区，DAC 从缓冲区取出数据进行播放。

## 最小代码示例

```c
/*
 * 环形缓冲区完整实现
 * 支持 put/get/peek/flush，中断安全（SPSC）
 */
#include <stdint.h>
#include <stdbool.h>
#include <string.h>

typedef struct {
    uint8_t *buffer;       /* 数据缓冲区 */
    uint32_t size;         /* 缓冲区大小（必须为 2 的幂） */
    uint32_t head;         /* 写入位置（生产者修改） */
    uint32_t tail;         /* 读取位置（消费者修改） */
} ring_buf_t;

/* 初始化 */
void ring_buf_init(ring_buf_t *rb, uint8_t *buf, uint32_t size) {
    rb->buffer = buf;
    rb->size   = size;
    rb->head   = 0;
    rb->tail   = 0;
}

/* 获取已使用空间（可读取的数据量） */
uint32_t ring_buf_count(const ring_buf_t *rb) {
    return (rb->head - rb->tail) & (rb->size - 1);
}

/* 获取剩余空间（可写入的数据量） */
uint32_t ring_buf_space(const ring_buf_t *rb) {
    return (rb->size - 1) - ring_buf_count(rb);
}

/* 判断是否为空 */
bool ring_buf_is_empty(const ring_buf_t *rb) {
    return rb->head == rb->tail;
}

/* 判断是否已满 */
bool ring_buf_is_full(const ring_buf_t *rb) {
    return ring_buf_space(rb) == 0;
}

/* 写入单个字节 */
int ring_buf_put(ring_buf_t *rb, uint8_t byte) {
    if (ring_buf_is_full(rb)) {
        return -1;  /* 缓冲区满 */
    }
    rb->buffer[rb->head & (rb->size - 1)] = byte;
    rb->head++;
    return 0;
}

/* 读取单个字节 */
int ring_buf_get(ring_buf_t *rb, uint8_t *byte) {
    if (ring_buf_is_empty(rb)) {
        return -1;  /* 缓冲区空 */
    }
    *byte = rb->buffer[rb->tail & (rb->size - 1)];
    rb->tail++;
    return 0;
}

/* 查看（不取出）指定位置的数据 */
int ring_buf_peek(const ring_buf_t *rb, uint32_t index, uint8_t *byte) {
    if (index >= ring_buf_count(rb)) {
        return -1;
    }
    *byte = rb->buffer[(rb->tail + index) & (rb->size - 1)];
    return 0;
}

/* 批量写入 */
uint32_t ring_buf_write(ring_buf_t *rb, const uint8_t *data, uint32_t len) {
    uint32_t space = ring_buf_space(rb);
    if (len > space) {
        len = space;  /* 只写入能容纳的部分 */
    }

    for (uint32_t i = 0; i < len; i++) {
        rb->buffer[rb->head & (rb->size - 1)] = data[i];
        rb->head++;
    }
    return len;
}

/* 批量读取 */
uint32_t ring_buf_read(ring_buf_t *rb, uint8_t *data, uint32_t len) {
    uint32_t count = ring_buf_count(rb);
    if (len > count) {
        len = count;  /* 只读取可用的数据 */
    }

    for (uint32_t i = 0; i < len; i++) {
        data[i] = rb->buffer[rb->tail & (rb->size - 1)];
        rb->tail++;
    }
    return len;
}

/* 清空缓冲区 */
void ring_buf_flush(ring_buf_t *rb) {
    rb->tail = rb->head;
}

/* ========== 使用示例 ========== */
#define UART_RX_BUF_SIZE 256  /* 必须为 2 的幂 */
static uint8_t uart_rx_data[UART_RX_BUF_SIZE];
static ring_buf_t uart_rx_buf;

void uart_init(void) {
    ring_buf_init(&uart_rx_buf, uart_rx_data, UART_RX_BUF_SIZE);
}

/* ISR 中写入 */
void USART1_IRQHandler(void) {
    if (__HAL_UART_GET_FLAG(&huart1, UART_FLAG_RXNE)) {
        uint8_t byte = (uint8_t)(huart1.Instance->DR & 0xFF);
        ring_buf_put(&uart_rx_buf, byte);  /* 满时丢弃新数据 */
    }
}

/* 主循环中读取 */
void app_main(void) {
    uint8_t byte;
    while (ring_buf_get(&uart_rx_buf, &byte) == 0) {
        process_byte(byte);
    }
}
```

## 常见错误

1. **缓冲区大小不是 2 的幂**：代码中使用 `& (size - 1)` 替代 `% size` 来提高效率，这只在 size 为 2 的幂时正确。如果 size 不是 2 的幂，需要改用取模运算。
2. **多生产者或多消费者场景没有加锁**：SPSC（单生产者单消费者）环形缓冲区天然无锁，但如果有多个生产者（如多个 ISR 写入同一个缓冲区），就需要互斥保护。
3. **缓冲区满时的行为未定义**：有些场景需要丢弃新数据，有些需要覆盖旧数据。代码中应该明确选择一种策略。
4. **head/tail 溢出问题**：使用 uint32_t 计数器，溢出后自动回绕，配合位运算取模，可以正确工作。但如果使用有符号类型或较小的无符号类型，可能在边界处出错。
5. **DMA 与环形缓冲区配合不当**：DMA 传输需要连续的物理地址，但环形缓冲区在回绕处地址不连续。需要分两次 DMA 传输（一次到末尾，一次从开头）。

## 调试方法

**缓冲区状态监控：**

```c
void ring_buf_debug(const ring_buf_t *rb, const char *name) {
    printf("[%s] size=%lu, count=%lu, space=%lu, head=%lu, tail=%lu\n",
           name, rb->size, ring_buf_count(rb), ring_buf_space(rb),
           rb->head, rb->tail);
}
```

**溢出检测：**

```c
/* 在 ring_buf_put 中添加溢出计数 */
static volatile uint32_t rx_overflow_count = 0;

int ring_buf_put_safe(ring_buf_t *rb, uint8_t byte) {
    if (ring_buf_is_full(rb)) {
        rx_overflow_count++;
        return -1;
    }
    rb->buffer[rb->head & (rb->size - 1)] = byte;
    rb->head++;
    return 0;
}
```

**内存使用优化：**

对于小缓冲区（< 256 字节），可以将 head/tail 改为 uint8_t 类型以节省 RAM。但需要注意溢出回绕的正确性。

## 面试问题

1. **环形缓冲区如何实现无锁并发？**
   参考答案：在单生产者单消费者（SPSC）场景下，生产者只修改 head 指针，消费者只修改 tail 指针。由于 head 和 tail 是独立的变量，且现代处理器对齐的 32 位读写是原子的，所以不需要锁。关键点是使用 volatile 修饰 head 和 tail，确保编译器不会缓存它们的值。

2. **环形缓冲区满时应该怎么做？**
   参考答案：取决于应用场景。对于实时数据流（如音频），可以覆盖最旧的数据（保证总是有最新数据）；对于命令队列，应该拒绝新数据并返回错误；对于日志缓冲，可以阻塞等待（但这在 ISR 中不适用）。设计时需要明确选择策略。

3. **如何用环形缓冲区实现 DMA 接收？**
   参考答案：配置 DMA 为循环模式（Circular Mode），DMA 目标地址设为缓冲区首地址，传输长度设为缓冲区大小。DMA 自动在缓冲区末尾回绕到开头。通过比较 DMA 计数器和上次读取位置，计算出新数据量。这种方式完全不需要 CPU 干预接收过程。

## 相关链接

- [中断服务程序](isr-handler.md)
- [UART 收发框架](uart-framework.md)
- [串口日志调试](../debug-playbooks/uart-logging.md)
- [代码模板总览](index.md)
