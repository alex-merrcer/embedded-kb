# 调试与排错面试

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：调试能力是嵌入式工程师最核心的竞争力，面试官通过调试题目考察你的问题定位思路和实战经验。

## 它解决什么问题？

嵌入式系统的调试难度远高于桌面应用：没有完善的日志系统、没有方便的断点调试、Bug 可能只在特定硬件条件下复现。一个优秀的嵌入式工程师必须具备系统化的调试思维，能够在有限的信息下快速定位问题根因。

HardFault 是嵌入式开发中最棘手的问题之一，它通常由非法内存访问、未对齐访问或栈溢出导致。定位 HardFault 需要理解 ARM Cortex-M 的故障状态寄存器、调用栈分析和反汇编技术。

调试不仅是技术能力，更是思维方式。系统化的调试方法论——从现象观察、假设建立、实验验证到根因确认——是面试官最看重的能力。能够清晰描述你的调试思路，比直接给出答案更有说服力。

## 嵌入式常见场景

1. **HardFault 分析**：程序运行一段时间后进入 HardFault_Handler，需要从故障状态寄存器和调用栈定位出错位置
2. **偶发性 Bug**：通信偶尔丢包，可能与中断优先级、DMA 冲突或时序裕量不足有关
3. **功耗异常**：产品待机功耗比预期高 10 倍，需要逐个排查外设和 IO 状态

## 最小代码示例

```c
#include <stdint.h>

// HardFault 信息采集
typedef struct {
    uint32_t r0, r1, r2, r3;
    uint32_t r12, lr, pc, psr;
} HardFaultFrame;

void HardFault_Handler(void) {
    // 从栈中获取故障帧
    volatile HardFaultFrame *frame;
    __asm volatile ("mov %0, sp" : "=r"(frame));

    // 读取故障状态寄存器
    uint32_t cfsr  = *(volatile uint32_t *)0xE000ED28;
    uint32_t hfsr  = *(volatile uint32_t *)0xE000ED2C;
    uint32_t mmfar = *(volatile uint32_t *)0xE000ED34;
    uint32_t bfar  = *(volatile uint32_t *)0xE000ED38;

    // 保存关键信息（实际项目中写入非易失存储）
    volatile uint32_t debug_pc  = frame->pc;
    volatile uint32_t debug_lr  = frame->lr;
    volatile uint32_t debug_cfsr = cfsr;
    (void)debug_pc;
    (void)debug_lr;
    (void)debug_cfsr;

    while(1);  // 停在这里等调试器
}

// 断言宏（调试版本）
#ifdef DEBUG
#define ASSERT(cond) do { \
    if (!(cond)) { \
        __disable_irq(); \
        while(1); \
    } \
} while(0)
#else
#define ASSERT(cond) ((void)0)
#endif

// 栈溢出检测（栈哨兵值）
#define STACK_SENTINEL 0xDEADBEEF
void check_stack_overflow(void) {
    extern uint32_t _estack;
    if (*(&_estack - 1) != STACK_SENTINEL) {
        // 栈溢出！
        while(1);
    }
}
```

## 常见错误

1. **只看表面现象就下结论**：HardFault 不一定是代码错误，也可能是栈溢出、外设时钟未使能或电源问题
2. **忽略编译器优化影响**：Release 版本的 Bug 可能因为优化而表现不同，需要在优化级别下复现
3. **调试器干扰运行时序**：设置断点会暂停 CPU，导致实时性相关的 Bug 无法复现
4. **不看反汇编**：C 代码看起来没问题，但编译后的汇编可能有意外行为，特别是涉及 volatile 和内联汇编时
5. **日志信息不足**：只打印"Error"没有上下文信息，无法定位问题发生的具体条件

## 调试方法

- 使用 JTAG/SWD 调试器查看寄存器状态、内存内容和调用栈
- 通过 Fault Status Register（CFSR/HFSR）解析故障类型和出错地址
- 使用逻辑分析仪抓取通信波形，验证时序和协议正确性
- 添加环形日志缓冲区，在 HardFault 后通过调试器读取历史日志
- 使用功耗分析仪（如 Nordic PPK）定位功耗异常的时段和原因

## 面试问题

1. **程序进入 HardFault，你会如何系统地排查？请描述你的完整调试流程。**
   - 考察要点：CFSR 寄存器分析、调用栈回溯、内存检查、外设状态验证

2. **一个 Bug 只在 Release 版本出现，Debug 版本正常运行，可能的原因有哪些？**
   - 考察要点：编译器优化、未初始化变量、时序差异、断言被移除

3. **如何在没有调试器的量产设备上定位崩溃问题？**
   - 考察要点：崩溃信息持久化、看门狗复位计数、远程日志、故障寄存器保存

## 相关链接

- [C 语言面试](c-language.md) - volatile 和指针问题
- [嵌入式系统面试](embedded-systems.md) - 启动流程和中断机制
- [硬件基础面试](hardware.md) - 信号完整性问题
