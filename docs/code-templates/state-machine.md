# 状态机模板

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：状态机是嵌入式程序的核心架构模式，通过"当前状态 + 事件 -> 下一状态 + 动作"的方式管理复杂的行为逻辑。

## 它解决什么问题？

嵌入式系统中充满了状态依赖的逻辑：设备有初始化、运行、待机、故障等多种状态；通信协议有空闲、发送、等待应答、超时等阶段；用户界面有待机、菜单、设置等界面。如果用大量 if-else 或 switch-case 来处理这些状态，代码会变得难以理解和维护。

状态机（Finite State Machine，FSM）提供了一种清晰的架构模式：将系统行为分解为有限个状态，定义每个状态在收到不同事件时的行为和状态转移。这种模式使得程序逻辑一目了然，新增状态或事件只需修改状态转移表，而不需要改动框架代码。

表驱动状态机是嵌入式中最常用的状态机实现方式。它将所有状态转移规则集中定义在一个表中（数组），运行时通过查表来决定下一步行为。这种方式代码量小、逻辑清晰、易于扩展，是大型嵌入式项目的首选架构。

## 嵌入式常见场景

- **通信协议实现**：UART/SPI/I2C 通信的帧解析、错误处理、重传机制。
- **设备状态管理**：设备的启动、运行、待机、故障、恢复等生命周期管理。
- **用户界面逻辑**：菜单系统的导航、按键处理、显示更新。

## 最小代码示例

```c
/*
 * 表驱动状态机模板
 * 支持状态进入/退出回调、事件分发、状态转移
 */
#include <stdio.h>
#include <stdint.h>

/* 状态和事件定义 */
typedef enum {
    STATE_IDLE,
    STATE_RUNNING,
    STATE_ERROR,
    STATE_COUNT
} state_t;

typedef enum {
    EVENT_START,
    EVENT_STOP,
    EVENT_ERROR,
    EVENT_RESET,
    EVENT_COUNT
} event_t;

/* 状态机上下文 */
typedef struct fsm fsm_t;

/* 状态处理函数类型 */
typedef state_t (*state_handler_t)(fsm_t *ctx, event_t event);

/* 状态转移表条目 */
typedef struct {
    state_t     current_state;
    event_t     event;
    state_t     next_state;
    state_handler_t action;      /* 转移时执行的动作 */
} transition_t;

/* 状态机结构体 */
struct fsm {
    state_t     current_state;
    void       *user_data;       /* 用户自定义数据 */
    const transition_t *table;
    uint32_t    table_size;
};

/* 初始化状态机 */
void fsm_init(fsm_t *fsm, const transition_t *table, uint32_t table_size,
              state_t initial_state, void *user_data) {
    fsm->current_state = initial_state;
    fsm->table = table;
    fsm->table_size = table_size;
    fsm->user_data = user_data;
}

/* 分发事件 */
state_t fsm_dispatch(fsm_t *fsm, event_t event) {
    for (uint32_t i = 0; i < fsm->table_size; i++) {
        if (fsm->table[i].current_state == fsm->current_state &&
            fsm->table[i].event == event) {

            /* 执行转移动作 */
            if (fsm->table[i].action) {
                fsm->table[i].action(fsm, event);
            }

            /* 更新状态 */
            state_t old_state = fsm->current_state;
            fsm->current_state = fsm->table[i].next_state;

            printf("State: %d -> %d (event: %d)\n",
                   old_state, fsm->current_state, event);

            return fsm->current_state;
        }
    }

    /* 未找到匹配的转移，忽略事件 */
    printf("No transition for state=%d event=%d\n",
           fsm->current_state, event);
    return fsm->current_state;
}

/* ===== 使用示例 ===== */

/* 动作函数 */
static state_t action_start(fsm_t *ctx, event_t event) {
    printf("Starting system...\n");
    /* 初始化硬件、启动任务等 */
    return STATE_RUNNING;
}

static state_t action_stop(fsm_t *ctx, event_t event) {
    printf("Stopping system...\n");
    return STATE_IDLE;
}

static state_t action_handle_error(fsm_t *ctx, event_t event) {
    printf("Error occurred!\n");
    return STATE_ERROR;
}

static state_t action_reset(fsm_t *ctx, event_t event) {
    printf("Resetting...\n");
    return STATE_IDLE;
}

/* 状态转移表 */
static const transition_t transitions[] = {
    /* 当前状态       事件           下一状态       动作 */
    {STATE_IDLE,     EVENT_START,   STATE_RUNNING, action_start},
    {STATE_IDLE,     EVENT_ERROR,   STATE_ERROR,   action_handle_error},
    {STATE_RUNNING,  EVENT_STOP,    STATE_IDLE,    action_stop},
    {STATE_RUNNING,  EVENT_ERROR,   STATE_ERROR,   action_handle_error},
    {STATE_ERROR,    EVENT_RESET,   STATE_IDLE,    action_reset},
};

/* 主函数 */
int main(void) {
    fsm_t fsm;
    fsm_init(&fsm, transitions, sizeof(transitions)/sizeof(transitions[0]),
             STATE_IDLE, NULL);

    fsm_dispatch(&fsm, EVENT_START);   /* IDLE -> RUNNING */
    fsm_dispatch(&fsm, EVENT_STOP);    /* RUNNING -> IDLE */
    fsm_dispatch(&fsm, EVENT_START);   /* IDLE -> RUNNING */
    fsm_dispatch(&fsm, EVENT_ERROR);   /* RUNNING -> ERROR */
    fsm_dispatch(&fsm, EVENT_RESET);   /* ERROR -> IDLE */

    return 0;
}
```

