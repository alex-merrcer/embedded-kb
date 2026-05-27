# 位图

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：位图（Bitmap）用单个比特位表示一个资源的占用/空闲状态，是最节省内存的资源管理方式，支持 O(1) 的设置、清除和查找操作。

## 它解决什么问题？

嵌入式系统中经常需要跟踪一组同类资源的使用状态：哪些 GPIO 已被分配、哪些中断号可用、哪些功能已启用。如果用布尔数组或枚举标记，每个资源至少占一个字节（8 位），32 个资源需要 32 字节。位图用一个比特位表示一个资源的状态，32 个资源只需 4 字节（一个 uint32_t），内存效率提升 8 倍。

位图操作（设置、清除、测试、查找第一个空闲位）都可以用位运算实现，仅需 1-2 条 CPU 指令，执行时间恒定且极短，非常适合在中断中使用。

## 嵌入式常见场景

1. **GPIO 分配管理**：用位图记录哪些 GPIO 已被外设占用，驱动初始化时检查并标记，释放时清除。
2. **中断号管理**：操作系统用位图跟踪可用的软件中断号，分配时查找第一个空闲位。
3. **功能开关（Feature Flags）**：用位图的每个位表示一个功能是否启用，运行时动态开关功能。
4. **事件标志组**：FreeRTOS 的 Event Group 本质上就是位图，任务可以等待多个事件位的组合。

## 最小代码示例

### 基本位图操作

```c
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

#define BITMAP_SIZE 32  // 支持 32 个资源

typedef struct {
    uint32_t bits;
} bitmap_t;

void bitmap_init(bitmap_t *bm)
{
    bm->bits = 0;
}

// 设置第 n 位（标记为占用）
void bitmap_set(bitmap_t *bm, uint8_t n)
{
    if (n < BITMAP_SIZE) {
        bm->bits |= (1U << n);
    }
}

// 清除第 n 位（标记为空闲）
void bitmap_clear(bitmap_t *bm, uint8_t n)
{
    if (n < BITMAP_SIZE) {
        bm->bits &= ~(1U << n);
    }
}

// 测试第 n 位是否已设置
bool bitmap_test(const bitmap_t *bm, uint8_t n)
{
    if (n >= BITMAP_SIZE) return false;
    return (bm->bits >> n) & 1U;
}

// 查找第一个空闲位（返回 -1 表示无空闲）
int bitmap_find_first_clear(const bitmap_t *bm)
{
    if (bm->bits == 0xFFFFFFFF) {
        return -1;  // 全部已占用
    }
    // 找到第一个为 0 的位
    uint32_t inverted = ~bm->bits;
    // 使用编译器内置函数计算前导零个数
    return __builtin_ctz(inverted);
}

// 分配一个空闲位（查找并设置）
int bitmap_alloc(bitmap_t *bm)
{
    int bit = bitmap_find_first_clear(bm);
    if (bit >= 0) {
        bitmap_set(bm, bit);
    }
    return bit;
}

// 释放一个位
void bitmap_free(bitmap_t *bm, uint8_t n)
{
    bitmap_clear(bm, n);
}

// 统计已设置的位数
int bitmap_popcount(const bitmap_t *bm)
{
    return __builtin_popcount(bm->bits);
}
```

### GPIO 分配管理

```c
#include "esp_log.h"

static bitmap_t gpio_allocated;
static const char *TAG = "gpio_alloc";

bool gpio_manager_alloc(int gpio_num)
{
    if (bitmap_test(&gpio_allocated, gpio_num)) {
        ESP_LOGE(TAG, "GPIO %d already allocated", gpio_num);
        return false;
    }
    bitmap_set(&gpio_allocated, gpio_num);
    ESP_LOGI(TAG, "GPIO %d allocated", gpio_num);
    return true;
}

void gpio_manager_free(int gpio_num)
{
    bitmap_clear(&gpio_allocated, gpio_num);
    ESP_LOGI(TAG, "GPIO %d freed", gpio_num);
}

void gpio_manager_dump(void)
{
    ESP_LOGI(TAG, "GPIO allocation bitmap: 0x%08lx",
             (unsigned long)gpio_allocated.bits);
    ESP_LOGI(TAG, "Allocated count: %d", bitmap_popcount(&gpio_allocated));
}
```

