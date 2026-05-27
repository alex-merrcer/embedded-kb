# UART 收发框架

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：UART 框架通过 DMA + 空闲中断实现高效的异步收发，配合帧协议实现可靠的数据通信。

## 它解决什么问题？

UART 是嵌入式中最常用的通信接口，但裸机直接操作寄存器的 UART 驱动代码往往难以复用和维护。一个完整的 UART 框架需要解决：高效的数据接收（不丢数据）、可靠的发送（不阻塞 CPU）、帧协议处理（将字节流组织成有意义的数据包）、以及错误处理（溢出、噪声、帧错误）。

传统方式是每个字节都触发中断，在 ISR 中处理。这种方式在低波特率下可以工作，但在高波特率（如 1Mbps）时，中断频率太高会占用大量 CPU 时间。DMA（Direct Memory Access）方式让硬件自动将接收到的数据搬运到内存缓冲区，CPU 完全不需要参与接收过程。

STM32 的 UART 空闲中断（IDLE Line Detection）是一个非常实用的功能：当一帧数据传输完成后（总线空闲超过一个字节时间），会触发空闲中断。这样 CPU 只需要在一帧数据接收完成后才处理，而不是每个字节都中断一次。结合 DMA 和空闲中断，可以实现高效的 UART 接收方案。

## 嵌入式常见场景

- **串口协议通信**：与传感器模块、无线模块、上位机等设备进行串口通信。
- **命令行接口**：通过串口接收用户输入的文本命令。
- **日志输出**：通过串口输出调试信息和运行日志。

## 最小代码示例

```c
/*
 * UART 收发框架：DMA 接收 + 空闲中断 + 环形缓冲区
 * 以 STM32 HAL 库为例
 */
#include "stm32f1xx_hal.h"
#include <string.h>
#include <stdbool.h>

/* ========== 配置 ========== */
#define UART_RX_DMA_BUF_SIZE  256
#define UART_TX_BUF_SIZE      512

/* ========== 数据结构 ========== */
typedef struct {
    UART_HandleTypeDef *huart;
    uint8_t  rxdma_buf[UART_RX_DMA_BUF_SIZE];  /* DMA 接收缓冲区 */
    uint32_t rxdma_last_pos;                     /* 上次处理位置 */
    bool     frame_ready;                        /* 帧就绪标志 */
    uint32_t frame_len;                          /* 帧长度 */
} uart_dev_t;

static uart_dev_t uart_dev;

/* ========== 初始化 ========== */
void uart_framework_init(UART_HandleTypeDef *huart) {
    uart_dev.huart = huart;
    uart_dev.rxdma_last_pos = 0;
    uart_dev.frame_ready = false;

    /* 启动 DMA 接收（循环模式） */
    HAL_UART_Receive_DMA(huart, uart_dev.rxdma_buf, UART_RX_DMA_BUF_SIZE);

    /* 使能空闲中断 */
    __HAL_UART_ENABLE_IT(huart, UART_IT_IDLE);
}

/* ========== 空闲中断处理 ========== */
/* 在 USARTx_IRQHandler 中调用 */
void uart_idle_isr(uart_dev_t *dev) {
    if (__HAL_UART_GET_FLAG(dev->huart, UART_FLAG_IDLE)) {
        __HAL_UART_CLEAR_IDLEFLAG(dev->huart);

        /* 计算接收到的数据量 */
        uint32_t dma_pos = UART_RX_DMA_BUF_SIZE -
                           __HAL_DMA_GET_COUNTER(dev->huart->hdmarx);

        if (dma_pos != dev->rxdma_last_pos) {
            dev->frame_len = (dma_pos > dev->rxdma_last_pos) ?
                (dma_pos - dev->rxdma_last_pos) :
                (UART_RX_DMA_BUF_SIZE - dev->rxdma_last_pos + dma_pos);

            dev->frame_ready = true;
        }
    }
}

/* ========== 帧数据提取 ========== */
int uart_read_frame(uart_dev_t *dev, uint8_t *buf, uint32_t buf_size) {
    if (!dev->frame_ready) {
        return 0;
    }

    uint32_t len = dev->frame_len;
    if (len > buf_size) {
        len = buf_size;
    }

    /* 从 DMA 缓冲区复制数据 */
    uint32_t pos = dev->rxdma_last_pos;
    for (uint32_t i = 0; i < len; i++) {
        buf[i] = dev->rxdma_buf[pos];
        pos = (pos + 1) % UART_RX_DMA_BUF_SIZE;
    }

    dev->rxdma_last_pos = (dev->rxdma_last_pos + len) % UART_RX_DMA_BUF_SIZE;
    dev->frame_ready = false;

    return (int)len;
}

/* ========== DMA 发送 ========== */
static uint8_t tx_buf[UART_TX_BUF_SIZE];

int uart_send(uart_dev_t *dev, const uint8_t *data, uint32_t len) {
    if (len > UART_TX_BUF_SIZE) {
        return -1;
    }

    /* 等待上次发送完成 */
    while (dev->huart->gState != HAL_UART_STATE_READY) {
        /* 可以添加超时机制 */
    }

    memcpy(tx_buf, data, len);
    HAL_UART_Transmit_DMA(dev->huart, tx_buf, len);

    return (int)len;
}

/* ========== 使用示例 ========== */
void app_main(void) {
    uart_framework_init(&huart1);

    uint8_t rx_buf[256];

    while (1) {
        /* 检查是否有新帧 */
        int len = uart_read_frame(&uart_dev, rx_buf, sizeof(rx_buf));
        if (len > 0) {
            /* 处理接收到的帧 */
            process_frame(rx_buf, len);

            /* 回显（用于调试） */
            uart_send(&uart_dev, rx_buf, len);
        }
    }
}
```

