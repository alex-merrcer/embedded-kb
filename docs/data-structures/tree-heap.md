# 二叉树与堆

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：二叉堆是一种特殊的完全二叉树，用数组实现优先级队列，支持 O(log n) 的插入和取最小/最大值操作。

## 它解决什么问题？

嵌入式调度系统需要从多个待处理事件中快速选出最高优先级的事件执行。线性扫描查找最高优先级的时间为 O(n)，当事件数量增多时效率下降。二叉堆（最小堆或最大堆）保证堆顶始终是最小/最大元素，插入和删除操作均为 O(log n)，是实现优先级队列的理想数据结构。

在嵌入式中，堆通常用数组而非指针实现完全二叉树：对于索引 i 的节点，左子节点为 2i+1，右子节点为 2i+2，父节点为 (i-1)/2。这种隐式结构避免了指针开销，内存访问连续且缓存友好。

## 嵌入式常见场景

1. **任务调度**：软件定时器管理器使用最小堆按到期时间排序，快速找到最近需要触发的定时器。
2. **事件优先级队列**：多个事件源产生的事件按优先级入堆，调度器始终处理优先级最高的事件。
3. **Dijkstra 最短路径**：网络路由协议中使用最小堆优化最短路径计算。

## 最小代码示例

### 最小堆实现

```c
#include <stdint.h>
#include <stdbool.h>
#include <string.h>

#define HEAP_MAX_SIZE 64

typedef struct {
    uint32_t priority;  // 越小优先级越高
    uint32_t data;
} heap_node_t;

typedef struct {
    heap_node_t nodes[HEAP_MAX_SIZE];
    uint32_t size;
} min_heap_t;

void heap_init(min_heap_t *h)
{
    h->size = 0;
}

static void swap(heap_node_t *a, heap_node_t *b)
{
    heap_node_t tmp = *a;
    *a = *b;
    *b = tmp;
}

// 上浮：插入后将节点上移至正确位置
static void heapify_up(min_heap_t *h, uint32_t idx)
{
    while (idx > 0) {
        uint32_t parent = (idx - 1) / 2;
        if (h->nodes[idx].priority < h->nodes[parent].priority) {
            swap(&h->nodes[idx], &h->nodes[parent]);
            idx = parent;
        } else {
            break;
        }
    }
}

// 下沉：删除堆顶后将末尾节点下移至正确位置
static void heapify_down(min_heap_t *h, uint32_t idx)
{
    while (1) {
        uint32_t smallest = idx;
        uint32_t left = 2 * idx + 1;
        uint32_t right = 2 * idx + 2;

        if (left < h->size &&
            h->nodes[left].priority < h->nodes[smallest].priority) {
            smallest = left;
        }
        if (right < h->size &&
            h->nodes[right].priority < h->nodes[smallest].priority) {
            smallest = right;
        }
        if (smallest != idx) {
            swap(&h->nodes[idx], &h->nodes[smallest]);
            idx = smallest;
        } else {
            break;
        }
    }
}

bool heap_insert(min_heap_t *h, uint32_t priority, uint32_t data)
{
    if (h->size >= HEAP_MAX_SIZE) {
        return false;
    }
    h->nodes[h->size].priority = priority;
    h->nodes[h->size].data = data;
    heapify_up(h, h->size);
    h->size++;
    return true;
}

bool heap_extract_min(min_heap_t *h, uint32_t *priority, uint32_t *data)
{
    if (h->size == 0) {
        return false;
    }
    *priority = h->nodes[0].priority;
    *data = h->nodes[0].data;

    h->size--;
    if (h->size > 0) {
        h->nodes[0] = h->nodes[h->size];
        heapify_down(h, 0);
    }
    return true;
}

bool heap_peek(const min_heap_t *h, uint32_t *priority, uint32_t *data)
{
    if (h->size == 0) {
        return false;
    }
    *priority = h->nodes[0].priority;
    *data = h->nodes[0].data;
    return true;
}
```

### 软件定时器管理

```c
#include "esp_log.h"

static const char *TAG = "timer";
static min_heap_t timer_heap;

typedef struct {
    uint32_t timer_id;
    uint32_t expire_tick;
} timer_info_t;

void timer_start(uint32_t timer_id, uint32_t delay_ticks, uint32_t current_tick)
{
    heap_insert(&timer_heap, current_tick + delay_ticks, timer_id);
    ESP_LOGI(TAG, "Timer %lu started, expires at %lu",
             (unsigned long)timer_id,
             (unsigned long)(current_tick + delay_ticks));
}

void timer_check(uint32_t current_tick)
{
    uint32_t expire_tick, timer_id;
    while (timer_heap.size > 0) {
        heap_peek(&timer_heap, &expire_tick, &timer_id);
        if (expire_tick <= current_tick) {
            heap_extract_min(&timer_heap, &expire_tick, &timer_id);
            ESP_LOGI(TAG, "Timer %lu expired!", (unsigned long)timer_id);
            // 触发定时器回调
        } else {
            break;  // 最近的定时器还未到期
        }
    }
}
```

## 常见错误

1. **数组索引计算错误**：左子为 2i+1、右子为 2i+2、父为 (i-1)/2，常见的 off-by-one 错误会导致堆结构混乱。
2. **未检查堆满/堆空**：插入时未检查 size 是否达到上限，提取时未检查 size 是否为 0。
3. **最大堆和最小堆混用**：优先级数值的含义（大 = 高 or 小 = 高）必须统一，混用会导致调度顺序错误。
4. **用堆替代排序**：如果只需要取一次最大/最小值，直接线性扫描更高效；堆的优势在于多次插入和提取操作。
5. **忽略堆的稳定性**：标准二叉堆不保证相同优先级元素的出队顺序，需要 FIFO 语义时需额外处理。

## 调试方法

- 验证堆性质：遍历所有节点，检查父节点是否小于（最小堆）或大于（最大堆）子节点。
- 打印堆的数组表示，观察插入/删除后结构是否正确。
- 使用断言检查索引不越界：`assert(idx < h->size)`。
- 绘制堆的树形结构（调试阶段），直观验证上下浮操作。

## 面试问题

1. **二叉堆和二叉搜索树（BST）的区别是什么？**
   二叉堆只保证父节点与子节点的大小关系（堆性质），不保证左子 < 父 < 右子；BST 保证左子树所有值 < 根 < 右子树所有值。堆适合取最值，BST 适合有序遍历和范围查询。

2. **为什么堆用数组而不是指针实现？**
   完全二叉树的数组表示无空间浪费（无空洞），内存连续访问缓存友好，且不需要存储左右子指针（节省 8 字节/节点）。嵌入式环境中避免了动态内存分配。

3. **如何用堆实现 FreeRTOS 的软件定时器？**
   将定时器按到期时间插入最小堆，每次 tick 中断检查堆顶是否到期。到期则取出并触发回调，然后继续检查下一个。时间复杂度 O(log n) 插入，O(1) 检查是否到期。

## 相关链接

- [二叉堆维基百科](https://en.wikipedia.org/wiki/Binary_heap)
- [FreeRTOS 软件定时器实现](https://www.freertos.org/RTOS-software-timer.html)
