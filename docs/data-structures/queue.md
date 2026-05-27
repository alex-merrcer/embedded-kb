# 队列

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：队列是先进先出（FIFO）的数据结构，数据从一端入队、另一端出队，是嵌入式任务间通信的基础机制。

## 它解决什么问题？

嵌入式系统中多个任务需要交换数据，但不能直接共享全局变量（存在竞态条件）。队列提供了一种线程安全的数据传递通道：生产者将数据放入队列，消费者从队列取出数据，队列内部处理同步和互斥问题。这种生产者-消费者模式解耦了数据的产生和处理，是构建可维护嵌入式软件架构的基石。

FreeRTOS 的队列实现尤其强大：支持阻塞读写（读空时自动挂起、写满时自动挂起）、超时机制、ISR 安全的变体函数，以及可选的数据拷贝或指针传递模式。

## 嵌入式常见场景

1. **传感器任务到网络任务的数据传递**：传感器任务采集数据后 `xQueueSend`，网络任务 `xQueueReceive` 取出后上传。
2. **ISR 到任务的事件通知**：中断中通过 `xQueueSendFromISR` 将事件发送给处理任务，实现中断下半部处理。
3. **多对一的命令队列**：多个任务向同一个命令队列发送控制指令，一个任务统一处理。

## 最小代码示例

### 基本队列操作

```c
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "esp_log.h"

static const char *TAG = "queue";
static QueueHandle_t cmd_queue;

typedef enum {
    CMD_LED_ON,
    CMD_LED_OFF,
    CMD_READ_SENSOR,
    CMD_SHUTDOWN,
} command_t;

void command_handler_task(void *pvParameters)
{
    command_t cmd;
    while (1) {
        if (xQueueReceive(cmd_queue, &cmd, pdMS_TO_TICKS(5000)) == pdTRUE) {
            switch (cmd) {
                case CMD_LED_ON:
                    ESP_LOGI(TAG, "LED ON");
                    break;
                case CMD_LED_OFF:
                    ESP_LOGI(TAG, "LED OFF");
                    break;
                case CMD_READ_SENSOR:
                    ESP_LOGI(TAG, "Reading sensor");
                    break;
                case CMD_SHUTDOWN:
                    ESP_LOGI(TAG, "Shutting down");
                    break;
            }
        } else {
            ESP_LOGW(TAG, "Queue timeout, no commands");
        }
    }
}

void producer_task(void *pvParameters)
{
    command_t cmds[] = {CMD_LED_ON, CMD_READ_SENSOR, CMD_LED_OFF};
    int i = 0;
    while (1) {
        command_t cmd = cmds[i % 3];
        if (xQueueSend(cmd_queue, &cmd, pdMS_TO_TICKS(100)) != pdTRUE) {
            ESP_LOGW(TAG, "Queue full, command dropped");
        }
        i++;
        vTaskDelay(pdMS_TO_TICKS(2000));
    }
}

void app_main(void)
{
    cmd_queue = xQueueCreate(8, sizeof(command_t));

    xTaskCreate(command_handler_task, "handler", 4096, NULL, 5, NULL);
    xTaskCreate(producer_task, "producer", 4096, NULL, 3, NULL);
}
```

### ISR 到任务的队列通信

```c
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "driver/gpio.h"
#include "esp_log.h"

static QueueHandle_t gpio_evt_queue;

static void IRAM_ATTR gpio_isr_handler(void *arg)
{
    uint32_t gpio_num = (uint32_t)arg;
    xQueueSendFromISR(gpio_evt_queue, &gpio_num, NULL);
}

void gpio_task(void *pvParameters)
{
    uint32_t io_num;
    while (1) {
        if (xQueueReceive(gpio_evt_queue, &io_num, portMAX_DELAY) == pdTRUE) {
            ESP_LOGI("gpio", "GPIO %lu triggered", io_num);
        }
    }
}

void app_main(void)
{
    gpio_evt_queue = xQueueCreate(10, sizeof(uint32_t));

    xTaskCreate(gpio_task, "gpio_task", 4096, NULL, 10, NULL);

    // 配置 GPIO 中断
    gpio_config_t io_conf = {
        .pin_bit_mask = (1ULL << GPIO_NUM_0),
        .mode = GPIO_MODE_INPUT,
        .pull_up_en = GPIO_PULLUP_ENABLE,
        .intr_type = GPIO_INTR_NEGEDGE,
    };
    gpio_config(&io_conf);

    gpio_install_isr_service(0);
    gpio_isr_handler_add(GPIO_NUM_0, gpio_isr_handler, (void *)GPIO_NUM_0);
}
```

### 传递指针而非数据拷贝

```c
// 当数据较大时，传递指针可以避免拷贝开销
typedef struct {
    float values[16];
    uint32_t timestamp;
} large_data_t;

static QueueHandle_t data_queue;

void producer(void *pvParameters)
{
    large_data_t *data = malloc(sizeof(large_data_t));
    // 填充数据...
    xQueueSend(data_queue, &data, portMAX_DELAY);  // 传递指针
}

void consumer(void *pvParameters)
{
    large_data_t *data;
    if (xQueueReceive(data_queue, &data, portMAX_DELAY) == pdTRUE) {
        // 使用数据...
        free(data);  // 消费者负责释放
    }
}
```

## 常见错误

1. **队列深度不足导致数据丢失**：生产速度持续超过消费速度时，队列满后新数据被丢弃。应监控队列空闲空间或使用阻塞模式。
2. **ISR 中使用非 FromISR 函数**：`xQueueSend()` 在中断中会尝试获取信号量导致未定义行为，必须使用 `xQueueSendFromISR()`。
3. **传递指针但忘记释放**：通过队列传递指针时，必须明确谁负责释放内存（通常是消费者），否则内存泄漏。
4. **队列创建失败未检查**：`xQueueCreate()` 在内存不足时返回 NULL，后续操作会导致崩溃。
5. **超时时间设置不合理**：`portMAX_DELAY` 会永久阻塞，如果生产者异常停止，消费者会永远挂起。

## 调试方法

- `uxQueueSpacesAvailable()` 和 `uxQueueMessagesWaiting()` 监控队列使用情况。
- 使用 `CONFIG_FREERTOS_USE_TRACE_FACILITY` 追踪任务阻塞在哪个队列上。
- 统计队列满（Send 失败）和队列空（Receive 超时）的次数，评估缓冲区大小是否合适。
- 使用 FreeRTOS 的 queue registry 注册队列名称，便于在调试器中识别。

## 面试问题

1. **FreeRTOS 队列是拷贝数据还是传递指针？**
   默认是拷贝数据（`xQueueCreate` 的 item_size 决定拷贝大小）。大数据可以传递指针（item_size = sizeof(void*)），但需要手动管理内存生命周期。

2. **队列满时 `xQueueSend` 的行为取决于什么？**
   取决于超时参数：0 立即返回失败，`portMAX_DELAY` 永久阻塞直到有空间，其他值等待指定时间后返回失败。

3. **ISR 中为什么必须用 `xQueueSendFromISR`？**
   ISR 不能被阻塞，FromISR 版本不使用信号量进行任务调度，而是在函数返回后通过 `portYIELD_FROM_ISR()` 触发上下文切换，确保高优先级任务及时响应。

## 相关链接

- [FreeRTOS Queue 文档](https://www.freertos.org/Embedded-RTOS-Queues.html)
- [ESP-IDF FreeRTOS 队列](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/api-reference/system/freertos_additions.html)
