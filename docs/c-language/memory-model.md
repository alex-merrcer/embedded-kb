# 内存模型与段

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：理解代码和数据在Flash与RAM中的分布，是优化嵌入式系统资源使用和排查内存问题的基础。

## 它解决什么问题？

嵌入式MCU通常有两种主要存储器：Flash（非易失，存储代码和常量）和RAM（易失，存储变量和栈）。编译器将程序的不同部分分配到不同的"段"（section）中，每个段有特定的用途和存储位置。理解这些段的含义，才能知道你的变量存在哪里、占了多少空间、以及为什么会出现内存不足的问题。

当程序编译后，生成的二进制文件中包含了多个段：.text段存放可执行代码，.data段存放已初始化的全局变量，.bss段存放未初始化的全局变量，.rodata段存放常量数据。链接脚本控制这些段最终被放置到Flash还是RAM中。

在资源受限的嵌入式系统中，清楚地了解每个段的大小和位置，是进行内存优化和避免栈溢出的前提。

## 嵌入式常见场景

**Flash空间规划**：MCU的Flash容量有限（可能只有64KB或256KB）。代码段(.text)和已初始化数据段(.data)的初始值都存储在Flash中。如果Flash接近满载，需要优化代码大小或选择更大Flash的型号。

**RAM空间规划**：RAM通常比Flash更小（可能只有8KB或64KB）。.data段（运行时）、.bss段、堆（heap）和栈（stack）都占用RAM。栈溢出会覆盖.bss或.data段的变量，导致难以排查的bug。

**启动时的数据搬运**：.data段的初始值存储在Flash中，但运行时需要在RAM中。启动代码（Startup Code）负责将.data段从Flash复制到RAM，并将.bss段清零。

## 最小代码示例

```c
#include <stdint.h>
#include <stdio.h>

// .data 段 —— 已初始化的全局变量（初始值存储在Flash，运行时在RAM）
uint32_t g_counter = 100;

// .bss 段 —— 未初始化的全局变量（运行时在RAM，启动时清零）
uint32_t g_flags;

// .rodata 段 —— 只读常量（存储在Flash）
const uint32_t VERSION = 0x0102;
const char *LOG_TAG = "MAIN";

// .text 段 —— 函数代码（存储在Flash）
void print_memory_info(void) {
    // 局部变量 —— 在栈上（RAM）
    uint32_t local_var = 42;

    // static 局部变量 —— 在 .bss 或 .data 段（RAM），但作用域限于函数
    static uint32_t call_count = 0;
    call_count++;

    printf("g_counter:  %u (at %p)\n", g_counter, (void *)&g_counter);
    printf("g_flags:    %u (at %p)\n", g_flags, (void *)&g_flags);
    printf("VERSION:    0x%04X (at %p)\n", VERSION, (void *)&VERSION);
    printf("local_var:  %u (at %p)\n", local_var, (void *)&local_var);
    printf("call_count: %u\n", call_count);
}

// 堆上的动态分配（RAM中的heap段）
#include <stdlib.h>
void heap_example(void) {
    // 动态分配 —— 在堆上（RAM）
    uint8_t *buffer = (uint8_t *)malloc(128);
    if (buffer != NULL) {
        buffer[0] = 0xAA;
        printf("heap buffer at %p, value: 0x%02X\n",
               (void *)buffer, buffer[0]);
        free(buffer);  // 嵌入式中应谨慎使用动态分配
    }
}

int main(void) {
    print_memory_info();
    heap_example();
    print_memory_info();  // call_count 会递增
    return 0;
}
```

## 常见错误

1. **栈溢出覆盖.bss段**：在RAM布局中，栈通常位于高地址向下生长，.bss段在低地址。如果函数调用层次过深或局部变量过大，栈会向下覆盖.bss段的变量，导致全局变量的值被莫名修改。这是嵌入式中最难排查的bug之一。

2. **将大数组放在栈上**：`void func(void) { uint8_t buf[2048]; }` 在嵌入式中几乎必然导致栈溢出。嵌入式的栈可能只有1-2KB。大缓冲区应该声明为static或全局变量。

3. **混淆.data和.bss的影响**：已初始化的全局变量(.data)会同时占用Flash（存储初始值）和RAM（运行时变量）。如果一个全局变量初始化为0，放在.bss中只占RAM不占Flash（因为.bss在启动时清零，不需要在Flash中存储初始值）。

4. **忘记嵌入式没有虚拟内存**：桌面系统有虚拟内存和交换空间，内存不足时系统会用磁盘作为后备。嵌入式系统没有这个安全网，RAM用完就是用完了，malloc会返回NULL。

5. **静态局部变量与全局变量的混淆**：static局部变量虽然作用域限于函数，但生命周期与全局变量相同（存在于.bss或.data段）。它的值在函数调用之间保持不变。

## 调试方法

- 查看编译后的map文件（.map），了解各段的大小和地址分布
- 使用`arm-none-eabi-size`工具（或其他交叉编译工具链的size命令）查看.text、.data、.bss的大小
- 在链接脚本中定义段边界符号（如`_sdata`、`_edata`、`_sbss`、`_ebss`），运行时打印确认
- 使用栈涂色（stack painting）技术检测栈使用深度：用特殊值填充栈空间，运行后检查被覆盖的深度
- 配置MPU（如果MCU支持）在栈底部设置保护区，栈溢出时触发异常

## 面试问题

**Q: .data段和.bss段有什么区别？为什么这个区别在嵌入式中很重要？**

A: .data段存放已初始化为非零值的全局/静态变量，其初始值需要存储在Flash中（因为RAM掉电后数据丢失，上电时需要从Flash恢复）。.bss段存放未初始化（或初始化为0）的全局/静态变量，启动时由启动代码清零，不需要在Flash中存储初始值。这个区别很重要，因为每个初始化为0而非非零的全局变量都可以节省Flash空间。

**Q: 嵌入式系统中如何检测栈溢出？**

A: 几种方法：(1) 栈涂色法——用特殊值（如0xDEADBEEF）填充未使用的栈空间，定期检查这些值是否被覆盖；(2) 使用MPU在栈底设置保护区域，溢出时触发异常；(3) 在调试器中监视栈指针（SP）的位置；(4) 静态分析工具可以估算最大栈深度。

**Q: 为什么嵌入式中不建议使用malloc？**

A: 原因包括：(1) 堆空间有限且可能碎片化；(2) malloc可能返回NULL，必须检查但容易遗漏；(3) 分配和释放的时间不确定，不适合实时系统；(4) 内存泄漏在长期运行的嵌入式系统中是致命的。嵌入式中通常使用静态分配或内存池。

## 相关链接

- [链接脚本入门](linker-script.md) — 控制段的内存布局
- [启动文件与复位流程](startup-code.md) — .data搬运和.bss清零
- [static关键字](static.md) — static变量在内存中的位置
- [volatile与const](volatile-const.md) — const数据在.rodata段
