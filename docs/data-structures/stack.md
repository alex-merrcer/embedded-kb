# 栈

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：栈是后进先出（LIFO）的数据结构，嵌入式中函数调用栈管理局部变量和返回地址，栈溢出是最常见的崩溃原因之一。

## 它解决什么问题？

栈在嵌入式系统中有两个层面的含义。一是硬件层面的调用栈（Call Stack）：每次函数调用都在栈上分配栈帧（局部变量、返回地址、寄存器保存），函数返回时释放。二是软件层面的栈数据结构：用于表达式求值、括号匹配、撤销操作等 LIFO 场景。

嵌入式系统的栈空间通常很小（任务默认 4KB-8KB），递归调用、大局部变量、深度嵌套都会导致栈溢出，破坏相邻内存区域的数据，引发难以排查的随机崩溃。

## 嵌入式常见场景

1. **函数调用栈管理**：FreeRTOS 为每个任务分配独立的栈空间，任务切换时保存/恢复 CPU 寄存器和栈指针。
2. **中断栈**：中断处理函数使用当前任务的栈或独立的中断栈，深度嵌套的中断会快速消耗栈空间。
3. **协议解析**：解析嵌套的 JSON 或 XML 时，用软件栈跟踪嵌套层级。

## 最小代码示例

### 软件栈实现

```c
#include <stdint.h>
#include <stdbool.h>
#include <assert.h>

#define STACK_MAX_SIZE 64

typedef struct {
    int32_t data[STACK_MAX_SIZE];
    int top;
} stack_t;

void stack_init(stack_t *s)
{
    s->top = -1;
}

bool stack_is_empty(const stack_t *s)
{
    return s->top == -1;
}

bool stack_is_full(const stack_t *s)
{
    return s->top >= STACK_MAX_SIZE - 1;
}

bool stack_push(stack_t *s, int32_t value)
{
    if (stack_is_full(s)) {
        return false;
    }
    s->data[++s->top] = value;
    return true;
}

bool stack_pop(stack_t *s, int32_t *value)
{
    if (stack_is_empty(s)) {
        return false;
    }
    *value = s->data[s->top--];
    return true;
}

bool stack_peek(const stack_t *s, int32_t *value)
{
    if (stack_is_empty(s)) {
        return false;
    }
    *value = s->data[s->top];
    return true;
}
```

### 括号匹配检查

```c
#include <string.h>
#include <stdbool.h>

bool check_brackets(const char *str)
{
    stack_t s;
    stack_init(&s);

    for (int i = 0; str[i] != '\0'; i++) {
        char c = str[i];
        if (c == '(' || c == '[' || c == '{') {
            if (!stack_push(&s, (int32_t)c)) {
                return false;  // 栈满
            }
        } else if (c == ')' || c == ']' || c == '}') {
            int32_t top;
            if (!stack_pop(&s, &top)) {
                return false;  // 栈空，多余的右括号
            }
            if ((c == ')' && top != '(') ||
                (c == ']' && top != '[') ||
                (c == '}' && top != '{')) {
                return false;  // 括号不匹配
            }
        }
    }
    return stack_is_empty(&s);  // 栈空表示全部匹配
}
```

### 栈溢出检测（FreeRTOS）

```c
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_log.h"

static const char *TAG = "stack";

void check_stack_usage(void)
{
    UBaseType_t high_water_mark = uxTaskGetStackHighWaterMark(NULL);
    ESP_LOGI(TAG, "Stack high water mark: %lu words (%lu bytes)",
             (unsigned long)high_water_mark,
             (unsigned long)(high_water_mark * sizeof(StackType_t)));
    // 如果 high_water_mark 很小（如 < 100），说明栈空间接近耗尽
}

// 创建任务时指定足够的栈空间
void app_main(void)
{
    // 根据任务实际需求分配栈大小
    xTaskCreate(some_task, "task1", 8192, NULL, 5, NULL);
}
```

## 栈空间需求估算

| 操作 | 大约栈消耗 |
|---|---|
| 普通函数调用 | 16-48 字节 |
| 局部数组 `int arr[64]` | 256 字节 |
| printf 格式化输出 | 200-400 字节 |
| JSON 解析（cJSON） | 1-2 KB |
| 嵌套递归（深度 n） | n * 每层消耗 |

## 常见错误

1. **栈空间不足导致崩溃**：局部变量过大或函数嵌套太深，超出任务栈空间。症状是随机崩溃、数据莫名损坏。
2. **在栈上分配大数组**：`uint8_t buffer[1024]` 占用 1KB 栈空间，应改为 `static` 局部变量或动态分配。
3. **递归未设终止条件**：嵌入式中应避免递归，如必须使用，严格限制递归深度。
4. **ISR 栈溢出**：中断处理函数使用当前任务的栈，如果 ISR 中有大量局部变量或函数调用，可能溢出任务栈。
5. **`uxTaskGetStackHighWaterMark` 返回值理解错误**：返回的是剩余最小空间（字为单位），不是已用空间。返回值越小越危险。

## 调试方法

- 定期调用 `uxTaskGetStackHighWaterMark(NULL)` 检查每个任务的栈余量。
- 在 menuconfig 中启用 `CONFIG_FREERTOS_CHECK_STACKOVERFLOW = 2`（哨兵值检测）。
- 使用 FreeRTOS 的栈溢出钩子函数 `vApplicationStackOverflowHook()` 打印警告。
- 配置 `CONFIG_FREERTOS_USE_TRACE_FACILITY` 后通过 `vTaskList()` 查看所有任务的栈使用。
- 在开发阶段，将任务栈初始化为特定模式（如 0xA5），便于在内存转储中识别栈边界。

## 面试问题

1. **FreeRTOS 如何检测栈溢出？**
   两种方法：方法 1 检查栈指针是否越界（快速但不总是准确）；方法 2 在栈底部放置哨兵值（0xA5A5A5A5），任务切换时检查是否被覆盖（更可靠但有微小开销）。

2. **调用栈（Call Stack）和数据栈（Data Stack）有什么区别？**
   在大多数 ARM 架构上它们共享同一块内存。调用栈存储返回地址和寄存器保存，数据栈存储局部变量。FreeRTOS 中每个任务有自己的栈空间，同时包含这两部分。

3. **如何在不增加 RAM 的情况下减少栈使用？**
   将大局部变量改为 `static`（移至 BSS 段）、减少函数嵌套深度、使用栈大小分析工具（`idf.py size`）定位大户、避免在栈上分配大缓冲区。

## 相关链接

- [FreeRTOS 栈溢出检测](https://www.freertos.org/Stacks-and-stack-overflow-checking.html)
- [ARM Cortex-M 栈操作详解](https://developer.arm.com/documentation/)
