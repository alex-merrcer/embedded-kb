# 链表

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：链表通过指针将节点串联，支持 O(1) 的插入和删除操作，是需要动态增删元素场景的经典数据结构。

## 它解决什么问题？

数组在内存中连续存储，访问速度快但大小固定，中间插入/删除需要移动大量元素（O(n)）。链表将数据分散在内存各处，通过指针连接，插入/删除只需修改指针（O(1)），适合元素数量动态变化的场景。

在嵌入式系统中，链表的使用需要谨慎：动态分配节点会导致内存碎片，指针操作容易出错（野指针、内存泄漏）。因此嵌入式中更常见的是静态分配的链表节点池，或者直接用数组 + 索引来模拟链表的行为。

## 嵌入式常见场景

1. **任务管理链表**：FreeRTOS 内部使用链表管理就绪任务、阻塞任务和挂起任务，按优先级排序插入。
2. **动态消息队列**：消息长度或数量不确定时，用链表管理消息节点，支持动态添加和删除。
3. **内存块管理**：自定义内存分配器用空闲链表管理可用内存块，替代 malloc/free。

## 最小代码示例

### 单向链表

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

typedef struct node {
    uint32_t data;
    struct node *next;
} node_t;

// 在头部插入（O(1)）
node_t *list_push_front(node_t *head, uint32_t value)
{
    node_t *new_node = malloc(sizeof(node_t));
    if (new_node == NULL) {
        return head;  // 分配失败
    }
    new_node->data = value;
    new_node->next = head;
    return new_node;
}

// 删除指定值的第一个节点
node_t *list_remove(node_t *head, uint32_t value)
{
    if (head == NULL) {
        return NULL;
    }
    if (head->data == value) {
        node_t *temp = head->next;
        free(head);
        return temp;
    }

    node_t *current = head;
    while (current->next != NULL && current->next->data != value) {
        current = current->next;
    }
    if (current->next != NULL) {
        node_t *temp = current->next;
        current->next = temp->next;
        free(temp);
    }
    return head;
}

// 遍历
void list_print(const node_t *head)
{
    const node_t *current = head;
    while (current != NULL) {
        printf("%lu -> ", (unsigned long)current->data);
        current = current->next;
    }
    printf("NULL\n");
}

// 释放整个链表
void list_free(node_t *head)
{
    while (head != NULL) {
        node_t *temp = head;
        head = head->next;
        free(temp);
    }
}
```

### 静态节点池链表（嵌入式推荐）

```c
#include <stdint.h>
#include <stdbool.h>

#define MAX_NODES 32

typedef struct node {
    uint32_t data;
    int next;   // 索引代替指针，-1 表示结束
} node_t;

typedef struct {
    node_t nodes[MAX_NODES];
    int head;
    int free_head;  // 空闲节点链表头
} static_list_t;

void static_list_init(static_list_t *list)
{
    list->head = -1;
    // 将所有节点串入空闲链表
    for (int i = 0; i < MAX_NODES - 1; i++) {
        list->nodes[i].next = i + 1;
    }
    list->nodes[MAX_NODES - 1].next = -1;
    list->free_head = 0;
}

// 从空闲池分配节点
int alloc_node(static_list_t *list)
{
    if (list->free_head == -1) {
        return -1;  // 无可用节点
    }
    int idx = list->free_head;
    list->free_head = list->nodes[idx].next;
    return idx;
}

// 归还节点到空闲池
void free_node(static_list_t *list, int idx)
{
    list->nodes[idx].next = list->free_head;
    list->free_head = idx;
}

// 在头部插入
bool static_list_push_front(static_list_t *list, uint32_t value)
{
    int idx = alloc_node(list);
    if (idx == -1) {
        return false;
    }
    list->nodes[idx].data = value;
    list->nodes[idx].next = list->head;
    list->head = idx;
    return true;
}
```

## 常见错误

1. **内存泄漏**：删除节点时忘记 `free()`，长时间运行后内存耗尽。建议编写配套的 `list_free()` 函数。
2. **野指针**：释放节点后仍通过旧指针访问，导致未定义行为。释放后应将指针置为 NULL。
3. **在嵌入式中频繁 malloc/free**：堆分配碎片化且执行时间不确定，应使用静态节点池。
4. **单向链表删除尾部节点效率低**：需要遍历到倒数第二个节点（O(n)），频繁删除尾部应使用双向链表。
5. **未检查 malloc 返回值**：嵌入式系统 RAM 有限，malloc 可能返回 NULL。

## 调试方法

- 编写链表验证函数，遍历检查每个节点的 next 指针是否有效（未越界、未悬空）。
- 维护节点计数器，每次插入/删除时更新，与遍历计数对比检测逻辑错误。
- 使用 Valgrind（在 PC 上模拟时）检测内存泄漏和非法访问。
- 对静态链表，检查空闲链表的完整性确保不会重复分配同一节点。

## 面试问题

1. **链表和数组在嵌入式中各适合什么场景？**
   数组适合大小固定、随机访问频繁的场景（如查找表、缓冲区）；链表适合大小不确定、频繁插入/删除的场景（如消息队列、任务管理）。嵌入式中优先考虑数组或静态分配的链表。

2. **如何检测链表是否有环？**
   快慢指针法（Floyd 判圈）：快指针每次走两步，慢指针每次走一步，如果链表有环，两者必然相遇。

3. **FreeRTOS 为什么用链表管理任务？**
   任务状态随时变化（就绪、阻塞、挂起），需要频繁在不同队列间移动节点。链表的 O(1) 插入删除操作适合这种场景，且任务数量通常不多，遍历开销可接受。

## 相关链接

- [Linux 内核链表实现](https://github.com/torvalds/linux/blob/master/include/linux/list.h)
- [FreeRTOS 链表实现](https://github.com/FreeRTOS/FreeRTOS-Kernel/blob/main/include/list.h)
