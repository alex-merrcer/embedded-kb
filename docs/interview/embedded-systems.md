# 嵌入式系统面试

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：嵌入式系统面试考察从上电到运行的完整生命周期理解，以及对硬件资源管理的能力。

## 它解决什么问题？

嵌入式系统与通用计算系统的根本区别在于：嵌入式软件直接管理硬件资源，没有操作系统的"保护层"。面试官通过这个主题考察候选人是否理解处理器从复位到执行用户代码的完整过程，以及如何高效利用有限的硬件资源。

理解启动流程意味着你知道代码从哪里开始执行、栈如何初始化、中断向量表如何工作。理解中断机制意味着你能设计出响应及时且不会死锁的系统。理解内存映射意味着你能高效利用 ROM、RAM 和外设地址空间。

这些知识构成了嵌入式工程师的"内功"，决定了你能否独立完成从裸机启动到功能实现的全流程开发。

## 嵌入式常见场景

1. **MCU 启动流程**：从复位向量加载栈指针，执行 Reset_Handler，初始化 .data 和 .bss 段，跳转到 main 函数
2. **中断驱动设计**：UART 接收中断将数据存入环形缓冲区，主循环轮询处理，实现非阻塞通信
3. **内存受限优化**：在 32KB Flash、4KB RAM 的 MCU 上合理分配代码段、数据段和栈空间

## 最小代码示例

```c
#include <stdint.h>

// 中断向量表（简化版）
__attribute__((section(".isr_vector")))
void (* const vector_table[])(void) = {
    (void (*)(void))(&_estack),   // 初始栈指针
    Reset_Handler,                 // 复位处理函数
    NMI_Handler,                   // NMI 中断
    HardFault_Handler,             // HardFault
    // ... 其他中断向量
};

// 启动代码：初始化 .data 和 .bss
extern uint32_t _sidata, _sdata, _edata, _sbss, _ebss;

void Reset_Handler(void) {
    // 复制 .data 从 Flash 到 RAM
    uint32_t *src = &_sidata;
    uint32_t *dst = &_sdata;
    while (dst < &_edata) *dst++ = *src++;

    // 清零 .bss 段
    dst = &_sbss;
    while (dst < &_ebss) *dst++ = 0;

    main();
}

// 看门狗喂狗
#define IWDG_KR   (*(volatile uint32_t *)0x40003000)
void feed_watchdog(void) {
    IWDG_KR = 0xAAAA;  // 写入重装值
}
```

## 常见错误

1. **栈溢出**：栈空间分配过小，局部变量过多或递归调用导致栈溢出，覆盖全局数据
2. **未初始化外设时钟**：配置外设前忘记使能对应时钟，寄存器写入无效
3. **中断优先级配置错误**：未正确设置 NVIC 优先级，导致高优先级中断被低优先级阻塞
4. **.data 和 .bss 混淆**：未初始化的全局变量应放在 .bss 段（自动清零），而不是 .data 段（占用 Flash）
5. **看门狗未及时喂狗**：主循环中阻塞操作导致看门狗超时复位

## 调试方法

- 使用 `arm-none-eabi-nm` 查看符号地址，验证 .data/.bss 段布局是否正确
- 在启动代码中加入栈溢出检测（栈哨兵值或 MPU 保护）
- 通过串口打印或调试器观察中断嵌套深度和栈使用量
- 使用逻辑分析仪抓取复位信号，确认是否发生看门狗复位

## 面试问题

1. **描述一个 ARM Cortex-M MCU 从上电到进入 main() 的完整启动流程。**
   - 考察要点：复位向量、栈初始化、.data/.bss 段处理、时钟配置

2. **中断和轮询各有什么优缺点？在什么场景下应该选择中断而不是轮询？**
   - 考察要点：实时性、CPU 占用率、功耗、复杂度权衡

3. **什么是看门狗？为什么嵌入式系统需要它？如果看门狗频繁复位，你会如何排查？**
   - 考察要点：系统可靠性、死锁检测、超时时间配置、调试方法

## 相关链接

- [C 语言面试](c-language.md) - volatile 和内存相关知识
- [RTOS 与调度面试](rtos.md) - 中断与任务的关系
- [看门狗速记卡](../flashcards/watchdog.md)
- [中断优先级速记卡](../flashcards/interrupt-priority.md)