### 功能开关

```c
#include <stdint.h>
#include <stdbool.h>

typedef enum {
    FEATURE_WIFI      = 0,
    FEATURE_BLE       = 1,
    FEATURE_OTA       = 2,
    FEATURE_MQTT      = 3,
    FEATURE_OTA_HTTPS = 4,
    FEATURE_MDNS      = 5,
} feature_id_t;

static uint32_t feature_flags = 0;

void feature_enable(feature_id_t id)
{
    feature_flags |= (1U << id);
}

void feature_disable(feature_id_t id)
{
    feature_flags &= ~(1U << id);
}

bool feature_is_enabled(feature_id_t id)
{
    return (feature_flags >> id) & 1U;
}

// 批量启用
void feature_enable_mask(uint32_t mask)
{
    feature_flags |= mask;
}

// 批量禁用
void feature_disable_mask(uint32_t mask)
{
    feature_flags &= ~mask;
}
```

### 扩展到位数组（超过 32 个资源）

```c
#include <stdint.h>
#include <stdbool.h>
#include <string.h>

#define MAX_RESOURCES 128
#define BITMAP_WORDS (MAX_RESOURCES / 32)

typedef struct {
    uint32_t words[BITMAP_WORDS];
} bitmap_large_t;

void bitmap_large_init(bitmap_large_t *bm)
{
    memset(bm->words, 0, sizeof(bm->words));
}

void bitmap_large_set(bitmap_large_t *bm, uint8_t n)
{
    if (n < MAX_RESOURCES) {
        bm->words[n / 32] |= (1U << (n % 32));
    }
}

void bitmap_large_clear(bitmap_large_t *bm, uint8_t n)
{
    if (n < MAX_RESOURCES) {
        bm->words[n / 32] &= ~(1U << (n % 32));
    }
}

bool bitmap_large_test(const bitmap_large_t *bm, uint8_t n)
{
    if (n >= MAX_RESOURCES) return false;
    return (bm->words[n / 32] >> (n % 32)) & 1U;
}
```

## 常见错误

1. **位移溢出**：`1 << n` 中如果 n >= 32 且使用 `int` 类型，行为未定义。必须使用 `1U << n` 并检查 n 的范围。
2. **并发访问不加保护**：多任务同时修改位图会导致位丢失。使用原子操作（`__sync_fetch_and_or`）或临界区保护。
3. **位序理解错误**：位 0 是最低有效位（LSB）还是最高有效位（MSB），不同平台和文档可能不同，需要统一约定。
4. **`__builtin_ctz(0)` 未定义**：当输入为 0 时，GCC 的 `__builtin_ctz` 行为未定义，必须先检查全 1 情况。
5. **忘记初始化**：位图未初始化时值随机，可能导致误判资源已被占用。

## 调试方法

- 打印位图的十六进制值，直观查看哪些位被设置。
- 编写验证函数，检查分配和释放操作后位图状态是否正确。
- 使用断言检查位索引不越界：`assert(n < BITMAP_SIZE)`。
- 对比 `bitmap_popcount()` 和实际分配计数，检测是否遗漏释放操作。

## 面试问题

1. **位图相比布尔数组的优势是什么？**
   内存效率高 8 倍（1 位 vs 1 字节/资源），位运算可以在一条指令内完成设置、清除和测试操作，适合在中断和高频调用中使用。

2. **如何用位图实现 FreeRTOS 的 Event Group？**
   Event Group 用一个 `EventBits_t`（通常 24 位有效）表示事件。任务调用 `xEventGroupWaitBits()` 等待特定位组合，`xEventGroupSetBits()` 设置事件位，`xEventGroupClearBits()` 清除事件位。

3. **如何在位图中查找第一个空闲位？**
   取反后使用 `__builtin_ctz()`（Count Trailing Zeros）找到第一个为 1 的位，即原位图中第一个为 0 的位。时间复杂度 O(1)，通常只需一条 CLZ 指令。

## 相关链接

- [FreeRTOS Event Groups](https://www.freertos.org/RTOS-event-groups.html)
- [位运算技巧](https://graphics.stanford.edu/~seander/bithacks.html)
- [Linux 内核 bitmap API](https://github.com/torvalds/linux/blob/master/include/linux/bitmap.h)
