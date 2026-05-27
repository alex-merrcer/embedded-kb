# 函数指针与回调

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：函数指针让你能将"做什么"的决定推迟到运行时，是实现回调、驱动抽象和中断处理的核心机制。

## 它解决什么问题？

在嵌入式开发中，经常需要编写通用的框架代码，但具体的行为在编译时无法确定。例如，一个定时器驱动框架不知道用户想在定时器溢出时做什么；一个通信协议栈不知道接收到数据后应该调用哪个处理函数。函数指针提供了将具体行为"注入"到通用框架中的能力。

回调（Callback）模式是函数指针最经典的应用：框架代码在特定事件发生时，通过函数指针调用用户注册的处理函数。这种模式在中断处理、事件驱动编程、驱动抽象层（HAL）中无处不在。

另一个重要应用是跳转表（Jump Table）：用函数指针数组替代冗长的switch-case语句，以状态为索引直接调用对应的处理函数。这种模式在状态机实现中既高效又优雅。

## 嵌入式常见场景

**中断服务程序注册**：MCU启动时，中断向量表（本质是函数指针数组）被加载到内存的固定位置。每个中断号对应一个函数指针，指向实际的中断处理函数。开发者编写ISR（Interrupt Service Routine）并将其地址填入向量表。

**驱动抽象层**：HAL（Hardware Abstraction Layer）通过函数指针实现硬件无关的接口。上层代码调用统一的API，底层通过函数指针切换不同的硬件实现，便于在不同MCU之间移植。

**协议命令分发**：通信协议通常定义多种命令。接收到命令字后，通过函数指针跳转表直接调用对应的处理函数，比逐个if-else判断更高效。

## 最小代码示例

```c
#include <stdint.h>
#include <stdio.h>

// 1. 函数指针类型定义
typedef void (*TimerCallback_t)(uint32_t elapsed_ms);

// 2. 回调注册与调用
static TimerCallback_t g_timer_callback = NULL;

void timer_register_callback(TimerCallback_t cb) {
    g_timer_callback = cb;
}

// 模拟定时器中断触发
void timer_isr_simulate(uint32_t elapsed) {
    if (g_timer_callback != NULL) {
        g_timer_callback(elapsed);
    }
}

// 3. 用户定义的回调函数
void on_timer_tick(uint32_t elapsed_ms) {
    printf("Timer tick: %lu ms\n", (unsigned long)elapsed_ms);
}

// 4. 跳转表 —— 命令分发
typedef void (*CmdHandler_t)(const uint8_t *data, uint8_t len);

void cmd_read(const uint8_t *data, uint8_t len) {
    printf("READ cmd, len=%u\n", len);
}

void cmd_write(const uint8_t *data, uint8_t len) {
    printf("WRITE cmd, len=%u\n", len);
}

void cmd_reset(const uint8_t *data, uint8_t len) {
    printf("RESET cmd\n");
}

#define CMD_READ   0x01
#define CMD_WRITE  0x02
#define CMD_RESET  0x03
#define CMD_COUNT  4

CmdHandler_t cmd_table[CMD_COUNT] = {
    [CMD_READ]  = cmd_read,
    [CMD_WRITE] = cmd_write,
    [CMD_RESET] = cmd_reset,
};

void dispatch_command(uint8_t cmd, const uint8_t *data, uint8_t len) {
    if (cmd < CMD_COUNT && cmd_table[cmd] != NULL) {
        cmd_table[cmd](data, len);
    }
}

// 5. 函数指针作为参数
void execute_n_times(void (*action)(void), uint8_t n) {
    for (uint8_t i = 0; i < n; i++) {
        action();
    }
}

void blink_led(void) {
    printf("LED toggled\n");
}

int main(void) {
    // 回调模式
    timer_register_callback(on_timer_tick);
    timer_isr_simulate(100);
    timer_isr_simulate(200);

    // 跳转表
    uint8_t dummy_data[] = {0x11, 0x22};
    dispatch_command(CMD_READ, dummy_data, 2);
    dispatch_command(CMD_WRITE, dummy_data, 2);
    dispatch_command(CMD_RESET, NULL, 0);

    // 函数指针参数
    execute_n_times(blink_led, 3);

    return 0;
}
```

## 常见错误

1. **函数指针类型不匹配**：函数指针的签名（参数类型和返回类型）必须与实际函数严格匹配。类型不匹配的调用是未定义行为，在嵌入式中可能导致栈损坏。

2. **调用NULL函数指针**：在通过函数指针调用前没有检查是否为NULL。在嵌入式中这会导致跳转到地址0x0执行，通常触发HardFault。养成`if (fp != NULL) fp();`的习惯。

3. **在ISR中调用非重入函数**：回调函数如果在中断上下文中被调用，需要注意该函数是否可重入。如果回调函数中使用了全局变量且没有保护机制，可能产生竞态条件。

4. **函数指针语法的困惑**：`void (*fp)(int)` 和 `void *fp(int)` 含义完全不同。前者是函数指针，后者是返回void*的函数。使用typedef可以简化函数指针的声明。

5. **跳转表索引越界**：如果命令字来自外部输入（如通信数据），必须在查表前验证索引范围，否则可能跳转到任意地址。

## 调试方法

- 在调试器中查看函数指针变量的值，确认它指向正确的函数地址
- 使用反汇编窗口检查函数指针调用时的实际跳转目标
- 在回调注册时打印函数地址，便于追踪回调链
- 对于跳转表问题，先验证索引值是否在有效范围内

## 面试问题

**Q: 什么是回调函数？嵌入式中有哪些典型应用？**

A: 回调函数是通过函数指针传递给另一个函数的函数，由后者在适当的时候调用。嵌入式中的典型应用包括：中断处理函数注册、定时器到期回调、UART接收完成回调、按键事件处理、RTOS的任务钩子函数等。

**Q: 函数指针数组（跳转表）相比switch-case有什么优势？**

A: 跳转表以O(1)的时间复杂度直接跳转到目标函数，而switch-case在case较多时可能退化为O(n)的逐个比较。跳转表的代码也更简洁，新增命令只需添加一个表项和一个处理函数。但跳转表需要额外的内存存储指针数组。

**Q: 如何确保回调函数在中断上下文中的安全性？**

A: 回调函数应尽量简短，只做标志位设置或数据拷贝，将实际处理推迟到主循环中。避免在回调中使用阻塞操作（如printf、malloc）。使用volatile修饰共享变量，必要时使用临界区保护。可以使用deferred processing模式：ISR中设置标志，主循环中检查标志并调用处理函数。

## 相关链接

- [指针](pointers.md) — 指针基础
- [枚举与位域](enums-bitfields.md) — 枚举配合跳转表实现状态机
- [volatile与const](volatile-const.md) — ISR中的变量修饰
- [启动文件与复位流程](startup-code.md) — 中断向量表的初始化