## 常见错误

1. **状态机中执行耗时操作**：状态机的处理函数应该快速返回，不能阻塞。耗时操作应该拆分为多个状态，通过定时器事件逐步推进。
2. **状态和事件定义混乱**：状态应该描述系统"是什么"（静名词），事件应该描述"发生了什么"（动名词）。不要把动作当作状态。
3. **缺少默认/错误处理**：状态转移表中没有覆盖所有合法的（状态，事件）组合，导致某些事件被静默忽略。
4. **状态机深度嵌套**：一个状态机内部又调用了另一个状态机，导致调试困难。可以用层次状态机（HSM）或并行状态机替代。
5. **线程安全问题**：多个任务或中断向同一个状态机发送事件，需要加锁保护。

## 调试方法

**状态机调试技巧：**

```c
/* 添加状态变化日志 */
state_t fsm_dispatch_debug(fsm_t *fsm, event_t event, const char *event_name) {
    state_t old_state = fsm->current_state;
    state_t new_state = fsm_dispatch(fsm, event);
    printf("[FSM] %d --(%s)--> %d\n", old_state, event_name, new_state);
    return new_state;
}

/* 记录状态历史（环形缓冲区） */
#define HISTORY_SIZE 32
static struct {
    state_t state;
    event_t event;
    uint32_t timestamp;
} state_history[HISTORY_SIZE];
static uint32_t history_idx = 0;
```

**状态覆盖度检查：**

在开发阶段，可以用一个二维数组记录每个（状态，事件）组合是否被测试过：

```c
static bool coverage[STATE_COUNT][EVENT_COUNT] = {false};

state_t fsm_dispatch(fsm_t *fsm, event_t event) {
    coverage[fsm->current_state][event] = true;
    /* ... 原有逻辑 ... */
}

void print_coverage(void) {
    printf("State machine coverage:\n");
    for (int s = 0; s < STATE_COUNT; s++) {
        for (int e = 0; e < EVENT_COUNT; e++) {
            printf("%c ", coverage[s][e] ? 'X' : '.');
        }
        printf("\n");
    }
}
```

## 面试问题

1. **表驱动状态机和 switch-case 状态机各有什么优缺点？**
   参考答案：表驱动的优点是状态转移逻辑集中、易于维护和扩展，新增状态只需修改转移表；缺点是需要额外的内存存储转移表，查找效率为 O(n)。switch-case 的优点是代码直观、编译器可以优化为跳转表（O(1)）；缺点是当状态和事件很多时，代码会变得很长且分散，维护困难。

2. **如何处理嵌入式系统中的复杂状态依赖？**
   参考答案：可以使用层次状态机（HSM），将状态组织成树形结构，子状态继承父状态的行为；或者使用并行状态机，将不同维度的状态（如通信状态、显示状态）分别用独立的状态机管理；还可以使用状态模式（面向对象），将每个状态封装为一个对象。

3. **状态机如何与实时操作系统（RTOS）结合？**
   参考答案：每个任务可以有自己的状态机，通过消息队列或事件标志组传递事件；状态机的处理函数应该非阻塞，避免影响其他任务的调度；可以使用定时器服务任务统一管理所有状态机的定时事件。

## 相关链接

- [中断服务程序](isr-handler.md)
- [环形缓冲区模板](ring-buffer.md)
- [命令行解析器](cli-parser.md)
- [代码模板总览](index.md)
