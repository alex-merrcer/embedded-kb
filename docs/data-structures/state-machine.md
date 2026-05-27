# 状态机

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：状态机将复杂的行为逻辑分解为有限个状态和状态之间的转移条件，是嵌入式中处理协议解析、设备控制和事件驱动的核心设计模式。

## 它解决什么问题？

嵌入式系统的行为往往是事件驱动的：接收到一个字节、按键被按下、定时器到期。这些事件在不同状态下有不同的处理逻辑。如果用 if-else 嵌套处理，代码会变成"面条代码"，难以理解和维护。状态机将行为分解为明确的状态（State）、事件（Event）和转移（Transition），每个状态下只处理相关的事件，逻辑清晰且易于扩展。

状态机有两种常见实现方式：switch-case 方式（简单直观，适合状态少的场景）和表驱动方式（将状态转移规则组织成二维表格，适合状态多、转移复杂的场景）。

## 嵌入式常见场景

1. **串口协议解析**：接收帧头、数据长度、数据体、校验和，每个阶段对应一个状态。
2. **设备工作流程控制**：初始化 -> 自检 -> 待机 -> 工作 -> 错误处理 -> 恢复。
3. **通信协议实现**：TCP 连接的三次握手、BLE 的 GAP 状态机等。

## 最小代码示例

### Switch-Case 状态机

```c
#include <stdint.h>
#include <stdbool.h>
#include "esp_log.h"

static const char *TAG = "fsm";

typedef enum {
    STATE_IDLE,
    STATE_HEADER,
    STATE_LENGTH,
    STATE_DATA,
    STATE_CHECKSUM,
} parser_state_t;

typedef struct {
    parser_state_t state;
    uint8_t buffer[256];
    uint8_t length;
    uint8_t index;
    uint8_t checksum;
} protocol_parser_t;

void parser_init(protocol_parser_t *p)
{
    p->state = STATE_IDLE;
    p->index = 0;
    p->checksum = 0;
}

void parser_feed(protocol_parser_t *p, uint8_t byte)
{
    switch (p->state) {
        case STATE_IDLE:
            if (byte == 0xAA) {
                p->state = STATE_HEADER;
                p->checksum = 0;
            }
            break;

        case STATE_HEADER:
            if (byte > 0 && byte <= sizeof(p->buffer)) {
                p->length = byte;
                p->index = 0;
                p->state = STATE_DATA;
                p->checksum ^= byte;
            } else {
                p->state = STATE_IDLE;  // 长度非法，回到空闲
            }
            break;

        case STATE_DATA:
            p->buffer[p->index++] = byte;
            p->checksum ^= byte;
            if (p->index >= p->length) {
                p->state = STATE_CHECKSUM;
            }
            break;

        case STATE_CHECKSUM:
            if (byte == p->checksum) {
                ESP_LOGI(TAG, "Frame received, length=%d", p->length);
                // 处理完整帧
                process_frame(p->buffer, p->length);
            } else {
                ESP_LOGW(TAG, "Checksum error");
            }
            p->state = STATE_IDLE;
            break;
    }
}
```

### 表驱动状态机

