# 链接脚本入门

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：链接脚本告诉链接器"把代码和数据放到内存的什么位置"——它是嵌入式系统中控制Flash和RAM使用的核心配置文件。

## 它解决什么问题？

编译器将C源文件编译为目标文件（.o），每个目标文件包含多个段（section）：.text（代码）、.data（已初始化全局变量）、.bss（未初始化全局变量）等。链接器的职责是将所有目标文件的同名段合并，并将它们放置到目标内存的正确位置。

在桌面编程中，操作系统负责内存管理，你不需要关心代码和数据放在内存的哪个位置。但在嵌入式中，MCU的内存布局是固定的：Flash从地址0x08000000开始（以STM32为例），RAM从0x20000000开始。链接脚本就是告诉链接器如何将各个段映射到这些物理地址的配置文件。

链接脚本还定义了重要的符号（如`_sdata`、`_edata`、`_sbss`、`_ebss`），这些符号在启动代码中被用来执行.data段的搬运和.bss段的清零操作。

## 嵌入式常见场景

**新MCU移植**：更换MCU型号时，Flash和RAM的大小和地址可能变化，需要修改链接脚本中的MEMORY区域定义。

**Bootloader设计**：Bootloader和应用程序需要分别占用Flash的不同区域。通过修改链接脚本，将应用程序的起始地址偏移到Bootloader之后。

**RAM分区**：在需要将RAM划分为不同用途（如普通RAM、DMA缓冲区、栈）时，通过链接脚本定义不同的MEMORY区域和SECTIONS映射。

## 最小代码示例

以下是一个典型的GCC链接脚本（.ld文件），适用于ARM Cortex-M MCU：

```ld
/* linker_script.ld — 示例链接脚本 */
/* 具体地址和大小需要根据目标 MCU 的 datasheet 验证 */

/* 定义内存区域 */
MEMORY
{
    FLASH (rx)  : ORIGIN = 0x08000000, LENGTH = 256K
    RAM   (rwx) : ORIGIN = 0x20000000, LENGTH = 64K
}

/* 定义栈大小 */
_Min_Heap_Size  = 0x200;   /* 512 bytes */
_Min_Stack_Size = 0x400;   /* 1024 bytes */

SECTIONS
{
    /* 中断向量表 —— 必须放在Flash起始位置 */
    .isr_vector :
    {
        . = ALIGN(4);
        KEEP(*(.isr_vector))
        . = ALIGN(4);
    } >FLASH

    /* 代码段 */
    .text :
    {
        . = ALIGN(4);
        *(.text)
        *(.text*)
        *(.rodata)
        *(.rodata*)
        . = ALIGN(4);
        _etext = .;
    } >FLASH

    /* 已初始化全局变量 —— 初始值在Flash，运行时在RAM */
    _sidata = LOADADDR(.data);
    .data :
    {
        . = ALIGN(4);
        _sdata = .;
        *(.data)
        *(.data*)
        . = ALIGN(4);
        _edata = .;
    } >RAM AT> FLASH

    /* 未初始化全局变量 —— 启动时清零 */
    .bss :
    {
        . = ALIGN(4);
        _sbss = .;
        *(.bss)
        *(.bss*)
        *(COMMON)
        . = ALIGN(4);
        _ebss = .;
    } >RAM

    /* 堆区域 —— 用于 malloc */
    ._user_heap_stack :
    {
        . = ALIGN(8);
        PROVIDE(end = .);
        PROVIDE(_end = .);
        . = . + _Min_Heap_Size;
        . = . + _Min_Stack_Size;
        . = ALIGN(8);
    } >RAM
}
```

启动代码中使用这些符号：

```c
/* startup.c 片段 */
extern uint32_t _sidata;  // .data初始值在Flash中的地址
extern uint32_t _sdata;   // .data在RAM中的起始地址
extern uint32_t _edata;   // .data在RAM中的结束地址
extern uint32_t _sbss;    // .bss起始地址
extern uint32_t _ebss;    // .bss结束地址

void Reset_Handler(void) {
    // 1. 将 .data 从 Flash 复制到 RAM
    uint32_t *src = &_sidata;
    uint32_t *dst = &_sdata;
    while (dst < &_edata) {
        *dst++ = *src++;
    }

    // 2. 将 .bss 段清零
    dst = &_sbss;
    while (dst < &_ebss) {
        *dst++ = 0;
    }

    // 3. 调用 main
    main();

    // 4. main 不应返回，若返回则死循环
    while (1) {}
}
```

## 常见错误

1. **MEMORY区域大小超出实际硬件**：在链接脚本中定义的Flash和RAM大小必须与实际MCU匹配。如果定义的区域比实际硬件大，链接可能成功但运行时访问超出实际内存的地址会导致错误。

2. **忘记.isr_vector放在Flash起始**：中断向量表必须位于Flash的起始地址（通常为0x08000000）。如果放在其他位置，MCU上电后无法找到中断向量表，程序无法启动。

3. **.data段的AT>FLASH遗漏**：如果.data段只指定了`>RAM`而没有`AT>FLASH`，链接器不知道.data的初始值应该存储在Flash中。启动代码将无法找到初始值来执行数据搬运。

4. **栈空间不足**：链接脚本中定义的栈大小过小，而程序中使用了大量的局部变量或深层函数调用，导致栈溢出。应根据程序的最大栈深度合理设置。

5. **链接脚本中的对齐问题**：段的起始地址应该满足对齐要求。使用`. = ALIGN(4)`确保4字节对齐，避免非对齐访问问题。

## 调试方法

- 使用`arm-none-eabi-size`命令查看编译后各段的大小：`arm-none-eabi-size firmware.elf`
- 查看生成的.map文件，了解各符号的最终地址和各段的大小
- 在启动代码中打印`_sdata`、`_edata`、`_sbss`、`_ebss`等符号的值，确认内存布局
- 使用调试器的Memory窗口查看RAM各区域的实际内容
- 如果程序行为异常，检查.map文件确认没有符号地址冲突

## 面试问题

**Q: 链接脚本中`>FLASH`和`AT>FLASH`有什么区别？**

A: `>FLASH`表示段的运行地址（VMA, Virtual Memory Address）在Flash中，程序运行时从这个地址访问该段。`AT>FLASH`表示段的加载地址（LMA, Load Memory Address）在Flash中，即该段的初始值存储在Flash中。对于.data段，VMA在RAM（因为变量运行时在RAM），LMA在Flash（因为初始值存储在Flash）。启动代码负责将数据从LMA搬运到VMA。

**Q: 为什么.bss段不需要AT>FLASH？**

A: 因为.bss段的所有内容都是0，不需要在Flash中存储初始值。启动代码只需要将.bss段对应的RAM区域清零即可，不需要从Flash复制数据。这节省了Flash空间。

**Q: 如何在链接脚本中定义一个只能被特定函数访问的内存区域？**

A: 链接脚本本身不能控制访问权限（这是MPU的工作）。但可以通过链接脚本定义专用的内存区域和段，将特定变量放入该段，然后配合MPU设置访问权限。也可以使用section属性（`__attribute__((section(".my_section")))`）将变量放入自定义段。

## 相关链接

- [启动文件与复位流程](startup-code.md) — 启动代码如何使用链接脚本定义的符号
- [内存模型与段](memory-model.md) — 各段的含义和用途
- [static关键字](static.md) — 链接性与内存布局的关系
