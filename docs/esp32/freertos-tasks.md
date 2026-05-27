# FreeRTOS 任务

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：FreeRTOS 任务是 ESP32 多任务系统的基本执行单元，通过任务、队列、信号量和互斥锁实现并发处理和资源共享。

## 它解决什么问题？

嵌入式系统经常需要同时处理多件事：读取传感器、发送网络数据、响应用户输入。如果用裸机轮询方式，代码逻辑复杂且实时性差。FreeRTOS 提供抢占式调度，让每个功能模块运行在独立的任务中，由调度器自动管理 CPU 时间分配，既简化了代码结构，又保证了实时响应。

ESP32 的双核架构让 FreeRTOS 的优势更加明显：两个核心可以真正并行执行不同的任务。ESP-IDF 对 FreeRTOS 做了 SMP（对称多处理）适配，任务可以在两个核心之间自由调度。

## 嵌入式常见场景

1. **传感器采集与网络上传分离**：一个任务周期性采集传感器数据，通过队列发送给另一个任务负责 Wi-Fi 上传，两个任务互不阻塞。
2. **中断下半部处理**：ISR 中只做最小工作（发送队列/信号量），复杂处理逻辑放在专门的任务中完成。
3. **互斥访问共享外设**：多个任务需要使用同一个 SPI 总线，通过互斥锁确保同一时刻只有一个任务操作总线。

## 最小代码示例

### 创建任务

```c
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_log.h"

static const char *TAG = "task";

void sensor_task(void *pvParameters)
{
    while (1) {
        ESP_LOGI(TAG, "Reading sensor...");
        // 模拟传感器读取
        vTaskDelay(pdMS_TO_TICKS(2000));
    }
}

void network_task(void *pvParameters)
{
    while (1) {
        ESP_LOGI(TAG, "Sending data...");
        // 模拟网络发送
        vTaskDelay(pdMS_TO_TICKS(5000));
    }
}

void app_main(void)
{
    xTaskCreate(sensor_task, "sensor", 4096, NULL, 5, NULL);
    xTaskCreate(network_task, "network", 4096, NULL, 3, NULL);
}
```

### 使用队列通信

```c
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "esp_log.h"

static QueueHandle_t sensor_queue;

typedef struct {
    float temperature;
    float humidity;
} sensor_data_t;

void sensor_task(void *pvParameters)
{
    sensor_data_t data = {0};
    while (1) {
        data.temperature += 0.1f;  // 模拟数据变化
        data.humidity = 60.0f;
        xQueueSend(sensor_queue, &data, pdMS_TO_TICKS(100));
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}

void upload_task(void *pvParameters)
{
    sensor_data_t data;
    while (1) {
        if (xQueueReceive(sensor_queue, &data, pdMS_TO_TICKS(5000)) == pdTRUE) {
            ESP_LOGI("upload", "T=%.1f H=%.1f", data.temperature, data.humidity);
        }
    }
}

void app_main(void)
{
    sensor_queue = xQueueCreate(10, sizeof(sensor_data_t));

    xTaskCreate(sensor_task, "sensor", 4096, NULL, 5, NULL);
    xTaskCreate(upload_task, "upload", 4096, NULL, 3, NULL);
}
```

### 使用互斥锁

```c
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/semphr.h"
#include "esp_log.h"

static SemaphoreHandle_t spi_mutex;

void read_flash_task(void *pvParameters)
{
    while (1) {
        if (xSemaphoreTake(spi_mutex, pdMS_TO_TICKS(1000)) == pdTRUE) {
            // 操作 SPI Flash
            ESP_LOGI("flash", "Reading flash...");
            vTaskDelay(pdMS_TO_TICKS(100));
            xSemaphoreGive(spi_mutex);
        }
        vTaskDelay(pdMS_TO_TICKS(2000));
    }
}

void read_sensor_task(void *pvParameters)
{
    while (1) {
        if (xSemaphoreTake(spi_mutex, pdMS_TO_TICKS(1000)) == pdTRUE) {
            // 操作同一 SPI 总线上的传感器
            ESP_LOGI("sensor", "Reading SPI sensor...");
            vTaskDelay(pdMS_TO_TICKS(50));
            xSemaphoreGive(spi_mutex);
        }
        vTaskDelay(pdMS_TO_TICKS(1500));
    }
}

void app_main(void)
{
    spi_mutex = xSemaphoreCreateMutex();

    xTaskCreate(read_flash_task, "flash", 4096, NULL, 5, NULL);
    xTaskCreate(read_sensor_task, "sensor", 4096, NULL, 5, NULL);
}
```

## 常见错误

1. **任务栈空间不足**：默认 4096 字节对于涉及网络操作、JSON 解析或深度函数调用的任务不够用。使用 `uxTaskGetStackHighWaterMark()` 检查实际使用量。
2. **优先级反转**：低优先级任务持有互斥锁，高优先级任务等待锁时被中优先级任务抢占。使用 `xSemaphoreCreateMutex()`（而非 binary semaphore）可自动处理优先级继承。
3. **ISR 中调用非 ISR 安全函数**：中断中必须使用带 `FromISR` 后缀的 API（如 `xQueueSendFromISR`），否则会导致未定义行为。
4. **忘记释放互斥锁**：异常分支中未调用 `xSemaphoreGive()`，导致死锁。建议使用 RAII 风格的宏或 goto cleanup 模式。
5. **vTaskDelay 与 vTaskDelayUntil 混淆**：`vTaskDelay` 是相对延迟，周期不精确；需要精确周期应使用 `vTaskDelayUntil`。

## 调试方法

- `CONFIG_FREERTOS_USE_TRACE_FACILITY` 启用后，调用 `vTaskList()` 打印所有任务的状态、优先级和栈使用。
- `CONFIG_FREERTOS_GENERATE_RUN_TIME_STATS` 启用后，调用 `vTaskGetRunTimeStats()` 查看每个任务的 CPU 占用率。
- `uxTaskGetStackHighWaterMark(NULL)` 返回当前任务栈的最低剩余空间（单位：字）。
- 使用 `CONFIG_FREERTOS_CHECK_STACKOVERFLOW` 设置为 2 开启栈溢出检测（哨兵值检查）。

## 面试问题

1. **FreeRTOS 的任务优先级如何分配？数值越大优先级越高还是越低？**
   数值越大优先级越高。ESP-IDF 中默认最大优先级为 25。高优先级任务会抢占低优先级任务的 CPU 时间。

2. **任务间通信有哪些方式？各适合什么场景？**
   队列适合传递数据（生产者-消费者模式），信号量适合同步事件通知，互斥锁适合保护共享资源，事件组适合多条件组合触发。

3. **ESP32 双核下，任务如何绑定到特定核心？**
   使用 `xTaskCreatePinnedToCore()` 替代 `xTaskCreate()`，指定 `xCoreID` 参数（0 或 1）。`xTaskCreate()` 创建的任务可在两个核心间迁移。

## 相关链接

- [ESP-IDF FreeRTOS 文档](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/api-reference/system/freertos.html)
- [FreeRTOS 官方文档](https://www.freertos.org/Documentation/RTOS_book.html)
- [ESP-IDF FreeRTOS SMP 文档](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/api-reference/system/freertos_additions.html)