## 常见错误

1. **DMA 缓冲区地址对齐**：某些 MCU 要求 DMA 缓冲区地址对齐到字（4 字节）或半字（2 字节）边界，否则 DMA 传输会出错。
2. **DMA 循环模式下的数据覆盖**：如果主循环处理太慢，DMA 可能覆盖尚未处理的数据。解决方案是增大缓冲区或提高处理频率。
3. **空闲中断标志未清除**：空闲中断标志需要手动清除，否则会反复触发。
4. **DMA 和中断混合使用不当**：某些外设同时使能了 DMA 和中断，导致数据被处理两次。
5. **发送时缓冲区冲突**：如果在发送完成前修改了发送缓冲区内容，会导致数据错乱。应该使用双缓冲或等待发送完成。

## 调试方法

**DMA 接收状态检查：**

```c
void uart_debug_status(uart_dev_t *dev) {
    uint32_t dma_pos = UART_RX_DMA_BUF_SIZE -
                       __HAL_DMA_GET_COUNTER(dev->huart->hdmarx);
    printf("DMA pos: %lu, last pos: %lu, frame ready: %d\n",
           dma_pos, dev->rxdma_last_pos, dev->frame_ready);
    printf("UART state: %d, error: 0x%lX\n",
           dev->huart->gState, dev->huart->ErrorCode);
}
```

**波特率误差计算：**

```c
/* 计算实际波特率与目标波特率的误差 */
void check_baudrate_error(uint32_t pclk, uint32_t target_baud) {
    uint32_t divider = (pclk + target_baud / 2) / target_baud;
    uint32_t actual_baud = pclk / divider;
    float error = (float)(actual_baud - target_baud) / target_baud * 100.0f;
    printf("Target: %lu, Actual: %lu, Error: %.2f%%\n",
           target_baud, actual_baud, error);
    /* 误差应小于 2-3% */
}
```

## 面试问题

1. **UART DMA 接收和中断接收各有什么优缺点？**
   参考答案：中断接收每个字节都触发中断，CPU 开销大，但实现简单，适合低波特率；DMA 接收由硬件自动搬运数据，CPU 开销极小，适合高波特率和大数据量，但实现复杂，需要处理缓冲区回绕和数据覆盖问题。实际项目中推荐 DMA + 空闲中断方案。

2. **如何实现一个可靠的串口帧协议？**
   参考答案：至少包含帧头（用于同步）、长度字段（确定帧边界）、校验字段（CRC 或 checksum）。帧头使用特殊字节序列（如 0xAA 0x55），接收状态机在 IDLE 状态检测帧头，收到帧头后根据长度字段接收后续数据，最后验证校验。

3. **UART 通信中如何处理半双工和全双工的区别？**
   参考答案：全双工 TX/RX 可以同时工作；半双工（如 RS-485）同一时刻只能发送或接收，需要控制 DE（Driver Enable）引脚。发送前拉高 DE，发送完成后拉低 DE 切换为接收模式。STM32 的某些 UART 支持自动 DE 控制。

## 相关链接

- [环形缓冲区模板](ring-buffer.md)
- [命令行解析器](cli-parser.md)
- [通信故障排查](../debug-playbooks/comm-failure.md)
- [代码模板总览](index.md)
