# C语言总览

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：C语言是嵌入式开发的基石，掌握其与硬件紧密相关的特性是成为嵌入式工程师的必经之路。

## 为什么嵌入式离不开C？

C语言诞生于1972年，由Dennis Ritchie在贝尔实验室为开发Unix操作系统而设计。几十年来，C语言一直是嵌入式系统开发的首选语言，原因在于它提供了对硬件的底层访问能力，同时保持了较高的执行效率。与高级语言不同，C语言允许程序员直接操作内存地址、控制位级别的数据、精确管理资源分配。

在嵌入式开发中，你经常会面对资源受限的环境——可能只有几KB的RAM和几十KB的Flash。C语言的简洁性和对硬件的直接映射能力，使得开发者能够在这样的约束下编写出高效、可靠的代码。从8位单片机到32位ARM Cortex-M微控制器，C语言都是当之无愧的主力语言。

## 核心知识点导航

### 基础语法与数据

- [数据类型与大小](data-types.md) — int、uint8_t、size_t 与字节序
- [数组与字符串](arrays-strings.md) — 数组操作、字符串处理与缓冲区安全
- [枚举与位域](enums-bitfields.md) — 枚举用于状态机，位域用于硬件寄存器

### 指针与内存

- [指针](pointers.md) — 指针基础、指针运算、void*、双重指针
- [函数指针与回调](function-pointers.md) — 回调模式、跳转表、ISR注册
- [内存模型与段](memory-model.md) — 栈、堆、BSS、TEXT、DATA段

### 结构体与数据组织

- [结构体与联合体](structs-unions.md) — struct、union、位域在寄存器中的应用
- [结构体对齐与打包](struct-packing.md) — 对齐、填充与packed属性

### 关键字与预处理器

- [volatile与const](volatile-const.md) — 为什么volatile对硬件寄存器和ISR至关重要
- [static关键字](static.md) — 文件作用域、函数作用域与链接性
- [预处理器与宏](preprocessor.md) — #define、#ifdef、include guards与宏陷阱

### 底层编程技巧

- [位操作](bit-manipulation.md) — 置位、清位、翻转、掩码与移位操作

### 系统级知识

- [链接脚本入门](linker-script.md) — MEMORY、SECTIONS、.text、.data、.bss
- [启动文件与复位流程](startup-code.md) — Reset_Handler、SystemInit、__main

### 高级特性

- [可变参数函数](variadic.md) — va_list、va_start、va_end与printf风格函数

## 学习建议

1. **先打基础**：从数据类型和指针开始，这是嵌入式C的根基
2. **结合硬件**：学习volatile、位操作时，尝试对照芯片datasheet理解
3. **动手实践**：在真实开发板上运行代码，观察寄存器变化
4. **阅读启动文件**：理解MCU上电后第一条指令到main()之间发生了什么

## 相关链接

- [入门指南](/guide/) — 嵌入式系统入门概念
- [调试手册](/debug-playbooks/) — 嵌入式调试方法论
