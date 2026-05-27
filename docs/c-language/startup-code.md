# 启动文件与复位流程

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：MCU上电后、main()函数执行之前，启动代码负责初始化硬件环境——理解这个过程是排查"程序跑不起来"问题的关键。

## 它解决什么问题？

当MCU上电或复位后，CPU从复位向量（Reset Vector）获取第一条指令的地址，然后跳转执行。但在调用用户的main()函数之前，需要完成一系列初始化工作：设置栈指针、初始化.data段（将初始值从Flash复制到RAM）、清零.bss段、配置系统时钟、调用C++全局构造函数（如果有）等。这些工作由启动代码（Startup Code）完成。

如果没有启动代码，C语言的全局变量将无法正确初始化——已初始化的全局变量（.data段）没有从Flash搬运到RAM，未初始化的全局变量（.bss段）可能是随机值而非零。程序可能表现为"看起来有时能工作有时不能"的间歇性故障。

启动代码是嵌入式系统中最底层的软件，它在任何C代码执行之前运行，是连接硬件复位和应用程序的桥梁。

## 嵌入式常见场景

**新项目搭建**：使用新的MCU或开发板时，第一步就是配置启动文件。通常芯片厂商（如ST、NXP）会提供启动文件模板，但理解其内容有助于自定义和调试。

**Bootloader开发**：Bootloader是一种特殊的启动程序，它在应用程序之前运行，负责固件升级、硬件自检等功能。理解标准启动流程是设计Bootloader的基础。

**低功耗唤醒**：MCU从深度睡眠模式唤醒时，可能需要部分或全部重新执行启动流程。理解启动代码有助于设计正确的唤醒序列。

## 最小代码示例

以下是一个简化的ARM Cortex-M启动文件：

```c
/* startup.c — 简化的启动文件 */
#include <stdint.h>

/* 外部符号 —— 由链接脚本定义 */
extern uint32_t _estack;     // 栈顶地址
extern uint32_t _sidata;     // .data 初始值在 Flash 中的地址
extern uint32_t _sdata;      // .data 在 RAM 中的起始地址
extern uint32_t _edata;      // .data 在 RAM 中的结束地址
extern uint32_t _sbss;       // .bss 起始地址
extern uint32_t _ebss;       // .bss 结束地址

/* 函数声明 */
extern int main(void);
extern void SystemInit(void);

/* 默认中断处理函数 —— 无限循环 */
void Default_Handler(void) {
    while (1) {}
}

/* 弱符号定义 —— 允许用户在其他文件中覆盖 */
void NMI_Handler(void)           __attribute__((weak, alias("Default_Handler")));
void HardFault_Handler(void)     __attribute__((weak, alias("Default_Handler")));
void SysTick_Handler(void)       __attribute__((weak, alias("Default_Handler")));
// ... 其他中断处理函数

/* 复位处理函数 —— MCU上电后执行的第一个函数 */
void Reset_Handler(void) {
    // 第1步：初始化 .data 段
    // 将初始值从 Flash (_sidata) 复制到 RAM (_sdata ~ _edata)
    uint32_t *src = &_sidata;
    uint32_t *dst = &_sdata;
    while (dst < &_edata) {
        *dst++ = *src++;
    }

    // 第2步：清零 .bss 段
    // 将 RAM 中 _sbss ~ _ebss 区域清零
    dst = &_sbss;
    while (dst < &_ebss) {
        *dst++ = 0;
    }

    // 第3步：系统初始化（时钟配置等）
    SystemInit();

    // 第4步：调用用户 main 函数
    main();

    // main 不应返回，若返回则死循环
    while (1) {}
}

/* 中断向量表 —— 必须放在 .isr_vector 段（Flash起始位置） */
__attribute__((section(".isr_vector")))
void (* const g_pfnVectors[])(void) = {
    (void (*)(void))(&_estack),  // 初始栈指针
    Reset_Handler,                // 复位向量
    NMI_Handler,                  // NMI
    HardFault_Handler,            // HardFault
    // ... 其他中断向量
};
```

## 常见错误

1. **中断向量表位置错误**：中断向量表必须放在Flash的起始地址。如果链接脚本配置错误导致向量表不在正确的位置，MCU上电后无法找到Reset_Handler，程序无法启动。表现为下载程序后MCU无任何反应。

2. **.data搬运遗漏或错误**：如果启动代码中没有执行.data段的搬运，所有已初始化的全局变量在运行时都是随机值。如果搬运的源地址或目的地址错误，程序行为将不可预测。

3. **.bss段未清零**：未初始化的全局变量在C标准中要求为0。如果启动代码没有清零.bss段，这些变量将包含RAM上电后的随机值，导致难以排查的bug。

4. **栈指针设置错误**：中断向量表的第一个条目是初始栈指针的值，通常指向RAM的最高地址（栈向下生长）。如果这个值错误，程序在使用栈时会访问无效内存。

5. **SystemInit中配置错误**：SystemInit通常配置系统时钟。如果时钟配置错误（如PLL参数不对），可能导致外设工作异常或系统不稳定。时钟配置错误有时表现为"调试器能连接但程序运行异常"。

## 调试方法

- 使用调试器在Reset_Handler入口处设断点，单步执行启动代码，确认每一步的执行结果
- 在.data搬运前后检查RAM中的目标地址，确认数据是否正确复制
- 在.bss清零前后检查RAM中的.bss区域，确认是否被正确清零
- 检查调试器中的SP（栈指针）寄存器值，确认是否指向正确的栈区域
- 使用调试器的Reset功能重新运行程序，观察启动流程

## 面试问题

**Q: MCU上电后到main()函数之间发生了什么？**

A: (1) CPU从地址0x00000000（或0x08000000，取决于MCU和BOOT配置）读取初始栈指针值并设置SP；(2) 从地址0x00000004读取Reset_Handler的地址并跳转执行；(3) Reset_Handler将.data段从Flash复制到RAM；(4) 将.bss段清零；(5) 调用SystemInit配置时钟；(6) 调用main()。

**Q: 为什么中断向量表中的第一个条目是栈指针而不是代码地址？**

A: 这是ARM Cortex-M的设计。将初始栈指针放在向量表的第一个位置，CPU上电后自动将其加载到SP寄存器，这样Reset_Handler执行时就已经有了有效的栈，可以使用局部变量和函数调用。这是一种硬件辅助的初始化机制。

**Q: weak属性在启动文件中有什么作用？**

A: weak（弱符号）允许用户在自己的代码中定义同名函数来覆盖默认实现。启动文件中，所有中断处理函数都声明为weak并指向Default_Handler（无限循环）。用户只需在自己的代码中定义需要处理的中断函数（如`void USART1_IRQHandler(void)`），链接器会自动使用用户的版本替代弱符号。

## 相关链接

- [链接脚本入门](linker-script.md) — 启动代码依赖的链接脚本符号
- [内存模型与段](memory-model.md) — .data、.bss等段的含义
- [函数指针与回调](function-pointers.md) — 中断向量表中的函数指针
- [volatile与const](volatile-const.md) — 启动代码中的变量修饰
