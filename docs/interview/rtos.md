# RTOS 与调度面试

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：RTOS 面试考察你对实时操作系统核心机制的理解，以及在多任务环境下避免并发陷阱的能力。

## 它解决什么问题？

当嵌入式系统的复杂度超过裸机编程的舒适区——多个外设需要同时响应、任务之间有优先级差异、时序约束严格——RTOS 就成为必要的工具。RTOS 提供任务调度、同步原语和时间管理，让开发者专注于业务逻辑而非底层调度。

但 RTOS 也引入了新的复杂性：优先级反转可能导致高优先级任务被无限阻塞；死锁可能让系统完全挂起；中断与任务的交互需要特别小心。面试官通过 RTOS 题目考察你是否理解这些并发陷阱，以及能否设计出健壮的多任务系统。

RTOS 的核心价值在于"可预测性"——系统行为在任何负载下都是确定的。理解调度策略、同步机制和资源管理，是成为一名合格的 RTOS 开发者的前提。

## 嵌入式常见场景

1. **多传感器数据采集**：温度、湿度、压力传感器各有独立采集任务，通过消息队列传递给数据处理任务
2. **通信协议栈**：UART 接收中断将数据放入队列，协议解析任务从队列取出数据，发送任务负责回复
3. **GUI 与控制分离**：显示任务负责刷新屏幕，控制任务负责电机驱动，两者通过信号量同步

## 最小代码示例

```c
#include "FreeRTOS.h"
#include "task.h"
#include "queue.h"
#include "semphr.h"

// 任务句柄
static TaskHandle_t xSensorTask;
static TaskHandle_t xProcessTask;
static QueueHandle_t xDataQueue;

// 互斥锁（保护共享资源）
static SemaphoreHandle_t xI2CMutex;

// 传感器采集任务
void vSensorTask(void *pvParameters) {
    (void)pvParameters;
    SensorData_t data;

    for (;;) {
        // 获取 I2C 总线互斥锁
        if (xSemaphoreTake(xI2CMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
            data.temperature = i2c_read_temp();
            data.humidity = i2c_read_humidity();
            xSemaphoreGive(xI2CMutex);
        }

        // 发送到处理队列
        xQueueSend(xDataQueue, &data, portMAX_DELAY);
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}

// 数据处理任务
void vProcessTask(void *pvParameters) {
    (void)pvParameters;
    SensorData_t data;

    for (;;) {
        // 从队列接收数据
        if (xQueueReceive(xDataQueue, &data, portMAX_DELAY) == pdTRUE) {
            process_sensor_data(&data);
        }
    }
}

// 初始化
void app_init(void) {
    xDataQueue = xQueueCreate(10, sizeof(SensorData_t));
    xI2CMutex = xMutexCreate();

    xTaskCreate(vSensorTask,  "Sensor",  256, NULL, 2, &xSensorTask);
    xTaskCreate(vProcessTask, "Process", 256, NULL, 1, &xProcessTask);

    vTaskStartScheduler();
}
```

## 常见错误

1. **优先级反转**：低优先级任务持有互斥锁，中优先级任务抢占导致高优先级任务间接被阻塞
2. **死锁**：两个任务各持有一把锁，又同时请求对方的锁，导致永久等待
3. **中断中调用非 ISR 安全的 API**：在 ISR 中使用 `xQueueSend` 而不是 `xQueueSendFromISR`，导致未定义行为
4. **栈空间不足**：RTOS 任务栈分配过小，嵌套调用或局部变量过多导致栈溢出
5. **忘记让出 CPU**：任务中没有 `vTaskDelay` 或阻塞调用，导致低优先级任务饿死

## 调试方法

- 使用 FreeRTOS 的 `uxTaskGetStackHighWaterMark()` 检查任务栈使用峰值
- 通过 `uxTaskGetSystemState()` 或 `vTaskList()` 查看任务状态和 CPU 占用
- 启用 FreeRTOS 的栈溢出检测（`configCHECK_FOR_STACK_OVERFLOW`）
- 使用 Tracealyzer 等工具可视化任务调度时序，定位优先级反转和死锁

## 面试问题

1. **互斥锁和信号量有什么区别？分别在什么场景下使用？**
   - 考察要点：优先级继承、资源保护 vs 任务同步、二值信号量 vs 计数信号量

2. **什么是优先级反转？如何解决？请举一个实际的例子。**
   - 考察要点：优先级继承协议、Mars Pathfinder 事件、互斥锁设计

3. **RTOS 中断处理和裸机中断处理有什么不同？需要注意哪些问题？**
   - 考察要点：ISR 安全 API、延迟处理机制、中断嵌套、临界区管理

## 相关链接

- [嵌入式系统面试](embedded-systems.md) - 中断机制和启动流程
- [调试与排错面试](debugging.md) - RTOS 系统的调试技巧
- [中断优先级速记卡](../flashcards/interrupt-priority.md)