```c
#include <stdint.h>
#include <stdbool.h>

typedef enum {
    STATE_IDLE,
    STATE_RUNNING,
    STATE_PAUSED,
    STATE_ERROR,
    STATE_COUNT,
} device_state_t;

typedef enum {
    EVT_START,
    EVT_STOP,
    EVT_PAUSE,
    EVT_RESUME,
    EVT_ERROR,
    EVT_CLEAR,
    EVT_COUNT,
} device_event_t;

// 转移函数类型
typedef device_state_t (*transition_fn_t)(void);

// 状态转移表条目
typedef struct {
    device_state_t next_state;
    transition_fn_t action;
} transition_t;

// 转移函数示例
static device_state_t do_start(void)   { /* 启动设备 */ return STATE_RUNNING; }
static device_state_t do_stop(void)    { /* 停止设备 */ return STATE_IDLE; }
static device_state_t do_pause(void)   { /* 暂停设备 */ return STATE_PAUSED; }
static device_state_t do_resume(void)  { /* 恢复设备 */ return STATE_RUNNING; }
static device_state_t do_error(void)   { /* 记录错误 */ return STATE_ERROR; }
static device_state_t do_clear(void)   { /* 清除错误 */ return STATE_IDLE; }
static device_state_t do_ignore(void)  { return STATE_IDLE; }  // 无效转移

// 状态转移表：[当前状态][事件] = {下一状态, 动作函数}
static const transition_t transition_table[STATE_COUNT][EVT_COUNT] = {
    /* STATE_IDLE */
    {
        [EVT_START]  = {STATE_RUNNING, do_start},
        [EVT_ERROR]  = {STATE_ERROR,   do_error},
        // 其他事件无效
    },
    /* STATE_RUNNING */
    {
        [EVT_STOP]   = {STATE_IDLE,    do_stop},
        [EVT_PAUSE]  = {STATE_PAUSED,  do_pause},
        [EVT_ERROR]  = {STATE_ERROR,   do_error},
    },
    /* STATE_PAUSED */
    {
        [EVT_RESUME] = {STATE_RUNNING, do_resume},
        [EVT_STOP]   = {STATE_IDLE,    do_stop},
        [EVT_ERROR]  = {STATE_ERROR,   do_error},
    },
    /* STATE_ERROR */
    {
        [EVT_CLEAR]  = {STATE_IDLE,    do_clear},
    },
};

typedef struct {
    device_state_t current_state;
} state_machine_t;

void fsm_init(state_machine_t *fsm)
{
    fsm->current_state = STATE_IDLE;
}

bool fsm_process_event(state_machine_t *fsm, device_event_t event)
{
    if (fsm->current_state >= STATE_COUNT || event >= EVT_COUNT) {
        return false;
    }

    const transition_t *t = &transition_table[fsm->current_state][event];
    if (t->action == NULL) {
        return false;  // 无效转移
    }

    device_state_t new_state = t->action();
    fsm->current_state = new_state;
    return true;
}
```

## 常见错误

1. **忘记处理无效事件**：不是所有事件在所有状态下都有效，必须为无效转移定义默认行为（忽略或报错）。
2. **状态转移导致死循环**：转移函数中触发新的事件导致无限递归，应将事件处理和状态更新分离。
3. **状态数量爆炸**：复杂系统的状态组合可能呈指数增长，使用层次状态机（HSM）或正交状态机分解。
4. **switch-case 中忘记 break**：C 语言 switch 的 fall-through 特性在状态机中容易导致意外的状态转移。
5. **转移表未初始化**：未显式初始化的转移表条目为 NULL/0，需要确保 NULL 转移被正确处理。

## 调试方法

- 添加状态变更日志，记录每次转移的源状态、事件和目标状态。
- 使用断言验证状态值在有效范围内：`assert(state < STATE_COUNT)`。
- 为转移表中的无效条目填充显式的 `do_ignore` 函数，便于断点调试。
- 使用 PlantUML 或 Graphviz 绘制状态转移图，与代码对照验证。

## 面试问题

1. **switch-case 状态机和表驱动状态机各有什么优缺点？**
   switch-case 简单直观、适合状态少的场景，但状态多时代码冗长且难以维护。表驱动将逻辑和数据分离，状态转移规则一目了然，易于扩展和自动生成，但需要额外的内存存储转移表。

2. **什么是层次状态机（HSM）？什么场景下需要它？**
   HSM 允许状态嵌套，子状态继承父状态的行为。当多个状态有共同的事件处理逻辑时，将共同逻辑提取到父状态，避免代码重复。适用于复杂协议栈（如 TCP/IP）。

3. **如何用状态机实现 UART 协议的帧解析？**
   将帧格式分解为帧头、长度、数据、校验等阶段，每个阶段对应一个状态。接收到字节后根据当前状态和字节值决定转移方向，收到完整帧后触发处理回调。

## 相关链接

- [有限状态机维基百科](https://en.wikipedia.org/wiki/Finite-state_machine)
- [QP/C 事件驱动框架](https://www.state-machine.com/qpc/)
- [UML 状态图规范](https://www.omg.org/spec/UML/)
