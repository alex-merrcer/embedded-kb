# 哈希表

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：哈希表通过哈希函数将键映射到数组索引，实现 O(1) 平均时间的查找，是命令分发和键值查找的高效工具。

## 它解决什么问题？

在嵌入式系统中，经常需要根据字符串命令或 ID 快速查找对应的处理函数或数据。线性查找的时间复杂度为 O(n)，当命令数量增多时效率下降。哈希表通过哈希函数将键转换为数组下标，直接定位目标，平均查找时间 O(1)。

嵌入式中的哈希表通常是固定大小的数组 + 链地址法解决冲突，避免动态分配。由于命令集和键的数量在编译时已知，可以精确控制哈希表大小，将冲突率降到最低。

## 嵌入式常见场景

1. **AT 命令分发**：串口接收到 AT 命令字符串，通过哈希表快速查找对应的处理函数，替代冗长的 if-else 链。
2. **配置参数查找**：从 NVS 或配置文件读取的键值对，用哈希表组织便于快速检索。
3. **协议消息分发**：根据消息 ID（如 CAN 报文 ID）快速路由到对应的处理回调。

## 最小代码示例

### 简单哈希表（开放寻址法）

```c
#include <stdint.h>
#include <string.h>
#include <stdbool.h>

#define HASH_TABLE_SIZE 32  // 必须为 2 的幂次
#define HASH_MASK (HASH_TABLE_SIZE - 1)

typedef void (*cmd_handler_t)(const char *args);

typedef struct {
    const char *key;
    cmd_handler_t handler;
    bool occupied;
} hash_entry_t;

static hash_entry_t table[HASH_TABLE_SIZE];

// 简单的 DJB2 哈希函数
static uint32_t hash_string(const char *str)
{
    uint32_t hash = 5381;
    while (*str) {
        hash = ((hash << 5) + hash) + (uint8_t)*str;
        str++;
    }
    return hash & HASH_MASK;
}

bool hash_table_insert(const char *key, cmd_handler_t handler)
{
    uint32_t idx = hash_string(key);

    // 线性探测解决冲突
    for (int i = 0; i < HASH_TABLE_SIZE; i++) {
        uint32_t probe = (idx + i) & HASH_MASK;
        if (!table[probe].occupied) {
            table[probe].key = key;
            table[probe].handler = handler;
            table[probe].occupied = true;
            return true;
        }
        if (strcmp(table[probe].key, key) == 0) {
            table[probe].handler = handler;  // 更新
            return true;
        }
    }
    return false;  // 表满
}

cmd_handler_t hash_table_lookup(const char *key)
{
    uint32_t idx = hash_string(key);

    for (int i = 0; i < HASH_TABLE_SIZE; i++) {
        uint32_t probe = (idx + i) & HASH_MASK;
        if (!table[probe].occupied) {
            return NULL;  // 未找到
        }
        if (strcmp(table[probe].key, key) == 0) {
            return table[probe].handler;
        }
    }
    return NULL;
}
```

### AT 命令分发示例

```c
#include <string.h>
#include "esp_log.h"

static const char *TAG = "at";

void cmd_at(const char *args)     { ESP_LOGI(TAG, "AT OK"); }
void cmd_at_rst(const char *args) { ESP_LOGI(TAG, "Resetting..."); }
void cmd_at_gmr(const char *args) { ESP_LOGI(TAG, "Version: 1.0.0"); }
void cmd_at_cwlap(const char *args) { ESP_LOGI(TAG, "Scanning..."); }

void at_command_init(void)
{
    hash_table_insert("AT", cmd_at);
    hash_table_insert("AT+RST", cmd_at_rst);
    hash_table_insert("AT+GMR", cmd_at_gmr);
    hash_table_insert("AT+CWLAP", cmd_at_cwlap);
}

void at_command_dispatch(const char *cmd)
{
    // 提取命令部分（不含参数）
    char cmd_buf[32];
    const char *space = strchr(cmd, ' ');
    size_t len = space ? (size_t)(space - cmd) : strlen(cmd);
    if (len >= sizeof(cmd_buf)) len = sizeof(cmd_buf) - 1;
    memcpy(cmd_buf, cmd, len);
    cmd_buf[len] = '\0';

    cmd_handler_t handler = hash_table_lookup(cmd_buf);
    if (handler) {
        handler(space ? space + 1 : "");
    } else {
        ESP_LOGW(TAG, "Unknown command: %s", cmd_buf);
    }
}
```

### 编译时哈希表（零运行时开销）

```c
// 使用 X 宏（X-Macro）在编译时生成命令表
#define CMD_TABLE(X) \
    X("AT",       cmd_at)       \
    X("AT+RST",   cmd_at_rst)   \
    X("AT+GMR",   cmd_at_gmr)   \
    X("AT+CWLAP", cmd_at_cwlap)

// 生成枚举和查找表
#define GENERATE_ENUM(name, func) CMD_##name,
#define GENERATE_ENTRY(name, func) {name, func},

typedef struct {
    const char *name;
    cmd_handler_t handler;
} cmd_entry_t;

static const cmd_entry_t cmd_table[] = {
    CMD_TABLE(GENERATE_ENTRY)
};
```

## 常见错误

1. **哈希函数选择不当**：使用简单的取模运算（`key % size`）会导致分布不均，嵌入式常用 DJB2 或 FNV-1a 哈希。
2. **未处理冲突**：不同键哈希到相同位置时必须有冲突解决策略（链地址法或开放寻址法）。
3. **表大小不是 2 的幂次**：使用位掩码 `& MASK` 代替取模 `% SIZE` 可以提升性能，但要求大小为 2 的幂次。
4. **字符串比较使用 `==`**：`==` 比较的是指针地址而非字符串内容，必须用 `strcmp()`。
5. **哈希表过满**：开放寻址法的负载因子超过 0.7 时冲突急剧增加，应选择足够大的表或使用链地址法。

## 调试方法

- 统计哈希冲突次数，评估哈希函数质量。
- 监控哈希表的负载因子（已用槽位/总槽位），超过 0.7 时考虑扩容。
- 使用固定测试集验证哈希函数的分布均匀性。
- 对于编译时已知的命令集，可以在编译期检查是否有冲突。

## 面试问题

1. **哈希表的平均和最坏时间复杂度分别是什么？**
   平均 O(1)，最坏 O(n)（所有键哈希到同一位置时退化为链表）。选择好的哈希函数和控制负载因子可以保证接近 O(1)。

2. **嵌入式中为什么常用开放寻址法而非链地址法？**
   开放寻址法不需要额外的链表节点指针，内存布局连续（缓存友好），且不需要动态内存分配，适合 RAM 有限的嵌入式环境。

3. **如何设计一个好的哈希函数？**
   目标是分布均匀、计算快速。DJB2 和 FNV-1a 是嵌入式中常用的字符串哈希函数。避免使用随机数或加密哈希（SHA/MD5），计算开销过大。

## 相关链接

- [哈希函数对比](https://softwareengineering.stackexchange.com/questions/49550/which-hashing-algorithm-is-best-for-uniqueness-and-speed)
- [开放寻址法 vs 链地址法](https://en.wikipedia.org/wiki/Hash_table)
